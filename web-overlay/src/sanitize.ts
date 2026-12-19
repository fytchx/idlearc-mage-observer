const ALLOWED_KEYS = new Set(['session_stats']);

const SECRET_KEY_RE =
  /(token|auth|authorization|pass(word)?|secret|cookie|session|email|jwt|apikey|api_key|bearer|credential|uid|user_?id|device_?id|fcm|xsrf|csrf|keylog|keystroke|key_?press|input_?log)/i;

const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export interface CorrelationMeta {
  profile_id?: string | number;
  character_id?: string | number;
  guild_id?: string | number;
  config_version?: string | number;
}

export const MAX_DEPTH = 10;
export const MAX_ARRAY = 80;
export const MAX_STRING = 800;

export function isAllowedHttpsOrigin(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl, typeof location !== 'undefined' ? location.href : 'https://idlearc.com');
    const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' && (host === 'idlearc.com' || host.endsWith('.idlearc.com'));
  } catch {
    return false;
  }
}

export function isAllowedWsOrigin(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    return u.protocol === 'wss:' && (host === 'idlearc.com' || host.endsWith('.idlearc.com'));
  } catch {
    return false;
  }
}

export function sanitizeString(value: string): string {
  const trimmed = value.trim();
  if (JWT_RE.test(trimmed)) return '[REDACTED_JWT]';
  const redacted = value.replace(EMAIL_RE, '[REDACTED_EMAIL]');
  if (redacted.length > MAX_STRING) {
    return `${redacted.slice(0, MAX_STRING)}…[+${redacted.length - MAX_STRING}]`;
  }
  return redacted;
}

export function sanitize(input: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') return sanitizeString(input);
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (typeof input === 'bigint') return input.toString();
  if (typeof input === 'function' || typeof input === 'symbol') return `[${typeof input}]`;

  if (depth >= MAX_DEPTH) return '[MAX_DEPTH]';
  if (typeof input !== 'object') return String(input);
  if (seen.has(input)) return '[CIRCULAR]';
  seen.add(input);

  if (Array.isArray(input)) {
    const out = input.slice(0, MAX_ARRAY).map((item) => sanitize(item, depth + 1, seen));
    if (input.length > MAX_ARRAY) out.push(`[+${input.length - MAX_ARRAY} items]`);
    return out;
  }

  if (input instanceof ArrayBuffer) return `[ArrayBuffer ${input.byteLength}B]`;
  if (ArrayBuffer.isView(input)) return `[TypedArray ${input.byteLength}B]`;

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (!ALLOWED_KEYS.has(key.toLowerCase()) && SECRET_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = sanitize(val, depth + 1, seen);
    }
  }
  return out;
}

export function extractCorrelationMeta(raw: unknown, target: CorrelationMeta = {}): CorrelationMeta {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return target;
  const obj = raw as Record<string, unknown>;

  const pickScalar = (v: unknown): string | number | undefined =>
    typeof v === 'number' || (typeof v === 'string' && v.length > 0 && v.length <= 64) ? v : undefined;

  if (target.profile_id === undefined) {
    target.profile_id = pickScalar(obj.profile_id ?? obj.profileId);
  }
  if (target.character_id === undefined) {
    target.character_id = pickScalar(obj.character_id ?? obj.characterId);
  }
  if (target.guild_id === undefined) {
    const guild = obj.guild && typeof obj.guild === 'object' ? (obj.guild as Record<string, unknown>) : null;
    target.guild_id = pickScalar(obj.guild_id ?? obj.guildId ?? guild?.id);
  }
  if (target.config_version === undefined) {
    target.config_version = pickScalar(obj.config_version ?? obj.configVersion);
  }
  return target;
}

export function normalizeEndpoint(rawUrl: string): string {
  try {
    const u = new URL(rawUrl, typeof location !== 'undefined' ? location.href : 'https://idlearc.com');
    const path = u.pathname
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:uuid')
      .replace(/\/[0-9a-f]{16,}(?=\/|$)/gi, '/:hex')
      .replace(/\/\d+(?=\/|$)/g, '/:id');
    return `${u.origin}${path}`;
  } catch {
    return rawUrl.split('?')[0].slice(0, 140);
  }
}

export function safeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return cleaned.slice(0, 120) || 'aetherlens-collector.json';
}

function buildSchemaSkeleton(val: unknown, depth = 0): string {
  if (val === null) return 'null';
  if (val === undefined) return 'undef';
  const t = typeof val;
  if (t !== 'object') return t;
  if (depth >= 4) return 'obj';
  if (Array.isArray(val)) {
    if (val.length === 0) return 'arr[]';
    return `arr[${buildSchemaSkeleton(val[0], depth + 1)}]`;
  }
  const keys = Object.keys(val as Record<string, unknown>).sort();
  return `{${keys.map((k) => `${k}:${buildSchemaSkeleton((val as Record<string, unknown>)[k], depth + 1)}`).join(',')}}`;
}

/**
 * Deterministic 32-bit FNV-1a hex hash of the payload's recursive key/type skeleton.
 * Different numeric values with the same structure hash identically so combat ticks
 * collapse to 1 example per unique shape.
 */
export function computeSchemaHash(data: unknown): string {
  const skeleton = buildSchemaSkeleton(data);
  let h = 0x811c9dc5;
  for (let i = 0; i < skeleton.length; i++) {
    h ^= skeleton.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function collectKeyPaths(data: unknown, prefix = '', depth = 0, out = new Set<string>()): Set<string> {
  if (!data || typeof data !== 'object' || depth >= 3) return out;
  if (Array.isArray(data)) {
    if (data.length > 0 && typeof data[0] === 'object') {
      collectKeyPaths(data[0], `${prefix}[]`, depth + 1, out);
    }
    return out;
  }
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    out.add(path);
    if (out.size >= 200) return out;
    if (v && typeof v === 'object') {
      collectKeyPaths(v, path, depth + 1, out);
    }
  }
  return out;
}
