export interface DamageBreakdown {
  weaponMin: number;
  weaponMax: number;
  jewelryFlatMin: number;
  jewelryFlatMax: number;
  starFlatMin: number;
  starFlatMax: number;
  baseMin: number;
  baseMax: number;
  additivePctSum: number;
  additiveMultiplier: number;
  multiplicativeProduct: number;
}

export interface PoolSplit {
  attack: number;
  pet: number;
  retaliation: number;
}

export interface KillRewardLayer {
  addedTotal: number;
  onTopPct: number;
  totalPct: number;
}

export interface MageSkillParams {
  magicBlastPct?: number; // bonus dmg % on blast hits (0-40+)
  magicBlastChance?: number; // 0-100 (base 50 with Magic Blast)
  chaosBoltPct?: number; // bonus dmg % on 1-in-10 hits
  arcaneChargePct?: number; // bonus dmg % on every 3rd hit (60/90/120)
  wildfirePctPerOther?: number; // % per other monster in fight
  chaosRiftPct?: number; // 13/19/25 to 1 other monster
  chainReactionPct?: number; // 5/7/10 of dead mob's max HP
  criticalMassRatio?: number; // 0.5/0.75/1.0% CD per 1% CC over 100
  focusDamagePct?: number; // 0-100
  areaDamagePct?: number; // 0-100
  bossDamageBonusPct?: number; // 0-100
  meltingPointDrPct?: number; // 0-10
  mirrorImageDodgePct?: number; // 15/25/35
}

export interface CurrentBuildSnapshot {
  t: number;
  label?: string;
  characterLevel: number;
  monsterLevel: number;
  combatStance: string;
  attackSpeed: number;
  attackMin: number;
  attackMax: number;
  attackBreakdown: DamageBreakdown | null;
  critChancePct: number;
  critDamagePct: number;
  doubleDamageChancePct: number;
  doubleHitChancePct: number;
  petDamageFinalAvg: number;
  petDoubleStrikePct: number;
  maxHealth: number;
  damageReductionPct: number;
  dodgeChancePct: number;
  lifeOnHit: number;
  lifeOnKill: number;
  bloodthirstPct: number;
  goldGainPct: number;
  expGainPct: number;
  killRewardGold: KillRewardLayer | null;
  killRewardXp: KillRewardLayer | null;
  poolSplit: PoolSplit | null;
  monstersPerFight: number;
  monsterHpRef: number | null;
  monsterNameRef: string | null;
  sessionXpPerHour: number | null;
  sessionGoldPerHour: number | null;
  skills: MageSkillParams;
  activePowers?: string[];
}

export interface WasteWarning {
  code:
    | 'AREA_CAP_WASTE'
    | 'CRIT_OVERCAP_NO_CM'
    | 'HARMONY_BELOW_CROSSOVER'
    | 'ATTACK_BELOW_CROSSOVER'
    | 'COLD_BLOOD_TRAP'
    | 'HEAVY_HAND_TRAP';
  severity: 'warn' | 'bad';
  message: string;
}

export interface HtkInfo {
  monsterName: string;
  monsterHp: number;
  expectedHit: number;
  hitsToKill: number;
  hpFractionPerHit: number;
}

export interface SixAxisScore {
  singleTargetEdps: number;
  pack2Edps: number;
  pack3Edps: number;
  pack5Edps: number;
  activePackEdps: number;
  petEdpsSharePct: number;
  htk: HtkInfo | null;
  ehp: number;
  sustainScore: number;
  xpMultiplier: number;
  goldMultiplier: number;
  xpVelocity: number;
  goldVelocity: number;
  warnings: WasteWarning[];
}

export interface AxisDeltas {
  singleTargetPct: number;
  pack2Pct: number;
  pack3Pct: number;
  pack5Pct: number;
  activePackPct: number;
  ehpPct: number;
  sustainPct: number;
  xpVelocityPct: number;
  goldVelocityPct: number;
  htkChanged: boolean;
  htkFrom: number | null;
  htkTo: number | null;
  isOneShotJump: boolean;
  isDeadZoneGain: boolean;
}

export interface SnapshotDiff {
  id: string;
  t: number;
  label: string;
  prevScore: SixAxisScore;
  nextScore: SixAxisScore;
  deltas: AxisDeltas;
  toastLine: string;
  newWarnings: WasteWarning[];
}

export type RoleKey =
  | 'singleTarget'
  | 'pack3'
  | 'pack5'
  | 'survivability'
  | 'xpFarm'
  | 'goldFarm';

export interface HighWaterEntry {
  role: RoleKey;
  value: number;
  label: string;
  t: number;
  monsterLevel: number;
}

export type HighWaterMarks = Record<RoleKey, HighWaterEntry | null>;
