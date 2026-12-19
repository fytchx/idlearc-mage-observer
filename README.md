# AetherLens

Lightweight, personal-use Android WebView shell with passive telemetry capture, local `IndexedDB` persistence, and a deterministic 6-axis stat-diff engine.

## Principles
- **Strictly passive & read-only:** Never modifies, delays, blocks, or replays requests; never synthesizes user input.
- **Zero credential capture:** Recursive key/value sanitizer runs before storage, clipboard copy, or file export.
- **Idle-first low-spec UI:** Native rounded bottom bar (`40dp`), starts completely idle on launch, zero GPU blur overhead.
- **In-place updates & OTA overlay:**
  - Background OTA updater refreshes `observer.js` automatically on launch from the bundled fallback.

## Build & test
```bash
npm install
npm run typecheck
npm test
npm run build:overlay
```

## Release signing and in-place updates

The APK's Android application ID is `xyz.arcanacompanion.idlearcobserver`. Keep it unchanged, and keep the release keystore created below: Android only installs an update over an existing app when both the application ID and signing certificate match. A previous APK signed with a different key must be uninstalled once before installing this new signing identity. Since no signing key is currently configured, this first signed APK will establish the update baseline.

Generate and securely back up a release keystore locally **once** (do not commit it):

```bash
keytool -genkeypair -v -keystore aetherlens-release.jks -alias aetherlens -keyalg RSA -keysize 4096 -validity 10000
```

In the repository's **Settings → Secrets and variables → Actions**, add these repository secrets:

- `ANDROID_KEYSTORE_BASE64`: the keystore file encoded as one base64 string (`base64 -w 0 aetherlens-release.jks` on Linux; `base64 -i aetherlens-release.jks | tr -d '\n'` on macOS).
- `KEYSTORE_PASSWORD`: the password entered for the keystore.
- `KEY_PASSWORD`: the password entered for the key (it may be the same).

Add this repository variable (not a secret) with the alias used above:

- `ANDROID_KEY_ALIAS`: `aetherlens`

After these are set, each workflow build produces a signed release APK. Its version code increases with the GitHub Actions workflow run number. Keep a secure offline backup of the keystore and passwords; losing them prevents future in-place updates.

## Export directory
Backups are written without storage permissions to `Download/AetherLens/`.
