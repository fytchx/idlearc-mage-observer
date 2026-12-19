import type { RawTelemetryEvent } from './adapters/adapter.interface';
import { normalizeEndpoint, sanitize } from './sanitize';

export interface TransitionRecord {
  t: number;
  kind: string;
  endpoint: string;
  data: Record<string, unknown>;
}

export interface RuneCostPoint {
  level: number;
  upgrade_cost: number;
  drain_refund: number;
  next_required_level?: number;
  next_core_cost?: number;
  next_gold_cost?: number;
}

export interface ForgeCostPoint {
  track: string;
  tier: number;
  tier_name?: string;
  level: number;
  max_level?: number;
  gold_cost: number;
  failure_chance?: number;
  pity_step?: number;
  fail_refund_pct?: number;
  material?: unknown;
  monster_materials?: unknown;
}

export interface TalismanCostPoint {
  slug: string;
  name?: string;
  level: number;
  upgrade_cost: number;
  success_chance?: number;
  current_stats?: unknown;
  next_stats?: unknown;
}

export interface AffixRangePoint {
  affix_id: number;
  name: string;
  type?: string;
  readable_bonus_name?: string;
  bonus_type?: string;
  range_min?: number;
  range_max?: number;
}

export interface CommunityExportBundle {
  schema: 'community-data-v1';
  exportedAt: string;
  stats: {
    catalogCount: number;
    transitionCount: number;
    runeLevelsSeen: number;
    forgePointsSeen: number;
    talismanPointsSeen: number;
    affixRangesSeen: number;
    biomeMonsterSnapshots: number;
    assetPathsSeen: number;
  };
  scaling: {
    runeCosts: RuneCostPoint[];
    forgeCosts: ForgeCostPoint[];
    talismanCosts: TalismanCostPoint[];
    affixRanges: AffixRangePoint[];
  };
  catalogs: {
    forgeOptions: unknown | null;
    biomes: unknown | null;
    biomeMonsters: Record<string, unknown>;
    petsCatalog: unknown[];
    materialsCatalog: unknown | null;
    runesSnapshot: unknown | null;
    gemsSnapshot: unknown | null;
    trinketsSnapshot: unknown | null;
    talismansSnapshot: unknown | null;
    craftingOptions: Record<string, unknown>;
    constellationsApply: unknown | null;
    constellationsPreview: unknown | null;
    guildSnapshot: unknown | null;
  };
  transitions: TransitionRecord[];
  schemaKeys: Record<string, string[]>;
  assetPaths: string[];
}

const MAX_TRANSITIONS = 500;
const MAX_CRAFTING_KEYS = 80;
const MAX_BIOME_SNAPSHOTS = 60;
const MAX_ASSET_PATHS = 600;

const ASSET_EXT_RE = /\.(webp|png|jpg|jpeg|svg|woff2?)(\?.*)?$/i;

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function asNum(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function cloneSanitized<T>(val: T): T {
  return sanitize(val) as T;
}

/**
 * Passively harvests untruncated community-tool datasets (upgrade costs, scaling curves,
 * static catalogs, affix roll ranges, schema drift keys, and asset paths) from existing
 * game REST responses. Deliberately skips high-frequency /api/combat/tick spam.
 */
export class CommunityHarvester {
  private transitions: TransitionRecord[] = [];
  private runeCosts = new Map<number, RuneCostPoint>();
  private forgeCosts = new Map<string, ForgeCostPoint>();
  private talismanCosts = new Map<string, TalismanCostPoint>();
  private affixRanges = new Map<number, AffixRangePoint>();
  private petsById = new Map<string, unknown>();
  private biomeMonsters = new Map<string, unknown>();
  private craftingOptions = new Map<string, unknown>();
  private schemaKeys = new Map<string, Set<string>>();
  private assetPaths = new Set<string>();

  private forgeOptions: unknown | null = null;
  private biomes: unknown | null = null;
  private materialsCatalog: unknown | null = null;
  private runesSnapshot: unknown | null = null;
  private gemsSnapshot: unknown | null = null;
  private trinketsSnapshot: unknown | null = null;
  private talismansSnapshot: unknown | null = null;
  private constellationsApply: unknown | null = null;
  private constellationsPreview: unknown | null = null;
  private guildSnapshot: unknown | null = null;

  ingest(event: RawTelemetryEvent): void {
    if (event.kind !== 'fetch' && event.kind !== 'xhr') return;
    if (event.status !== undefined && event.status >= 400) return;
    if (!isObj(event.data)) return;

    const endpoint = normalizeEndpoint(event.src);

    // Skip high-frequency combat tick spam and trivial ack endpoints
    if (
      endpoint.endsWith('/api/combat/tick') ||
      endpoint.endsWith('/api/combat/tick/update-stats') ||
      endpoint.endsWith('/mark-seen')
    ) {
      return;
    }

    const data = event.data;
    this.recordSchemaKeys(endpoint, data);
    this.collectAssetPaths(data);

    // Static & reference catalogs (full untruncated sanitized payloads)
    if (endpoint.endsWith('/api/forge/options')) {
      this.forgeOptions = cloneSanitized(data);
      this.extractForgeCosts(data);
      return;
    }

    if (endpoint.endsWith('/api/biomes')) {
      this.biomes = cloneSanitized(data);
      return;
    }

    const biomeMonstersMatch = endpoint.match(/\/api\/biomes\/([^/]+)\/monsters$/);
    if (biomeMonstersMatch) {
      const slug = biomeMonstersMatch[1];
      const ml = asNum(data.monster_level) ?? 0;
      const key = `${slug}@ML${ml}`;
      if (this.biomeMonsters.size < MAX_BIOME_SNAPSHOTS || this.biomeMonsters.has(key)) {
        this.biomeMonsters.set(key, cloneSanitized(data));
      }
      return;
    }

    if (endpoint.endsWith('/api/pets')) {
      if (Array.isArray(data.allPets)) {
        for (const p of data.allPets) {
          if (isObj(p)) {
            const id = String(p.id ?? p.slug ?? '');
            if (id) this.petsById.set(id, cloneSanitized(p));
          }
        }
      }
      return;
    }

    if (endpoint.endsWith('/api/materials')) {
      this.materialsCatalog = cloneSanitized(data);
      return;
    }

    if (endpoint.endsWith('/api/runes')) {
      this.runesSnapshot = cloneSanitized(data);
      this.extractRuneCostsFromList(data.equipped_runes);
      this.extractRuneCostsFromList(data.inventory_runes);
      return;
    }

    if (endpoint.endsWith('/api/gems')) {
      this.gemsSnapshot = cloneSanitized(data);
      return;
    }

    if (endpoint.endsWith('/api/trinkets')) {
      this.trinketsSnapshot = cloneSanitized(data);
      return;
    }

    if (endpoint.endsWith('/api/inventory')) {
      this.talismansSnapshot = cloneSanitized(data);
      this.extractTalismanCosts(data);
      return;
    }

    if (endpoint.includes('/api/crafting/options/')) {
      const tier = asNum(data.tier) ?? 0;
      const level = asNum(data.tier_level) ?? 0;
      const slot = String(data.equipped_sub_slot ?? data.item_id ?? 'unknown');
      const key = `T${tier}+${level}:${slot}`;
      if (this.craftingOptions.size < MAX_CRAFTING_KEYS || this.craftingOptions.has(key)) {
        this.craftingOptions.set(key, cloneSanitized(data));
      }
      this.extractAffixRanges(data.affixes);
      return;
    }

    if (endpoint.endsWith('/api/constellations/apply')) {
      this.constellationsApply = cloneSanitized(data);
      return;
    }

    if (endpoint.endsWith('/api/constellations/preview')) {
      this.constellationsPreview = cloneSanitized(data);
      return;
    }

    if (endpoint.endsWith('/api/guild')) {
      this.guildSnapshot = cloneSanitized(data);
      return;
    }

    // Upgrade transitions & exact costs
    if (endpoint.includes('/api/forge/upgrade-max/')) {
      const track = isObj(data.track) ? data.track : null;
      this.pushTransition(event.t, 'forge_upgrade', endpoint, {
        track: track?.track ?? endpoint.split('/').pop(),
        tier: track?.tier,
        tier_name: track?.tier_name,
        level: track?.level,
        max_level: track?.max_level,
        gold_spent: data.gold_spent,
        materials_spent: data.materials_spent,
        upgrades_attempted: data.upgrades_attempted,
        upgrades_succeeded: data.upgrades_succeeded,
        failed: data.failed,
        pity_counter: data.pity_counter,
        free_pick: data.free_pick,
      });
      return;
    }

    if (endpoint.endsWith('/api/runes/bulk-upgrade')) {
      this.extractRuneCostsFromList(data.runes);
      this.pushTransition(event.t, 'rune_upgrade', endpoint, {
        upgraded_count: data.upgraded_count,
        levels_gained: data.levels_gained,
        dust_spent: data.dust_spent,
        rune_dust_committed: data.rune_dust_committed,
      });
      return;
    }

    if (endpoint.endsWith('/api/runes/bulk-drain')) {
      this.pushTransition(event.t, 'rune_drain', endpoint, {
        drained_count: data.drained_count,
        dust_refunded: data.dust_refunded,
        cores_refunded: data.cores_refunded,
      });
      return;
    }

    if (endpoint.endsWith('/api/gems/sockets/unlock')) {
      this.pushTransition(event.t, 'gem_socket_unlock', endpoint, {
        track: data.track,
        index: data.index,
        gold_spent: data.gold_spent,
      });
      return;
    }

    if (endpoint.endsWith('/api/gems/sockets/upgrade')) {
      this.pushTransition(event.t, 'gem_socket_upgrade', endpoint, {
        track: data.track,
        index: data.index,
        levels_bought: data.levels_bought,
        gold_spent: data.gold_spent,
      });
      return;
    }

    if (endpoint.endsWith('/api/materials/exchange-monster-materials')) {
      const consumed = isObj(data.consumed) ? data.consumed : null;
      const received = isObj(data.received) ? data.received : null;
      const cQty = asNum(consumed?.quantity);
      const rQty = asNum(received?.quantity);
      this.pushTransition(event.t, 'material_exchange', endpoint, {
        consumed,
        received,
        ratio: cQty && rQty ? Number((cQty / rQty).toFixed(4)) : null,
      });
      return;
    }

    if (endpoint.includes('/api/crafting/fill-empty-slot/')) {
      const pending = isObj(data.pending_affix_choice) ? data.pending_affix_choice : null;
      this.pushTransition(event.t, 'crafting_fill', endpoint, {
        track: isObj(data.track) ? data.track.track : undefined,
        free_pick_used: data.free_pick_used,
        options: pending?.options,
      });
      return;
    }

    if (endpoint.includes('/api/crafting/reroll-options/')) {
      const pending = isObj(data.pending_affix_choice) ? data.pending_affix_choice : null;
      this.pushTransition(event.t, 'crafting_reroll', endpoint, {
        options: pending?.options,
      });
      return;
    }

    if (endpoint.includes('/api/pet-growth/drafts/') && endpoint.endsWith('/choose')) {
      const growth = isObj(data.growth) ? data.growth : null;
      const pg = isObj(data.pet_growth) ? data.pet_growth : null;
      this.pushTransition(event.t, 'pet_growth_choose', endpoint, {
        character_pet_id: data.character_pet_id,
        rank: growth?.rank,
        rarity: growth?.rarity,
        step: growth?.step,
        step_cost: growth?.step_cost,
        essence_fed: growth?.essence_fed,
        release_essence: growth?.release_essence,
        mutations: growth?.mutations,
        team_totals: pg?.team_totals,
      });
      return;
    }

    if (endpoint.includes('/api/trinkets/') && (endpoint.endsWith('/equip') || endpoint.endsWith('/unequip'))) {
      const eq = isObj(data.characterEquipStats) ? data.characterEquipStats : null;
      const brk = isObj(eq?.attackDamageBreakdown) ? eq?.attackDamageBreakdown : null;
      const bs = isObj(data.bonusStats) ? data.bonusStats : null;
      this.pushTransition(
        event.t,
        endpoint.endsWith('/equip') ? 'trinket_equip' : 'trinket_unequip',
        endpoint,
        {
          bonus_pct: data.bonus_pct,
          lines: data.lines,
          attackDamage: eq?.attackDamage,
          multiplicativeProduct: brk?.multiplicativeProduct,
          petDamageFinalAvg: bs?.petDamageFinalAvg,
          petDamageTrueMultiplier: bs?.petDamageTrueMultiplier,
          maxHealth: eq?.maxHealth,
          killRewardBonuses: bs?.killRewardBonuses,
        }
      );
    }
  }

  private pushTransition(t: number, kind: string, endpoint: string, data: Record<string, unknown>): void {
    this.transitions.push({
      t,
      kind,
      endpoint,
      data: cloneSanitized(data),
    });
    if (this.transitions.length > MAX_TRANSITIONS) {
      this.transitions.shift();
    }
  }

  private extractRuneCostsFromList(list: unknown): void {
    if (!Array.isArray(list)) return;
    for (const r of list) {
      if (!isObj(r)) continue;
      const level = asNum(r.level);
      const upgradeCost = asNum(r.upgrade_cost);
      const drainRefund = asNum(r.drain_refund);
      if (level === undefined || upgradeCost === undefined) continue;
      const awaken = isObj(r.awaken) ? r.awaken : null;
      this.runeCosts.set(level, {
        level,
        upgrade_cost: upgradeCost,
        drain_refund: drainRefund ?? 0,
        next_required_level: asNum(awaken?.next_required_level),
        next_core_cost: asNum(awaken?.next_core_cost),
        next_gold_cost: asNum(awaken?.next_gold_cost),
      });
    }
  }

  private extractForgeCosts(data: Record<string, unknown>): void {
    if (!Array.isArray(data.tracks)) return;
    for (const tr of data.tracks) {
      if (!isObj(tr)) continue;
      const track = String(tr.track ?? '');
      const tier = asNum(tr.tier);
      const level = asNum(tr.level);
      const up = isObj(tr.upgrade_level) ? tr.upgrade_level : null;
      const goldCost = asNum(up?.gold_cost);
      if (!track || tier === undefined || level === undefined || goldCost === undefined) continue;
      const key = `${track}:T${tier}+${level}`;
      this.forgeCosts.set(key, {
        track,
        tier,
        tier_name: typeof tr.tier_name === 'string' ? tr.tier_name : undefined,
        level,
        max_level: asNum(tr.max_level),
        gold_cost: goldCost,
        failure_chance: asNum(up?.failure_chance),
        pity_step: asNum(up?.pity_step),
        fail_refund_pct: asNum(up?.fail_refund_pct),
        material: up?.material ? cloneSanitized(up.material) : undefined,
        monster_materials: up?.monster_materials ? cloneSanitized(up.monster_materials) : undefined,
      });
    }
  }

  private extractTalismanCosts(data: Record<string, unknown>): void {
    if (!Array.isArray(data.talismans)) return;
    for (const tal of data.talismans) {
      if (!isObj(tal)) continue;
      const slug = String(tal.slug ?? tal.talisman_id ?? '');
      const prev = isObj(tal.upgrade_preview) ? tal.upgrade_preview : null;
      const level = asNum(prev?.current_level ?? tal.level);
      const cost = asNum(prev?.upgrade_cost);
      if (!slug || level === undefined || cost === undefined) continue;
      this.talismanCosts.set(`${slug}:${level}`, {
        slug,
        name: typeof tal.name === 'string' ? tal.name : undefined,
        level,
        upgrade_cost: cost,
        success_chance: asNum(prev?.success_chance),
        current_stats: prev?.current_stats ? cloneSanitized(prev.current_stats) : undefined,
        next_stats: prev?.next_stats ? cloneSanitized(prev.next_stats) : undefined,
      });
    }
  }

  private extractAffixRanges(affixes: unknown): void {
    if (!Array.isArray(affixes)) return;
    for (const a of affixes) {
      if (!isObj(a)) continue;
      const id = asNum(a.affix_id);
      const name = typeof a.name === 'string' ? a.name : '';
      if (id === undefined || !name) continue;
      this.affixRanges.set(id, {
        affix_id: id,
        name,
        type: typeof a.type === 'string' ? a.type : undefined,
        readable_bonus_name: typeof a.readable_bonus_name === 'string' ? a.readable_bonus_name : undefined,
        bonus_type: typeof a.bonus_type === 'string' ? a.bonus_type : undefined,
        range_min: asNum(a.range_min),
        range_max: asNum(a.range_max),
      });
    }
  }

  private recordSchemaKeys(endpoint: string, data: Record<string, unknown>): void {
    let set = this.schemaKeys.get(endpoint);
    if (!set) {
      if (this.schemaKeys.size >= 120) return;
      set = new Set<string>();
      this.schemaKeys.set(endpoint, set);
    }
    for (const k of Object.keys(data)) {
      if (set.size < 120) set.add(k);
    }
  }

  private collectAssetPaths(val: unknown, depth = 0): void {
    if (this.assetPaths.size >= MAX_ASSET_PATHS || depth > 5 || val === null || val === undefined) return;
    if (typeof val === 'string') {
      if (val.length < 180 && ASSET_EXT_RE.test(val) && !val.startsWith('http')) {
        this.assetPaths.add(val);
      }
      return;
    }
    if (Array.isArray(val)) {
      const cap = Math.min(val.length, 40);
      for (let i = 0; i < cap; i++) this.collectAssetPaths(val[i], depth + 1);
      return;
    }
    if (typeof val === 'object') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (k === 'image' || k === 'icon' || k === 'background' || typeof v === 'object') {
          this.collectAssetPaths(v, depth + 1);
        }
      }
    }
  }

  getSummaryLine(): string {
    return (
      `Harvest: ${this.transitions.length} transitions · ` +
      `${this.runeCosts.size} rune lvls · ${this.forgeCosts.size} forge pts · ` +
      `${this.talismanCosts.size} talisman pts · ${this.affixRanges.size} affix ranges · ` +
      `${this.biomeMonsters.size} biome snaps · ${this.assetPaths.size} assets`
    );
  }

  exportMarkdownSummary(): string {
    const schemaObj = [...this.schemaKeys.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 20)
      .map(([ep, keys]) => `- \`${ep}\` (${keys.size} keys)`);

    const lines = [
      '',
      '## Community Harvester Summary (Full Untruncated Saved to Download/AetherLens/)',
      `- **Transitions logged:** ${this.transitions.length}`,
      `- **Scaling points:** ${this.runeCosts.size} rune levels · ${this.forgeCosts.size} forge track levels · ${this.talismanCosts.size} talisman levels · ${this.affixRanges.size} affix roll ranges`,
      `- **Catalogs:** ${this.petsById.size} pets · ${this.biomeMonsters.size} biome/ML snapshots · ${this.craftingOptions.size} crafting snapshots · ${this.assetPaths.size} unique asset paths`,
    ];

    if (this.runeCosts.size > 0) {
      const sorted = [...this.runeCosts.values()].sort((a, b) => a.level - b.level);
      lines.push(
        `- **Rune dust curve sample:** ${sorted
          .slice(0, 12)
          .map((r) => `L${r.level}=${r.upgrade_cost}`)
          .join(', ')}`
      );
    }
    if (this.forgeCosts.size > 0) {
      const sorted = [...this.forgeCosts.values()].slice(0, 10);
      lines.push(
        `- **Forge cost sample:** ${sorted
          .map((f) => `${f.track} T${f.tier}+${f.level}=${f.gold_cost}g`)
          .join(', ')}`
      );
    }
    if (schemaObj.length > 0) {
      lines.push('', '### Schema Key Counts', ...schemaObj);
    }
    return lines.join('\n') + '\n';
  }

  exportBundle(): CommunityExportBundle {
    const catalogs = {
      forgeOptions: this.forgeOptions,
      biomes: this.biomes,
      biomeMonsters: Object.fromEntries(this.biomeMonsters.entries()),
      petsCatalog: [...this.petsById.values()],
      materialsCatalog: this.materialsCatalog,
      runesSnapshot: this.runesSnapshot,
      gemsSnapshot: this.gemsSnapshot,
      trinketsSnapshot: this.trinketsSnapshot,
      talismansSnapshot: this.talismansSnapshot,
      craftingOptions: Object.fromEntries(this.craftingOptions.entries()),
      constellationsApply: this.constellationsApply,
      constellationsPreview: this.constellationsPreview,
      guildSnapshot: this.guildSnapshot,
    };
    const catalogCount =
      (this.forgeOptions ? 1 : 0) +
      (this.biomes ? 1 : 0) +
      (this.petsById.size > 0 ? 1 : 0) +
      (this.materialsCatalog ? 1 : 0) +
      (this.runesSnapshot ? 1 : 0) +
      (this.gemsSnapshot ? 1 : 0) +
      (this.trinketsSnapshot ? 1 : 0) +
      (this.talismansSnapshot ? 1 : 0) +
      (this.constellationsApply ? 1 : 0) +
      (this.constellationsPreview ? 1 : 0) +
      (this.guildSnapshot ? 1 : 0);

    const schemaKeys: Record<string, string[]> = {};
    for (const [ep, set] of this.schemaKeys.entries()) {
      schemaKeys[ep] = [...set].sort();
    }

    return {
      schema: 'community-data-v1',
      exportedAt: new Date().toISOString(),
      stats: {
        catalogCount,
        transitionCount: this.transitions.length,
        runeLevelsSeen: this.runeCosts.size,
        forgePointsSeen: this.forgeCosts.size,
        talismanPointsSeen: this.talismanCosts.size,
        affixRangesSeen: this.affixRanges.size,
        biomeMonsterSnapshots: this.biomeMonsters.size,
        assetPathsSeen: this.assetPaths.size,
      },
      scaling: {
        runeCosts: [...this.runeCosts.values()].sort((a, b) => a.level - b.level),
        forgeCosts: [...this.forgeCosts.values()].sort((a, b) => a.tier - b.tier || a.level - b.level),
        talismanCosts: [...this.talismanCosts.values()].sort((a, b) => a.slug.localeCompare(b.slug) || a.level - b.level),
        affixRanges: [...this.affixRanges.values()].sort((a, b) => a.affix_id - b.affix_id),
      },
      catalogs,
      transitions: this.transitions,
      schemaKeys,
      assetPaths: [...this.assetPaths].sort(),
    };
  }

  reset(): void {
    this.transitions = [];
    this.runeCosts.clear();
    this.forgeCosts.clear();
    this.talismanCosts.clear();
    this.affixRanges.clear();
    this.petsById.clear();
    this.biomeMonsters.clear();
    this.craftingOptions.clear();
    this.schemaKeys.clear();
    this.assetPaths.clear();
    this.forgeOptions = null;
    this.biomes = null;
    this.materialsCatalog = null;
    this.runesSnapshot = null;
    this.gemsSnapshot = null;
    this.trinketsSnapshot = null;
    this.talismansSnapshot = null;
    this.constellationsApply = null;
    this.constellationsPreview = null;
    this.guildSnapshot = null;
  }
}
