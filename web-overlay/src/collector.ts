import type { RawCaptureEvent } from './net-tap';
import {
  collectKeyPaths,
  computeSchemaHash,
  extractCorrelationMeta,
  normalizeEndpoint,
  sanitize,
  type CorrelationMeta,
} from './sanitize';

export interface CatalogEntry {
  key: string;
  endpoint: string;
  kind: RawCaptureEvent['kind'];
  method: string;
  schema_hash: string;
  sample_count: number;
  total_bytes: number;
  first_seen: number;
  last_seen: number;
  statuses: number[];
  top_keys: string[];
  example_payload: unknown;
}

export interface SnapshotRecord {
  t: number;
  category: 'mutation' | 'reference';
  endpoint: string;
  method: string;
  status?: number;
  schema_hash: string;
  payload: unknown;
}

export interface KeyDiff {
  endpoint: string;
  added_keys: string[];
  removed_keys: string[];
  is_new_endpoint: boolean;
}

export interface CollectorExport {
  schema: 'aetherlens-collector-v1';
  exported_at: string;
  duration_sec: number;
  meta: CorrelationMeta;
  stats: {
    total_events: number;
    unique_endpoints: number;
    unique_shapes: number;
    mutation_snapshots: number;
    reference_snapshots: number;
    changed_endpoints: number;
  };
  endpoint_catalog: CatalogEntry[];
  diffs_vs_prior: KeyDiff[];
  mutation_snapshots: SnapshotRecord[];
  reference_tables: Record<string, SnapshotRecord>;
}

const MUTATION_PATH_RE =
  /\/api\/(equip-item|crafting\/|forge\/|equip-pet|pet-growth\/|sell-pet|runes\/|constellations\/|combat-stance|tower\/attempt)/i;

const REFERENCE_PATH_RE = /\/api\/(biomes\/[^/]+\/monsters|forge\/options)$/i;

const MAX_CATALOG_ENTRIES = 160;
const MAX_MUTATION_SNAPSHOTS = 180;
const MAX_REFERENCE_TABLES = 60;

export class CollectorEngine {
  private catalog = new Map<string, CatalogEntry>();
  private mutations: SnapshotRecord[] = [];
  private references = new Map<string, SnapshotRecord>();
  private keyMap = new Map<string, Set<string>>();
  private meta: CorrelationMeta = {};
  totalEvents = 0;

  onDirty?: (changedCatalog: CatalogEntry[], addedSnapshot?: SnapshotRecord) => void;

  ingest(event: RawCaptureEvent): void {
    this.totalEvents++;
    const endpoint = normalizeEndpoint(event.src);
    const method = event.method ?? (event.kind === 'ws_in' ? 'WS' : 'GET');
    const cleanData = sanitize(event.data);
    extractCorrelationMeta(cleanData, this.meta);

    const schemaHash = computeSchemaHash(cleanData);
    const catalogKey = `${event.kind}|${method}|${endpoint}|${schemaHash}`;

    let entry = this.catalog.get(catalogKey);
    if (!entry) {
      if (this.catalog.size >= MAX_CATALOG_ENTRIES) {
        const oldest = this.catalog.keys().next().value;
        if (oldest) this.catalog.delete(oldest);
      }
      const topKeys =
        cleanData && typeof cleanData === 'object' && !Array.isArray(cleanData)
          ? Object.keys(cleanData as Record<string, unknown>).slice(0, 40)
          : [];
      entry = {
        key: catalogKey,
        endpoint,
        kind: event.kind,
        method,
        schema_hash: schemaHash,
        sample_count: 0,
        total_bytes: 0,
        first_seen: event.t,
        last_seen: event.t,
        statuses: [],
        top_keys: topKeys,
        example_payload: cleanData,
      };
      this.catalog.set(catalogKey, entry);
    }

    entry.sample_count++;
    entry.total_bytes += event.bytes;
    entry.last_seen = event.t;
    if (event.status !== undefined && !entry.statuses.includes(event.status) && entry.statuses.length < 6) {
      entry.statuses.push(event.status);
    }

    let keySet = this.keyMap.get(endpoint);
    if (!keySet) {
      keySet = new Set<string>();
      this.keyMap.set(endpoint, keySet);
    }
    collectKeyPaths(cleanData, '', 0, keySet);

    let snapshot: SnapshotRecord | undefined;

    if (event.kind !== 'ws_in' && REFERENCE_PATH_RE.test(endpoint)) {
      snapshot = {
        t: event.t,
        category: 'reference',
        endpoint,
        method,
        status: event.status,
        schema_hash: schemaHash,
        payload: cleanData,
      };
      const refKey =
        endpoint.endsWith('/monsters') && cleanData && typeof cleanData === 'object'
          ? `${endpoint}@ML${(cleanData as Record<string, unknown>).monster_level ?? 0}`
          : endpoint;
      if (this.references.size < MAX_REFERENCE_TABLES || this.references.has(refKey)) {
        this.references.set(refKey, snapshot);
      }
    } else if (event.kind !== 'ws_in' && MUTATION_PATH_RE.test(endpoint)) {
      snapshot = {
        t: event.t,
        category: 'mutation',
        endpoint,
        method,
        status: event.status,
        schema_hash: schemaHash,
        payload: cleanData,
      };
      this.mutations.push(snapshot);
      if (this.mutations.length > MAX_MUTATION_SNAPSHOTS) {
        this.mutations.shift();
      }
    }

    this.onDirty?.([entry], snapshot);
  }

  getBaseline(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [ep, keys] of this.keyMap.entries()) {
      out[ep] = [...keys].sort();
    }
    return out;
  }

  computeDiffs(priorBaseline: Record<string, string[]> | null): KeyDiff[] {
    if (!priorBaseline) return [];
    const diffs: KeyDiff[] = [];
    for (const [ep, currentSet] of this.keyMap.entries()) {
      const prevArr = priorBaseline[ep];
      if (!prevArr) {
        diffs.push({
          endpoint: ep,
          added_keys: [...currentSet].sort().slice(0, 40),
          removed_keys: [],
          is_new_endpoint: true,
        });
        continue;
      }
      const prevSet = new Set(prevArr);
      const added = [...currentSet].filter((k) => !prevSet.has(k)).sort();
      const removed = prevArr.filter((k) => !currentSet.has(k)).sort();
      if (added.length || removed.length) {
        diffs.push({
          endpoint: ep,
          added_keys: added.slice(0, 40),
          removed_keys: removed.slice(0, 40),
          is_new_endpoint: false,
        });
      }
    }
    return diffs.sort((a, b) => Number(b.is_new_endpoint) - Number(a.is_new_endpoint));
  }

  getCatalog(): CatalogEntry[] {
    return [...this.catalog.values()].sort((a, b) => b.sample_count - a.sample_count);
  }

  exportData(meta: {
    startedAt: number | null;
    stoppedAt: number;
    priorBaseline: Record<string, string[]> | null;
  }): { json: CollectorExport; markdown: string; nextBaseline: Record<string, string[]> } {
    const catalog = this.getCatalog();
    const uniqueEndpoints = new Set(catalog.map((c) => c.endpoint)).size;
    const diffs = this.computeDiffs(meta.priorBaseline);
    const durationSec = meta.startedAt ? Math.max(1, Math.round((meta.stoppedAt - meta.startedAt) / 1000)) : 0;

    const json: CollectorExport = {
      schema: 'aetherlens-collector-v1',
      exported_at: new Date(meta.stoppedAt).toISOString(),
      duration_sec: durationSec,
      meta: { ...this.meta },
      stats: {
        total_events: this.totalEvents,
        unique_endpoints: uniqueEndpoints,
        unique_shapes: catalog.length,
        mutation_snapshots: this.mutations.length,
        reference_snapshots: this.references.size,
        changed_endpoints: diffs.length,
      },
      endpoint_catalog: catalog,
      diffs_vs_prior: diffs,
      mutation_snapshots: this.mutations,
      reference_tables: Object.fromEntries(this.references.entries()),
    };

    const lines: string[] = [
      '# AetherLens Collector — Session Summary',
      `- **Exported:** ${json.exported_at}`,
      `- **Duration:** ${durationSec}s`,
      `- **Events:** ${json.stats.total_events} | **Endpoints:** ${json.stats.unique_endpoints} | **Unique Shapes:** ${json.stats.unique_shapes}`,
      `- **Snapshots:** ${json.stats.mutation_snapshots} mutation · ${json.stats.reference_snapshots} reference`,
    ];

    if (Object.keys(json.meta).length > 0) {
      lines.push(
        `- **Meta:** ${Object.entries(json.meta)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')}`
      );
    }

    if (diffs.length > 0) {
      lines.push('', `## Key Drift vs Prior Export (${diffs.length})`);
      for (const d of diffs.slice(0, 20)) {
        const tag = d.is_new_endpoint ? 'NEW' : `+${d.added_keys.length}/-${d.removed_keys.length}`;
        lines.push(`- [${tag}] \`${d.endpoint}\`${d.added_keys.length ? ` (${d.added_keys.slice(0, 8).join(', ')})` : ''}`);
      }
    }

    lines.push(
      '',
      '## Endpoint Catalog',
      '| Kind | Method | Count | Hash | Bytes | Endpoint |',
      '| --- | --- | ---: | --- | ---: | --- |'
    );
    for (const c of catalog.slice(0, 50)) {
      lines.push(`| ${c.kind} | ${c.method} | ${c.sample_count} | \`${c.schema_hash}\` | ${c.total_bytes} | \`${c.endpoint}\` |`);
    }

    return {
      json,
      markdown: lines.join('\n') + '\n',
      nextBaseline: this.getBaseline(),
    };
  }

  getStats() {
    const uniqueEndpoints = new Set([...this.catalog.values()].map((c) => c.endpoint)).size;
    return {
      events: this.totalEvents,
      endpoints: uniqueEndpoints,
      shapes: this.catalog.size,
      mutations: this.mutations.length,
      references: this.references.size,
    };
  }

  reset(): void {
    this.catalog.clear();
    this.mutations = [];
    this.references.clear();
    this.keyMap.clear();
    this.meta = {};
    this.totalEvents = 0;
  }
}
