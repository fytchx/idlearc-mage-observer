import { isAllowedHttpsOrigin, isAllowedWsOrigin, sanitize } from './sanitize';

export interface RawCaptureEvent {
  t: number;
  kind: 'fetch' | 'xhr' | 'ws_in';
  method?: string;
  src: string;
  status?: number;
  bytes: number;
  payloadType: 'json' | 'text' | 'empty';
  data: unknown;
}

const STATIC_EXT_RE = /\.(wasm|js|css|png|jpe?g|webp|gif|svg|woff2?|ttf|mp3|ogg|map)(\?|$)/i;
const SKIP_PATH_RE = /\/api\/(chat\/|guilds\/\d+\/chat|raids\/\d+\/chat)/i;
const PUSHER_WS_RE = /wss:\/\/ws\.idlearc\.com\/app\/JYEHc9aDLe/i;

function shouldCaptureHttp(rawUrl: string): boolean {
  if (!rawUrl || STATIC_EXT_RE.test(rawUrl) || SKIP_PATH_RE.test(rawUrl)) return false;
  if (!isAllowedHttpsOrigin(rawUrl)) return false;
  return rawUrl.includes('/api/');
}

function shouldCaptureWs(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (PUSHER_WS_RE.test(rawUrl)) return true;
  return isAllowedWsOrigin(rawUrl);
}

function decodeJson(text: string): { payloadType: 'json' | 'text' | 'empty'; data: unknown } | null {
  const trimmed = text.trim();
  if (!trimmed) return { payloadType: 'empty', data: null };
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return { payloadType: 'json', data: sanitize(JSON.parse(trimmed)) };
    } catch {
      return null;
    }
  }
  return null;
}

export interface NetTapHandle {
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  detach(): void;
}

export function installNetTap(
  onEvent: (ev: RawCaptureEvent) => void,
  options: { startPaused?: boolean } = {}
): NetTapHandle {
  let paused = options.startPaused ?? true;
  let detached = false;

  const origFetch = window.fetch;
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  const OrigWS = window.WebSocket;
  const xhrMeta = new WeakMap<XMLHttpRequest, { method: string; url: string }>();

  const emit = (ev: RawCaptureEvent) => {
    if (paused || detached) return;
    try {
      onEvent(ev);
    } catch {
      // Never interfere with the host game client.
    }
  };

  // 1. Passive fetch tee (response.clone())
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const promise = origFetch.call(this, input, init);
    if (paused || detached) return promise;

    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!shouldCaptureHttp(urlStr)) return promise;

    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();

    promise.then(
      (res) => {
        if (paused || detached) return;
        const ct = res.headers.get('content-type') || '';
        if (ct && !/json|text/i.test(ct)) return;
        let cloned: Response;
        try {
          cloned = res.clone();
        } catch {
          return;
        }
        queueMicrotask(() => {
          if (paused || detached) return;
          cloned
            .text()
            .then((txt) => {
              const decoded = decodeJson(txt);
              if (!decoded) return;
              emit({
                t: Date.now(),
                kind: 'fetch',
                method,
                src: urlStr,
                status: res.status,
                bytes: txt.length,
                payloadType: decoded.payloadType,
                data: decoded.data,
              });
            })
            .catch(() => {});
        });
      },
      () => {}
    );

    return promise;
  };

  // 2. Passive XMLHttpRequest tee ({ once: true } load listener)
  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null
  ): void {
    xhrMeta.set(this, { method: method.toUpperCase(), url: String(url) });
    return origXhrOpen.call(this, method, url, async ?? true, username ?? null, password ?? null);
  };

  XMLHttpRequest.prototype.send = function (
    this: XMLHttpRequest,
    body?: Document | XMLHttpRequestBodyInit | null
  ): void {
    const meta = xhrMeta.get(this);
    if (!paused && !detached && meta && shouldCaptureHttp(meta.url)) {
      this.addEventListener(
        'load',
        () => {
          if (paused || detached) return;
          queueMicrotask(() => {
            if (paused || detached) return;
            try {
              if (this.responseType === 'json' && this.response !== null) {
                const rawStr = JSON.stringify(this.response);
                emit({
                  t: Date.now(),
                  kind: 'xhr',
                  method: meta.method,
                  src: meta.url,
                  status: this.status,
                  bytes: rawStr.length,
                  payloadType: 'json',
                  data: sanitize(this.response),
                });
              } else if (this.responseType === '' || this.responseType === 'text') {
                const txt = this.responseText || '';
                const decoded = decodeJson(txt);
                if (!decoded) return;
                emit({
                  t: Date.now(),
                  kind: 'xhr',
                  method: meta.method,
                  src: meta.url,
                  status: this.status,
                  bytes: txt.length,
                  payloadType: decoded.payloadType,
                  data: decoded.data,
                });
              }
            } catch {
              // Ignore unreadable XHR state.
            }
          });
        },
        { once: true }
      );
    }
    return origXhrSend.call(this, body);
  };

  // 3. Passive WebSocket Proxy (incoming Pusher JSON only)
  if (typeof OrigWS === 'function') {
    window.WebSocket = new Proxy(OrigWS, {
      construct(target, args, newTarget) {
        const ws: WebSocket = Reflect.construct(target, args, newTarget);
        const wsUrl = String(args[0] ?? '');

        if (shouldCaptureWs(wsUrl)) {
          ws.addEventListener('message', (ev: MessageEvent) => {
            if (paused || detached || typeof ev.data !== 'string') return;
            const raw = ev.data;
            queueMicrotask(() => {
              const decoded = decodeJson(raw);
              if (!decoded || decoded.payloadType !== 'json') return;
              emit({
                t: Date.now(),
                kind: 'ws_in',
                src: wsUrl,
                bytes: raw.length,
                payloadType: 'json',
                data: decoded.data,
              });
            });
          });
        }
        return ws;
      },
    });
  }

  return {
    setPaused(next: boolean) {
      paused = next;
    },
    isPaused() {
      return paused;
    },
    detach() {
      if (detached) return;
      detached = true;
      window.fetch = origFetch;
      XMLHttpRequest.prototype.open = origXhrOpen;
      XMLHttpRequest.prototype.send = origXhrSend;
      window.WebSocket = OrigWS;
    },
  };
}
