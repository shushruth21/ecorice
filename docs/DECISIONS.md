# Canopy Keepers — Architecture & Product Decision Register

> **Companion to**: [docs/GDD.md](./GDD.md) and [docs/ARCHITECTURE.md](./ARCHITECTURE.md)  
> **Phase**: Phase 2 — Architecture & Technical Foundation  
> **Purpose**: Track confirmed constraints, approved/implemented architecture decisions, open questions awaiting team sign-off, deferred features, and project risks.

---

## 1. Confirmed Decisions (Locked Project Constraints)

| ID       | Decision                          | Summary                                                                                                                                  |
| :------- | :-------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| **D-01** | **In-Game Currency**              | Virtual currency is named **Treelings**.                                                                                                 |
| **D-02** | **Ethical Economy**               | Zero real-money purchases, zero loot boxes, zero randomized seed packs, zero pay-to-win mechanics.                                       |
| **D-03** | **Fast Tree Growth**              | Normal tree growth completes in **10–30 seconds** (avoiding frustrating real-time multi-hour idle waits).                                |
| **D-04** | **Deterministic Wildlife Rescue** | Wildlife unlocks strictly through ecological restoration prerequisites and meaningful accomplishments—never gambling or direct purchase. |
| **D-05** | **Four Core Mini-Games**          | Full release includes **Nature Scramble**, **Nature Trivia**, **Wildlife Matching**, and **Canopy Climb**.                               |
| **D-06** | **Offline-Safe Canopy Climb**     | _Canopy Climb_ uses a curated, deterministic local taxonomy dataset—never unrestricted live AI validation as sole answer authority.      |
| **D-07** | **Documentation-First Phase 1**   | No application code, dependency installation, framework scaffolding, or asset generation occurs during Phase 1.                          |

---

## 2. Recommended Decisions (Architecture Decision Records — Pending Sign-Off)

### ADR-01: Final Game Title — _Canopy Keepers_

- **Status**: Recommended (Provisional)
- **Context**: Working title "Forest Restoration Game" is descriptive but feels like a school assignment rather than an engaging indie game.
- **Decision**: Adopt **Canopy Keepers** (alternatives evaluated: _Wildroot: Forest Revival_, _Sprout & Shelter_, _Grovebound_, _Treeling Trails_).
- **Consequences**: Strong brand identity, ties directly to multi-layer forest ecology and the _Canopy Climb_ mini-game, appeals to ages 8–14 and FLL judges alike.

### ADR-02: Hybrid Web Architecture — React + TypeScript + Phaser 3 + Zustand

- **Status**: Approved & Implemented (Phase 2)
- **Context**: The game requires both a lush, animated 2D forest diorama (particles, swaying trees, roaming wildlife) AND rich accessible UI/text-heavy screens (Marketplace, Field Guide, 4 educational mini-games).
- **Decision**:
  - **React + TypeScript (Vite)** renders all HUD overlays, modals, Field Guide, and all 4 mini-games for superior typography, responsiveness, and WCAG 2.1 AA accessibility.
  - **Phaser 3** renders solely the interactive 2D Forest Diorama canvas (holding zero authoritative state).
  - **Zustand** serves as the single framework-agnostic state store bridging React (`useGameStore`) and Phaser (`useGameStore.subscribe`).
  - **Pure TypeScript `src/simulation/` module** encapsulates all ecological formulas, economy validation, and growth clock math independently of UI/canvas frameworks.
- **Alternatives Considered**:
  - _Godot 4 (HTML5 export)_: Rejected due to heavy 20–40MB+ web bundles, `SharedArrayBuffer` header pitfalls, and poor screen-reader/HTML accessibility for text-based mini-games.
  - _Pure React + SVG/Canvas_: Viable for simple prototypes, but Phaser 3 gives cleaner particle systems, sprite animation, and camera pan/zoom for an authentic indie-game feel.

### ADR-03: Local-First Persistence & Optional Supabase Cloud Sync

- **Status**: Recommended (Provisional)
- **Context**: FLL competition venues frequently have unreliable Wi-Fi, and child-facing apps should avoid collecting PII or forcing logins.
- **Decision**:
  - Use **Local-First `localStorage`** (versioned JSON schema) as the primary synchronous save layer.
  - Isolate **Judge Demo Mode** in an in-memory / `sessionStorage` sandbox so resetting a demo never touches normal player saves.
  - Defer **Supabase (PostgreSQL)** cloud sync to an _optional_ post-MVP enhancement (Phase 4/7) with zero required login and strict Row Level Security (RLS).
- **Consequences**: Instant load times, zero offline demo failure risk, COPPA-conscious zero-PII default play, dramatically reduced Phase 2–3 engineering complexity.

### ADR-04: UTC Timestamp Growth Simulation + 2× Demo Multiplier

- **Status**: Recommended (Provisional)
- **Context**: Trees grow in 10–30 seconds, and players or judges may refresh/close browser tabs or pause the game.
- **Decision**: Store `plantedAtMs`, `growthBoostMs`, and `lastUpdatedAtMs` timestamps rather than relying on frame-counted `setInterval` ticks. Subtract pause durations cleanly on resume. On tab reload, compute elapsed time deterministically up to Stage 3 (Mature) with **zero offline health decay**. Provide a `2×` growth multiplier in Judge Demo Mode (6–14s total growth).
- **Consequences**: Zero background-tab timer drift, zero lost progress on browser refresh, easy deterministic unit testing via injected clock.

### ADR-05: Organic Ecological Plot-Nodes (16–18 Plots / Biome; 12 in MVP)

- **Status**: Recommended (Provisional)
- **Context**: Rigid square grids look artificial; freeform pixel placement causes overlapping sprites, awkward hit-testing, and keyboard navigation barriers.
- **Decision**: Use curated `(x, y)` ecological plot-nodes grouped into 3 soil/moisture zones (Upland, Fertile Loam, Riparian/Tidal) with deterministic Tab order.
- **Consequences**: Natural hand-crafted forest composition, trivial hitbox/accessibility implementation, simple adjacency graph for Shade Synergy and Wildlife Corridors.

### ADR-06: Conservation Classification Without Loot Rarity

- **Status**: Recommended (Provisional)
- **Context**: Gamifying endangered species as "Legendary" or "Epic" drops misleads children about real conservation science.
- **Decision**: Strictly display **Ecological Role** (_Indicator / Keystone / Flagship_) alongside accurate **IUCN Red List Status** (_LC / NT / VU / EN / CR_). Reserve "Knowledge Depth Tiers" strictly for _Canopy Climb_ vocabulary scoring.
- **Consequences**: High educational integrity and judge credibility.

### ADR-07: Scoped MVP & 3-Biome v1 Strategy

- **Status**: Recommended (Provisional)
- **Context**: Student teams risk unfinished projects if they build 5 biomes and 4 mini-games simultaneously.
- **Decision**:
  - **MVP (Phase 3)**: 1 Biome (_Whispering Woods_ — 12 plots, 3 trees), 1 Mini-Game (_Nature Trivia_, 30 questions), 1 Wildlife (_Eastern Box Turtle_, IUCN VU), Treelings + small Marketplace, `localStorage` + Demo Mode.
  - **Core v1 (Phases 4–8)**: 3 Biomes (_Whispering Woods_, _Emerald Canopy_, _Tidal Roots_), 12 biogeographically accurate wildlife species, all 4 mini-games, all 7 non-punitive threats.
  - **Single-Player Only** for v1.
- **Consequences**: Guarantees a polished, demoable game early in the season (end of Phase 3) even if schedule tightens later.

### ADR-08: Deterministic Curated Validation for _Canopy Climb_

- **Status**: Recommended (Provisional)
- **Context**: _Canopy Climb_ accepts free-text nature words and awards higher altitude for rarer ecological answers.
- **Decision**: Use a curated local JSON taxonomy per prompt (canonical IDs, aliases, Knowledge Depth Tiers 1–3, verified facts), normalized matching + bounded Levenshtein typo tolerance (`distance ≤ 1` for length ≥ 5), duplicate `canonicalId` blocking, friendly fallback messaging, and a local `"Log Suggestion for Team"` collector.
- **Consequences**: 100% offline, zero API cost/latency, zero hallucinations, deterministic unit-testable fairness, and a great iterative-design artifact for FLL judges.

### ADR-09: Zod Runtime Content Validation & Selective Zustand Subscriptions

- **Status**: Approved & Implemented (Phase 2)
- **Context**: Static ecological datasets (trees, wildlife, trivia, Canopy Climb taxonomies) will be authored by student researchers and must enforce educational integrity rules (citation sources, valid ranges, snake_case IDs). Simultaneously, Phaser scenes need reactive updates without re-rendering React on every frame or unrelated state change.
- **Decision**:
  - Adopt **Zod** (`zod`) for schema validation in `src/content/schemas/` with structured human-readable field error arrays.
  - Enable Zustand's `subscribeWithSelector` middleware so Phaser scenes subscribe exclusively to the exact visual slices they render (`restoredPlotCount`).
  - Use system font stacks in Phase 2 (`src/styles/global.css`) with zero external font CDNs; defer custom bundled font files to Phase 7 polish.
- **Consequences**: Fast, zero-CDN offline startup; clear error diagnostics for malformed content; clean separation between Phaser redraws and React HUD updates.

### ADR-10: Locked MVP Domain Specification & Conservation Integrity Rules

- **Status**: Approved & Locked (Phase 3A)
- **Context**: Phase 1 documentation contained minor internal inconsistencies between Section P.1 (MVP) and Sections D/F/H regarding starter seeds, White Pine inclusion in MVP, White Oak growth duration (24s vs 26s), and species- vs. subspecies-level IUCN reporting for the Monarch butterfly.
- **Decision**:
  - **MVP Species (3 strictly)**: _Serviceberry_ (`serviceberry`, understory, `12s`, `20T`), _Paper Birch_ (`paper_birch`, mid-story, `16s`, `25T`), _White Oak_ (`white_oak`, canopy, `24s`, `45T`). _Eastern White Pine_ is explicitly excluded from the MVP and deferred to later _Whispering Woods_ expansion content.
  - **MVP Biome (_Whispering Woods_)**: Exactly `12` ecological plot-nodes (`2` initially blocked by clearable litter piles, `10` initially empty), `3` visual restoration tiers, `2` starter seeds (`1 Serviceberry` + `1 Paper Birch`), `150` starting Treelings, `10` target plots for Canopy Cover (`0–40`), and eventual MVP victory condition of `≥ 80%` Ecosystem Health + rescued _Eastern Box Turtle_.
  - **MVP Threat Scope**: Only the `2` initial clearable litter piles exist in the MVP. Invasive species, wildfire risk, poaching snares, habitat corridors, and water contamination remain deferred to Phase 6.
  - **Conservation Taxonomy Integrity**:
    - _Eastern Box Turtle_: _Terrapene carolina_, IUCN Red List **Vulnerable (VU)** with dated authoritative IUCN citation.
    - _Migratory Monarch Butterfly_ (Phase 4 expansion): Explicitly modeled at the subspecies taxon **Danaus plexippus plexippus** citing the **December 2023 IUCN Red List subspecies reassessment (Vulnerable [VU])**, never misrepresenting a subspecies assessment as a global species-level status for _Danaus plexippus_.
- **Consequences**: Eliminates all spec ambiguity before Phase 3 implementation and upholds strict scientific accuracy for FLL educational evaluation.

### ADR-11: Locked MVP Marketplace & Woodland Diversity Bundle Specification

- **Status**: Approved & Locked (Phase 3C.1)
- **Context**: Because ADR-10 locked the MVP to strictly three native species (_Serviceberry_ 20T, _Paper Birch_ 25T, _White Oak_ 45T), the earlier four-species 100T bundle in GDD Section F.2 and decoration sales in MVP Section P.1 are obsolete for Phase 3C.1.
- **Decision**:
  - **Compact MVP Marketplace Catalog**: Strictly displays four items—the 3 individual MVP seeds (_Serviceberry_ `20T`, _Paper Birch_ `25T`, _White Oak_ `45T`) plus 1 deterministic bundle: **Woodland Diversity Bundle** (`75T`).
  - **Woodland Diversity Bundle**: Guaranteed non-randomized contents of `1 Serviceberry + 1 Paper Birch + 1 White Oak` (`90T` individual total → `15T` discount). Never randomized, never a loot box.
  - **Decorations Deferred**: Decoration purchasing and placement are explicitly deferred to Phase 4.
  - **Starter Inventory Unchanged**: Remains `150 Treelings`, `1 Serviceberry seed`, `1 Paper Birch seed`.
- **Consequences**: Keeps MVP Marketplace compact, transparent, schema-validated, and directly aligned with the 3-species Biodiversity Index.

### ADR-12: Isolated Session-Only Judge Demo Mode & Milestone Reward Integrity

- **Status**: Approved & Implemented (Phase 3C.2)
- **Context**: During an FLL presentation, judges need to observe a full ecosystem restoration, wildlife rescue, and victory loop in 3–5 minutes without risking corruption or overwriting of a student player's normal saved forest. Additionally, one-time restoration milestones (`25% -> +50T`, `50% -> +100T`, `80% -> +200T`) must never duplicate across reloads or multi-threshold hydrations.
- **Decision**:
  - **Repository Isolation (`InMemoryDemoRepository`)**: Entering Judge Demo Mode requires a deliberate React confirmation modal and swaps the active Zustand persistence target from `LocalStorageSaveRepository` to a dedicated `InMemoryDemoRepository` that performs zero `localStorage` or `sessionStorage` reads/writes/clears.
  - **Locked Demo Initial State & `2×` Speed**: Demo Mode always initializes from the locked fresh MVP state (`150T`, `1 Serviceberry`, `1 Paper Birch`, `0` planted trees, `2` clearable litter piles) and applies an explicit `growthSpeedMultiplier = 2` throughout all pure growth, ecology, and hydration evaluations.
  - **Safe Session-Only Reload Behavior**: Because Demo Mode lives strictly in memory, pressing **Reset Demo** resets only the in-memory demo state, pressing **Exit Demo Mode** restores the untouched normal save, and reloading the browser drops Demo Mode cleanly back into the untouched normal save without leaking demo progress.
  - **One-Time Milestone & Rescue Integrity**: Persist only `claimedMilestoneIds` (`'health_25' | 'health_50' | 'health_80'`) and `rescuedAnimalIds`—never derived health, derived eligibility, or session victory flags. Crossing multiple milestones during a single hydration awards each crossed threshold once atomically. Victory (`≥ 80%` Ecosystem Health + rescued _Eastern Box Turtle_) adds no arbitrary extra payout beyond the `80%` milestone (`+200T`) and rescue (`+75T`).
- **Consequences**: Guarantees zero risk to normal player saves during live tournament demos, deterministic 2× demo pacing, and mathematically auditable single-claim economy integrity.

---

## 3. Open Questions Requiring Team / User Decision Before Phase 2

| #         | Question                                | Options                                                                                                                                            | Default if Unchanged                                                               | Owner               | Status |
| :-------- | :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- | :------------------ | :----- |
| **OQ-01** | **Final Game Title**                    | Approve **Canopy Keepers**, select another candidate (_Wildroot_, _Sprout & Shelter_, _Grovebound_, _Treeling Trails_), or propose a custom title. | **Canopy Keepers**                                                                 | Product Lead / Team | Open   |
| **OQ-02** | **Supabase Cloud Accounts in v1?**      | (A) Local-Only v1 (zero login, simplest, fastest) vs. (B) Optional Supabase sync in Phase 4/7.                                                     | **(A) Local-Only for MVP/Demo; Optional Supabase in Phase 7 if ahead of schedule** | Tech Lead / User    | Open   |
| **OQ-03** | **Art & Audio Asset Pipeline**          | (A) Original student-created vector art, (B) Curated CC0 open-source packs, or (C) Hybrid (custom key art + CC0 SFX/props).                        | **(C) Hybrid with strict `CREDITS.md` CC0/original tracking**                      | Art / Design Lead   | Open   |
| **OQ-04** | **Local FLL Innovation Project Tie-In** | Are there specific local forests, native species, or watershed threats from your team's FLL research to embed in Biome 1 or the Field Guide?       | Generic Eastern North American Temperate Woodland (_Whispering Woods_)             | Research Lead       | Open   |
| **OQ-05** | **Primary FLL Demo Hardware**           | (A) Laptop (mouse/trackpad + keyboard), (B) Touchscreen tablet (iPad/Chromebook), or (C) Both.                                                     | **(C) Primary `1280×720+` Laptop with full Touch Tablet support**                  | Presentation Lead   | Open   |

---

## 4. Deferred Features (Post-v1 Backlog)

Explicitly out of scope for v1 to protect schedule, polish, and student-team feasibility:

- **Biome 4**: _Northern Pines_ (Boreal Taiga — wildfire cone regeneration, peatland carbon, Woodland Caribou).
- **Biome 5**: _Green City Corridor_ (Urban Woodland — urban heat islands, pollinator roofs, community parks).
- **Asynchronous Social Sharing**: Exportable PNG "Restored Sanctuary Postcard" and opt-in anonymous Classroom Impact Board (still zero real-time chat or PII).
- **Seasonal Cosmetic Cycles**: Autumn foliage / Spring blossom visual toggles.
- **Educator Companion Sheet**: Printable PDF classroom lesson guide aligned with the Field Guide.
- **Multi-Language Localization (i18n)**: Keep strings cleanly separated from logic, but defer non-English translations post-v1.

---

## 5. Risk Register Summary

| ID        | Risk                                                   | Likelihood       | Impact   | Mitigation                                                                                                        |
| :-------- | :----------------------------------------------------- | :--------------- | :------- | :---------------------------------------------------------------------------------------------------------------- |
| **RK-01** | Scope creep derailing playable milestone               | High             | High     | Strict Phase 3 MVP vertical slice gate before adding Biomes 2–3 or extra mini-games.                              |
| **RK-02** | Complex / tangled game state                           | Medium           | High     | Pure TS `src/simulation/` formulas; compute derived metrics on demand; never duplicate state.                     |
| **RK-03** | Phaser / React desync or StrictMode double-mount leaks | Medium           | High     | Single Zustand store; Phaser subscribes passively and dispatches actions; clean destroy lifecycle hook.           |
| **RK-04** | Browser performance lag on school Chromebooks          | Low-Med          | Medium   | Cap particles, compress sprites, pause Phaser canvas during full-screen modals/mini-games.                        |
| **RK-05** | Database / auth setup slowing development              | Medium           | Medium   | Local-First architecture; Supabase is strictly optional and never on the critical path.                           |
| **RK-06** | Venue Wi-Fi failure ruining FLL demo                   | High (if online) | Critical | 100% offline bundle (incl. local fonts & JSON), PWA cache + local `vite preview` backup, Airplane Mode rehearsal. |
| **RK-07** | Economy exploits / trivial progression                 | Medium           | Low-Med  | Atomic ledger checks, 50% uproot refund, mini-game soft reward caps after 3 rounds, duplicate `canonicalId` lock. |
| **RK-08** | Inaccurate biology or misleading conservation claims   | Medium           | High     | Mandatory `sourceRef` & `reviewedDate` in content JSON; official IUCN Red List check; 2-person content review.    |
| **RK-09** | Unclear art/audio licensing                            | Medium           | Medium   | Enforce CC0 / original-only policy tracked in `CREDITS.md` prior to commit.                                       |
| **RK-10** | Real-time multiplayer & child-safety overhead          | High (if added)  | High     | Explicitly excluded from v1 (single-player only).                                                                 |
| **RK-11** | Bugs discovered right before FLL tournament            | Medium           | High     | Automated Vitest tests from Phase 2; peer playtesting at Phase 3 and Phase 6; feature freeze before Phase 8.      |

---

## ADR-13 — EcoRise Batch 1 Architectural Unification, Rebranding & Persistence Hardening

- **Date**: 2026-12-18
- **Status**: Accepted & Implemented (`feature/ecorise-batch-1-unification`)
- **Context**: Prior development produced two competing games in one repository: Classic Whispering Woods MVP (`/`) and Landscape Forest Guardian Preview (`?preview=guardian`), with duplicate stores, growth models, persistence formats, and 7 verified UI/state bugs.
- **Decision**:
  1. Rebrand the unified product to **EcoRise** (_"Grow Forests. Protect Wildlife. Restore Our Planet."_) with a Global Conservation Sanctuary direction.
  2. Unify into ONE engine at `/`, combining the 2.5D 6-zone/60-space landscape Phaser world with a pure TypeScript timestamp-based offline growth simulation (`src/simulation/ecorise/`), Zod-validated world catalog (`src/content/data/ecoRiseWorld.ts`), and playable offline _Nature Trivia_.
  3. Enforce strict Zod `.strict()` persistence (`ecorise_save_v1`), non-destructive backup & explicit user-choice legacy migration (`canopy_keepers_save_v1`, `canopy_keepers_guardian_preview_v2` — never silently merging both), and validated Save Export/Import.
  4. Isolate Judge Demo Mode and all presentation shortcuts inside `EcoRiseInMemoryDemoRepository` (`2×` growth), strictly refusing shortcuts in normal player mode.
  5. Cache static Phaser woodland terrain layers so 16fps animation ticks never redraw static scenery, and decompose monolithic UI/CSS into modular components and stylesheets.
