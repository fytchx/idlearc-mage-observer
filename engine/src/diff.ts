import { scoreSnapshot } from './formulas';
import type {
  AxisDeltas,
  CurrentBuildSnapshot,
  HighWaterMarks,
  RoleKey,
  SixAxisScore,
  SnapshotDiff,
} from './types';

function pctDelta(prev: number, next: number): number {
  if (!Number.isFinite(prev) || prev <= 0) return 0;
  return ((next - prev) / prev) * 100;
}

function fmtSigned(pct: number): string {
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function diffSnapshots(
  prev: CurrentBuildSnapshot,
  next: CurrentBuildSnapshot,
  label: string
): SnapshotDiff {
  const prevScore = scoreSnapshot(prev);
  const nextScore = scoreSnapshot(next);

  const htkFrom = prevScore.htk ? prevScore.htk.hitsToKill : null;
  const htkTo = nextScore.htk ? nextScore.htk.hitsToKill : null;
  const htkChanged = htkFrom !== null && htkTo !== null && htkFrom !== htkTo;
  const isOneShotJump = htkFrom !== null && htkTo !== null && htkFrom >= 2 && htkTo === 1;
  const isDeadZoneGain =
    htkFrom !== null &&
    htkTo !== null &&
    htkFrom === htkTo &&
    htkFrom >= 2 &&
    pctDelta(prevScore.singleTargetEdps, nextScore.singleTargetEdps) > 2;

  const deltas: AxisDeltas = {
    singleTargetPct: pctDelta(prevScore.singleTargetEdps, nextScore.singleTargetEdps),
    pack2Pct: pctDelta(prevScore.pack2Edps, nextScore.pack2Edps),
    pack3Pct: pctDelta(prevScore.pack3Edps, nextScore.pack3Edps),
    pack5Pct: pctDelta(prevScore.pack5Edps, nextScore.pack5Edps),
    activePackPct: pctDelta(prevScore.activePackEdps, nextScore.activePackEdps),
    ehpPct: pctDelta(prevScore.ehp, nextScore.ehp),
    sustainPct: pctDelta(prevScore.sustainScore, nextScore.sustainScore),
    xpVelocityPct: pctDelta(prevScore.xpVelocity, nextScore.xpVelocity),
    goldVelocityPct: pctDelta(prevScore.goldVelocity, nextScore.goldVelocity),
    htkChanged,
    htkFrom,
    htkTo,
    isOneShotJump,
    isDeadZoneGain,
  };

  const prevWarnCodes = new Set(prevScore.warnings.map((w) => w.code));
  const newWarnings = nextScore.warnings.filter((w) => !prevWarnCodes.has(w.code));

  const parts = [
    `ST ${fmtSigned(deltas.singleTargetPct)}`,
    `5P ${fmtSigned(deltas.pack5Pct)}`,
    `XP ${fmtSigned(deltas.xpVelocityPct)}`,
    `EHP ${fmtSigned(deltas.ehpPct)}`,
  ];
  if (htkChanged && htkFrom !== null && htkTo !== null) {
    parts.push(`${htkFrom}->${htkTo} shot${isOneShotJump ? '!' : ''}`);
  }
  const shortLabel = label.length > 26 ? label.slice(0, 25) + '…' : label;
  const toastLine = `${shortLabel}: ${parts.join(' · ')}`;

  return {
    id: `${next.t}-${Math.random().toString(36).slice(2, 7)}`,
    t: next.t,
    label,
    prevScore,
    nextScore,
    deltas,
    toastLine,
    newWarnings,
  };
}

export function emptyHighWaterMarks(): HighWaterMarks {
  return {
    singleTarget: null,
    pack3: null,
    pack5: null,
    survivability: null,
    xpFarm: null,
    goldFarm: null,
  };
}

export function updateHighWaterMarks(
  current: HighWaterMarks,
  snapshot: CurrentBuildSnapshot,
  score: SixAxisScore,
  label: string
): { marks: HighWaterMarks; broken: RoleKey[] } {
  const candidates: Record<RoleKey, number> = {
    singleTarget: score.singleTargetEdps,
    pack3: score.pack3Edps,
    pack5: score.pack5Edps,
    survivability: score.ehp,
    xpFarm: snapshot.sessionXpPerHour ?? score.xpVelocity,
    goldFarm: snapshot.sessionGoldPerHour ?? score.goldVelocity,
  };

  const next: HighWaterMarks = { ...current };
  const broken: RoleKey[] = [];

  (Object.keys(candidates) as RoleKey[]).forEach((role) => {
    const val = candidates[role];
    const existing = next[role];
    if (Number.isFinite(val) && val > 0 && (!existing || val > existing.value * 1.001)) {
      next[role] = {
        role,
        value: val,
        label,
        t: snapshot.t,
        monsterLevel: snapshot.monsterLevel,
      };
      broken.push(role);
    }
  });

  return { marks: next, broken };
}
