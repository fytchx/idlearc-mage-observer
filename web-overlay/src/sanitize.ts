const ALLOWED_KEYS = new Set(['session_stats']);
const SECRET_KEY_RE =
  /(token|auth|pass(word)?|secret|cookie|session|email|jwt|apikey|api_key|bearer|credential|uid|user_?id|device_?id|fcm)/i;
const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export const MAX_DEPTH = 6;
export const MAX_ARRAY = 25;
export const MAX_STRING = 600;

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

  if (input instanceof ArrayBuffer) {
    return `[ArrayBuffer ${input.byteLength}B]`;
  }
  if (ArrayBuffer.isView(input)) {
    return `[TypedArray ${input.byteLength}B]`;
  }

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

export function safeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return cleaned.slice(0, 120) || 'idlearc-export.json';
}

export function normalizeEndpoint(rawUrl: string): string {
  try {
    const u = new URL(rawUrl, typeof location !== 'undefined' ? location.href : 'https://idlearc.com');
    const path = u.pathname
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:uuid')
      .replace(/\/[0-9a-f]{20,}(?=\/|$)/gi, '/:hex')
      .replace(/\/\d+(?=\/|$)/g, '/:id');
    return `${u.origin}${path}`;
  } catch {
    return rawUrl.split('?')[0].slice(0, 120);
  }
}
