# Discovery Notes (Populate After M1 Capture)

Export `idlearc-discovery-*.json` from **Tools → Export Discovery** after playing normally through:
1. Login & initial load
2. Active combat (normal + Magic + Rare + pack fight)
3. Gear / Trinket / Socket gem inspect
4. Pet Evolution / Hatch screen
5. Class Skills & Star Map screens

Document verified endpoints, frame types (`json` vs `binary HEX`), and anonymized field schemas here **before** populating `web-overlay/src/adapters/s3-live-adapter.ts`.

## M2 workflow
1. Play normally and export from **Tools → Export Discovery** (files land in Downloads).
2. `node scripts/discovery-report.mjs idlearc-discovery-*.json > docs/DISCOVERY-NOTES.generated.md`
3. Copy verified endpoints and schemas into this file.
4. Add a rule per verified endpoint to `S3_RULES` in `web-overlay/src/adapters/s3-live-adapter.ts` with a test.
