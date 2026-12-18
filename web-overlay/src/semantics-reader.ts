import { sanitizeString } from './sanitize';

export interface SemanticsSnapshot {
  capturedAt: number;
  hostFound: boolean;
  count: number;
  labels: string[];
}

const MAX_NODES = 200;

/**
 * Strictly on-demand Flutter accessibility semantics reader.
 * Never activates or leaves semantics enabled continuously (preserves A15 GPU budget).
 */
export function readScreenLabels(): SemanticsSnapshot {
  const host = document.querySelector('flt-semantics-host');
  if (!host) {
    return { capturedAt: Date.now(), hostFound: false, count: 0, labels: [] };
  }

  const nodes = host.querySelectorAll('[aria-label]');
  const seen = new Set<string>();
  const labels: string[] = [];

  for (let i = 0; i < nodes.length && labels.length < MAX_NODES; i++) {
    const raw = nodes[i].getAttribute('aria-label');
    if (!raw) continue;
    const cleaned = sanitizeString(raw.trim());
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    labels.push(cleaned);
  }

  return {
    capturedAt: Date.now(),
    hostFound: true,
    count: labels.length,
    labels,
  };
}
