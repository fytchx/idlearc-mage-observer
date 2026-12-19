# AI handoff — Arcana Lite and IdleArc Season 3

**Prepared:** 2026-12-18  
**Target repository:** fytchx/Arcana-lite  
**Prepared branch:** feature/season-3-guide-handoff  
**Purpose:** give an AI with no prior IdleArc or Arcana context enough project and game context to integrate and maintain the Season 3 guide without damaging the existing static site.

Read this file first when continuing the Season 3 integration. Then read the Season 3 reference, the guide at guides/starting-a-new-season/content.md, and the repository README.

## 1. What Arcana Lite is

Arcana Lite is a lightweight, public, static companion site for IdleArc. It is intentionally independent from the larger Arcana Next application.

Core constraints:
- Static GitHub Pages hosting.
- Browser-only pages and tools.
- No server, database, Railway dependency or user-account backend.
- Keep the bundle inexpensive and simple to maintain.
- Mobile-first presentation. Most readers will use a phone.
- Use original Arcana styling and shared site components.
- Do not replace or overwrite the existing ML XP tool.
- Do not introduce a backend or new framework unless the owner explicitly approves the trade-off.

A commit to a feature branch or staging branch is not a public release.

## 2. Current site architecture (main branch)

The current main branch uses a shared static shell and a central registry:

- index.html: home entry point.
- registry.js: authoritative list of categories and pages. Home is built from this registry.
- core/tokens.css: global theme tokens.
- core/base.css: shared UI components and layout primitives.
- core/arcana.css: shared stylesheet.
- core/shell.js: shared header, page title, footer and Markdown page mounting.
- core/ui.js: shared UI helpers.
- core/markdown.js: renders Markdown guides and Info pages, including Arcana's [[page-id|label]] internal links and table captions.
- core/home.js: home page rendering.
- tools/: independent tool pages.
- info/: static reference pages.
- guides/: static Markdown guide pages.
- assets/: site artwork and icons.
- scripts/check.mjs: registry and page-structure sanity check.

The guide is already represented in registry.js as starting-a-new-season under the guides category. Its Markdown source is guides/starting-a-new-season/content.md.

**Important branch warning:** At handoff time, main contains the newer registry-based architecture. The existing test branch points to an older, incompatible single-page architecture. Do not copy the newer registry-based guide structure onto the old test branch blindly. First compare branches and bring the current main architecture forward deliberately. This handoff is based on main in a short-lived feature branch.

## 3. How to add or edit a guide

For an existing guide:
1. Edit its content.md file. This is the main reader-facing content.
2. Keep its index.html as the thin page shell that calls mountMarkdownPage().
3. Update the corresponding entry in registry.js if its title, blurb, icon, badge, category or updated date changes.
4. Keep the page ID stable unless there is a compelling reason to change it; internal links and the registry depend on it.
5. Run npm run check and preview at phone width.

For a new guide:
- Use node scripts/new-page.mjs guide <id> "Title" "Blurb" if the current script supports the request.
- Otherwise copy guides/_template/, set the correct data-page in index.html, and add the registry entry.
- Do not create a new routing system.

### Editability

Arcana Lite guides are editable as repository Markdown files. The current static site does **not** have an in-browser guide editor, login system or content API. Do not claim that it does. If the owner later wants browser-based editing, that is a separate feature requiring explicit design and approval; it must not add an unapproved backend.

## 4. Guide editorial standard

- Answer the reader's immediate question in the opening paragraph.
- Keep the first phone screen useful; avoid long preambles.
- Use concise sections, short paragraphs and compact tables.
- Explain the decision before listing mechanics.
- Separate official facts from owner strategy and theory.
- Link to working tools and relevant Arcana pages; do not invent routes.
- Preserve Zane's direct player-guide voice. Do not rewrite it into generic AI prose.
- Do not turn this strategy guide into a full data encyclopedia. Put deeper mechanics and provenance in the reference document or future Info pages.
- No filler, audit diary, unsupported tier lists or made-up skill allocations.
- Never describe a speculative class ranking as verified.

## 5. Season 3 game context

Season 3 changes the passive tree to the Star Map, adds pack combat and Area Damage/Focus Damage, replaces pet compounding with Pet Evolutions, adds class Ultimate choices, introduces Trinkets, replaces Guild Skill Tree with Guild Hall, and adds Starbreaker.

The current strategic recommendation is **Rogue Attack Damage as a flexible starting point**. This is based on established player experience plus official planner skills. It is not a proven Season 3 meta result. Mage is a serious pack-clearing candidate; Warrior has AD and Retaliation paths; Archer and Druid are PD-oriented options. Keep this distinction explicit.

For mechanics, exact skill names, numbers, pack thresholds, transition changes and caveats, use docs/SEASON-3-REFERENCE.md and check the live official sources:
- https://idlearc.com/patch-notes/season-3
- https://idlearc.com/planners/class-skills
- https://idlearc.com/planners/star-map

The reference snapshot was captured on 2026-12-17. Re-fetch live pages before treating a value as current after that date. If a planner revision changes, update the reference source line and verify affected values.

## 6. Source and data discipline

The private knowledge hub fytchx/IdleArc-Hub is the central knowledge base for the game. When available:
1. Read START-HERE.md.
2. Read context/PROJECT-STATE.md and CATALOG.md.
3. Find the current verified data or intake file for the mechanic.
4. Check the raw source and capture version/revision.
5. Preserve the distinction between verified data, estimates and player-tested strategy.

Do not assume that the AI has the Hub files just because this handoff mentions them. If access is unavailable, use this reference and official sources, and state the limitation instead of inventing missing values.

Important existing constraints:
- ML XP model is empirical/estimated, not a recovered server formula. Preserve its Estimated labeling.
- Upgrade Costs implementation is gated on reviewing the intended October 17 recipe workbook. Do not substitute the separate August workbook.
- Pathfinder is planned as a distinct tool and should preserve the original biome/material-first experience.
- Existing tools and saved settings must not be silently broken or reset.
- Keep raw sources, verified data, estimates and derived models separate.

## 7. Safe development and release

- Use the current main architecture as the baseline.
- This handoff is on feature/season-3-guide-handoff; it is not a public release.
- Compare the feature branch with current main before integrating.
- Run npm run check; inspect package.json and workflows before assuming other scripts exist.
- Test the actual guide at phone width and verify all internal links.
- The GitHub Pages workflow deploys only successful pushes to main.
- A passing CI run is not permission to merge or publish.
- Do not merge to main or trigger a public release without the owner's explicit approval.
- Do not deploy Arcana Next, alter Railway or publish Fandom changes as part of this task.

## 8. Package contents

- guides/starting-a-new-season/content.md: revised Season 3 starter guide for the existing Guides category.
- docs/SEASON-3-REFERENCE.md: mechanics, skill examples, balance changes, evidence and caveats for future guide maintenance.
- docs/AI-HANDOFF-SEASON-3.md: this project and integration guide.
- registry.js: updated guide description and date.
- README.md: points future contributors to the Season 3 handoff.

The immediate task for the next AI is to review this package against current main, validate guide rendering and internal links, run the project check, then continue integrating additional S3 Info pages or tools as directed by the owner. Do not invent features or silently publish.
