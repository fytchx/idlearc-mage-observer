import { DiscoveryAdapter } from './adapters/discovery-adapter';
import { S3LiveAdapter } from './adapters/s3-live-adapter';
import { installNetTap } from './net-tap';
import { safeFilename, sanitize } from './sanitize';
import { readScreenLabels } from './semantics-reader';

interface NativeBridge {
  postMessage(message: string): void;
  addEventListener?(type: 'message', listener: (ev: MessageEvent) => void): void;
}

interface ObserverUIControl {
  toggleMonitor(): void;
  exportAndCopy(): void;
  resetSession(): void;
  getState(): {
    monitoring: boolean;
    events: number;
    endpoints: number;
    shapes: number;
    lastNote: string;
  };
}

declare global {
  interface Window {
    __idlearcMageObserverActive?: boolean;
    __idlearcMageObserverUI?: ObserverUIControl;
    IdleArcNative?: NativeBridge;
  }
}

function isAllowedOrigin(): boolean {
  const host = location.hostname.toLowerCase();
  return location.protocol === 'https:' && (host === 'idlearc.com' || host.endsWith('.idlearc.com'));
}

function copyFallback(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body?.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function boot(): void {
  if (!isAllowedOrigin()) return;
  if (window.__idlearcMageObserverActive) return;
  window.__idlearcMageObserverActive = true;

  const discovery = new DiscoveryAdapter();
  const s3Live = new S3LiveAdapter();
  let startedAt: number | null = null;
  let lastNote = '';

  const postNative = (payload: Record<string, unknown>): boolean => {
    if (window.IdleArcNative && typeof window.IdleArcNative.postMessage === 'function') {
      try {
        window.IdleArcNative.postMessage(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  };

  if (window.IdleArcNative?.addEventListener) {
    window.IdleArcNative.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || '{}'));
        if (msg.type === 'COPY_OK') {
          lastNote = `COPIED ${Math.max(1, Math.round((msg.bytes || 0) / 1024))}KB`;
        } else if (msg.type === 'EXPORT_ERR') {
          lastNote = 'EXPORT ERR';
        }
      } catch {
        // Ignore malformed replies.
      }
    });
  }

  // Starts completely IDLE (paused=true). Zero events captured until user taps Monitor.
  const netTap = installNetTap(
    (ev) => {
      discovery.ingest(ev);
      s3Live.ingest(ev);
    },
    { startPaused: true }
  );

  const toggleMonitor = () => {
    const currentlyPaused = netTap.isPaused();
    if (currentlyPaused) {
      if (startedAt === null) startedAt = Date.now();
      netTap.setPaused(false);
      lastNote = '';
      postNative({ type: 'TOAST', text: 'Monitor started' });
    } else {
      netTap.setPaused(true);
      postNative({ type: 'TOAST', text: `Paused (${discovery.totalEvents} events)` });
    }
  };

  const exportAndCopy = () => {
    // 1. Stop monitoring immediately
    netTap.setPaused(true);
    const stoppedAt = Date.now();

    // 2. If Flutter semantics host is already active, include UI labels (zero overhead otherwise)
    const snap = readScreenLabels();
    const semanticsLabels = snap.hostFound ? snap.labels : [];

    // 3. Build compact AI-ready Markdown+JSON handoff for clipboard
    const clipboardText = discovery.exportClipboardHandoff({
      startedAt,
      stoppedAt,
      semanticsLabels,
    });

    // 4. Also prepare full redacted JSON backup for Download/IdleArcObserver/
    const ts = new Date(stoppedAt).toISOString().replace(/[:.]/g, '-');
    const filename = safeFilename(`idlearc-discovery-${ts}.json`);
    const backupJson = JSON.stringify(sanitize(discovery.exportSnapshot()), null, 2);

    const sent = postNative({
      type: 'EXPORT_AND_COPY',
      clipboardText,
      filename,
      mime: 'application/json',
      content: backupJson,
    });

    if (!sent) {
      const ok = copyFallback(clipboardText);
      lastNote = ok ? `COPIED ${Math.max(1, Math.round(clipboardText.length / 1024))}KB` : 'COPY FAIL';
    } else {
      lastNote = `COPIED ${Math.max(1, Math.round(clipboardText.length / 1024))}KB`;
    }
  };

  const resetSession = () => {
    netTap.setPaused(true);
    discovery.reset();
    s3Live.reset();
    startedAt = null;
    lastNote = '';
    postNative({ type: 'TOAST', text: 'Monitor buffer cleared' });
  };

  window.__idlearcMageObserverUI = {
    toggleMonitor,
    exportAndCopy,
    resetSession,
    getState: () => ({
      monitoring: !netTap.isPaused(),
      events: discovery.totalEvents,
      endpoints: discovery.getSummaries().length,
      shapes: discovery.getShapes().length,
      lastNote,
    }),
  };
}

boot();
