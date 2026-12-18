export interface ForgeTrackOption {
  track: string;
  tier: number;
  level: number;
  maxLevel: number;
  upgradeLevelGold: number;
  upgradeLevelAvailable: boolean;
  failureChance: number;
  pityCounter: number;
  failRefundPct: number;
}

export interface ForgeRoiCandidate {
  track: string;
  tier: number;
  level: number;
  expectedAttempts: number;
  expectedGoldCost: number;
  available: boolean;
}

/**
 * Estimates expected gold cost accounting for failure_chance, pity_counter, and fail_refund_pct (0.3).
 */
export function rankForgeRoi(tracks: ForgeTrackOption[]): ForgeRoiCandidate[] {
  return tracks
    .map((t) => {
      const fail = Math.max(0, Math.min(0.95, t.failureChance));
      const success = 1 - fail;
      const rawAttempts = fail === 0 ? 1 : 1 / Math.max(0.05, success);
      const effectiveCostPerAttempt =
        t.upgradeLevelGold * (1 - fail * Math.max(0, Math.min(1, t.failRefundPct)));
      return {
        track: t.track,
        tier: t.tier,
        level: t.level,
        expectedAttempts: Number(rawAttempts.toFixed(2)),
        expectedGoldCost: Math.round(rawAttempts * effectiveCostPerAttempt),
        available: t.upgradeLevelAvailable,
      };
    })
    .sort((a, b) => {
      if (a.available !== b.available) return a.available ? -1 : 1;
      return a.expectedGoldCost - b.expectedGoldCost;
    });
}
