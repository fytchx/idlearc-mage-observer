# AetherLens & IdleArc Season 3 — Master AI Handoff

**Last updated:** 2026-12-19  
**Owner:** `fytchx` (Android-only developer, Samsung Galaxy A15, Termux → GitHub Actions)  
**Target game:** *IdleArc* Season 3 (`https://idlearc.com/app/`) — pure **AD Mage** run

This repository (`aetherlens-vault`) serves two jobs:
1. **Minimal Railway Capture Vault** (`src/server.ts`) — ingests sanitized `aetherlens-collector-*.json` exports via `POST /ingest`, deduplicates shapes into `DATA_DIR/master-s3.json`, and exposes `/summary` with `combat/tick` collapsed.
2. **Self-contained AI handoff** — everything done across the last 24 hours, all verified Season 3 data/formulas, and open tasks so any AI can jump in immediately with zero re-explaining.

---

## 1. Repositories & Ecosystem

| Repo | Purpose | Key Status |
| --- | --- | --- |
| `fytchx/idlearc-mage-observer` | **AetherLens** Android WebView passive collector (`xyz.arcanacompanion.idlearcobserver`) | Collector-only v2 built & packaged (`aetherlens-collector-v2.zip`) |
| `fytchx/Arcana-lite` | Community companion site (`https://fytchx.github.io/Arcana-lite/`) + password-gated S3 Mage playbook (`/private/mage-s3/`) | v2 Mage playbook delivered (`arcana-lite-mage-s3-v2.zip`), encrypted via PBKDF2 SHA-256 + AES-GCM-256 |
| `fytchx/aetherlens-vault` | This repo — Railway capture vault + master AI handoff docs | Ready to deploy (`NIXPACKS`, Volume at `/data`, `INGEST_KEY` env var) |

---

## 2. Non-Negotiable Constraints & Preferences

- **Strictly passive & on-device:** AetherLens uses `response.clone()`, XHR `load` (`{ once: true }`), and a WebSocket Proxy. Origin-locked to `https://idlearc.com` and `https://*.idlearc.com` (and `wss://ws.idlearc.com/app/JYEHc9aDLe`).
- **No bots / no remote auth:** Never run headless browsers or direct API polling scripts using live IdleArc cookies/JWTs on Railway. Auth/cookies/tokens/JWTs/emails/keylogs are recursively redacted before storage or export; `session_stats` is allowlisted.
- **No bloat in AetherLens APK:** No optimizers, no relays, no OTA updaters, no collab pages inside the app. Large media (`IdleArc-Game-Images.zip`, >45 MiB) stays **out** of the APK and is served locally from app-external storage.
- **Termux rule:** Never suggest `unset LD_PRELOAD` in Termux.
- **Tone & workflow:** Concise, direct, zero fluff. Always verify `npm run typecheck`, `npm test`, and `npm run build:overlay` before shipping AetherLens changes.

---

## 3. Completed in the Last 24 Hours (2026-12-18 → 2026-12-19)

### Engineering
1. **Arcana-lite S3 Mage Playbook v2 (`arcana-lite-mage-s3-v2.zip`):**
   - Verified `node --check` on `scripts/encrypt-mage-spec.mjs`, `private/mage-s3/app.js`, `private/mage-s3/sw.js`.
   - `npm run check` passed (`10 registry entries OK`).
   - Verified PBKDF2 + AES-GCM round-trip decrypts `trees=3 skills=30 presets=4 sections=6`.
   - Included raw spec copy here at `data/mage-s3.raw.json` and `data/mage_skills_raw.json`.
2. **Pivoted AetherLens to Collector-Only (`aetherlens-collector.zip`):**
   - Stripped `engine/`, `hud/`, `adapters/`, OTA updater, and collab/diffs views.
   - Added `endpoint_catalog` (schema hash, sample count, 1 example per unique shape), mutation/reference snapshot capture, key-drift diffs vs prior export, throttled IndexedDB batch flushing, and clipboard + `Download/IdleArcObserver/*.json` + `*.md` export.
   - Fixed CI build error (`TS2307` on leftover `community-harvester.ts` / `semantics-reader.ts`).
   - Cleaned up stale `engine/` globs in `tsconfig.json`.
3. **Added Passive Upgrade-Ready Ping (`aetherlens-collector-upgrade-ping.zip` → merged into `v2`):**
   - `web-overlay/src/upgrade-ping.ts`: seeds silently from `GET /api/forge/options`, refreshes on `POST`/`PUT /api/forge/*` mutations, updates live from `GET /api/combat/tick` (`attacks[].rewards.userGold`, `attacks[].rewards.materials_credited` with fallback to `materialsDropped[]`).
   - Fires native Android `UPGRADE_READY` notification chime (channel `aetherlens_upgrade_ping`, 60s per-slot cooldown, `POST_NOTIFICATIONS` on Android 13+).
   - Verified: `tsc --noEmit` (0 errors), `vitest` (7/7 passed), `observer.js` (`19.66 kB` / `7.41 kB` gzipped).
4. **Added Foreground Service & Preloaded Local Assets (`aetherlens-collector-v2.zip`):**
   - `MonitorForegroundService.kt` (`foregroundServiceType="specialUse"`): keeps WebView ticking passively in the background on Samsung One UI when `Monitor` is enabled.
   - `LocalAssetInterceptor.kt`: intercepts `https://*.idlearc.com/` image requests (`.webp`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.svg`) from `Android/data/xyz.arcanacompanion.idlearcobserver/files/assets/` with zero storage permissions, CORS headers, and relative-path + basename fallback. Shows `READY · <N>img` once indexed.
5. **Scaffolded Minimal Railway Capture Vault (`aetherlens-vault.zip`):**
   - Zero-runtime-dependency Node/TypeScript HTTP server (`src/server.ts`) with `/health`, `/ingest`, `/master`, and `/summary` (collapsing `combat/tick` to a single row).

### Live Data Captured & Analyzed
- Parsed live exports from **2026-12-19T06:59:44Z**, **09:50:14Z**, and **12:33:18Z** plus Forge screen recording `1000079465.mp4` (86s).
- Confirmed exact **T3 Forge formula**, **all 79 materials**, **all 14 biomes**, **rune grid expansion milestones**, **Rare vs Epic 10/10 set bonuses**, **pet signatures (`sig_crow`, `sig_mr_frog`, `sig_byczku`)**, and **exact `combat/tick` drop fields**.
- See `docs/S3_DATA_COMPENDIUM.md` for all verified numbers and `docs/ML45_EVALUATION_BRIEF.md` for the ML 45+ progression evaluation prompt.

---

## 4. What Needs to Be Done Next

### High Priority (Immediate)
1. **Deploy Railway Vault:** Attach Volume at `/data`, set `DATA_DIR=/data` and `INGEST_KEY=<secret>`, generate HTTPS domain, verify `/health` and `/summary`.
2. **Ingest the two existing phone exports into Railway (or `data/exports/`):**
   - `~/storage/downloads/IdleArcObserver/aetherlens-collector-2026-12-19T09-50-14-339Z.json` (~1.38 MB)
   - `~/storage/downloads/IdleArcObserver/aetherlens-collector-2026-12-19T12-33-18-421Z.json` (~2.38 MB)
3. **Install AetherLens v2 APK & preload `IdleArc-Game-Images.zip`** into `Android/data/xyz.arcanacompanion.idlearcobserver/files/assets/`.
4. **Run the ML 45+ evaluation** using `docs/ML45_EVALUATION_BRIEF.md`.

### Collector & Data Collection Follow-Ups
- **Remove truncation caps** on non-tick endpoints (`MAX_DEPTH`, `MAX_ARRAY`, `MAX_STRING`, `MAX_CATALOG_ENTRIES`, `MAX_MUTATION_SNAPSHOTS`) and collapse `GET /api/combat/tick` in AetherLens's local `.md` export summary so rare endpoints don't fall off row 50.
- **Capture missing S3 data at ML 45+:**
  - Full **T4 (Epic)** Forge cost curve (gold, Epic materials, fail %, refund %) and **T3 → T4** tier-up outcomes.
  - Remaining **Season 3 pet signature effects (`sig_*`)** beyond Crow, Mr. Frog, and Byczku.
  - **Frozen Peaks (`ML 45`)** and **Elemental Conflux (`ML 30`)** monster tables & drop rates.
  - Full **Constellations / Star Map** preview & apply payloads (`POST /api/constellations/preview`, `/apply`).
  - **Tower** (`GET /api/tower/status`, `POST /api/tower/attempt`) and **Raids** (`GET /api/raids/status`) progression rewards.
  - Verify whether `GET /api/forge/options` returns a live balance/cost shape matching `UpgradePingTracker`'s field names after the first live background test on Galaxy A15.
- **Optional Vault enhancement:** Add a one-tap `Sync` button in AetherLens that POSTs sanitized exports straight to `/ingest` instead of using Termux `alpush`.

---

## 5. Repo Map

- `src/server.ts` — Railway vault server (`/health`, `/ingest`, `/master`, `/summary`)
- `HANDOFF.md` — this master briefing
- `docs/S3_DATA_COMPENDIUM.md` — structured verified Season 3 numbers, formulas & endpoints
- `docs/ML45_EVALUATION_BRIEF.md` — focused evaluation prompt & baseline snapshot for ML 45+
- `docs/AI-HANDOFF-SEASON-3.md` — prior Arcana-lite Season 3 handoff
- `docs/SEASON-3-REFERENCE.md` — Arcana-lite Season 3 reference doc
- `docs/A15-PERF-CHECKLIST.md` — Galaxy A15 WebView performance checklist
- `data/mage-s3.raw.json` — raw Mage S3 playbook data (3 trees, 30 skills, 4 presets, 6 sections)
- `data/mage_skills_raw.json` — raw Mage skill dump from IdleArc planner
- `data/exports/` — drop sanitized `aetherlens-collector-*.json` exports here if committing snapshots manually
