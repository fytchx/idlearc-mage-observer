# AetherLens Collector — Session Summary
- **Exported:** 2026-12-19T12:33:18.421Z
- **Duration:** 419s
- **Events:** 537 | **Endpoints:** 24 | **Unique Shapes:** 82
- **Snapshots:** 26 mutation · 2 reference
- **Meta:** 

## Key Drift vs Prior Export (14)
- [NEW] `https://idlearc.com/api/constellations` (balance_updated_ms, conversion, geometry, level, map, map.beacons, map.beacons.earned, map.beacons.ever_made)
- [NEW] `https://idlearc.com/api/constellations/preview` (balance_updated_ms, builds, builds[].id, builds[].legal, builds[].stats, empty, level, now)
- [NEW] `https://idlearc.com/api/constellations/apply` (bonusStats, bonusStats.bloodthirstBreakdown, bonusStats.bloodthirstBreakdown.affixPercent, bonusStats.bloodthirstBreakdown.dropBonusPercent, bonusStats.bloodthirstBreakdown.lifeOnHitAfterBonus, bonusStats.bloodthirstBreakdown.lifeOnHitBeforeBonus, bonusStats.bloodthirstBreakdown.lifeOnKillAfterBonus, bonusStats.bloodthirstBreakdown.lifeOnKillBeforeBonus)
- [NEW] `https://idlearc.com/api/combat/tick/update-stats` (error_code, message, snapshot, snapshot.attack_speed, snapshot.crit_chance, snapshot.max_damage, snapshot.max_damageStr, snapshot.min_damage)
- [NEW] `https://idlearc.com/api/crafting/reforge-eligible/:id` (eligible_count, item_id, items, items[].drop_bonus_base_value, items[].drop_bonus_enhancement_level, items[].drop_bonus_type, items[].drop_bonus_value, items[].gild_level)
- [NEW] `https://idlearc.com/api/equip-item/:id` (bonusStats, characterAllItems, characterAllItems.current_page, characterAllItems.data, characterAllItems.first_page_url, characterAllItems.from, characterAllItems.last_page, characterAllItems.last_page_url)
- [NEW] `https://idlearc.com/api/crafting/reforge` (consumed_item_ids, error, error_code, item, item.affix_active_count, item.affix_positions, item.affix_slots, item.affix_slots_filled)
- [NEW] `https://idlearc.com/api/crafting/retype-options/:id` (current_name, current_type, current_value, drop_bonus_tier, gold_cost, options, options[].mapped_value, options[].name)
- [NEW] `https://idlearc.com/api/crafting/retype-drop-bonus` (balance_updated_ms, error, error_code, gold_amount, gold_amountStr, item, item.affix_active_count, item.affix_positions)
- [NEW] `https://idlearc.com/api/forge/upgrade-max/ring_1` (balance_updated_ms, bonusStats, characterEquipStats, characterEquipStats.areaDamage, characterEquipStats.attackDamage, characterEquipStats.attackDamage.max, characterEquipStats.attackDamage.maxStr, characterEquipStats.attackDamage.min)
- [NEW] `https://idlearc.com/api/forge/upgrade-max/belt` (balance_updated_ms, bonusStats, characterEquipStats, characterEquipStats.areaDamage, characterEquipStats.attackDamage, characterEquipStats.attackDamage.max, characterEquipStats.attackDamage.maxStr, characterEquipStats.attackDamage.min)
- [NEW] `https://idlearc.com/api/characters/skills/apply` (arcstoneAmount, arcstoneSpent, availableSkillPoints, balance_updated_ms, bonusStats, bonusStats.ascentBonuses, bonusStats.ascentBonuses.gem_drop_pct, bonusStats.ascentBonuses.gold_rate_pct)
- [+3/-1] `https://idlearc.com/api/items-page/:id` (item_counts.counts.gloves, item_counts.counts.ring, item_counts.counts.shield)
- [+10/-10] `https://idlearc.com/api/ranking-data` (top_players.76178, top_players.76180, top_players.76232, top_players.76242, top_players.76285, top_players.76350, top_players.76429, top_players.76512)

## Endpoint Catalog
| Kind | Method | Count | Hash | Bytes | Endpoint |
| --- | --- | ---: | --- | ---: | --- |
| fetch | GET | 137 | `34812361` | 303519 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 53 | `51c19eb6` | 192190 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 39 | `667cd595` | 139455 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 34 | `ffca8acf` | 105613 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 20 | `c6e3effe` | 29282 | `https://idlearc.com/api/combat/tick` |
| ws_in | WS | 16 | `c802b9e8` | 368 | `wss://ws.idlearc.com/app/JYEHc9aDLe` |
| fetch | GET | 13 | `77127048` | 29881 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 12 | `ba006e08` | 36037 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 12 | `ddd5bd4a` | 45847 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 12 | `190ea217` | 44908 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 10 | `9880ae78` | 35736 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 10 | `b5a64665` | 20809 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 10 | `d6da6ef5` | 329 | `https://idlearc.com/api/crafting/reforge-eligible/:id` |
| fetch | GET | 9 | `64972567` | 37931 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 9 | `bed17a29` | 624256 | `https://idlearc.com/api/forge/options` |
| fetch | GET | 8 | `4aa67ea9` | 29911 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 7 | `547d1abc` | 34013 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 7 | `ade91a08` | 205406 | `https://idlearc.com/api/items-page/:id` |
| fetch | GET | 7 | `16708755` | 15550 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 6 | `f43b2cad` | 26225 | `https://idlearc.com/api/combat/tick` |
| fetch | POST | 5 | `8c290e4c` | 1086 | `https://idlearc.com/api/combat/tick/update-stats` |
| ws_in | WS | 5 | `e7bed7cd` | 31120 | `wss://ws.idlearc.com/app/JYEHc9aDLe` |
| fetch | GET | 5 | `edbe51d0` | 17733 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 4 | `610d9fe6` | 6972 | `https://idlearc.com/api/inventory` |
| fetch | GET | 4 | `8db4abb2` | 102216 | `https://idlearc.com/api/runes` |
| fetch | GET | 4 | `b08a30c0` | 15149 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 4 | `38994479` | 19746 | `https://idlearc.com/api/combat/tick` |
| fetch | POST | 3 | `3f464e27` | 7752 | `https://idlearc.com/api/constellations/preview` |
| fetch | GET | 3 | `db95ebea` | 12701 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 3 | `70d7e556` | 1616 | `https://idlearc.com/api/combat/tick/selected-monsters` |
| fetch | POST | 3 | `5f423d79` | 1539 | `https://idlearc.com/api/combat/tick/select-monsters` |
| fetch | GET | 3 | `944ad153` | 11676 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `41d50972` | 64460 | `https://idlearc.com/api/items-page/:id` |
| fetch | GET | 2 | `87f392e2` | 7462 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `e7ab73f8` | 6399 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `9f3a33ec` | 7510 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `d5d2a9f6` | 10062 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `a1e98c5d` | 8645 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `8dff4f0e` | 9004 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `b915030a` | 9828 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `a13b9317` | 9610 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 2 | `8136df4c` | 6056 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 1 | `7896bf91` | 2502 | `https://idlearc.com/api/constellations` |
| fetch | GET | 1 | `59f1ae41` | 5017 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 1 | `09c38ab2` | 3162 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 1 | `88c4c70e` | 4441 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 1 | `8a3d6017` | 5207 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 1 | `507eddf5` | 3656 | `https://idlearc.com/api/combat/tick` |
| fetch | GET | 1 | `f202ee95` | 3863 | `https://idlearc.com/api/combat/tick` |
| fetch | POST | 1 | `d373057d` | 16281 | `https://idlearc.com/api/constellations/apply` |
