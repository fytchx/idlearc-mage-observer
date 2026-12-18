import { describe, expect, it } from 'vitest';
import type { RawTelemetryEvent } from '../src/adapters/adapter.interface';
import { S3LiveAdapter } from '../src/adapters/s3-live-adapter';

const ev = (over: Partial<RawTelemetryEvent>): RawTelemetryEvent => ({
  t: 1000,
  kind: 'fetch',
  src: 'https://idlearc.com/api/combat/tick',
  method: 'GET',
  status: 200,
  payloadType: 'json',
  bytes: 100,
  data: {},
  ...over,
});

describe('S3LiveAdapter (live Season 3 endpoints)', () => {
  it('parses combat/tick attacks, monster HP, and session_stats', () => {
    const adapter = new S3LiveAdapter();
    const out = adapter.ingest(
      ev({
        data: {
          max_health: 318,
          monster_level: 13,
          current_monster: { max_health: 780, monster: { name: 'Sand Scarab' } },
          session_stats: { xp_per_hour: 179580, gold_per_hour: 1610 },
          pack: { size: 2 },
          attacks: [
            { character_damage: 316, pet_damage: 91, is_crit: false, is_double_damage: false, is_double_hit: false },
          ],
        },
      })
    );

    expect(out).toHaveLength(1);
    expect(out[0].type).toBe('COMBAT_HIT');
    expect(adapter.snapshot?.monsterHpRef).toBe(780);
    expect(adapter.snapshot?.monsterNameRef).toBe('Sand Scarab');
    expect(adapter.snapshot?.sessionXpPerHour).toBe(179580);
    expect(adapter.snapshot?.sessionGoldPerHour).toBe(1610);
    expect(adapter.attackSamples).toHaveLength(1);
    expect(adapter.attackSamples[0].packSize).toBe(2);
  });

  it('parses constellations/preview pool_split and monsters_per_fight', () => {
    const adapter = new S3LiveAdapter();
    adapter.ingest(
      ev({
        method: 'POST',
        src: 'https://idlearc.com/api/constellations/preview',
        data: {
          level: 17,
          pool_split: { attack: 0.7681, pet: 0.2319, retaliation: 0 },
          summary: { lines: { monsters_per_fight: 1.0785 }, bucket: { area_damage_pct: 1 } },
        },
      })
    );

    expect(adapter.snapshot?.poolSplit?.attack).toBeCloseTo(0.7681, 4);
    expect(adapter.snapshot?.poolSplit?.pet).toBeCloseTo(0.2319, 4);
    expect(adapter.snapshot?.monstersPerFight).toBeCloseTo(1.0785, 4);
  });

  it('fires mutation diff callback on POST equip-item/:id', () => {
    let capturedLabel = '';
    let prevMax = 0;
    let nextMax = 0;

    const adapter = new S3LiveAdapter({
      onMutation(label, prev, next) {
        capturedLabel = label;
        prevMax = prev.attackMax;
        nextMax = next.attackMax;
      },
    });

    adapter.ingest(
      ev({
        method: 'GET',
        src: 'https://idlearc.com/api/dashboard',
        data: {
          activeCombatStance: 'harmony',
          characterEquipStats: { attackDamage: { min: 252, max: 323 }, maxHealth: 314 },
          bonusStats: { petDamageFinalAvg: 85.03 },
        },
      })
    );

    adapter.ingest(
      ev({
        method: 'POST',
        src: 'https://idlearc.com/api/equip-item/29183322',
        data: {
          item: { name: 'Wooden Rod' },
          characterEquipStats: { attackDamage: { min: 262, max: 338 }, maxHealth: 318 },
          bonusStats: { petDamageFinalAvg: 95.81 },
        },
      })
    );

    expect(capturedLabel).toBe('Equipped Wooden Rod');
    expect(prevMax).toBe(323);
    expect(nextMax).toBe(338);
  });

  it('parses forge/options ROI tracks', () => {
    const adapter = new S3LiveAdapter();
    adapter.ingest(
      ev({
        src: 'https://idlearc.com/api/forge/options',
        data: {
          tracks: [
            {
              track: 'torch',
              tier: 1,
              level: 0,
              max_level: 4,
              upgrade_level: { available: true, gold_cost: 7, failure_chance: 0, pity_counter: 0, fail_refund_pct: 0.3 },
            },
          ],
        },
      })
    );
    expect(adapter.forgeTracks).toHaveLength(1);
    expect(adapter.forgeTracks[0].track).toBe('torch');
    expect(adapter.forgeTracks[0].upgradeLevelGold).toBe(7);
  });
});
