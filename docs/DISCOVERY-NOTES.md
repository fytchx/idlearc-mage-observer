# IdleArc Season 3 — Discovery Notes (Verified Live Capture)

**Captured:** `2026-12-18T22:40:17Z`  
**Session:** `1244s`, `1,720` events, `61` unique endpoints, `75` unique message shapes.  
**Transport:** 100% REST JSON (`/api/*`) + Pusher WebSocket (`wss://ws.idlearc.com/app/JYEHc9aDLe`, JSON events). Zero binary frames.

## Key Endpoints

### Combat & Stats
- `GET /api/combat/tick` — main combat heartbeat: `attacks[]`, `current_monster`, `pack`, `character_hp`, `max_health`, `execute_threshold_pct`, `current_biome_id`, `monster_level`, `session_stats` *(allowlist in `sanitize.ts` — currently redacted by `/session/i`!)*
  - `attacks[]`: `character_damage`, `pet_damage`, `damage_dealt`, `is_crit`, `is_double_damage`, `is_double_hit`, `hit_count`, `hits`, `is_shadow_echo`, `shadow_echo_damage`, `shadow_echo_cascaded`, `is_titanic_blow`, `is_magic_blast`, `is_perfect_shot`, `pet_double_strike`, `is_alpha_strike`, `damage_multiplier`, `was_dodged`
  - `pack`: `seq`, `size`, `target_slot`, `picked_slot`, `members[{ slot, alive, current_health, max_health, rarity, execute_immune }]`
- `POST /api/combat/tick/update-stats` — returns `snapshot { attack_speed, min_damage, max_damage, crit_chance }` and active `pack`
- `GET /api/combat/tick/selected-monsters`, `POST /api/combat/tick/select-monsters`, `POST /api/combat/tick/lock-monster`
- `POST /api/character/combat-stance` — `combat_stance` (`harmony`, `aggressive`, etc.)
- `GET /api/character/experience` — `level`, `experience`, `experienceIntoLevel`, `experienceForLevel`, `experienceRemaining`, `levelProgress`
- `GET /api/dashboard` — full character state (`characterClassName`, `activeCombatStance`, `activeCombatStanceHarmonyMax`, balances)

### Star Map (Constellations)
- `GET /api/constellations` — `map` (`version: 18`, `cells: { wide: 61, narrow: 60 }`, `chapters[{ c, stars, beacons, power }]`), `summary.bucket`, `summary.lines`, `crit_factors`, `presets`, `resets`
- `POST /api/constellations/preview` — **exact server `pool_split: { attack, pet, retaliation }`**, `now`, `builds`
- `POST /api/constellations/apply` — full updated `summary`, `stats`, `bonusStats`, `equipStats`

### Forge, Gear, Crafting & Biomes
- `GET /api/forge/options` — all 11 tracks with `upgrade_level`, `upgrade_tier`, `upgrade_awaken`, `failure_chance`, `pity_counter`, `pity_step`, `fail_refund_pct` (`0.3`), `drop_bonus_enhancement`, `player_materials`
- `POST /api/forge/upgrade-level/:track`, `upgrade-tier/:track`, `upgrade-max/:track`
- `GET /api/items-page/:page`, `POST /api/equip-item/:id`, `GET /api/crafting/options/:id`, `POST /api/crafting/select-affix/:id`, `POST /api/crafting/reroll-single-affix/:id/:slot`
- `GET /api/biomes`, `GET /api/biomes/:slug/monsters` — exact `stats_at_monster_level` (`hp`, `damage`, `experience`, `gold`) and `material`
- `GET /api/materials`, `POST /api/materials/exchange-monster-materials`

### Pets, Runes, Talismans, Tower, Guild
- `GET /api/pets`, `POST /api/equip-pet/:id`, `POST /api/sell-pet/:id`, `POST /api/pet/crack-egg`, `POST /api/pet/choose-hatch`
- `POST /api/pet-growth/:id/evolve`, `POST /api/pet-growth/drafts/:id/choose` — `growth` (`nature`, `quality`, `rank`, `step`, `step_cost`, `mutations`, `instinct`, `essence_fed`, `release_essence`), `pet_growth.team_totals`
- `GET /api/runes`, `POST /api/runes/:id/place`, `POST /api/runes/:id/unplace`, `POST /api/runes/grid/empty`, `POST /api/runes/bulk-upgrade`
- `GET /api/inventory` — `talismans`, `talismanPity`
- `GET /api/tower/status`, `POST /api/tower/attempt` — `attack_log`, `boss`, `outcome`
- `GET /api/guild`, `GET /api/guilds/:id` (`hall`), `GET /api/guild-boss/status`, `GET /api/raids/status`, `GET /api/goblin-invasion/status`

### WebSocket Events (`wss://ws.idlearc.com/app/JYEHc9aDLe`)
- `pusher:pong`
- `App\Events\MonsterLevelAdvanced`
- `App\Events\SeasonPassProgressed`
- `App\Events\GuildBossAttackOccurred`
- `App\Events\AscentPoolUpdated`
- `App\Events\AscentTierChanged`

## Verified Live Damage Bucket & Crossover Snapshot (Lv 17, ML 12–13)
- `pool_split`: **`attack: 0.7681` (76.8%) / `pet: 0.2319` (23.2%) / `retaliation: 0`** — pure `attack` beats `harmony` below the 30% pet share crossover.
- `attackDamageBreakdown`: `weapon + jewelryFlat + starFlat` → `additivePctSum` (`1.4725x`) → `multiplicativeProduct` (`1.5511x` → `1.6154x` after Crow pet mutation draft).
- `bonusStats.primaryStats` exact observed ratios:
  - `strength` (`32`): `physical_damage_percent: 24%` (`0.75%/STR`), `max_health_percent: 16%` (`0.5%/STR`), `retaliation_percent: 15.5%`
  - `dexterity` (`16`): `dodge_chance: 0.8%` (`0.05%/DEX`), `pet_damage_percent: 1.6%` (`0.1%/DEX`)
  - `intelligence` (`1`): `double_damage_chance: 0.2%`, `attack_damage_percent: 0.38%`, `pet_damage_percent: 0.05%`
- `petDamageFlatBreakdown`: Guild Hall flat bonus `+35` (`34.5` rounded).
