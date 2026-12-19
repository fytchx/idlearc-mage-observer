# AetherLens

Lightweight, personal-use Android WebView shell with passive telemetry capture, local `IndexedDB` persistence, and a deterministic 6-axis stat-diff engine.

## Principles
- **Strictly passive & read-only:** Never modifies, delays, blocks, or replays requests; never synthesizes user input.
- **Zero credential capture:** Recursive key/value sanitizer runs before storage, clipboard copy, or file export.
- **Idle-first low-spec UI:** Native rounded bottom bar (`40dp`), starts completely idle on launch, zero GPU blur overhead.
- **In-place updates & OTA overlay:**
  - Set `ANDROID_KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` in repository Secrets once so APK builds install in-place without uninstalling.
  - Background OTA updater refreshes `observer.js` automatically on launch from the bundled fallback.

## Build & test
```bash
npm install
npm run typecheck
npm test
npm run build:overlay
```

## Export directory
Backups are written without storage permissions to `Download/AetherLens/`.
