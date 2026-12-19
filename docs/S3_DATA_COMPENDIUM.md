# IdleArc Season 3 — Verified Data Compendium

All figures below were extracted from live AetherLens collector exports on **2026-12-19** (`character_id: 76230`, `guild_id: 746`, `PDX`) and the Forge capture video (`1000079465.mp4`). Nothing is extrapolated.

---

## 1. Current Character Snapshot (2026-12-19T12:33:18Z)

- **Level / Monster Level:** Lv `31` / ML `37`
- **Ranking:** `#34` of `1,580` (`gear_score: 201`)
- **Damage Pool Split:** **`91.24%` Attack** / **`8.76%` Pet** / **`0%` Retaliation**
- **Attack Damage:** `5,750–7,792` (`additiveMultiplier: 2.501`, `multiplicativeProduct: 5.6552`)
- **Pet Damage:** `petDamageFinalAvg: 644.97` (`petDamageTrueMultiplier: 2.41`)
- **Crit & Multi-hit:** `71.0%` CC · `137%` CD · `14.8%` DH · `31.9%` DD

### Complete 10/10 Gear Set Bonuses
- **Rare (current 10/10):** `+6% AD / +6% Pet / +6% Ret / +1% CC / +4% HP / +3% DR`
- **Epic (next tier 10/10):** `+9% AD / +9% Pet / +9% Ret / +2% CC / +5% CD / +6% HP / +4% DR / +1% Dodge / +4% Gold / +4% XP`

---

## 2. Forge Upgrade Curves & Formulas

Every equipment slot shares the same upgrade cost per rank (verified via `1000079465.mp4`: Helmet `T3 +0→+1→+2`, Gloves `T3 +0→+1`).

### T3 (Rare, max `+14`, `fail_refund_pct: 0.3`)
- **Gold formula:** `gold_cost = 68 + 21 * level`
- **Verified rank points:**
  - `+0 → +1`: `68g`, `1` Mithril, `5%` fail (`5` Leech Gland, `4` Hydra Scale, `3` Scarab Carapace, `2` Grub's Eye)
  - `+1 → +2`: `89g`, `2` Mithril, `5%` fail (`5` Toad Venom Sac, `4` Giant's Tooth, `4` Scorpion Stinger, `3` Spider Fang)
  - `+4 → +5`: `152g`, `4` Mithril, `5%` fail (`6` Toad Venom Sac, `6` Hydra Scale, `4` Windswept Shard, `4` Ogre Bone)
  - `+6 → +7`: `194g`, `6` Mithril, `10%` fail (`7` Leech Gland, `7` Hydra Scale, `5` Scorpion Stinger, `5` Spider Fang)
  - `+8 → +9`: `236g`, `7` Mithril, `15%` fail (`8` Wraith Wisp, `8` Hydra Scale, `6` Sunite Crystal, `6` Heartwood Core)
  - `+10 → +11`: `278g`, `9` Mithril, `20%` fail (`9` Toad Venom Sac, `9` Hydra Scale, `7` Scarab Carapace, `7` Grub's Eye)
  - `+14` cap reference: `362g`, `12` Mithril, `30%` fail

### T2 (Uncommon, max `+9`) & Tier-Ups
- **T2 `+4 → +5`:** `33g`, `5` Steel, `0%` fail (`3` Sunite Crystal, `2` Windswept Shard, `2` Ogre Bone)
- **Tier-up T2 → T3:** `375g`, `2` Rare Essence, `8` Windswept Shard, `5` Djinn Essence, `3` Ogre Bone (`10%` fail)
- **Tier-up T3 → T4:** `1,500g`, `3` Epic Essence, `12` Hydra Scale, `8` Sprite Dust, `5` Windswept Shard (`20%` fail)

### Materials & Exchange
- **79 materials** cataloged (`id: 1..79`), including T7–T10 stones: `Abyssal Ember`, `Eternal Sigil`, `Primeval Core`, `Astral Catalyst`.
- **Material exchange example:** `30× Scorpion Stinger → 6× Toad Venom Sac` (5:1 ratio).

---

## 3. Runes, Awakening, Talismans, Gems & Trinkets

### Rune Grid Expansion Milestones
| Monster Level | Grid Size | Slots |
| ---: | :---: | ---: |
| 0 | 2×2 | 4 |
| 10 | 3×3 | 9 |
| 30 | 4×3 | 12 |
| **45** | **5×3** | **15** |
| 65 | 6×3 | 18 |
| 90 | 6×4 | 24 |
| 150 | 6×5 | 30 |
| 220 | 6×6 | 36 |
| 300 | 6×7 | 42 |

- **Rune shape efficiencies:** Small `0.80`, Wide/Tall `0.95`, Long/Tower `1.05`, Medium (2×2) `1.10`.
- **Rune dust costs:** `L1=226`, `L15=1,251` (refund `7,889`), `L19=2,040` (refund `13,957`), `L22=2,943` (refund `20,907`), `L23=3,326` (refund `23,850`).
- **Bulk drain:** Confirmed 100% refund (`71,213 / 71,213`).
- **Awakening gate:** Lv `25`, `1` core, `2,506g`.

### Talismans
- **Fury:** `L4→5 = 2,365 (32%)`, `L6→7 = 8,994 (20%)`
- **Spirit:** `L2→3 = 355 (60%)`, `L4→5 = 1,439 (32%)`

### Gems & Trinkets
- **Gem socket (Helmet #1):** unlock `1,493g`, upgrade `2,986g` (2.0×), bag max `12` (`500` Arcstone).
- **Trinket slots unlock:** ML `30` / `100` / `185` (`soft_cap: 24`).
- **Rare `Tithe` (`bonus_pct: 6`, `insight: 3`):** multiplied AD `+6%`, Pet `+5.7%`, HP `+5.6%`, `titheExpPercent: 6.23%`.

---

## 4. Pets — Verified Signatures & Mutations

- **`Crow` (`sig_crow`, rank 3):** `critical_damage: +7%`, `exp_gain: +8.4%`; Instinct **`lone_wolf`**: `attack_damage: +8%` (`met: true`).
- **`Mr. Frog` (`sig_mr_frog`, rank 4):** `pet_damage: +16.8%`, `critical_damage: +8.75%`.
- **`Byczku` (`sig_byczku`, rank 2):** `attack_damage: +7%`, `retaliation: +7%`.
- **Other observed mutations:**
  - `kin_fury` (rank 7): `attack_damage: +11.6%`
  - `kin_fang` (rank 2): `pet_damage: +4%`
  - `rainbow_heart` (rank 2): `max_health: +7.05%`, `units: 3`

*(Open gap: full Season 3 `sig_*` catalog is not publicly documented on patch notes or Fandom wiki — must be gathered via live captures.)*

---

## 5. All 14 Biomes (Unlock ML)

| Biome Slug | Unlock ML | Notes |
| --- | ---: | --- |
| `verdant_woods` | 0 | |
| `scorched_sands` | 10 | |
| `murky_depths` | 30 | |
| `elemental_conflux` | 30 | Special biome (`daily_shard_limit: 100`) |
| **`frozen_peaks`** | **45** | **Next major unlock milestone** |
| `shadow_realm` | 65 | |
| `infernal_pits` | 90 | |
| `elderwood` | 115 | |
| `glasslands` | 150 | |
| `drowned_abyss` | 185 | |
| `shattered_summit` | 220 | |
| `umbral_rift` | 260 | |
| `oblivions_crown` | 300 | |
| `the_convergence` | 350 | |

---

## 6. Discovered API Endpoints

- **Core / Combat / WebSocket:**
  - `GET /api/combat/tick` (drop fields: `attacks[].rewards.materials_credited`, `attacks[].rewards.materialsDropped[]`, `attacks[].rewards.userGold`)
  - `POST /api/combat/tick/select-monsters`
  - `POST /api/combat/tick/update-stats`
  - `wss://ws.idlearc.com/app/JYEHc9aDLe` (Pusher WS)
- **Gear, Forge & Crafting:**
  - `GET /api/forge/options` (reference table: costs, materials, tracks)
  - `POST /api/forge/upgrade-max/:track` (returns `upgrade_ready`, `awaken_ready`)
  - `GET /api/items-page/:id`, `GET /api/inventory`, `POST /api/items/mark-seen`, `POST /api/equip-item/:id`
  - `GET /api/crafting/reforge-eligible/:id`, `POST /api/crafting/reforge`, `GET /api/crafting/retype-options/:id`
- **Progression Systems:**
  - `GET /api/runes`
  - `GET /api/constellations`, `POST /api/constellations/preview`, `POST /api/constellations/apply`
  - `GET /api/pets`
  - `GET /api/tower/status`, `POST /api/tower/attempt`
  - `GET /api/raids/status`
  - `GET /api/goblin-invasion/status`
- **Social / Misc:**
  - `GET /api/guild`, `GET /api/ranking-data`, `GET /api/kill-effects`, `GET /api/push-preferences`, `PUT /api/account/featured-achievements`, `POST /api/friends/requests/:id/accept`

---

## 7. Known Gaps (Prioritize in Next Captures)
1. T4 (Epic) Forge rank cost curve (`+0..+max`), fail rates, and exact material tiers.
2. `frozen_peaks` (ML 45) monster tables, drops, and XP/gold scaling.
3. Full `sig_*` pet signature list beyond Crow, Mr. Frog, and Byczku.
4. Constellations (`preview`/`apply`) exact node bonuses and respec costs.
5. Tower & Raids reward tables and scaling.
