# Samsung Galaxy A15 Performance & Battery Checklist

- [ ] `raw_events` capped at **400 rows** (oldest evicted automatically).
- [ ] HUD DOM refresh throttled to **max 2 Hz** (500 ms timer, paused when hidden or closed).
- [ ] Static assets (`.wasm`, `.js`, `.css`, images, fonts, audio) skipped in `net-tap.ts`.
- [ ] Binary `Blob` frames slice only the **first 32 bytes**.
- [ ] Flutter Semantics stays **OFF** by default (manual tap on **Read Labels** only).
- [ ] Set Android **App Info → Battery → Unrestricted** for IdleArc Observer during long sessions.
- [ ] Disable Samsung **Put unused apps to sleep** for IdleArc Observer if needed.
- [ ] Verify WebView `Skwasm` / `CanvasKit` FPS and thermals during M0 before adding M2–M4 UI.
