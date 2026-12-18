import type { NormalizedEvent, RawTelemetryEvent, SchemaAdapter } from './adapter.interface';

/**
 * Intentionally unimplemented in Milestone 1.
 * Populate ONLY after real Season 3 traffic is captured via DiscoveryAdapter
 * and documented in docs/DISCOVERY-NOTES.md.
 */
export class S3LiveAdapter implements SchemaAdapter {
  readonly id = 's3-live-stub';

  ingest(_event: RawTelemetryEvent): NormalizedEvent[] {
    return [];
  }

  reset(): void {
    // No state yet.
  }
}
