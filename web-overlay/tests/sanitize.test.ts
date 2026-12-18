import { describe, expect, it } from 'vitest';
import { normalizeEndpoint, safeFilename, sanitize } from '../src/sanitize';

describe('sanitize', () => {
  it('redacts sensitive object keys recursively', () => {
    const out = sanitize({
      player: 'Mage',
      token: 'abc',
      nested: {
        authorization: 'Bearer xyz',
        password: 'secret',
        session_id: '123',
        email: 'user@example.com',
        damage: 420,
      },
    }) as Record<string, any>;

    expect(out.player).toBe('Mage');
    expect(out.token).toBe('[REDACTED]');
    expect(out.nested.authorization).toBe('[REDACTED]');
    expect(out.nested.password).toBe('[REDACTED]');
    expect(out.nested.session_id).toBe('[REDACTED]');
    expect(out.nested.email).toBe('[REDACTED]');
    expect(out.nested.damage).toBe(420);
  });

  it('preserves session_stats while still redacting nested secrets inside it', () => {
    const out = sanitize({
      session_stats: {
        xp_per_hour: 179580,
        gold_per_hour: 1610,
        kills: 42,
        token: 'should-redact',
        session_id: 'should-redact',
        authorization: 'Bearer nope',
      },
    }) as Record<string, any>;

    expect(out.session_stats.xp_per_hour).toBe(179580);
    expect(out.session_stats.gold_per_hour).toBe(1610);
    expect(out.session_stats.kills).toBe(42);
    expect(out.session_stats.token).toBe('[REDACTED]');
    expect(out.session_stats.session_id).toBe('[REDACTED]');
    expect(out.session_stats.authorization).toBe('[REDACTED]');
  });

  it('redacts inline JWTs and email addresses inside non-secret keys', () => {
    const fakeJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature_part_here';
    const out = sanitize({
      note: fakeJwt,
      msg: 'contact me at zane@example.com please',
    }) as Record<string, string>;

    expect(out.note).toBe('[REDACTED_JWT]');
    expect(out.msg).toBe('contact me at [REDACTED_EMAIL] please');
  });

  it('normalizes UUIDs and numeric IDs in endpoints', () => {
    expect(normalizeEndpoint('https://idlearc.com/api/v1/monsters/12345?token=abc')).toBe(
      'https://idlearc.com/api/v1/monsters/:id'
    );
    expect(normalizeEndpoint('https://idlearc.com/api/runs/550e8400-e29b-41d4-a716-446655440000')).toBe(
      'https://idlearc.com/api/runs/:uuid'
    );
  });

  it('sanitizes export filenames', () => {
    expect(safeFilename('../evil/path:test?.json')).toBe('._evil_path_test_.json');
  });
});
