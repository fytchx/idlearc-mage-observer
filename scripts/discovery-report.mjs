#!/usr/bin/env node
// Usage: node scripts/discovery-report.mjs idlearc-discovery-*.json [more.json ...] > docs/DISCOVERY-NOTES.generated.md
// Reads Discovery exports (already sanitized by the overlay) and prints a markdown
// endpoint inventory to paste into docs/DISCOVERY-NOTES.md. Read-only; no network.
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Pass one or more idlearc-discovery-*.json files.');
  process.exit(1);
}

const merged = new Map();
let total = 0;
for (const f of files) {
  const snap = JSON.parse(readFileSync(f, 'utf8'));
  total += snap.totalEvents ?? 0;
  for (const e of snap.endpoints ?? []) {
    const m = merged.get(e.key) ?? { ...e, count: 0, totalBytes: 0, topKeys: [], payloadTypes: [] };
    m.count += e.count;
    m.totalBytes += e.totalBytes;
    m.topKeys = [...new Set([...m.topKeys, ...(e.topKeys ?? [])])].slice(0, 20);
    m.payloadTypes = [...new Set([...m.payloadTypes, ...(e.payloadTypes ?? [])])];
    m.sample = e.sample ?? m.sample;
    merged.set(e.key, m);
  }
}

const rows = [...merged.values()].sort((a, b) => b.count - a.count);
console.log(`# Discovery Notes (generated)\n`);
console.log(`Files: ${files.length} · events: ${total} · unique endpoints: ${rows.length}\n`);
console.log('| Endpoint | Count | Avg bytes | Payload | Top keys |');
console.log('|---|---:|---:|---|---|');
for (const r of rows) {
  const avg = r.count ? Math.round(r.totalBytes / r.count) : 0;
  console.log(`| \`${r.key}\` | ${r.count} | ${avg} | ${r.payloadTypes.join('/')} | ${r.topKeys.join(', ')} |`);
}
console.log('\n## Samples (sanitized)\n');
for (const r of rows.slice(0, 25)) {
  console.log(`### ${r.key}\n\n\`\`\`json\n${JSON.stringify(r.sample, null, 2)?.slice(0, 1500)}\n\`\`\`\n`);
}
