# Mobile Performance Checklist

- [ ] Starts completely idle (`startPaused: true`) on launch.
- [ ] Zero `backdrop-filter` blur or `requestAnimationFrame` loops in the overlay.
- [ ] Static assets (`.wasm`, `.js`, `.css`, images, fonts, audio) and chat endpoints skipped in `net-tap.ts`.
- [ ] `raw_events` capped at 400 rows; `build_diffs` capped at 150 rows.
- [ ] OTA `observer.js` refresh runs asynchronously with 4s timeout and safe bundled fallback.
