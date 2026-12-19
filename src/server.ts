import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface CatalogEntry {
  key: string;
  endpoint: string;
  kind: string;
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

interface SnapshotRecord {
  t: number;
  category: 'mutation' | 'reference';
  endpoint: string;
  method: string;
  status?: number;
  schema_hash: string;
  payload: unknown;
}

interface CollectorExport {
  schema?: string;
  exported_at?: string;
  duration_sec?: number;
  meta?: Record<string, unknown>;
  stats?: Record<string, number>;
  endpoint_catalog?: CatalogEntry[];
  diffs_vs_prior?: Array<{
    endpoint: string;
    added_keys: string[];
    removed_keys: string[];
    is_new_endpoint: boolean;
  }>;
  mutation_snapshots?: SnapshotRecord[];
  reference_tables?: Record<string, SnapshotRecord>;
}

interface MasterVault {
  schema: 'aetherlens-vault-v1';
  sessions_ingested: number;
  last_ingested_at: string | null;
  meta: Record<string, unknown>;
  catalog: Record<string, CatalogEntry>;
  reference_tables: Record<string, SnapshotRecord>;
  mutation_snapshots: SnapshotRecord[];
  recent_drifts: Array<{
    at: string;
    endpoint: string;
    is_new_endpoint: boolean;
    added_keys: string[];
  }>;
}

const PORT = Number(process.env.PORT ?? 8080);
const DATA_DIR = process.env.DATA_DIR ?? '/data';
const INGEST_KEY = process.env.INGEST_KEY ?? '';
const MASTER_PATH = path.join(DATA_DIR, 'master-s3.json');
const MAX_BODY_BYTES = 25 * 1024 * 1024;
const MAX_MUTATIONS = 400;
const MAX_DRIFTS = 60;

function emptyVault(): MasterVault {
  return {
    schema: 'aetherlens-vault-v1',
    sessions_ingested: 0,
    last_ingested_at: null,
    meta: {},
    catalog: {},
    reference_tables: {},
    mutation_snapshots: [],
    recent_drifts: [],
  };
}

function loadVault(): MasterVault {
  try {
    if (fs.existsSync(MASTER_PATH)) {
      return JSON.parse(fs.readFileSync(MASTER_PATH, 'utf8')) as MasterVault;
    }
  } catch (err) {
    console.error('Failed to load master vault, starting fresh:', err);
  }
  return emptyVault();
}

function saveVault(vault: MasterVault): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${MASTER_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(vault), 'utf8');
  fs.renameSync(tmp, MASTER_PATH);
}

function isAuthorized(req: http.IncomingMessage, url: URL): boolean {
  if (!INGEST_KEY) return true; // Warned on startup; set INGEST_KEY in Railway env vars.
  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : (url.searchParams.get('key') ?? '');
  if (!token || token.length !== INGEST_KEY.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(INGEST_KEY));
}

function readJsonBody(req: http.IncomingMessage): Promise<CollectorExport> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as CollectorExport);
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function mergeExport(vault: MasterVault, exp: CollectorExport): {
  new_shapes: number;
  updated_shapes: number;
  new_refs: number;
  added_mutations: number;
} {
  let newShapes = 0;
  let updatedShapes = 0;
  let newRefs = 0;
  let addedMutations = 0;

  if (exp.meta && typeof exp.meta === 'object') {
    Object.assign(vault.meta, exp.meta);
  }

  for (const entry of exp.endpoint_catalog ?? []) {
    const existing = vault.catalog[entry.key];
    if (!existing) {
      vault.catalog[entry.key] = entry;
      newShapes++;
    } else {
      existing.sample_count += entry.sample_count ?? 0;
      existing.total_bytes += entry.total_bytes ?? 0;
      existing.first_seen = Math.min(existing.first_seen, entry.first_seen);
      existing.last_seen = Math.max(existing.last_seen, entry.last_seen);
      for (const s of entry.statuses ?? []) {
        if (!existing.statuses.includes(s) && existing.statuses.length < 8) {
          existing.statuses.push(s);
        }
      }
      updatedShapes++;
    }
  }

  for (const [k, snap] of Object.entries(exp.reference_tables ?? {})) {
    if (!vault.reference_tables[k] || snap.t >= vault.reference_tables[k].t) {
      if (!vault.reference_tables[k]) newRefs++;
      vault.reference_tables[k] = snap;
    }
  }

  const seenMut = new Set(vault.mutation_snapshots.map((m) => `${m.t}|${m.endpoint}|${m.schema_hash}`));
  for (const snap of exp.mutation_snapshots ?? []) {
    const sig = `${snap.t}|${snap.endpoint}|${snap.schema_hash}`;
    if (!seenMut.has(sig)) {
      seenMut.add(sig);
      vault.mutation_snapshots.push(snap);
      addedMutations++;
    }
  }
  if (vault.mutation_snapshots.length > MAX_MUTATIONS) {
    vault.mutation_snapshots = vault.mutation_snapshots.slice(-MAX_MUTATIONS);
  }

  const stamp = exp.exported_at ?? new Date().toISOString();
  for (const d of exp.diffs_vs_prior ?? []) {
    if (d.is_new_endpoint || (d.added_keys?.length ?? 0) > 0) {
      vault.recent_drifts.unshift({
        at: stamp,
        endpoint: d.endpoint,
        is_new_endpoint: Boolean(d.is_new_endpoint),
        added_keys: (d.added_keys ?? []).slice(0, 12),
      });
    }
  }
  vault.recent_drifts = vault.recent_drifts.slice(0, MAX_DRIFTS);

  vault.sessions_ingested += 1;
  vault.last_ingested_at = stamp;

  return {
    new_shapes: newShapes,
    updated_shapes: updatedShapes,
    new_refs: newRefs,
    added_mutations: addedMutations,
  };
}

function buildSummaryMarkdown(vault: MasterVault): string {
  const entries = Object.values(vault.catalog);
  const endpoints = new Map<string, { method: string; kind: string; count: number; bytes: number; shapes: number }>();

  let tickCount = 0;
  let tickShapes = 0;
  let tickBytes = 0;

  for (const e of entries) {
    if (e.endpoint.endsWith('/api/combat/tick')) {
      tickCount += e.sample_count;
      tickShapes += 1;
      tickBytes += e.total_bytes;
      continue;
    }
    const key = `${e.method}|${e.endpoint}`;
    const cur = endpoints.get(key) ?? { method: e.method, kind: e.kind, count: 0, bytes: 0, shapes: 0 };
    cur.count += e.sample_count;
    cur.bytes += e.total_bytes;
    cur.shapes += 1;
    endpoints.set(key, cur);
  }

  const lines: string[] = [
    '# AetherLens Vault — Master Summary',
    `- **Sessions merged:** ${vault.sessions_ingested}`,
    `- **Last ingest:** ${vault.last_ingested_at ?? 'never'}`,
    `- **Unique shapes:** ${entries.length} (${endpoints.size + (tickShapes > 0 ? 1 : 0)} endpoints)`,
    `- **Snapshots:** ${vault.mutation_snapshots.length} mutations · ${Object.keys(vault.reference_tables).length} reference tables`,
  ];

  if (Object.keys(vault.meta).length > 0) {
    lines.push(
      `- **Meta:** ${Object.entries(vault.meta)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')}`
    );
  }

  if (vault.recent_drifts.length > 0) {
    lines.push('', '## Recent Key Drift / New Endpoints');
    for (const d of vault.recent_drifts.slice(0, 20)) {
      const tag = d.is_new_endpoint ? 'NEW' : `+${d.added_keys.length}`;
      const keys = d.added_keys.length ? ` (${d.added_keys.slice(0, 8).join(', ')})` : '';
      lines.push(`- [${tag}] \`${d.endpoint}\`${keys}`);
    }
  }

  lines.push(
    '',
    '## Endpoints (combat/tick collapsed)',
    '| Method | Shapes | Count | Bytes | Endpoint |',
    '| --- | ---: | ---: | ---: | --- |'
  );
  if (tickShapes > 0) {
    lines.push(`| GET | ${tickShapes} | ${tickCount} | ${tickBytes} | \`https://idlearc.com/api/combat/tick\` *(collapsed)* |`);
  }

  const sorted = [...endpoints.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [key, v] of sorted) {
    const ep = key.slice(key.indexOf('|') + 1);
    lines.push(`| ${v.method} | ${v.shapes} | ${v.count} | ${v.bytes} | \`${ep}\` |`);
  }

  return lines.join('\n') + '\n';
}

const vault = loadVault();
if (!INGEST_KEY) {
  console.warn('[aetherlens-vault] WARNING: INGEST_KEY is unset; endpoints are open until configured.');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, sessions: vault.sessions_ingested, shapes: Object.keys(vault.catalog).length }));
    return;
  }

  if (!isAuthorized(req, url)) {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/ingest') {
    try {
      const payload = await readJsonBody(req);
      if (!payload || typeof payload !== 'object') {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'invalid_json' }));
        return;
      }
      const delta = mergeExport(vault, payload);
      saveVault(vault);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, sessions: vault.sessions_ingested, ...delta }));
    } catch (err) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: (err as Error).message }));
    }
    return;
  }

  if (req.method === 'GET' && url.pathname === '/master') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(vault));
    return;
  }

  if (req.method === 'GET' && url.pathname === '/summary') {
    res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
    res.end(buildSummaryMarkdown(vault));
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[aetherlens-vault] listening on :${PORT} (data dir: ${DATA_DIR})`);
});
