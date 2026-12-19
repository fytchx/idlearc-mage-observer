import type { RawTelemetryEvent } from './adapters/adapter.interface';
import { sanitize } from './sanitize';

const STATIC_EXT_RE =
  /\.(wasm|js|css|png|jpe?g|webp|gif|svg|woff2?|ttf|mp3|ogg|map)(\?|$)/i;
const SKIP_HOST_RE =
  /(gstatic\.com|googleapis\.com|google-analytics|googletagmanager|fonts\.)/i;
const SKIP_PATH_RE = /\/api\/(chat\/|guilds\/\d+\/chat|raids\/\d+\/chat)/i;
const CONTENT_TYPE_RE = /(json|text|octet-stream|msgpack|protobuf)/i;

function shouldSkipUrl(rawUrl: string): boolean {
  if (!rawUrl) return true;
  if (STATIC_EXT_RE.test(rawUrl)) return true;
  if (SKIP_HOST_RE.test(rawUrl) || SKIP_PATH_RE.test(rawUrl)) return true;
  return false;
}

function bytesToHexPreview(buf: ArrayBuffer, maxBytes = 32): string {
  const view = new Uint8Array(buf, 0, Math.min(buf.byteLength, maxBytes));
  const hex = Array.from(view, (b) => b.toString(16).padStart(2, '0')).join(' ');
  return `HEX(${buf.byteLength}B): ${hex}`;
}

function decodeTextPayload(text: string): { payloadType: 'json' | 'text' | 'empty'; data: unknown } {
  const trimmed = text.trim();
  if (!trimmed) return { payloadType: 'empty', data: null };
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return { payloadType: 'json', data: sanitize(JSON.parse(trimmed)) };
    } catch {
      // Fall through to bounded text snippet.
    }
  }
  return { payloadType: 'text', data: sanitize(trimmed) };
}

export interface NetTapHandle {
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  detach(): void;
}

export function installNetTap(
  onEvent: (ev: RawTelemetryEvent) => void,
  options: { startPaused?: boolean } = {}
): NetTapHandle {
  let paused = options.startPaused ?? true;
  let detached = false;

  const origFetch = window.fetch;
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  const OrigWS = window.WebSocket;
  const xhrMeta = new WeakMap<XMLHttpRequest, { method: string; url: string }>();

  const emit = (ev: RawTelemetryEvent) => {
    if (paused || detached) return;
    try {
      onEvent(ev);
    } catch {
      // Never disturb host game execution.
    }
  };

  // 1. Passive fetch tee
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const promise = origFetch.call(this, input, init);
    if (paused || detached) return promise;

    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (shouldSkipUrl(urlStr)) return promise;

    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();

    promise.then(
      (res) => {
        if (paused || detached) return;
        const ct = res.headers.get('content-type') || '';
        if (ct && !CONTENT_TYPE_RE.test(ct)) return;
        let cloned: Response;
        try {
          cloned = res.clone();
        } catch {
          return;
        }
        queueMicrotask(() => {
          if (paused || detached) return;
          if (/octet-stream|msgpack|protobuf/i.test(ct)) {
            cloned
              .arrayBuffer()
              .then((buf) =>
                emit({
                  t: Date.now(),
                  kind: 'fetch',
                  src: urlStr,
                  method,
                  status: res.status,
                  contentType: ct,
                  payloadType: 'binary',
                  bytes: buf.byteLength,
                  data: bytesToHexPreview(buf),
                })
              )
              .catch(() => {});
          } else {
            cloned
              .text()
              .then((txt) => {
                const { payloadType, data } = decodeTextPayload(txt);
                emit({
                  t: Date.now(),
                  kind: 'fetch',
                  src: urlStr,
                  method,
                  status: res.status,
                  contentType: ct,
                  payloadType,
                  bytes: txt.length,
                  data,
                });
              })
              .catch(() => {});
          }
        });
      },
      () => {}
    );

    return promise;
  };

  // 2. Passive XMLHttpRequest tee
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
    if (!paused && !detached && meta && !shouldSkipUrl(meta.url)) {
      this.addEventListener(
        'load',
        () => {
          if (paused || detached) return;
          queueMicrotask(() => {
            if (paused || detached) return;
            const ct = this.getResponseHeader('content-type') || '';
            try {
              if (this.responseType === 'arraybuffer' && this.response instanceof ArrayBuffer) {
                emit({
                  t: Date.now(),
                  kind: 'xhr',
                  src: meta.url,
                  method: meta.method,
                  status: this.status,
                  contentType: ct,
                  payloadType: 'binary',
                  bytes: this.response.byteLength,
                  data: bytesToHexPreview(this.response),
                });
              } else if (this.responseType === 'json' && this.response !== null) {
                const serialized = JSON.stringify(this.response);
                emit({
                  t: Date.now(),
                  kind: 'xhr',
                  src: meta.url,
                  method: meta.method,
                  status: this.status,
                  contentType: ct,
                  payloadType: 'json',
                  bytes: serialized.length,
                  data: sanitize(this.response),
                });
              } else if (this.responseType === '' || this.responseType === 'text') {
                const txt = this.responseText || '';
                const { payloadType, data } = decodeTextPayload(txt);
                emit({
                  t: Date.now(),
                  kind: 'xhr',
                  src: meta.url,
                  method: meta.method,
                  status: this.status,
                  contentType: ct,
                  payloadType,
                  bytes: txt.length,
                  data,
                });
              }
            } catch {
              // Ignore unreadable response states.
            }
          });
        },
        { once: true }
      );
    }
    return origXhrSend.call(this, body);
  };

  // 3. Passive WebSocket Proxy (always wraps before Flutter boots; emits only when not paused)
  if (typeof OrigWS === 'function') {
    const proxiedWS = new Proxy(OrigWS, {
      construct(target, args, newTarget) {
        const ws: WebSocket = Reflect.construct(target, args, newTarget);
        const wsUrl = String(args[0] ?? '');

        if (!shouldSkipUrl(wsUrl)) {
          ws.addEventListener('message', (ev: MessageEvent) => {
            if (paused || detached) return;
            const raw = ev.data;
            if (typeof raw === 'string') {
              queueMicrotask(() => {
                const { payloadType, data } = decodeTextPayload(raw);
                emit({
                  t: Date.now(),
                  kind: 'ws_in',
                  src: wsUrl,
                  payloadType,
                  bytes: raw.length,
                  data,
                });
              });
            } else if (raw instanceof ArrayBuffer) {
              const preview = bytesToHexPreview(raw);
              const size = raw.byteLength;
              queueMicrotask(() => {
                emit({
                  t: Date.now(),
                  kind: 'ws_in',
                  src: wsUrl,
                  payloadType: 'binary',
                  bytes: size,
                  data: preview,
                });
              });
            } else if (raw instanceof Blob) {
              const size = raw.size;
              raw
                .slice(0, 32)
                .arrayBuffer()
                .then((buf) => {
                  const hex = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join(' ');
                  emit({
                    t: Date.now(),
                    kind: 'ws_in',
                    src: wsUrl,
                    payloadType: 'binary',
                    bytes: size,
                    data: `HEX(${size}B): ${hex}`,
                  });
                })
                .catch(() => {});
            }
          });
        }

        return ws;
      },
    });
    window.WebSocket = proxiedWS;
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
