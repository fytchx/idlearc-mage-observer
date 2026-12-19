# IdleArc Season 3 — AI reference notes

**Prepared:** 2026-12-18  
**Primary game source snapshot:** official patch notes captured 2026-12-17, with update history through 2026-12-17 23:16 UTC.  
**Purpose:** give an AI maintaining Arcana Lite enough game context to edit guides and reference material without treating guesses or older-season advice as current facts.

This is a curated working reference, not a replacement for checking the live game. Before publishing a claim that may have changed since the snapshot, fetch the current official source and compare it with these notes.

## 1. What IdleArc is

IdleArc is an idle action-RPG with character levels, Monster Levels (ML), equipment, pets, runes, class skill trees, passive progression, guilds, seasonal realms and long-term farming systems.

Important distinctions:

- **Character Level** controls character-level progression and points for the Star Map and class skills.
- **Monster Level (ML)** is a separate progression track and a major long-term goal.
- **Fighting Level** can be lowered temporarily to farm materials without abandoning the character's higher progression ML.
- **Seasonal and Permanent** realms can have different rules and balance changes. Never transfer a Seasonal number or strategy to Permanent without checking.
- **Attack Damage (AD), Pet Damage (PD), Retaliation and Harmony** are build directions. Harmony supports both AD and PD; it is not a standalone damage type.
- **Area Damage** and **Focus Damage** are distinct stats made especially important by pack fights.

The owner's established strategic philosophy: plan ahead, preserve valuable options, avoid unnecessary spending, and keep pushing ML. Treat this as editorial strategy, not a universal game rule.

## 2. Source hierarchy and evidence labels

Use sources in this order:

1. Current official IdleArc patch notes and live planners.
2. Current official game/client data or captured planner data with a known revision.
3. Current in-game observations, screenshots and reproducible tests.
4. Owner-authored strategy and player-tested builds.
5. Community reports and estimates.

Keep these categories separate:
- **Verified official data:** directly stated by current official notes/planners or supported by a current data capture.
- **Player-tested / owner-reported:** experience and strategic guidance, attributed as such.
- **Analysis / recommendation:** reasoned interpretation of verified mechanics. Label it as a recommendation, not a game fact.
- **Estimate / unverified:** incomplete data, extrapolation or theory. Do not silently promote it to verified.

December 17 snapshots:
- Patch notes: https://idlearc.com/patch-notes/season-3
- Class skills planner revision: 0c5186189d93
- Star Map planner revision: 0f177e14b2d5
- Star Map data: 80 chapters; use planner deck index 1 for the current pack-fight build. Index 0 is legacy.
- Raw JSON and readable skill extraction are in the private fytchx/IdleArc-Hub checkpoint archive under data/verified/season-3/.

If private Hub files are unavailable, this document provides key facts, but the official live planner remains the authority for exact values.

## 3. Season 3 headline changes

Season 3 launched on **2026-12-18 at 20:00 UTC**.

Major systems:
- Star Map replaces the old passive tree; all passive points are returned.
- Every class tree receives a third starting skill and three Ultimate choices.
- Pack fights begin at ML5 and grow to as many as five monsters.
- Area Damage and Focus Damage are separate stats.
- Pet compounding is replaced by Pet Evolutions using Pet Essence.
- Trinkets add 16 new one-power items.
- Guild Skill Tree is replaced by Guild Hall.
- Starbreaker is a realm-wide event.
- Monster life, early ML progression, hatching guarantees, rewards and other balance values change.

Old guides must not be assumed current merely because a system name remains familiar.

## 4. Class skills: verified examples and strategic implications

Every class tree has three starting skills. Tree gates are at 0, 5, 10 and 20 points. Spend 20 points in a tree to choose one of its three Ultimates. An Ultimate has three ranks and receives no bonus ranks.

Class-skill refunds cost Rubies:
- 1 Ruby initially
- 2 Rubies from ML50
- 3 Rubies from ML100
- The character's highest ML determines the refund cost.

### Rogue

Three trees: Assassin, Shadow and Thief.

Relevant verified skills:
- **Swift Blades:** +3% Extra Hit Chance per rank; extra hits deal +2% damage per rank. Maximum 15% Extra Hit Chance and 10% extra-hit damage.
- **Umbral Blades:** +5% Attack Damage per rank; maximum 25%.
- **Phantom Strike:** attacks that hit twice or more deal +3% damage per rank; maximum 15%.
- **Shadow Echo:** 5% chance per rank for an attack to echo at 40% damage; maximum 25% chance.
- **Echo Mastery:** improves Shadow Echo chance and damage.
- **Umbral Cascade:** an echo has a chance to echo again.
- **Shadow Clones:** Shadow Echo also hits one other monster for up to 60% of its damage.
- **Umbral Fury:** Shadow Echo and subsequent echoes deal up to 70% more damage.
- **Assassinate:** first attack on each monster deals up to 90% more damage; against bosses and in Tower, every third attack gets the effect.
- Thief offers material, gold, item, Ruby and extra-drop utility.

Interpretation: Rogue is a flexible AD start with useful pack and farming tools. Shadow Clones makes the Shadow tree relevant to multi-monster combat. The best Ultimate depends on whether the bottleneck is single-target damage, echo damage or pack coverage.

### Mage

Three trees: Arcane, Destruction and Chaos.

Relevant verified skills:
- **Magic Blast:** half of attacks deal +4% damage per rank and add +1% Area Damage per rank; maximum +40% damage and +10% Area Damage.
- **Spell Mastery:** +3% Attack Damage per rank; every third attack deals +4% damage per rank.
- **Fire Infusion:** +5% Attack Damage per rank; maximum 50%.
- **Wildfire:** +1% damage per rank for each other monster in the fight; maximum +5% per other monster.
- **Arcane Nova:** +10/15/20% Area Damage by Ultimate rank.
- **Chain Reaction:** killed monsters explode, dealing 5/7/10% of the dead monster's max life to every other monster. Explosions can chain if they kill another monster.
- **Meltdown:** monsters surviving the first attack take up to 35% more damage.
- **Arcane Charge:** every third attack deals up to 120% more damage.

Interpretation: Mage has strong theoretical pack-fight synergy through Wildfire, Area Damage and Chain Reaction. This makes it a key competitor to Rogue once pack frequency and group size rise.

### Warrior

Three trees: Might, Strength and Finesse.

Relevant verified skills:
- **Mighty Strikes:** +5% Attack Damage per rank; maximum 50%.
- **Cleave:** +1% Area Damage per rank; maximum 5%.
- **Overwhelm:** +2% Double Damage Chance and +5% Boss Damage per rank, plus +1% damage per other monster in the fight per rank.
- **Titanic Blow:** 4% chance of triple damage and +1% Area Damage per rank.
- **Earthshatter:** Titanic Blow also hits every other monster for up to 50% of its damage.
- **Warpath:** each monster killed in a group gives up to 10% more damage against the rest of that group.
- **Thornstorm:** +10/20/30% Block Chance and +15/25/35% Retaliation damage by Ultimate rank.
- **Counterstrike:** blocked swings retaliate harder.
- **Deflection:** adds Block Chance and Retaliation.

Interpretation: Warrior has two distinct directions. Strength supports AD and pack clearing; Might/Finesse contain defensive and Retaliation synergies. Do not combine the two paths into one untested build.

### Archer

Three trees: Marksmanship, Hunting and Beastmaster.

Verified examples:
- Marksmanship has direct Attack Damage, Double Damage, Extra Hit and Focus Damage options.
- Hunting has traps, bleed, target damage and pack interactions.
- **Beast Bond:** +12% Pet Damage per rank; maximum 60%.
- **Stampede:** pet attack also hits every other monster for up to 40% of its damage.
- **Apex Predator:** increases Alpha Strike's multiplier.
- **Vantage Point** was reduced in the December 17 balance update: the kill-progress-only extra-kill chance is now 4/8/12% by rank, not the old 15/25/35%. Dodge limit change remains.

Interpretation: Archer can be a PD/hybrid direction. The Vantage Point nerf matters to old Archer farming assumptions.

### Druid

Three trees: Lodge, Tunnels and Symbiosis.

Verified examples:
- **Gnaw:** +8% Pet Damage per rank; maximum 80%.
- **Dam Builder:** adds flat Pet Damage and improves pet damage against Magic and Rare monsters.
- **Kinship:** converts 3% of the player's attack into Pet Damage per rank.
- **Feral Bond:** converts more attack into Pet Damage and adds Area Damage.
- **One Soul:** adds Pet Damage.
- **The Colony:** other equipped pets bite different monsters for a share of the active pet's damage.
- **Two Fronts:** pet bites another monster while the player attacks one target.

Interpretation: Druid is the clearest dedicated PD direction. Do not infer that high pet multipliers automatically beat AD; compare actual clear times and progression.

## 5. Pack combat

- Packs can begin at ML5.
- Each monster has its own life, attacks at full strength and grants its own rewards.
- Packs begin as pairs. From ML150 they can hold three; from ML300 they can hold up to five.
- Base pack chance: ML5–19 3%; ML20–49 8%; ML50–149 20%; ML150–299 55%; ML300–349 85%; ML350+ 95%.
- Rare monsters bring guards. From ML300, guards are Magic monsters.
- Tap a monster to target it, or use Settings → Combat → Attack first.
- **Focus Damage** raises damage against the selected target.
- **Area Damage** copies a share of each hit to every other monster. The share is calculated before Focus Damage is added.
- Example: 20% Area Damage on a 1,000 hit before Focus Damage copies 200 to each other monster.
- Area Damage also copies a share of Retaliation.
- Retaliation only directly hits the selected target.
- Area Damage and Focus Damage each cap at 100%.
- Damage beyond what kills one monster does not carry to another in a pack, except a specific Permanent Convergence rule.

A build's single-target damage is not enough to judge pack performance. Test full pack clear time, survival and target selection.

## 6. Star Map

- Replaces the passive tree; all passive points are returned.
- 80 chapters, each covering 25 character levels.
- One point per character level.
- Three Beacons per chapter, at its first, tenth and twentieth level. Chapter 1's first Beacon is already placed.
- Light connected stars for one point each.
- A Beacon gives up its own bonus and doubles the bonuses of its lit neighbors.
- Beacons cannot touch; a star adjacent to two Beacons is still doubled only once.
- Each chapter ends with a crossing power, costing one point.
- Spend 25 points in a chapter, including the power, to unlock the next.
- Families include Blade, Beast, Retaliation and Harmony, plus resource and utility stars.
- Powers include Might, Hunt, Fortune and Bargains. Exact values and chapter scaling should be read from the current Star Map planner.

Do not reproduce a Star Map route from memory. Use the live planner and current pack-fight deck.

## 7. Pet Evolutions and hatching

- Pet growth uses Pet Essence instead of matching copies.
- Release spare pets to generate Essence; the selected Priority pet receives it first.
- Each evolution step offers a mutation or strengthening an existing mutation.
- Every fifth step is a Rebirth: rarity rises, or a Legendary gains a Star.
- Pet affixes belong to the team's four equipped positions and are selected with Pet Shards.
- Pet Nature doubles the likelihood of its matching mutation family.
- Quality strengthens mutations and Instincts.
- Trade places transfers growth onto a better copy.
- Releasing returns 95% of fed Pet Essence.
- One free Auto-release rule is granted and preserves Legendary pets and guaranteed hatches.
- Epic or better is guaranteed within 30 eggs; Legendary within 100 eggs.
- Old hatch guarantees (20 Epic / 60 Legendary) are obsolete.

Do not confuse Pet Essence with Pet Shards. Do not carry forward old compounding, Hatch Bonus or pet-affix instructions unless checked against the current system.

## 8. Other systems

### Trinkets and Forge
- There are 16 Trinkets, each with one power.
- First Trinket choice triggers at a full Uncommon set, all main Forge slots Uncommon, or ML30, whichever happens first.
- Forge tiers continue beyond Infernal.
- Slot progression remains distinct from the specific item base; confirm current Forge rules before publishing detailed costs or upgrade paths.

### Guild Hall
- Guild Skill Tree is replaced by a Guild Hall with a Keep and eight surrounding rooms.
- Members can take posts in up to two rooms.
- A post increases that room's bonus by 50%.
- Existing Permanent guild conversion and room placement are separate from fresh Seasonal guild setup. Check patch notes for realm-specific transitions.

### Starbreaker
- Realm-wide event; opens at character level 20.
- Up to eight strikes per event.
- Charges regenerate over time, including offline.
- Matching a boss part's weak element gives 20% more Impact.
- Star Charms, rewards, event shop and Meteorites are related systems.

### Time Boosts
An active Time Boost can be upgraded without stopping it. The stronger bonus takes effect immediately and the remaining timer is retained.

### Goblin Invasion
Old reward assumptions are stale. The December 17 notes describe reduced Pet Shard and Ruby rewards. Use current notes and live behavior before recommending an exact Goblin farming route. The existing Arcana owner tip is to farm the highest unlocked biome where Goblins can be one-shot, dropping to a lower biome if necessary; the claim about what lowering the biome changes is owner-reported guidance, not independently verified by the old config.

## 9. Balance changes to keep in mind

December 17 notes:
- Seasonal monster life growth from ML85 is 9.81% per level. ML90 life is about 59% of the old curve; rewards per kill stay the same.
- Permanent monster life uses a new curve from ML1, removing old jumps at ML10, 130, 140 and 202 and the steep ML91–100 climb.
- Monster damage grows 7% per level through ML25, 3% at ML26–50 and 2% from ML51 onward.
- Archer Vantage Point was reduced from 15/25/35% to 4/8/12% for its extra kill-progress-only chance.
- Retaliation in packs now directly hits only the selected target; Area Damage spreads part of it.
- Bulwark stance grants +2% Area Damage.
- Several skill values were adjusted: Pack Leader 10%→4% per rank; Burning Soul 3%→2%; Earthbind 8%→5%; Headshot 6%→4%; Swift Blades 4%→2%; First Strike's non-boss limit 75%→50%; Master Thief adds +2% Ruby Drops per rank, capped at 15%. Check the exact skill planner for full current text and values.

## 10. Seasonal transition cautions

The patch notes distinguish Seasonal and Permanent:
- Season 3 Arc Pass starts at zero points; Premium is bought again per season for 3,000 Arcstone.
- Unclaimed Season 2 seasonal mail loses Gold, Rubies, Elemental Shards, Pet Eggs, Pet Shards and materials at the switch; Arcstone remains claimable.
- Seasonal rankings and seasonal achievement points restart; all-time achievements remain.
- Class Affinity is a Seasonal achievement: one point per daily reset spent on the same class; changing class resets the count.
- Passive points return and must be placed again.
- Every fight stops at the switch; players should confirm the character is fighting after logging in.

These are transition notes. Do not keep presenting them as upcoming actions after the switch has passed.

## 11. What not to claim without fresh testing

- That any class is definitively strongest.
- Exact best skill allocations for every ML breakpoint.
- That a planner snapshot is still the live planner if its revision has changed.
- That old pet compounding, Hatch Bonus, guild tree or passive tree advice still applies.
- That Seasonal and Permanent monster curves are interchangeable.
- Exact upgrade costs from the pending October workbook.
- Exact Retaliation formula claims beyond what current sources prove.
- That the Goblin biome-drop tradeoff is fully verified by the old server config.

For class rankings, require comparable tests: similar ML, gear quality, pet investment, boosts, Fighting Level, target settings and a meaningful sample of single monsters and packs. Track full pack clear time, death rate, ML XP/hour and useful drops.

## 12. Official references

- Season 3 patch notes: https://idlearc.com/patch-notes/season-3
- Class skill planner: https://idlearc.com/planners/class-skills
- Star Map planner: https://idlearc.com/planners/star-map
- Private knowledge hub: https://github.com/fytchx/IdleArc-Hub
- Arcana Lite repository: https://github.com/fytchx/Arcana-lite
