# AetherLens — Collector Only

Minimal, zero-bloat, passive capture client for Android WebView.
No optimizers, no relays, no OTA updaters, no collab pages.

## Safety & Scope
- Strictly passive / read-only (`response.clone()`, XHR `load` `{ once: true }`, incoming `WebSocket` `Proxy`).
- Origin-locked to `https://idlearc.com` and `https://*.idlearc.com` (`wss://ws.idlearc.com/app/JYEHc9aDLe`).
- Recursive sanitization before storage/export: redacts auth, cookies, tokens, JWTs, emails, and keylogs while allowlisting `session_stats`. Non-secret correlation IDs (`profile_id`, `character_id`, `guild_id`, `config_version`) live in `meta`.

## Exports
- **Clipboard**: concise Markdown summary.
- **`Download/IdleArcObserver/*.json`**: full `aetherlens-collector-v1` export (`meta`, `stats`, `endpoint_catalog`, `diffs_vs_prior`, `mutation_snapshots`, `reference_tables`).
- **`Download/IdleArcObserver/*.md`**: Markdown session summary with key drift vs prior export.

## Commands
```bash
npm run typecheck
npm test
npm run build:overlay
```
