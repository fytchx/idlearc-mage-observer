# IdleArc Mage Observer (M0 + M1 + M2 engine)

Personal-use, strictly passive, read-only Android WebView launcher around `https://idlearc.com/app/` with a lightweight Shadow-DOM Discovery overlay (`observer.js`) and zero-permission Downloads export.

> **Keep this repository private.** It is built for single-account personal telemetry and Season 3 verification—zero input automation, zero traffic tampering, and zero credential capture.

## Hard safety invariants
- **Strictly passive & read-only:** `fetch` uses `response.clone()`, `XMLHttpRequest` uses `{ once: true }` `load`, and `WebSocket` uses a `Proxy` with a passive `message` listener dispatched via `queueMicrotask`.
- **Recursive secret redaction:** Every stored or exported payload passes through `sanitize.ts` (redacts tokens, auth, passwords, cookies, sessions, emails, JWTs, API keys, UIDs).
- **Kill switch:** Tap the corner pill → **Tools** → **Pause** (stops recording) or **Detach Observer** (restores native APIs and removes the HUD).
- **Origin-locked:** Injection and `IdleArcNative` bridge are locked strictly to `https://idlearc.com` and `https://*.idlearc.com`.

## Google Sign-In caveat
Google blocks OAuth inside embedded Android WebViews (`403 disallowed_useragent`). Do **not** spoof desktop User-Agents. Use Email + Password login inside the launcher.

## Build & test (local or CI)
```bash
npm install
npm run typecheck
npm test
npm run build:overlay
```
Every push to `main` triggers `.github/workflows/build-apk.yml` (Node 22 + JDK 17 + Gradle 9.4.1 + AGP 9.2.1) and publishes an installable `.apk` artifact under **Actions → Artifacts**.

## Milestones completed in this scaffold
- **M0:** AGP 9.2.1 Kotlin shell (`MainActivity`, `WebViewConfigurator`, `ObserverBridge`, `ExportManager`, `ExternalLinks`), CI YAML.
- **M1:** Passive `net-tap.ts`, `sanitize.ts`, on-demand `semantics-reader.ts`, `IndexedDB` ring buffer (400 rows), `DiscoveryAdapter`, `S3LiveAdapter` stub, Shadow-DOM draggable pill + 5-tab portrait drawer.
- **M2 (engine):** Rule-driven `s3-live-adapter.ts` (ships with zero rules, wired into the net tap) and `scripts/discovery-report.mjs` to turn discovery exports into an endpoint inventory.
- **M2 (still needs your data):** Export `idlearc-discovery-*.json` from real Season 3 play, run `node scripts/discovery-report.mjs idlearc-discovery-*.json`, paste the result into `docs/DISCOVERY-NOTES.md`, then add verified rules to `S3_RULES`.
