import { describe, expect, it } from 'vitest';
import { diffSnapshots, emptyHighWaterMarks, updateHighWaterMarks } from '../src/diff';
import { evaluateEmpiricalWindow } from '../src/empirical';
import { rankForgeRoi } from '../src/forge-roi';
import {
  chainReactionBonusBars,
  computePackEdps,
  computePlayerBaseAvgHit,
  evaluateBargainTrap,
  evaluateStanceRecommendation,
  scoreSnapshot,
} from '../src/formulas';
import type { CurrentBuildSnapshot } from '../src/types';

function baseSnapshot(overrides: Partial<CurrentBuildSnapshot> = {}): CurrentBuildSnapshot {
  return {
    t: 1000,
    characterLevel: 17,
    monsterLevel: 13,
    combatStance: 'harmony',
    attackSpeed: 1.0,
    attackMin: 262,
    attackMax: 338,
    attackBreakdown: {
      weaponMin: 66,
      weaponMax: 94,
      jewelryFlatMin: 5,
      jewelryFlatMax: 9,
      starFlatMin: 15,
      starFlatMax: 15,
      baseMin: 86,
      baseMax: 118,
      additivePctSum: 47.25,
      additiveMultiplier: 1.4725,
      multiplicativeProduct: 1.6154,
    },
    critChancePct: 23.4,
    critDamagePct: 109,
    doubleDamageChancePct: 2.8,
    doubleHitChancePct: 7,
    petDamageFinalAvg: 95.81,
    petDoubleStrikePct: 0,
    maxHealth: 318,
    damageReductionPct: 72.8,
    dodgeChancePct: 0.8,
    lifeOnHit: 1,
    lifeOnKill: 21,
    bloodthirstPct: 0,
    goldGainPct: 21.78,
    expGainPct: 23,
    killRewardGold: { addedTotal: 6.78, onTopPct: 0, totalPct: 22.79 },
    killRewardXp: { addedTotal: 8, onTopPct: 0, totalPct: 24.2 },
    poolSplit: { attack: 0.7681, pet: 0.2319, retaliation: 0 },
    monstersPerFight: 1.0785,
    monsterHpRef: 780,
    monsterNameRef: 'Sand Scarab',
    sessionXpPerHour: 179580,
    sessionGoldPerHour: 1610,
    skills: {
      areaDamagePct: 0,
      focusDamagePct: 0,
    },
    ...overrides,
  };
}

describe('engine formulas', () => {
  it('computes base avg hit from exact server attackDamageBreakdown buckets', () => {
    const s = baseSnapshot();
    const expected = ((86 + 118) / 2) * 1.4725 * 1.6154;
    expect(computePlayerBaseAvgHit(s)).toBeCloseTo(expected, 2);
  });

  it('applies Area Damage BEFORE Focus Damage', () => {
    const s = baseSnapshot({
      attackBreakdown: null,
      attackMin: 1000,
      attackMax: 1000,
      critChancePct: 0,
      doubleDamageChancePct: 0,
      doubleHitChancePct: 0,
      petDamageFinalAvg: 0,
      skills: { areaDamagePct: 20, focusDamagePct: 50 },
    });
    // Primary: 1000 * 1.5 = 1500. Splash to 1 other mob: 1000 * 0.20 = 200 (NOT 1500 * 0.20 = 300!)
    expect(computePackEdps(s, 2)).toBeCloseTo(1700, 4);
  });

  it('computes Chain Reaction equal-HP 5-pack cascade = 1.00 HP bar', () => {
    expect(chainReactionBonusBars(5, 10)).toBeCloseTo(1.0, 5);
  });

  it('evaluates Harmony crossover at 30% / 70% pet share', () => {
    expect(evaluateStanceRecommendation(23.19)).toBe('attack');
    expect(evaluateStanceRecommendation(45)).toBe('harmony');
    expect(evaluateStanceRecommendation(75)).toBe('pet');
  });

  it('flags Harmony stance below 30% pet share warning', () => {
    const score = scoreSnapshot(baseSnapshot());
    expect(score.warnings.some((w) => w.code === 'HARMONY_BELOW_CROSSOVER')).toBe(true);
  });

  it('detects Cold Blood trap when crit scaling loses more than +8.7% AD gain', () => {
    const s = baseSnapshot({ critChancePct: 100, critDamagePct: 400 });
    const res = evaluateBargainTrap('cold_blood', s, 'multiplicative');
    expect(res.isTrap).toBe(true);
    expect(res.netDeltaPct).toBeLessThan(0);
  });

  it('detects discrete 2->1 one-shot HTK breakpoint jump in SnapshotDiff', () => {
    const prev = baseSnapshot({
      attackBreakdown: null,
      attackMin: 500,
      attackMax: 500,
      critChancePct: 0,
      doubleDamageChancePct: 0,
      doubleHitChancePct: 0,
      petDamageFinalAvg: 0,
      monsterHpRef: 780,
    });
    const next = baseSnapshot({
      t: 2000,
      attackBreakdown: null,
      attackMin: 800,
      attackMax: 800,
      critChancePct: 0,
      doubleDamageChancePct: 0,
      doubleHitChancePct: 0,
      petDamageFinalAvg: 0,
      monsterHpRef: 780,
    });
    const diff = diffSnapshots(prev, next, 'Equipped Better Staff');
    expect(diff.deltas.htkFrom).toBe(2);
    expect(diff.deltas.htkTo).toBe(1);
    expect(diff.deltas.isOneShotJump).toBe(true);
    expect(diff.toastLine).toContain('2->1 shot!');
  });

  it('tracks High-Water Marks per role', () => {
    const s1 = baseSnapshot();
    const s2 = baseSnapshot({ t: 2000, maxHealth: 600 });
    const m1 = updateHighWaterMarks(emptyHighWaterMarks(), s1, scoreSnapshot(s1), 'Start');
    const m2 = updateHighWaterMarks(m1.marks, s2, scoreSnapshot(s2), 'HP Gear');
    expect(m2.broken).toContain('survivability');
    expect(m2.marks.survivability?.label).toBe('HP Gear');
  });

  it('ranks Forge ROI using failure_chance and fail_refund_pct', () => {
    const ranked = rankForgeRoi([
      {
        track: 'weapon_1',
        tier: 2,
        level: 4,
        maxLevel: 9,
        upgradeLevelGold: 100,
        upgradeLevelAvailable: true,
        failureChance: 0.5,
        pityCounter: 0,
        failRefundPct: 0.3,
      },
      {
        track: 'torch',
        tier: 1,
        level: 0,
        maxLevel: 4,
        upgradeLevelGold: 7,
        upgradeLevelAvailable: true,
        failureChance: 0,
        pityCounter: 0,
        failRefundPct: 0.3,
      },
    ]);
    expect(ranked[0].track).toBe('torch');
    expect(ranked[1].expectedGoldCost).toBe(170);
  });

  it('flags Empirical Validator when observed deviates >15% over 25+ samples', () => {
    const samples = Array.from({ length: 30 }, () => ({
      characterDamage: 300,
      petDamage: 100,
      isCrit: false,
      isDoubleDamage: false,
      isDoubleHit: false,
      packSize: 1,
    }));
    const cmp = evaluateEmpiricalWindow(500, samples, 1);
    expect(cmp.observedEdps).toBe(400);
    expect(cmp.observedPetSharePct).toBeCloseTo(25, 2);
    expect(cmp.flagged).toBe(true);
  });
});
