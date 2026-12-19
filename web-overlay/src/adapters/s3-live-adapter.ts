import type { NormalizedEvent, RawTelemetryEvent, SchemaAdapter } from './adapter.interface';
import type { ForgeTrackOption } from '../../../engine/src/forge-roi';
import type { ObservedAttackSample } from '../../../engine/src/empirical';
import type { CurrentBuildSnapshot } from '../../../engine/src/types';

function num(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/,/g, ''));
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function asObj(v: unknown): Record<string, any> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : null;
}

const MUTATION_RE =
  /\/api\/(equip-item|crafting\/(select-affix|reroll-single-affix|reforge|change-affix)|forge\/upgrade-|equip-pet|pet-growth\/[^/]+\/evolve|pet-growth\/drafts\/[^/]+\/choose|sell-pet|runes\/[^/]+\/(place|unplace)|runes\/grid\/empty|runes\/bulk-upgrade|runes\/words\/lock|constellations\/apply|character\/combat-stance|characters\/skills\/apply|skill-tree\/preset\/[^/]+\/load|talismans\/[^/]+\/(equip-empty|infuse)|materials\/transmute|combat\/tick\/select-monsters|combat\/tick\/lock-monster)/i;

function labelForMutation(src: string, data: Record<string, any>): string {
  const item = asObj(data.item);
  if (src.includes('/equip-item')) return `Equipped ${item?.name || 'item'}`;
  if (src.includes('/crafting/select-affix')) return `Affix: ${item?.name || 'item'}`;
  if (src.includes('/crafting/reroll-single-affix')) return `Rerolled ${data.reroll_result?.affix_name || 'affix'}`;
  if (src.includes('/crafting/reforge')) return `Reforged ${item?.name || 'item'}`;
  if (src.includes('/crafting/change-affix')) return `Changed affix: ${data.change_result?.affix_name || 'affix'}`;
  if (src.includes('/characters/skills/apply')) return 'Updated Class Skills';
  if (src.includes('/skill-tree/preset/')) return 'Loaded Skill Preset';
  if (src.includes('/talismans/') && src.includes('/infuse')) return `Infused ${asObj(data.talisman)?.name || 'Talisman'}`;
  if (src.includes('/talismans/') && src.includes('/equip-empty')) return `Equipped ${asObj(data.talisman)?.name || 'Talisman'}`;
  if (src.includes('/materials/transmute')) return 'Transmuted Materials';
  if (src.includes('/runes/words/lock')) return 'Locked Runeword';
  if (src.includes('/forge/upgrade-')) {
    const track = asObj(data.track)?.track || src.split('/').pop() || 'slot';
    const msg = typeof data.message === 'string' ? data.message : 'upgraded';
    return `Forge ${track}: ${msg}`;
  }
  if (src.includes('/equip-pet')) return typeof data.message === 'string' ? data.message : 'Pet swap';
  if (src.includes('/pet-growth/') && src.includes('/evolve')) return 'Pet Evolved';
  if (src.includes('/pet-growth/drafts/')) return 'Pet Mutation Draft';
  if (src.includes('/sell-pet')) return 'Released Pet';
  if (src.includes('/runes/bulk-upgrade')) return 'Runes Bulk Upgrade';
  if (src.includes('/runes/grid/empty')) return 'Emptied Rune Grid';
  if (src.includes('/runes/') && src.includes('/place')) return `Placed ${asObj(data.rune)?.type?.name || 'Rune'}`;
  if (src.includes('/runes/') && src.includes('/unplace')) return `Removed ${asObj(data.rune)?.type?.name || 'Rune'}`;
  if (src.includes('/constellations/apply')) return 'Applied Star Map';
  if (src.includes('/combat-stance')) return `Stance: ${data.combat_stance || 'changed'}`;
  if (src.includes('/select-monsters')) return 'Changed Monsters';
  if (src.includes('/lock-monster')) return 'Monster Lock Changed';
  return 'Build Updated';
}

export interface SnapshotUpdateCallback {
  onMutation(label: string, prev: CurrentBuildSnapshot, next: CurrentBuildSnapshot): void;
}

export class S3LiveAdapter implements SchemaAdapter {
  readonly id = 's3-live-v1';
  snapshot: CurrentBuildSnapshot | null = null;
  forgeTracks: ForgeTrackOption[] = [];
  attackSamples: ObservedAttackSample[] = [];
  private sessionBase: { t: number; exp: number; gold: number } | null = null;
  private cb?: SnapshotUpdateCallback;

  constructor(cb?: SnapshotUpdateCallback) {
    this.cb = cb;
  }

  private ensureSnapshot(t: number): CurrentBuildSnapshot {
    if (!this.snapshot) {
      this.snapshot = {
        t,
        characterLevel: 1,
        monsterLevel: 1,
        combatStance: 'harmony',
        attackSpeed: 1,
        attackMin: 0,
        attackMax: 0,
        attackBreakdown: null,
        critChancePct: 0,
        critDamagePct: 100,
        doubleDamageChancePct: 0,
        doubleHitChancePct: 0,
        petDamageFinalAvg: 0,
        petDoubleStrikePct: 0,
        maxHealth: 100,
        damageReductionPct: 0,
        dodgeChancePct: 0,
        lifeOnHit: 0,
        lifeOnKill: 0,
        bloodthirstPct: 0,
        goldGainPct: 0,
        expGainPct: 0,
        killRewardGold: null,
        killRewardXp: null,
        poolSplit: null,
        monstersPerFight: 1,
        monsterHpRef: null,
        monsterNameRef: null,
        sessionXpPerHour: null,
        sessionGoldPerHour: null,
        skills: {},
      };
    }
    return this.snapshot;
  }

  private applyEquipAndBonus(s: CurrentBuildSnapshot, data: Record<string, any>): boolean {
    let changed = false;
    const eq = asObj(data.characterEquipStats) || asObj(data.equipStats) || asObj(data.combatStats);
    if (eq) {
      const ad = asObj(eq.attackDamage);
      if (ad) {
        s.attackMin = num(ad.min, s.attackMin);
        s.attackMax = num(ad.max, s.attackMax);
        changed = true;
      }
      const br = asObj(eq.attackDamageBreakdown);
      if (br) {
        s.attackBreakdown = {
          weaponMin: num(asObj(br.weapon)?.min),
          weaponMax: num(asObj(br.weapon)?.max),
          jewelryFlatMin: num(asObj(br.jewelryFlat)?.min),
          jewelryFlatMax: num(asObj(br.jewelryFlat)?.max),
          starFlatMin: num(asObj(br.starFlat)?.min),
          starFlatMax: num(asObj(br.starFlat)?.max),
          baseMin: num(br.baseMin),
          baseMax: num(br.baseMax),
          additivePctSum: num(br.additivePctSum),
          additiveMultiplier: num(br.additiveMultiplier, 1),
          multiplicativeProduct: num(br.multiplicativeProduct, 1),
        };
        changed = true;
      }
      if (eq.criticalStrikeChance !== undefined) s.critChancePct = num(eq.criticalStrikeChance, s.critChancePct);
      if (eq.criticalDamage !== undefined) s.critDamagePct = num(eq.criticalDamage, s.critDamagePct);
      if (eq.doubleDamageChanceExact !== undefined || eq.doubleDamageChance !== undefined) {
        s.doubleDamageChancePct = num(eq.doubleDamageChanceExact ?? eq.doubleDamageChance, s.doubleDamageChancePct);
      }
      if (eq.doubleHitChanceExact !== undefined || eq.doubleHitChance !== undefined) {
        s.doubleHitChancePct = num(eq.doubleHitChanceExact ?? eq.doubleHitChance, s.doubleHitChancePct);
      }
      if (eq.maxHealth !== undefined) s.maxHealth = num(eq.maxHealth, s.maxHealth);
      const drFight = asObj(eq.damageReductionFight);
      if (drFight?.value !== undefined) s.damageReductionPct = num(drFight.value, s.damageReductionPct);
      else if (eq.damageReduction !== undefined) s.damageReductionPct = num(eq.damageReduction, s.damageReductionPct);
      if (typeof eq.combatStance === 'string') s.combatStance = eq.combatStance;
    }

    const bs = asObj(data.bonusStats);
    if (bs) {
      if (bs.petDamageFinalAvg !== undefined) {
        s.petDamageFinalAvg = num(bs.petDamageFinalAvg, s.petDamageFinalAvg);
        changed = true;
      }
      if (typeof bs.combatStance === 'string') s.combatStance = bs.combatStance;
      if (bs.expGainPercent !== undefined) s.expGainPct = num(bs.expGainPercent, s.expGainPct);
      if (bs.goldGainPercent !== undefined) s.goldGainPct = num(bs.goldGainPercent, s.goldGainPct);
      if (bs.lifeOnHit !== undefined) s.lifeOnHit = num(bs.lifeOnHit, s.lifeOnHit);
      if (bs.lifeOnKill !== undefined) s.lifeOnKill = num(bs.lifeOnKill, s.lifeOnKill);
      if (bs.bloodthirstPercent !== undefined) s.bloodthirstPct = num(bs.bloodthirstPercent, s.bloodthirstPct);

      const dex = asObj(asObj(bs.primaryStats)?.dexterity);
      if (dex?.dodge_chance !== undefined) s.dodgeChancePct = num(dex.dodge_chance, s.dodgeChancePct);

      const kr = asObj(bs.killRewardBonuses);
      const krg = asObj(kr?.gold);
      if (krg) {
        s.killRewardGold = {
          addedTotal: num(krg.addedTotal),
          onTopPct: num(krg.onTop),
          totalPct: num(krg.total),
        };
      }
      const krx = asObj(kr?.experience);
      if (krx) {
        s.killRewardXp = {
          addedTotal: num(krx.addedTotal),
          onTopPct: num(krx.onTop),
          totalPct: num(krx.total),
        };
      }
    }
    return changed;
  }

  ingest(event: RawTelemetryEvent): NormalizedEvent[] {
    if (event.payloadType !== 'json') return [];
    const data = asObj(event.data);
    if (!data) return [];
    const out: NormalizedEvent[] = [];
    const src = event.src;

    const isMutation = event.method === 'POST' && (event.status === 200 || event.status === undefined) && MUTATION_RE.test(src);
    const prevClone: CurrentBuildSnapshot | null =
      isMutation && this.snapshot ? JSON.parse(JSON.stringify(this.snapshot)) : null;

    const s = this.ensureSnapshot(event.t);
    s.t = event.t;

    // 1. Combat tick stream
    if (src.includes('/api/combat/tick') && !src.includes('update-stats') && !src.includes('select')) {
      if (data.max_health !== undefined) s.maxHealth = num(data.max_health, s.maxHealth);
      if (data.monster_level !== undefined) s.monsterLevel = num(data.monster_level, s.monsterLevel);

      const cm = asObj(data.current_monster);
      if (cm) {
        const mh = num(cm.max_health);
        if (mh > 0) s.monsterHpRef = mh;
        const mName = asObj(cm.monster)?.name;
        if (typeof mName === 'string') s.monsterNameRef = mName;
      }

      const ss = asObj(data.session_stats);
      if (ss) {
        const xph = num(ss.xp_per_hour ?? ss.experience_per_hour ?? ss.xpPerHour, NaN);
        if (Number.isFinite(xph) && xph > 0) s.sessionXpPerHour = xph;
        const gph = num(ss.gold_per_hour ?? ss.goldPerHour, NaN);
        if (Number.isFinite(gph) && gph > 0) s.sessionGoldPerHour = gph;
        const totExp = num(ss.total_exp_earned, NaN);
        const totGold = num(ss.total_gold_earned, NaN);
        if (Number.isFinite(totExp) && Number.isFinite(totGold)) {
          if (!this.sessionBase) {
            this.sessionBase = { t: event.t, exp: totExp, gold: totGold };
          } else {
            const elapsedHours = (event.t - this.sessionBase.t) / 3_600_000;
            if (elapsedHours >= 10 / 3600) {
              const dExp = totExp - this.sessionBase.exp;
              const dGold = totGold - this.sessionBase.gold;
              if (dExp >= 0) s.sessionXpPerHour = dExp / elapsedHours;
              if (dGold >= 0) s.sessionGoldPerHour = dGold / elapsedHours;
            }
          }
        }
      }

      const packSize = num(asObj(data.pack)?.size, 1);
      if (Array.isArray(data.attacks)) {
        for (const a of data.attacks) {
          const ao = asObj(a);
          if (!ao) continue;
          const sample: ObservedAttackSample = {
            characterDamage: num(ao.character_damage),
            petDamage: num(ao.pet_damage),
            isCrit: !!ao.is_crit,
            isDoubleDamage: !!ao.is_double_damage,
            isDoubleHit: !!ao.is_double_hit,
            packSize,
          };
          this.attackSamples.push(sample);
          if (this.attackSamples.length > 200) this.attackSamples.shift();
          out.push({ type: 'COMBAT_HIT', t: event.t, payload: ao });
        }
      }
      return out;
    }

    // 2. update-stats
    if (src.includes('/api/combat/tick/update-stats')) {
      const snap = asObj(data.snapshot);
      if (snap) {
        if (snap.attack_speed !== undefined) s.attackSpeed = num(snap.attack_speed, s.attackSpeed);
        if (snap.min_damage !== undefined) s.attackMin = num(snap.min_damage, s.attackMin);
        if (snap.max_damage !== undefined) s.attackMax = num(snap.max_damage, s.attackMax);
        if (snap.crit_chance !== undefined) s.critChancePct = num(snap.crit_chance, s.critChancePct);
        out.push({ type: 'STATS_SNAPSHOT', t: event.t, payload: snap });
      }
      return out;
    }

    // 3. Experience
    if (src.includes('/api/character/experience')) {
      if (data.level !== undefined) s.characterLevel = num(data.level, s.characterLevel);
      return out;
    }

    // 4. Dashboard
    if (src.includes('/api/dashboard')) {
      if (typeof data.activeCombatStance === 'string') s.combatStance = data.activeCombatStance;
      this.applyEquipAndBonus(s, data);
      return out;
    }

    // 5. Star Map (Constellations)
    if (src.includes('/api/constellations')) {
      if (data.level !== undefined) s.characterLevel = num(data.level, s.characterLevel);
      const ps = asObj(data.pool_split);
      if (ps) {
        s.poolSplit = {
          attack: num(ps.attack),
          pet: num(ps.pet),
          retaliation: num(ps.retaliation),
        };
      }
      const lines = asObj(asObj(data.summary)?.lines);
      if (lines?.monsters_per_fight !== undefined) {
        s.monstersPerFight = num(lines.monsters_per_fight, s.monstersPerFight);
      }
      const bucket = asObj(asObj(data.summary)?.bucket);
      if (bucket?.area_damage_pct !== undefined) {
        s.skills.areaDamagePct = num(bucket.area_damage_pct, s.skills.areaDamagePct);
      }
      this.applyEquipAndBonus(s, data);
      out.push({ type: 'STAR_MAP_STATE', t: event.t, payload: { poolSplit: s.poolSplit } });
    }

    // 6. Combat stance
    if (src.includes('/api/character/combat-stance') && typeof data.combat_stance === 'string') {
      s.combatStance = data.combat_stance;
    }

    // 7. Biome monsters reference HP
    if (src.includes('/api/biomes/') && src.includes('/monsters')) {
      if (data.monster_level !== undefined) s.monsterLevel = num(data.monster_level, s.monsterLevel);
      if (Array.isArray(data.monsters) && data.monsters.length) {
        const first = asObj(data.monsters[0]);
        const stats = asObj(first?.stats_at_monster_level);
        if (stats?.hp) {
          s.monsterHpRef = num(stats.hp, s.monsterHpRef ?? 0);
          if (typeof first?.name === 'string') s.monsterNameRef = first.name;
        }
      }
    }

    // 8. Forge options (ROI table)
    if (src.includes('/api/forge/options') && Array.isArray(data.tracks)) {
      this.forgeTracks = data.tracks
        .map((tr: any) => {
          const to = asObj(tr);
          const ul = asObj(to?.upgrade_level);
          if (!to || !ul) return null;
          return {
            track: String(to.track || ''),
            tier: num(to.tier),
            level: num(to.level),
            maxLevel: num(to.max_level),
            upgradeLevelGold: num(ul.gold_cost),
            upgradeLevelAvailable: !!ul.available,
            failureChance: num(ul.failure_chance),
            pityCounter: num(ul.pity_counter),
            failRefundPct: num(ul.fail_refund_pct, 0.3),
          } as ForgeTrackOption;
        })
        .filter((x): x is ForgeTrackOption => x !== null);
    }

    // 9. Gear / Pets / Crafting / Runes / Evolution stats
    const hadStats = this.applyEquipAndBonus(s, data);
    if (hadStats && (src.includes('/equip-item') || src.includes('/crafting/'))) {
      out.push({ type: 'GEAR_INSPECT', t: event.t, payload: { label: labelForMutation(src, data) } });
    }
    if (hadStats && (src.includes('/equip-pet') || src.includes('/pet-growth'))) {
      out.push({ type: 'PET_STATE', t: event.t, payload: { label: labelForMutation(src, data) } });
    }

    // 10. Tower attack_log benchmark
    if (src.includes('/api/tower/attempt') && Array.isArray(data.attack_log)) {
      for (const a of data.attack_log) {
        const ao = asObj(a);
        if (!ao) continue;
        this.attackSamples.push({
          characterDamage: num(ao.character_damage),
          petDamage: num(ao.pet_damage),
          isCrit: !!ao.is_crit,
          isDoubleDamage: !!ao.is_double_damage,
          isDoubleHit: !!ao.is_double_hit,
          packSize: 1,
        });
        if (this.attackSamples.length > 200) this.attackSamples.shift();
      }
    }

    // Fire mutation diff callback
    if (isMutation && prevClone && this.cb) {
      const label = labelForMutation(src, data);
      const nextClone: CurrentBuildSnapshot = JSON.parse(JSON.stringify(s));
      this.cb.onMutation(label, prevClone, nextClone);
    }

    return out;
  }

  reset(): void {
    this.snapshot = null;
    this.forgeTracks = [];
    this.attackSamples = [];
    this.sessionBase = null;
  }
}
