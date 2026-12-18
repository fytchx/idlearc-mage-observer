import { DiscoveryAdapter } from './adapters/discovery-adapter';
import { S3LiveAdapter } from './adapters/s3-live-adapter';
import { createDrawer } from './hud/drawer';
import { createPill } from './hud/pill';
import { createShadowHost } from './hud/shadow-host';
import cssText from './hud/styles.css?inline';
import { installNetTap } from './net-tap';
import { safeFilename, sanitize } from './sanitize';
import { readScreenLabels } from './semantics-reader';
import { ObserverStorage } from './storage';

interface NativeBridge {
  postMessage(message: string): void;
  addEventListener?(type: 'message', listener: (ev: MessageEvent) => void): void;
}

interface ObserverUIControl {
  toggleDrawer(): void;
  togglePause(): void;
  readLabels(): void;
  exportDiscovery(): void;
  exportBackup(): void;
  getState(): { paused: boolean; detached: boolean; events: number; endpoints: number };
}

declare global {
  interface Window {
    __idlearcMageObserverActive?: boolean;
    __idlearcMageObserverBack?: () => boolean;
    __idlearcMageObserverUI?: ObserverUIControl;
    IdleArcNative?: NativeBridge;
  }
}

function isAllowedOrigin(): boolean {
  const host = location.hostname.toLowerCase();
  return location.protocol === 'https:' && (host === 'idlearc.com' || host.endsWith('.idlearc.com'));
}

function downloadFallback(filename: string, mime: string, content: string): void {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = safeFilename(filename);
  document.body?.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1500);
}

function boot(): void {
  if (!isAllowedOrigin()) return;
  if (window.__idlearcMageObserverActive) return;
  window.__idlearcMageObserverActive = true;

  const storage = new ObserverStorage();
  const discovery = new DiscoveryAdapter();
  const s3Live = new S3LiveAdapter();
  const hasNative = !!window.IdleArcNative && typeof window.IdleArcNative.postMessage === 'function';
  let detached = false;
  let healthStatus = hasNative ? 'Connected (pending ack)' : 'Browser mode (no native bridge)';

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
        if (msg.type === 'HEALTH_ACK') {
          healthStatus = `OK · v${msg.version} · API ${msg.androidApi}`;
          drawer.render();
        } else if (msg.type === 'EXPORT_OK') {
          healthStatus = `Saved: ${msg.filename}`;
          drawer.render();
        } else if (msg.type === 'EXPORT_ERR') {
          healthStatus = `Export error: ${msg.error}`;
          drawer.render();
        }
      } catch {
        // Ignore malformed replies.
      }
    });
  }

  const netTap = installNetTap((ev) => {
    discovery.ingest(ev);
    s3Live.ingest(ev);
    void storage.appendRaw(ev);
  });

  const shadowHost = createShadowHost(cssText);
  // Hide floating pill when running inside our Android shell (native bottom bar replaces it)
  const pill = hasNative ? null : createPill(shadowHost.shadow, () => drawer.toggle());

  const exportFile = (filename: string, data: unknown) => {
    const safeName = safeFilename(filename);
    const content = JSON.stringify(sanitize(data), null, 2);
    const sent = postNative({
      type: 'SAVE_EXPORT',
      filename: safeName,
      mime: 'application/json',
      content,
    });
    if (!sent) downloadFallback(safeName, 'application/json', content);
  };

  let hudTimer: number | null = null;

  const togglePause = () => {
    const next = !netTap.isPaused();
    netTap.setPaused(next);
    pill?.setSeverity(next ? 'amber' : 'healthy');
    pill?.setLabel(next ? 'II' : 'M');
    drawer.render();
  };

  const captureLabels = () => {
    const snap = readScreenLabels();
    discovery.ingest({
      t: snap.capturedAt,
      kind: 'semantics',
      src: location.href,
      payloadType: 'json',
      bytes: JSON.stringify(snap.labels).length,
      data: snap,
    });
    return snap;
  };

  const exportDiscovery = () => {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    exportFile(`idlearc-discovery-${ts}.json`, discovery.exportSnapshot());
  };

  const exportBackup = () => {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    storage
      .exportAll()
      .then((dump) => exportFile(`idlearc-backup-${ts}.json`, dump))
      .catch(() => {
        healthStatus = 'DB backup failed';
        drawer.render();
      });
  };

  const detach = () => {
    detached = true;
    if (hudTimer !== null) {
      clearInterval(hudTimer);
      hudTimer = null;
    }
    netTap.detach();
    shadowHost.destroy();
    window.__idlearcMageObserverActive = false;
    delete window.__idlearcMageObserverBack;
    // Keep minimal UI state getter so the native bar shows DETACHED
    window.__idlearcMageObserverUI = {
      toggleDrawer() {},
      togglePause() {},
      readLabels() {},
      exportDiscovery() {},
      exportBackup() {},
      getState: () => ({ paused: true, detached: true, events: discovery.totalEvents, endpoints: discovery.getSummaries().length }),
    };
  };

  const drawer = createDrawer(shadowHost.shadow, discovery, {
    getPaused: () => netTap.isPaused(),
    onTogglePause: togglePause,
    onReadLabels: captureLabels,
    onToggleKeepScreenOn(enabled: boolean) {
      postNative({ type: 'SET_KEEP_SCREEN_ON', enabled });
    },
    onExportDiscovery: exportDiscovery,
    onExportBackup: exportBackup,
    onHealthCheck() {
      const sent = postNative({ type: 'HEALTH_CHECK' });
      if (!sent) healthStatus = 'No native bridge';
    },
    onOpenExternal(url: string) {
      if (!url.startsWith('https://')) return;
      const sent = postNative({ type: 'OPEN_EXTERNAL', url });
      if (!sent) window.open(url, '_blank', 'noopener,noreferrer');
    },
    onDetach: detach,
    getRawCount: () => storage.getRawCount(),
    getHealthStatus: () => healthStatus,
  });

  window.__idlearcMageObserverUI = {
    toggleDrawer: () => drawer.toggle(),
    togglePause,
    readLabels: () => {
      captureLabels();
      drawer.toggle(true);
    },
    exportDiscovery,
    exportBackup,
    getState: () => ({
      paused: netTap.isPaused(),
      detached,
      events: discovery.totalEvents,
      endpoints: discovery.getSummaries().length,
    }),
  };

  window.__idlearcMageObserverBack = () => {
    if (drawer.isOpen()) {
      drawer.toggle(false);
      return true;
    }
    return false;
  };

  // Throttled 2 Hz UI refresh, paused when tab is hidden
  hudTimer = window.setInterval(() => {
    if (document.hidden || !drawer.isOpen()) return;
    drawer.render();
  }, 500);
}

boot();
