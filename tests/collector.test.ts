import { describe, expect, it } from 'vitest';
import { CollectorEngine } from '../web-overlay/src/collector';
import type { RawCaptureEvent } from '../web-overlay/src/net-tap';
import {
  computeSchemaHash,
  isAllowedHttpsOrigin,
  isAllowedWsOrigin,
  sanitize,
} from '../web-overlay/src/sanitize';

function ev(
  src: string,
  data: unknown,
  opts: { kind?: RawCaptureEvent['kind']; method?: string; status?: number; bytes?: number } = {}
): RawCaptureEvent {
  return {
    t: 1700000000000,
    kind: opts.kind ?? 'fetch',
    method: opts.method ?? 'GET',
    src,
    status: opts.status ?? 200,
    bytes: opts.bytes ?? 256,
    payloadType: 'json',
    data,
  };
}

describe('sanitize & origin lock', () => {
  it('allowlists session_stats while redacting secrets, tokens, cookies, emails, JWTs, and keylogs', () => {
    const dirty = {
      session_stats: { total_monsters_killed: 42, total_gold_earned: 1337 },
      session_id: 'abc-secret-session',
      auth_token: 'bearer-xyz',
      cookie: 'sid=123',
      email: 'player@example.com',
      note: 'reach me at test.user@domain.org',
      jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.signature',
      keylog: ['w', 'a', 's', 'd'],
      keystroke_buffer: 'secret',
      user_id: 99999,
    };

    const clean = sanitize(dirty) as Record<string, unknown>;
    expect(clean.session_stats).toEqual({ total_monsters_killed: 42, total_gold_earned: 1337 });
    expect(clean.session_id).toBe('[REDACTED]');
    expect(clean.auth_token).toBe('[REDACTED]');
    expect(clean.cookie).toBe('[REDACTED]');
    expect(clean.email).toBe('[REDACTED]');
    expect(clean.note).toBe('reach me at [REDACTED_EMAIL]');
    expect(clean.jwt).toBe('[REDACTED]');
    expect(clean.keylog).toBe('[REDACTED]');
    expect(clean.keystroke_buffer).toBe('[REDACTED]');
    expect(clean.user_id).toBe('[REDACTED]');
  });

  it('locks HTTPS and WSS origins to idlearc.com', () => {
    expect(isAllowedHttpsOrigin('https://idlearc.com/api/dashboard')).toBe(true);
    expect(isAllowedHttpsOrigin('https://app.idlearc.com/api/runes')).toBe(true);
    expect(isAllowedHttpsOrigin('http://idlearc.com/api/dashboard')).toBe(false);
    expect(isAllowedHttpsOrigin('https://evil.example.com/api/dashboard')).toBe(false);
    expect(isAllowedWsOrigin('wss://ws.idlearc.com/app/JYEHc9aDLe')).toBe(true);
    expect(isAllowedWsOrigin('wss://evil.example.com/app/123')).toBe(false);
  });

  it('computes identical schema hashes for matching structures with different values', () => {
    const a = { hp: 100, dmg: 25, crit: false };
    const b = { hp: 5400, dmg: 999, crit: true };
    const c = { hp: 100, dmg: 25, extra_flag: true };
    expect(computeSchemaHash(a)).toBe(computeSchemaHash(b));
    expect(computeSchemaHash(a)).not.toBe(computeSchemaHash(c));
  });
});

describe('CollectorEngine', () => {
  it('deduplicates high-frequency combat ticks into endpoint_catalog with 1 example per unique shape', () => {
    const engine = new CollectorEngine();

    engine.ingest(ev('https://idlearc.com/api/combat/tick', { hp: 100, dmg: 50, session_stats: { kills: 1 } }));
    engine.ingest(ev('https://idlearc.com/api/combat/tick', { hp: 80, dmg: 75, session_stats: { kills: 2 } }));
    engine.ingest(ev('https://idlearc.com/api/combat/tick', { hp: 60, dmg: 90, session_stats: { kills: 3 } }));
    // Distinct shape (adds pack)
    engine.ingest(ev('https://idlearc.com/api/combat/tick', { hp: 100, dmg: 50, pack: { size: 2 } }));

    const out = engine.exportData({ startedAt: 1700000000000, stoppedAt: 1700000060000, priorBaseline: null });
    expect(out.json.stats.total_events).toBe(4);
    expect(out.json.stats.unique_endpoints).toBe(1);
    expect(out.json.stats.unique_shapes).toBe(2);
    expect(out.json.endpoint_catalog[0].sample_count).toBe(3);
    expect(out.json.endpoint_catalog[0].example_payload).toEqual({
      hp: 100,
      dmg: 50,
      session_stats: { kills: 1 },
    });
  });

  it('captures correlation meta, mutation snapshots, reference tables, and key drift diffs', () => {
    const engine = new CollectorEngine();

    engine.ingest(
      ev('https://idlearc.com/api/dashboard', {
        profile_id: 'prof_1',
        character_id: 76230,
        guild_id: 746,
        config_version: 's3.2',
        auth_token: 'super-secret',
      })
    );

    engine.ingest(
      ev(
        'https://idlearc.com/api/forge/upgrade-max/weapon_1',
        { gold_spent: 68, level: 1 },
        { method: 'POST' }
      )
    );
    engine.ingest(
      ev(
        'https://idlearc.com/api/biomes/murky_depths/monsters',
        { monster_level: 30, monsters: [{ id: 443, name: 'Swamp Leech' }] },
        { method: 'GET' }
      )
    );
    engine.ingest(
      ev('https://idlearc.com/api/tower/attempt', { floor: 12, won: true }, { method: 'POST' })
    );
    engine.ingest(
      ev('https://idlearc.com/api/combat-stance', { stance: 'aggressive' }, { method: 'POST' })
    );

    const priorBaseline = {
      'https://idlearc.com/api/forge/upgrade-max/weapon_1': ['gold_spent'],
    };

    const out = engine.exportData({
      startedAt: 1700000000000,
      stoppedAt: 1700000120000,
      priorBaseline,
    });

    expect(out.json.meta).toEqual({
      profile_id: 'prof_1',
      character_id: 76230,
      guild_id: 746,
      config_version: 's3.2',
    });
    expect(out.json.stats.mutation_snapshots).toBe(3);
    expect(out.json.stats.reference_snapshots).toBe(1);
    expect(out.json.reference_tables['https://idlearc.com/api/biomes/murky_depths/monsters@ML30']).toBeDefined();

    const forgeDiff = out.json.diffs_vs_prior.find((d) => d.endpoint.includes('/forge/upgrade-max/'));
    expect(forgeDiff?.is_new_endpoint).toBe(false);
    expect(forgeDiff?.added_keys).toContain('level');

    expect(out.markdown).toContain('AetherLens Collector — Session Summary');
    expect(out.markdown).toContain('Key Drift vs Prior Export');
  });
});
