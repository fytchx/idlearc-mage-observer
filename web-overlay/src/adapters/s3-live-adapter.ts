import type { NormalizedEvent, RawEventKind, RawTelemetryEvent, SchemaAdapter } from './adapter.interface';
import { normalizeEndpoint } from '../sanitize';

/**
 * Rule-driven Season 3 adapter (M2).
 *
 * No game schemas are hardcoded here on purpose. Rules are added to `S3_RULES`
 * only after the endpoint / frame is verified in a real discovery export and
 * written up in docs/DISCOVERY-NOTES.md (see scripts/discovery-report.mjs).
 *
 * A rule matches raw events by kind + normalized endpoint, then maps the
 * (already passive, read-only) payload to a NormalizedEvent payload. Returning
 * null from `map` skips the event. Rules never mutate the raw event.
 */
export interface S3Rule {
  id: string;
  kinds: RawEventKind[];
  /** Matched against normalizeEndpoint(event.src), e.g. 'https://idlearc.com/api/:id/stats'. */
  endpoint: string | RegExp;
  type: NormalizedEvent['type'];
  map(data: unknown, event: RawTelemetryEvent): Record<string, unknown> | null;
}

/** Empty until real Season 3 captures are documented. */
export const S3_RULES: S3Rule[] = [];

export class S3LiveAdapter implements SchemaAdapter {
  readonly id = 's3-live-m2';
  unmatched = 0;
  matched = 0;

  constructor(private readonly rules: S3Rule[] = S3_RULES) {}

  ingest(event: RawTelemetryEvent): NormalizedEvent[] {
    const endpoint = normalizeEndpoint(event.src);
    const out: NormalizedEvent[] = [];

    for (const rule of this.rules) {
      if (!rule.kinds.includes(event.kind)) continue;
      const hit = typeof rule.endpoint === 'string' ? rule.endpoint === endpoint : rule.endpoint.test(endpoint);
      if (!hit) continue;
      try {
        const payload = rule.map(event.data, event);
        if (payload) out.push({ type: rule.type, t: event.t, payload });
      } catch {
        // A bad rule must never break passive capture.
      }
    }

    if (out.length) this.matched++;
    else this.unmatched++;
    return out;
  }

  reset(): void {
    this.matched = 0;
    this.unmatched = 0;
  }
}
