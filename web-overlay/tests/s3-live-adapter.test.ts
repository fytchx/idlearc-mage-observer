import { describe, expect, it } from 'vitest';
import type { RawTelemetryEvent } from '../src/adapters/adapter.interface';
import { S3LiveAdapter, S3_RULES, type S3Rule } from '../src/adapters/s3-live-adapter';

const ev = (over: Partial<RawTelemetryEvent>): RawTelemetryEvent => ({
  t: 1,
  kind: 'fetch',
  src: 'https://idlearc.com/example/42/thing',
  payloadType: 'json',
  bytes: 10,
  data: { v: 1 },
  ...over,
});

// Synthetic rule for testing the engine only; not a real IdleArc schema.
const testRule: S3Rule = {
  id: 'test',
  kinds: ['fetch'],
  endpoint: 'https://idlearc.com/example/:id/thing',
  type: 'STATS_SNAPSHOT',
  map: (d) => (d && typeof d === 'object' ? { ...(d as object) } : null),
};

describe('S3LiveAdapter', () => {
  it('ships with no hardcoded rules and emits nothing', () => {
    expect(S3_RULES).toHaveLength(0);
    expect(new S3LiveAdapter().ingest(ev({}))).toEqual([]);
  });

  it('matches by kind and normalized endpoint', () => {
    const a = new S3LiveAdapter([testRule]);
    expect(a.ingest(ev({}))).toEqual([{ type: 'STATS_SNAPSHOT', t: 1, payload: { v: 1 } }]);
    expect(a.ingest(ev({ kind: 'xhr' }))).toEqual([]);
    expect(a.ingest(ev({ src: 'https://idlearc.com/other' }))).toEqual([]);
    expect(a.matched).toBe(1);
    expect(a.unmatched).toBe(2);
  });

  it('swallows rule errors', () => {
    const bad: S3Rule = { ...testRule, map: () => { throw new Error('x'); } };
    expect(new S3LiveAdapter([bad]).ingest(ev({}))).toEqual([]);
  });
});
