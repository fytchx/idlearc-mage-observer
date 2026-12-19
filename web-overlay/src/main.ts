import { DiscoveryAdapter } from './adapters/discovery-adapter';
import { CommunityHarvester } from './community-harvester';
import { S3LiveAdapter } from './adapters/s3-live-adapter';
import { diffSnapshots, emptyHighWaterMarks, updateHighWaterMarks } from '../../engine/src/diff';
import { evaluateEmpiricalWindow } from '../../engine/src/empirical';
import { rankForgeRoi } from '../../engine/src/forge-roi';
import { scoreSnapshot } from '../../engine/src/formulas';
import type { HighWaterMarks, SnapshotDiff } from '../../engine/src/types';
import { installNetTap } from './net-tap';
import { safeFilename, sanitize } from './sanitize';
import { readScreenLabels } from './semantics-reader';
import { ObserverStorage } from './storage';

interface NativeBridge {
  postMessage(message: string): void;
  addEventListener?(type: 'message', listener: (ev: MessageEvent) => void): void;
}

interface ObserverUIControl {
  toggleMonitor(): void;
  exportAndCopy(): void;
  resetSession(): void;
  getSummaryReport(): string;
  getState(): {
    monitoring: boolean;
    events: number;
    shapes: number;
    diffs: number;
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

  const storage = new ObserverStorage();
  const discovery = new DiscoveryAdapter();
  const harvester = new CommunityHarvester();
  const recentDiffs: SnapshotDiff[] = [];
  let highWaterMarks: HighWaterMarks = emptyHighWaterMarks();
  let startedAt: number | null = null;
  let lastNote = '';
  let lastPushCount = 0;

  const pushStatus = (force = false) => {
    const count = discovery.totalEvents;
    if (!force && count - lastPushCount < 10) return;
    lastPushCount = count;
    postNative({
      type: 'STATUS_UPDATE',
      monitoring: !netTap.isPaused(),
      events: count,
      diffs: recentDiffs.length,
      lastNote,
    });
  };

  void storage.loadHighWaterMarks().then((loaded) => {
    if (loaded) highWaterMarks = loaded;
  });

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

  const s3Live = new S3LiveAdapter({
    onMutation(label, prev, next) {
      const diff = diffSnapshots(prev, next, label);
      recentDiffs.unshift(diff);
      if (recentDiffs.length > 40) recentDiffs.pop();

      const { marks, broken } = updateHighWaterMarks(highWaterMarks, next, diff.nextScore, label);
      highWaterMarks = marks;
      void storage.appendDiff(diff);
      if (broken.length) void storage.saveHighWaterMarks(marks);

      const toastText = broken.length
        ? `${diff.toastLine} ★ PB: ${broken.join(',')}`
        : diff.toastLine;
      lastNote = toastText.slice(0, 40);
      postNative({ type: 'TOAST', text: toastText });
      pushStatus(true);
    },
  });

  // Starts completely IDLE (paused=true). Zero events captured until user taps Monitor.
  const netTap = installNetTap(
    (ev) => {
      discovery.ingest(ev);
      harvester.ingest(ev);
      s3Live.ingest(ev);
      pushStatus(false);
    },
    { startPaused: true }
  );

  const toggleMonitor = () => {
    if (netTap.isPaused()) {
      if (startedAt === null) startedAt = Date.now();
      netTap.setPaused(false);
      lastNote = '';
      postNative({ type: 'TOAST', text: 'Monitor started' });
      pushStatus(true);
    } else {
      netTap.setPaused(true);
      postNative({ type: 'TOAST', text: `Paused (${discovery.totalEvents} events)` });
      pushStatus(true);
    }
  };

  const exportAndCopy = () => {
    netTap.setPaused(true);
    const stoppedAt = Date.now();

    const snap = readScreenLabels();
    const semanticsLabels = snap.hostFound ? snap.labels : [];

    const clipboardText =
      discovery.exportClipboardHandoff({
        startedAt,
        stoppedAt,
        semanticsLabels,
      }) + harvester.exportMarkdownSummary();

    const ts = new Date(stoppedAt).toISOString().replace(/[:.]/g, '-');
    const filename = safeFilename(`idlearc-discovery-${ts}.json`);
    const backupJson = JSON.stringify(
      sanitize({
        ...discovery.exportSnapshot(),
        recentDiffs: recentDiffs.slice(0, 30),
        highWaterMarks,
        forgeRoi: rankForgeRoi(s3Live.forgeTracks).slice(0, 11),
        communityData: harvester.exportBundle(),
      }),
      null,
      2
    );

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
      pushStatus(true);
    }
  };

  const getSummaryReport = (): string => {
    const lines: string[] = [];
    if (s3Live.snapshot) {
      const score = scoreSnapshot(s3Live.snapshot);
      lines.push('── CURRENT SCORE ──');
      lines.push(`ST eDPS: ${Math.round(score.singleTargetEdps)}  |  5-Pack: ${Math.round(score.pack5Edps)}`);
      lines.push(`eHP: ${Math.round(score.ehp)}  |  Pet Share: ${score.petEdpsSharePct.toFixed(1)}%`);
      if (score.htk) {
        lines.push(`HTK (${score.htk.monsterName}): ${score.htk.hitsToKill} hit(s)`);
      }
      if (s3Live.snapshot.sessionXpPerHour || s3Live.snapshot.sessionGoldPerHour) {
        lines.push(
          `Session: ${Math.round(s3Live.snapshot.sessionXpPerHour || 0)} XP/h · ${Math.round(s3Live.snapshot.sessionGoldPerHour || 0)} Gold/h`
        );
      }
      if (s3Live.attackSamples.length > 0) {
        const emp = evaluateEmpiricalWindow(score.singleTargetEdps, s3Live.attackSamples, s3Live.snapshot.attackSpeed);
        lines.push(
          `Empirical (${emp.sampleCount} hits): obs ${Math.round(emp.observedEdps)} (${emp.deltaPct >= 0 ? '+' : ''}${emp.deltaPct.toFixed(1)}%)${emp.flagged ? ' ⚠' : ''}`
        );
      }
      if (score.warnings.length) {
        lines.push('', '── WARNINGS ──');
        for (const w of score.warnings) lines.push(`• ${w.message}`);
      }
    } else {
      lines.push('No live build snapshot captured yet. Tap Monitor and play briefly.');
    }

    const roi = rankForgeRoi(s3Live.forgeTracks).slice(0, 4);
    if (roi.length) {
      lines.push('', '── TOP FORGE ROI ──');
      for (const r of roi) {
        lines.push(`• ${r.track} T${r.tier}+${r.level}: ~${r.expectedGoldCost}g (${r.expectedAttempts}x)${r.available ? '' : ' [locked]'}`);
      }
    }

    lines.push('', '── HIGH-WATER MARKS ──');
    const roles: Array<[keyof HighWaterMarks, string]> = [
      ['singleTarget', 'ST'],
      ['pack3', '3P'],
      ['pack5', '5P'],
      ['survivability', 'eHP'],
      ['xpFarm', 'XP/h'],
      ['goldFarm', 'Gold/h'],
    ];
    let anyMark = false;
    for (const [k, label] of roles) {
      const m = highWaterMarks[k];
      if (m) {
        anyMark = true;
        lines.push(`• ${label}: ${Math.round(m.value)} (${m.label})`);
      }
    }
    if (!anyMark) lines.push('None recorded yet.');

    lines.push('', '── COMMUNITY HARVEST ──');
    lines.push(harvester.getSummaryLine());
    lines.push('', '── RECENT DIFFS ──');
    if (recentDiffs.length) {
      for (const d of recentDiffs.slice(0, 8)) {
        lines.push(`• ${d.toastLine}`);
      }
    } else {
      lines.push('No equip/pet/rune/forge/stance changes recorded yet.');
    }

    return lines.join('\n');
  };

  const resetSession = () => {
    netTap.setPaused(true);
    discovery.reset();
    harvester.reset();
    s3Live.reset();
    startedAt = null;
    lastNote = '';
    postNative({ type: 'TOAST', text: 'Monitor buffer cleared' });
    pushStatus(true);
  };

  window.__idlearcMageObserverUI = {
    toggleMonitor,
    exportAndCopy,
    resetSession,
    getSummaryReport,
    getState: () => ({
      monitoring: !netTap.isPaused(),
      events: discovery.totalEvents,
      shapes: discovery.getShapes().length,
      diffs: recentDiffs.length,
      lastNote,
    }),
  };
}

boot();
