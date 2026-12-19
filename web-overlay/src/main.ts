import { CollectorEngine } from './collector';
import { installNetTap } from './net-tap';
import { isAllowedHttpsOrigin, safeFilename } from './sanitize';
import { CollectorStorage } from './storage';
import { UpgradePingTracker } from './upgrade-ping';

interface NativeBridge {
  postMessage(message: string): void;
  addEventListener?(type: 'message', listener: (ev: MessageEvent) => void): void;
}

interface CollectorUIControl {
  toggleMonitor(): void;
  exportAndCopy(): void;
  resetSession(): void;
  getState(): {
    monitoring: boolean;
    events: number;
    shapes: number;
    mutations: number;
    lastNote: string;
    upgradeReady: number;
  };
}

declare global {
  interface Window {
    __aetherLensCollectorActive?: boolean;
    __aetherLensCollectorUI?: CollectorUIControl;
    IdleArcNative?: NativeBridge;
  }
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
  if (!isAllowedHttpsOrigin(location.href)) return;
  if (window.__aetherLensCollectorActive) return;
  window.__aetherLensCollectorActive = true;

  const storage = new CollectorStorage();
  const collector = new CollectorEngine();
  const upgradePing = new UpgradePingTracker();
  let startedAt: number | null = null;
  let lastNote = '';
  let lastPushCount = 0;

  collector.onDirty = (entries, snapshot) => {
    storage.enqueue(entries, snapshot);
  };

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

  upgradePing.onReady = (alert) => {
    lastNote = `UPGRADE ${alert.totalReady}`;
    postNative({
      type: 'UPGRADE_READY',
      title: alert.title,
      body: alert.body,
      totalReady: alert.totalReady,
      newSlots: alert.newSlots,
    });
    pushStatus(true);
  };

  const pushStatus = (force = false) => {
    const s = collector.getStats();
    if (!force && s.events - lastPushCount < 10) return;
    lastPushCount = s.events;
    postNative({
      type: 'STATUS_UPDATE',
      monitoring: !netTap.isPaused(),
      events: s.events,
      shapes: s.shapes,
      mutations: s.mutations,
      lastNote,
    });
  };

  if (window.IdleArcNative?.addEventListener) {
    window.IdleArcNative.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data || '{}'));
        if (msg.type === 'COPY_OK') {
          lastNote = `SAVED ${Math.max(1, Math.round((msg.bytes || 0) / 1024))}KB`;
          pushStatus(true);
        } else if (msg.type === 'EXPORT_ERR') {
          lastNote = 'EXPORT ERR';
          pushStatus(true);
        }
      } catch {
        // Ignore malformed messages.
      }
    });
  }

  // Starts strictly paused (idle). Zero events captured until user taps Monitor.
  const netTap = installNetTap(
    (ev) => {
      collector.ingest(ev);
      upgradePing.ingest(ev);
      pushStatus(false);
    },
    { startPaused: true }
  );

  const toggleMonitor = () => {
    if (netTap.isPaused()) {
      if (startedAt === null) startedAt = Date.now();
      netTap.setPaused(false);
      lastNote = '';
      postNative({ type: 'TOAST', text: 'Collector started' });
    } else {
      netTap.setPaused(true);
      void storage.flush();
      postNative({ type: 'TOAST', text: `Paused (${collector.totalEvents} events)` });
    }
    pushStatus(true);
  };

  const exportAndCopy = () => {
    netTap.setPaused(true);
    void storage.flush();
    const stoppedAt = Date.now();
    const priorBaseline = storage.loadBaseline();
    const { json, markdown, nextBaseline } = collector.exportData({
      startedAt,
      stoppedAt,
      priorBaseline,
    });
    storage.saveBaseline(nextBaseline);

    const ts = new Date(stoppedAt).toISOString().replace(/[:.]/g, '-');
    const jsonFilename = safeFilename(`aetherlens-collector-${ts}.json`);
    const mdFilename = safeFilename(`aetherlens-collector-${ts}.md`);
    const jsonContent = JSON.stringify(json, null, 2);

    const sent = postNative({
      type: 'EXPORT_COLLECTOR',
      clipboardText: markdown,
      jsonFilename,
      jsonContent,
      mdFilename,
      mdContent: markdown,
    });

    if (!sent) {
      const ok = copyFallback(markdown);
      lastNote = ok ? `COPIED ${Math.max(1, Math.round(markdown.length / 1024))}KB` : 'COPY FAIL';
    } else {
      lastNote = `EXPORTED ${json.stats.unique_shapes} shapes`;
      pushStatus(true);
    }
  };

  const resetSession = () => {
    netTap.setPaused(true);
    collector.reset();
    upgradePing.reset();
    void storage.clear();
    startedAt = null;
    lastNote = '';
    lastPushCount = 0;
    postNative({ type: 'TOAST', text: 'Collector buffer cleared' });
    pushStatus(true);
  };

  window.__aetherLensCollectorUI = {
    toggleMonitor,
    exportAndCopy,
    resetSession,
    getState: () => {
      const s = collector.getStats();
      return {
        monitoring: !netTap.isPaused(),
        events: s.events,
        shapes: s.shapes,
        mutations: s.mutations,
        lastNote,
        upgradeReady: upgradePing.getState().readySlots.length,
      };
    },
  };
}

boot();
