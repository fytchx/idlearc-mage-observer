# Discovery Notes (Populate After M1 Capture)

Export `idlearc-discovery-*.json` from **Tools → Export Discovery** after playing normally through:
1. Login & initial load
2. Active combat (normal + Magic + Rare + pack fight)
3. Gear / Trinket / Socket gem inspect
4. Pet Evolution / Hatch screen
5. Class Skills & Star Map screens

Document verified endpoints, frame types (`json` vs `binary HEX`), and anonymized field schemas here **before** populating `web-overlay/src/adapters/s3-live-adapter.ts`.
