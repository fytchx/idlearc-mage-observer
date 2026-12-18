import type { NormalizedEvent, RawTelemetryEvent, SchemaAdapter } from './adapter.interface';
import { normalizeEndpoint, sanitize } from '../sanitize';

export interface EndpointSummary {
  key: string;
  kind: RawTelemetryEvent['kind'];
  endpoint: string;
  count: number;
  totalBytes: number;
  payloadTypes: string[];
  topKeys: string[];
  lastSeen: number;
  sample: unknown;
}

const MAX_ENDPOINTS = 120;
const MAX_TOP_KEYS = 20;

export class DiscoveryAdapter implements SchemaAdapter {
  readonly id = 'discovery-m1';
  private endpoints = new Map<string, EndpointSummary>();
  totalEvents = 0;

  ingest(event: RawTelemetryEvent): NormalizedEvent[] {
    this.totalEvents++;
    const endpoint = normalizeEndpoint(event.src);
    const key = `${event.kind} ${event.method ? event.method + ' ' : ''}${endpoint}`;

    let entry = this.endpoints.get(key);
    if (!entry) {
      if (this.endpoints.size >= MAX_ENDPOINTS) {
        const oldestKey = this.endpoints.keys().next().value;
        if (oldestKey) this.endpoints.delete(oldestKey);
      }
      entry = {
        key,
        kind: event.kind,
        endpoint,
        count: 0,
        totalBytes: 0,
        payloadTypes: [],
        topKeys: [],
        lastSeen: event.t,
        sample: null,
      };
      this.endpoints.set(key, entry);
    }

    entry.count++;
    entry.totalBytes += event.bytes;
    entry.lastSeen = event.t;
    if (!entry.payloadTypes.includes(event.payloadType)) {
      entry.payloadTypes.push(event.payloadType);
    }

    if (event.data && typeof event.data === 'object' && !Array.isArray(event.data)) {
      for (const k of Object.keys(event.data as Record<string, unknown>)) {
        if (entry.topKeys.length < MAX_TOP_KEYS && !entry.topKeys.includes(k)) {
          entry.topKeys.push(k);
        }
      }
    }

    entry.sample = sanitize(event.data);
    return [];
  }

  getSummaries(): EndpointSummary[] {
    return [...this.endpoints.values()].sort((a, b) => b.count - a.count);
  }

  exportSnapshot(): Record<string, unknown> {
    return {
      adapter: this.id,
      exportedAt: new Date().toISOString(),
      totalEvents: this.totalEvents,
      uniqueEndpoints: this.endpoints.size,
      endpoints: this.getSummaries(),
    };
  }

  reset(): void {
    this.endpoints.clear();
    this.totalEvents = 0;
  }
}
