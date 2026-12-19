import { describe, expect, it } from 'vitest';
import { CommunityHarvester } from '../src/community-harvester';
import type { RawTelemetryEvent } from '../src/adapters/adapter.interface';

function ev(src: string, data: unknown, method = 'GET', status = 200): RawTelemetryEvent {
  return {
    t: 1700000000000,
    kind: 'fetch',
    method,
    src,
    status,
    bytes: 512,
    payloadType: 'json',
    data,
  };
}

describe('CommunityHarvester', () => {
  it('skips high-frequency combat ticks and mark-seen acks', () => {
    const h = new CommunityHarvester();
    h.ingest(ev('https://idlearc.com/api/combat/tick', { attacks: [{ character_damage: 100 }] }));
    h.ingest(ev('https://idlearc.com/api/combat/tick/update-stats', { success: true }, 'POST'));
    h.ingest(ev('https://idlearc.com/api/runes/mark-seen', { success: true }, 'POST'));

    const bundle = h.exportBundle();
    expect(bundle.stats.transitionCount).toBe(0);
    expect(bundle.stats.catalogCount).toBe(0);
    expect(Object.keys(bundle.schemaKeys)).toHaveLength(0);
  });

  it('extracts untruncated catalogs, scaling curves, asset paths, and schema keys', () => {
    const h = new CommunityHarvester();

    h.ingest(
      ev('https://idlearc.com/api/forge/options', {
        tracks: [
          {
            track: 'weapon_1',
            tier: 3,
            tier_name: 'Rare',
            level: 0,
            max_level: 14,
            upgrade_level: {
              gold_cost: 68,
              failure_chance: 0.05,
              pity_step: 0.95,
              fail_refund_pct: 0.3,
              material: { slug: 'mithril-fragment', quantity: 1 },
            },
          },
          {
            track: 'torch',
            tier: 2,
            tier_name: 'Uncommon',
            level: 1,
            max_level: 9,
            upgrade_level: { gold_cost: 19, failure_chance: 0, pity_step: 1, fail_refund_pct: 0.3 },
          },
        ],
        player_materials: [{ slug: 'iron-fragment', icon: 'iron-fragment.webp', quantity: 214 }],
      })
    );

    h.ingest(
      ev('https://idlearc.com/api/runes', {
        equipped_runes: [
          {
            id: 1,
            level: 19,
            upgrade_cost: 2040,
            drain_refund: 13957,
            type: { image: 'runes/fury.webp' },
            awaken: { next_required_level: 25, next_core_cost: 1, next_gold_cost: 2506 },
          },
        ],
        inventory_runes: [
          { id: 2, level: 1, upgrade_cost: 226, drain_refund: 0, type: { image: 'runes/wisdom.webp' } },
        ],
      })
    );

    h.ingest(
      ev('https://idlearc.com/api/inventory', {
        talismans: [
          {
            slug: 'fury',
            name: 'Talisman of Fury',
            level: 4,
            image: 'static/images/items/talisman-fury.webp',
            upgrade_preview: { current_level: 4, upgrade_cost: 2365, success_chance: 0.32 },
          },
        ],
      })
    );

    h.ingest(
      ev('https://idlearc.com/api/crafting/options/29227460', {
        tier: 3,
        tier_level: 0,
        equipped_sub_slot: 2,
        affixes: [
          {
            affix_id: 19,
            name: 'of the Fortress',
            type: 'suffix',
            readable_bonus_name: 'Defense',
            bonus_type: 'percentage',
            range_min: 3,
            range_max: 9,
          },
        ],
      })
    );

    h.ingest(
      ev('https://idlearc.com/api/biomes/murky_depths/monsters', {
        monster_level: 30,
        monsters: [{ id: 443, name: 'Swamp Leech', image: 'static/images/monsters/swamp-leech.webp' }],
      })
    );

    const b = h.exportBundle();
    expect(b.schema).toBe('community-data-v1');
    expect(b.stats.forgePointsSeen).toBe(2);
    expect(b.stats.runeLevelsSeen).toBe(2);
    expect(b.scaling.runeCosts[0].level).toBe(1);
    expect(b.scaling.runeCosts[1].upgrade_cost).toBe(2040);
    expect(b.stats.talismanPointsSeen).toBe(1);
    expect(b.stats.affixRangesSeen).toBe(1);
    expect(b.stats.biomeMonsterSnapshots).toBe(1);
    expect(b.assetPaths).toContain('runes/fury.webp');
    expect(b.assetPaths).toContain('static/images/monsters/swamp-leech.webp');
  });

  it('logs upgrade transitions with exact cost ratios and trinket multipliers', () => {
    const h = new CommunityHarvester();

    h.ingest(
      ev(
        'https://idlearc.com/api/materials/exchange-monster-materials',
        {
          consumed: { slug: 'scorpion-stinger', quantity: 30 },
          received: { slug: 'toad-venom-sac', quantity: 6 },
        },
        'POST'
      )
    );

    h.ingest(
      ev(
        'https://idlearc.com/api/gems/sockets/upgrade',
        { track: 'helmet', index: 1, levels_bought: 1, gold_spent: 2986 },
        'POST'
      )
    );

    h.ingest(
      ev(
        'https://idlearc.com/api/trinkets/2107/equip',
        {
          bonus_pct: 6,
          lines: [{ kind: 'insight', value: 3, active: true }],
          characterEquipStats: {
            maxHealth: 208,
            attackDamage: { min: 2456, max: 3266 },
            attackDamageBreakdown: { multiplicativeProduct: 4.6202 },
          },
          bonusStats: { petDamageFinalAvg: 392.76, petDamageTrueMultiplier: 1.85 },
        },
        'POST'
      )
    );

    const b = h.exportBundle();
    expect(b.transitions).toHaveLength(3);
    expect(b.transitions[0].kind).toBe('material_exchange');
    expect(b.transitions[0].data.ratio).toBe(5);
    expect(b.transitions[1].kind).toBe('gem_socket_upgrade');
    expect(b.transitions[2].kind).toBe('trinket_equip');
    expect(b.transitions[2].data.multiplicativeProduct).toBe(4.6202);

    const md = h.exportMarkdownSummary();
    expect(md).toContain('Community Harvester Summary');

    h.reset();
    expect(h.exportBundle().stats.transitionCount).toBe(0);
  });
});
