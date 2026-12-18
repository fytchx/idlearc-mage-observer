import type { NormalizedEvent, RawTelemetryEvent, SchemaAdapter } from './adapter.interface';
import { normalizeEndpoint, sanitize } from '../sanitize';

export interface EndpointSummary {
  key: string;
  kind: RawTelemetryEvent['kind'];
  method?: string;
  endpoint: string;
  count: number;
  totalBytes: number;
  statuses: number[];
  payloadTypes: string[];
  topKeys: string[];
  firstSeen: number;
  lastSeen: number;
  sample: unknown;
}

export interface ShapeSummary {
  sig: string;
  kind: RawTelemetryEvent['kind'];
  endpoint: string;
  eventTag: string;
  topKeys: string[];
  count: number;
  sampleBytes: number;
  sample: unknown;
}

const MAX_ENDPOINTS = 120;
const MAX_SHAPES = 80;
const MAX_TOP_KEYS = 24;
const CLIPBOARD_MAX_CHARS = 220_000;

function extractEventTag(data: unknown): string {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '';
  const obj = data as Record<string, unknown>;
  for (const field of ['type', 'event', 'op', 'cmd', 'action', 'kind', 'channel', 'topic']) {
    const val = obj[field];
    if (typeof val === 'string' && val.length <= 40) return `${field}=${val}`;
    if (typeof val === 'number') return `${field}=${val}`;
  }
  return '';
}

function compactValue(val: unknown, depth = 0): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') return val.length > 220 ? `${val.slice(0, 220)}…[+${val.length - 220}]` : val;
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (depth >= 4) return '[…]';
  if (Array.isArray(val)) {
    const head = val.slice(0, 3).map((x) => compactValue(x, depth + 1));
    if (val.length > 3) head.push(`[+${val.length - 3} more]`);
    return head;
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(val as Record<string, unknown>);
    for (const [k, v] of entries.slice(0, 18)) {
      out[k] = compactValue(v, depth + 1);
    }
    if (entries.length > 18) out._moreKeys = entries.length - 18;
    return out;
  }
  return String(val);
}

export class DiscoveryAdapter implements SchemaAdapter {
  readonly id = 'discovery-m1';
  private endpoints = new Map<string, EndpointSummary>();
  private shapes = new Map<string, ShapeSummary>();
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
        method: event.method,
        endpoint,
        count: 0,
        totalBytes: 0,
        statuses: [],
        payloadTypes: [],
        topKeys: [],
        firstSeen: event.t,
        lastSeen: event.t,
        sample: null,
      };
      this.endpoints.set(key, entry);
    }

    entry.count++;
    entry.totalBytes += event.bytes;
    entry.lastSeen = event.t;
    if (event.status !== undefined && !entry.statuses.includes(event.status) && entry.statuses.length < 8) {
      entry.statuses.push(event.status);
    }
    if (!entry.payloadTypes.includes(event.payloadType)) {
      entry.payloadTypes.push(event.payloadType);
    }

    const sanitizedData = sanitize(event.data);
    let topKeys: string[] = [];
    if (sanitizedData && typeof sanitizedData === 'object' && !Array.isArray(sanitizedData)) {
      topKeys = Object.keys(sanitizedData as Record<string, unknown>);
      for (const k of topKeys) {
        if (entry.topKeys.length < MAX_TOP_KEYS && !entry.topKeys.includes(k)) {
          entry.topKeys.push(k);
        }
      }
    }
    entry.sample = sanitizedData;

    // Track distinct payload shapes so combat/loot/gear/pet/skill frames don't drown each other out
    const eventTag = extractEventTag(sanitizedData);
    const keySig = topKeys.slice(0, 12).sort().join(',');
    const sig = `${event.kind}|${endpoint}|${event.payloadType}|${eventTag}|${keySig}`;
    let shape = this.shapes.get(sig);
    if (!shape) {
      if (this.shapes.size >= MAX_SHAPES) {
        const oldestSig = this.shapes.keys().next().value;
        if (oldestSig) this.shapes.delete(oldestSig);
      }
      shape = {
        sig,
        kind: event.kind,
        endpoint,
        eventTag,
        topKeys: topKeys.slice(0, MAX_TOP_KEYS),
        count: 0,
        sampleBytes: event.bytes,
        sample: compactValue(sanitizedData),
      };
      this.shapes.set(sig, shape);
    }
    shape.count++;

    return [];
  }

  getSummaries(): EndpointSummary[] {
    return [...this.endpoints.values()].sort((a, b) => b.count - a.count);
  }

  getShapes(): ShapeSummary[] {
    return [...this.shapes.values()].sort((a, b) => b.count - a.count);
  }

  exportSnapshot(): Record<string, unknown> {
    return {
      adapter: this.id,
      exportedAt: new Date().toISOString(),
      totalEvents: this.totalEvents,
      uniqueEndpoints: this.endpoints.size,
      uniqueShapes: this.shapes.size,
      endpoints: this.getSummaries(),
      shapes: this.getShapes(),
    };
  }

  /**
   * Builds a compact, redacted, AI-ready Markdown + JSON handoff tailored for
   * pasting straight into chat (safely capped under Android Binder clipboard limit).
   */
  exportClipboardHandoff(meta: {
    startedAt: number | null;
    stoppedAt: number;
    semanticsLabels?: string[];
  }): string {
    const durationSec = meta.startedAt ? Math.max(1, Math.round((meta.stoppedAt - meta.startedAt) / 1000)) : 0;
    const endpoints = this.getSummaries();
    const shapes = this.getShapes();

    const lines: string[] = [
      '# IdleArc Season 3 — Discovery Capture Handoff',
      `- **Exported:** ${new Date(meta.stoppedAt).toISOString()}`,
      `- **Duration:** ${durationSec}s`,
      `- **Total Events:** ${this.totalEvents}`,
      `- **Unique Endpoints:** ${endpoints.length}`,
      `- **Unique Message Shapes:** ${shapes.length}`,
      '',
      '## Endpoint Summary',
      '| Kind | Count | Bytes | Status | Types | Endpoint | Top Keys |',
      '| --- | ---: | ---: | --- | --- | --- | --- |',
    ];

    for (const e of endpoints.slice(0, 60)) {
      const kindLbl = e.method ? `${e.kind}:${e.method}` : e.kind;
      const st = e.statuses.length ? e.statuses.join(',') : '-';
      const keys = e.topKeys.slice(0, 8).join(', ') || '-';
      lines.push(
        `| ${kindLbl} | ${e.count} | ${e.totalBytes} | ${st} | ${e.payloadTypes.join(',')} | \`${e.endpoint}\` | ${keys} |`
      );
    }

    lines.push('', '## Unique Message Shapes (Redacted Samples)');
    let headerText = lines.join('\n') + '\n';

    const shapeBlocks: string[] = [];
    let currentLen = headerText.length;
    const semanticsBlock =
      meta.semanticsLabels && meta.semanticsLabels.length
        ? `\n## Flutter UI Labels (${meta.semanticsLabels.length})\n` +
          meta.semanticsLabels
            .slice(0, 80)
            .map((l) => `- ${l}`)
            .join('\n') +
          '\n'
        : '';
    const budget = CLIPBOARD_MAX_CHARS - semanticsBlock.length - 400;

    for (const s of shapes) {
      const label = [s.kind, s.eventTag || 'no-tag', `${s.count}x`, `${s.sampleBytes}B`].join(' · ');
      const sampleJson = JSON.stringify(s.sample);
      const block = `\n### ${label}\n\`${s.endpoint}\`\n\`\`\`json\n${sampleJson}\n\`\`\`\n`;
      if (currentLen + block.length > budget) {
        shapeBlocks.push(
          `\n*(${shapes.length - shapeBlocks.length} additional lower-frequency shapes omitted to fit clipboard; full dump saved to Download/IdleArcObserver/)*\n`
        );
        break;
      }
      shapeBlocks.push(block);
      currentLen += block.length;
    }

    return headerText + shapeBlocks.join('') + semanticsBlock;
  }

  reset(): void {
    this.endpoints.clear();
    this.shapes.clear();
    this.totalEvents = 0;
  }
}
