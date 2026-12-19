# AetherLens Vault (Minimal Railway Service)

Single-service capture vault that merges sanitized `aetherlens-collector-*.json` exports into one persistent `master-s3.json` and exposes a clean `/summary` Markdown digest with `combat/tick` collapsed.

## Deploy on Railway
1. Push this folder to a GitHub repo and connect it as a new Railway service.
2. Attach a **Volume** mounted at `/data`.
3. Set environment variables:
   - `INGEST_KEY` = any strong random secret string
   - `DATA_DIR` = `/data` (default)

## Push latest capture from Termux
```bash
export AL_KEY="your-ingest-key"
export AL_URL="https://your-service.up.railway.app"
alias alpush='curl -sf -X POST -H "Authorization: Bearer $AL_KEY" -H "Content-Type: application/json" --data-binary @"$(ls -t ~/storage/downloads/IdleArcObserver/*.json | head -n1)" "$AL_URL/ingest"'
alpush
```

## Endpoints
- `GET /health` — public health check
- `POST /ingest` — merge a collector JSON export (Bearer `INGEST_KEY`)
- `GET /master` — full merged JSON vault (Bearer `INGEST_KEY` or `?key=`)
- `GET /summary` — compact Markdown digest with `combat/tick` collapsed (Bearer `INGEST_KEY` or `?key=`)
