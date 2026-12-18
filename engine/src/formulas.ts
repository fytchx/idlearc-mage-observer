import type { CurrentBuildSnapshot, HtkInfo, SixAxisScore, WasteWarning } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Exact AD / Harmony / PD crossover math (equal-bucket assumption):
 *   Pure AD wins when petShare < 30.0%
 *   Harmony wins when 30.0% <= petShare <= 70.0%
 *   Pure PD wins when petShare > 70.0%
 */
export function evaluateStanceRecommendation(petSharePct: number): 'attack' | 'harmony' | 'pet' {
  if (petSharePct < 30) return 'attack';
  if (petSharePct > 70) return 'pet';
  return 'harmony';
}

/**
 * Evaluates Cold Blood (-13% CD) / Heavy Hand (-17% DD) bargains against free Steady Edge (+15% AD).
 */
export function evaluateBargainTrap(
  bargain: 'cold_blood' | 'heavy_hand',
  s: CurrentBuildSnapshot,
  mode: 'multiplicative' | 'additive' = 'multiplicative'
): { netDeltaPct: number; isTrap: boolean } {
  const adGainFactor = 1.25 / 1.15; // +8.696% relative upper bound vs free Steady Edge

  if (bargain === 'cold_blood') {
    const cc = clamp(s.critChancePct, 0, 100) / 100;
    const baseCd = Math.max(0, s.critDamagePct) / 100;
    const nextCd =
      mode === 'multiplicative' ? baseCd * (1 - 0.13) : Math.max(0, (s.critDamagePct - 13) / 100);
    const critBefore = 1 + cc * baseCd;
    const critAfter = 1 + cc * nextCd;
    const net = adGainFactor * (critAfter / critBefore) - 1;
    return { netDeltaPct: net * 100, isTrap: net <= 0 };
  }

  const baseDd = clamp(s.doubleDamageChancePct, 0, 100) / 100;
  const nextDd =
    mode === 'multiplicative' ? baseDd * (1 - 0.17) : Math.max(0, (s.doubleDamageChancePct - 17) / 100);
  const ddBefore = 1 + baseDd;
  const ddAfter = 1 + nextDd;
  const net = adGainFactor * (ddAfter / ddBefore) - 1;
  return { netDeltaPct: net * 100, isTrap: net <= 0 };
}

/**
 * Chain Reaction equal-HP N-pack cascade contribution (in monster HP-bar equivalents).
 * For equal-HP 5-pack at rank 3 (10%): 40% + 30% + 20% + 10% = 100% of one HP bar.
 */
export function chainReactionBonusBars(packSize: number, chainReactionPct: number): number {
  if (packSize <= 1 || chainReactionPct <= 0) return 0;
  const r = chainReactionPct / 100;
  const deaths = packSize - 1;
  return r * ((deaths * (deaths + 1)) / 2);
}

/**
 * Computes player base average hit damage (using exact server attackDamageBreakdown when present).
 */
export function computePlayerBaseAvgHit(s: CurrentBuildSnapshot): number {
  if (s.attackBreakdown && s.attackBreakdown.baseMax > 0) {
    const baseMid = (s.attackBreakdown.baseMin + s.attackBreakdown.baseMax) / 2;
    return baseMid * s.attackBreakdown.additiveMultiplier * s.attackBreakdown.multiplicativeProduct;
  }
  return (s.attackMin + s.attackMax) / 2;
}

/**
 * Computes expected player hit BEFORE Focus Damage & Area Damage.
 * Order matters: Area Damage copies a share of each hit BEFORE Focus Damage is applied.
 */
export function computePlayerPreFocusHit(s: CurrentBuildSnapshot): number {
  const base = computePlayerBaseAvgHit(s);
  const hasCriticalMass = (s.skills.criticalMassRatio ?? 0) > 0;
  const rawCc = Math.max(0, s.critChancePct);
  const effCc = hasCriticalMass ? 1.0 : clamp(rawCc, 0, 100) / 100;
  const overcapCd = hasCriticalMass ? Math.max(0, rawCc - 100) * (s.skills.criticalMassRatio ?? 0) : 0;
  const effCd = Math.max(0, s.critDamagePct + overcapCd) / 100;

  const critMult = 1 + effCc * effCd;
  const ddMult = 1 + clamp(s.doubleDamageChancePct, 0, 100) / 100;
  const ehMult = 1 + clamp(s.doubleHitChancePct, 0, 100) / 100;

  const blastChance = clamp(s.skills.magicBlastChance ?? 0, 0, 100) / 100;
  const blastBonus = Math.max(0, s.skills.magicBlastPct ?? 0) / 100;
  const blastMult = 1 + blastChance * blastBonus;

  const chaosMult = 1 + 0.1 * (Math.max(0, s.skills.chaosBoltPct ?? 0) / 100);
  const chargeMult = 1 + (1 / 3) * (Math.max(0, s.skills.arcaneChargePct ?? 0) / 100);

  return base * critMult * ddMult * ehMult * blastMult * chaosMult * chargeMult;
}

export function computePackEdps(s: CurrentBuildSnapshot, packSize: number): number {
  const preFocus = computePlayerPreFocusHit(s);
  const speed = Math.max(0.1, s.attackSpeed || 1);
  const otherMobs = Math.max(0, packSize - 1);

  const areaPct = clamp(s.skills.areaDamagePct ?? 0, 0, 100) / 100;
  const focusPct = clamp(s.skills.focusDamagePct ?? 0, 0, 100) / 100;
  const wildfireMult = 1 + otherMobs * (Math.max(0, s.skills.wildfirePctPerOther ?? 0) / 100);
  const chaosRiftBonus = otherMobs > 0 ? Math.max(0, s.skills.chaosRiftPct ?? 0) / 100 : 0;

  // Area Damage is calculated BEFORE Focus Damage
  const primaryHit = preFocus * wildfireMult * (1 + focusPct);
  const splashHit = preFocus * wildfireMult * areaPct * otherMobs + preFocus * wildfireMult * chaosRiftBonus;

  const petMult = 1 + clamp(s.petDoubleStrikePct, 0, 100) / 100;
  const petHit = Math.max(0, s.petDamageFinalAvg) * petMult;

  const rawEdps = (primaryHit + splashHit + petHit) * speed;

  // Chain Reaction scales effective clear speed proportional to extra HP bars contributed
  const chainBars = chainReactionBonusBars(packSize, s.skills.chainReactionPct ?? 0);
  const chainFactor = packSize > 1 && chainBars > 0 ? packSize / Math.max(0.5, packSize - chainBars) : 1;

  return rawEdps * chainFactor;
}

export function scoreSnapshot(s: CurrentBuildSnapshot): SixAxisScore {
  const speed = Math.max(0.1, s.attackSpeed || 1);
  const preFocus = computePlayerPreFocusHit(s);
  const focusPct = clamp(s.skills.focusDamagePct ?? 0, 0, 100) / 100;
  const bossPct = clamp(s.skills.bossDamageBonusPct ?? 0, 0, 100) / 100;

  const playerStHit = preFocus * (1 + focusPct) * (1 + bossPct);
  const petHit = Math.max(0, s.petDamageFinalAvg) * (1 + clamp(s.petDoubleStrikePct, 0, 100) / 100);
  const stEdps = (playerStHit + petHit) * speed;
  const petShare = stEdps > 0 ? (petHit * speed / stEdps) * 100 : 0;

  const pack2Edps = computePackEdps(s, 2);
  const pack3Edps = computePackEdps(s, 3);
  const pack5Edps = computePackEdps(s, 5);
  const activePackSize = Math.max(1, s.monstersPerFight || 1);
  const activePackEdps = computePackEdps(s, activePackSize);

  let htk: HtkInfo | null = null;
  if (s.monsterHpRef && s.monsterHpRef > 0) {
    const expectedHit = preFocus * (1 + focusPct) + petHit;
    const hitsToKill = Math.max(1, Math.ceil(s.monsterHpRef / Math.max(1, expectedHit)));
    htk = {
      monsterName: s.monsterNameRef || `ML ${s.monsterLevel} Monster`,
      monsterHp: s.monsterHpRef,
      expectedHit,
      hitsToKill,
      hpFractionPerHit: expectedHit / s.monsterHpRef,
    };
  }

  const effectiveDr = clamp(s.damageReductionPct, 0, 95) / 100;
  const dodge = clamp(s.dodgeChancePct, 0, 85) / 100;
  const mirror = clamp(s.skills.mirrorImageDodgePct ?? 0, 0, 50) / 100;
  const meltDr = clamp(s.skills.meltingPointDrPct ?? 0, 0, 20) / 100;
  const ehp = s.maxHealth / ((1 - effectiveDr) * (1 - dodge) * (1 - mirror) * (1 - meltDr));

  const sustainBonus = 1 + clamp(s.bloodthirstPct, 0, 200) / 100;
  const sustainScore = (s.lifeOnHit * speed + s.lifeOnKill * 0.5) * sustainBonus;

  const xpMultiplier = s.killRewardXp
    ? 1 + s.killRewardXp.totalPct / 100
    : 1 + s.expGainPct / 100;
  const goldMultiplier = s.killRewardGold
    ? 1 + s.killRewardGold.totalPct / 100
    : 1 + s.goldGainPct / 100;

  const xpVelocity = activePackEdps * xpMultiplier;
  const goldVelocity = activePackEdps * goldMultiplier;

  const warnings: WasteWarning[] = [];
  if ((s.skills.areaDamagePct ?? 0) >= 100) {
    warnings.push({
      code: 'AREA_CAP_WASTE',
      severity: 'warn',
      message: 'Area Damage is at/above the 100% cap — extra ADmg adds 0%.',
    });
  }
  if (s.critChancePct > 100 && !(s.skills.criticalMassRatio ?? 0)) {
    warnings.push({
      code: 'CRIT_OVERCAP_NO_CM',
      severity: 'warn',
      message: `Crit Chance ${s.critChancePct.toFixed(1)}% is wasted without Critical Mass.`,
    });
  }

  const livePetSharePct = s.poolSplit ? s.poolSplit.pet * 100 : petShare;
  const recStance = evaluateStanceRecommendation(livePetSharePct);
  if (s.combatStance === 'harmony' && recStance === 'attack') {
    warnings.push({
      code: 'HARMONY_BELOW_CROSSOVER',
      severity: 'warn',
      message: `Harmony active while Pet share is ${livePetSharePct.toFixed(1)}% (<30% crossover — pure Attack wins).`,
    });
  }
  if ((s.combatStance === 'aggressive' || s.combatStance === 'attack') && recStance === 'harmony') {
    warnings.push({
      code: 'ATTACK_BELOW_CROSSOVER',
      severity: 'warn',
      message: `Pet share is ${livePetSharePct.toFixed(1)}% (30–70% band — Harmony beats pure Attack).`,
    });
  }

  const powers = (s.activePowers || []).map((p) => p.toLowerCase());
  if (powers.some((p) => p.includes('cold_blood') || p.includes('cold blood'))) {
    const res = evaluateBargainTrap('cold_blood', s);
    if (res.isTrap) {
      warnings.push({
        code: 'COLD_BLOOD_TRAP',
        severity: 'bad',
        message: `Cold Blood is a net DPS trap (${res.netDeltaPct.toFixed(1)}% vs Steady Edge).`,
      });
    }
  }
  if (powers.some((p) => p.includes('heavy_hand') || p.includes('heavy hand'))) {
    const res = evaluateBargainTrap('heavy_hand', s);
    if (res.isTrap) {
      warnings.push({
        code: 'HEAVY_HAND_TRAP',
        severity: 'bad',
        message: `Heavy Hand is a net DPS trap (${res.netDeltaPct.toFixed(1)}% vs Steady Edge).`,
      });
    }
  }

  return {
    singleTargetEdps: stEdps,
    pack2Edps,
    pack3Edps,
    pack5Edps,
    activePackEdps,
    petEdpsSharePct: livePetSharePct,
    htk,
    ehp,
    sustainScore,
    xpMultiplier,
    goldMultiplier,
    xpVelocity,
    goldVelocity,
    warnings,
  };
}
