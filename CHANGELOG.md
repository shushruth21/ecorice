# Changelog

All notable changes to **EcoRise** (formerly _Canopy Keepers_) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [1.0.0-batch1] — EcoRise Architectural Unification & Rebrand

### Added

- **Unified EcoRise Architecture ("One Game, One Engine")**: Consolidated Classic Whispering Woods MVP and Landscape Forest Guardian Preview into a single EcoRise experience at `/`.
- **EcoRise Branding & Original Vector Logo**: Added `public/ecorise-logo.svg`, `public/favicon.svg`, `EcoRiseLogo.tsx`, updated HTML metadata, and unified all player-facing copy under **EcoRise — Grow Forests. Protect Wildlife. Restore Our Planet.**
- **Unified Timestamp-Based Offline Tree Growth (`src/simulation/ecorise/growth.ts`)**: Continuous offline tree progression across reloads and tab closes with cooldown-protected watering boosts and single-source `Water Ready` accounting.
- **Hardened Zod Persistence, Safe Legacy Migration & Export/Import (`src/persistence/ecorise/`)**: Strict `.strict()` `ecorise_save_v1` validation, non-destructive backup & user-choice migration for `canopy_keepers_save_v1` and `canopy_keepers_guardian_preview_v2`, and validated JSON Export/Import in Settings.
- **Isolated `2×` Judge Demo Mode**: Dedicated `EcoRiseInMemoryDemoRepository` preventing demo shortcuts from ever altering normal saved player progress.
- **Integrated Playable Nature Trivia**: Wired the 30-question cited offline Nature Trivia directly into EcoRise Missions.
- **Phaser Static Layer Caching & Audit Bug Fixes**: Eliminated 55ms full-terrain static redraws; fixed all 7 verified Batch 0 audit bugs (modal clipping at `1280×720`, Trivia Exit Round clipping, Water Ready drawer mismatch, zone/camera desync, Recovery modal viewport positioning, Tree vs. Animal recovery quiz copy & grammar, and HUD overlaps).

## [0.1.0] — Initial Public Release (Canopy Keepers)

### Added — Existing Core Application (Classic Whispering Woods MVP)

- **Game Design & Architecture Documentation**: Complete Game Design Document (`docs/GDD.md`), Architecture Decision Records (`docs/DECISIONS.md`), Technical Architecture (`docs/ARCHITECTURE.md`), Roadmap (`docs/ROADMAP.md`), Playtest Protocol (`docs/PLAYTEST_PROTOCOL.md`), and Credits (`CREDITS.md`).
- **Pure Deterministic Simulation Core (`src/simulation/`)**: Atomic Treelings economy, litter clearing, planting, watering (`max 2`, `-35%` remaining growth time), preferred/non-preferred soil speed modifiers (`1.2×` / `0.8×`), timestamp-based 4-stage growth, anti-monoculture biodiversity & Ecosystem Health (`0–100%`), one-time restoration milestones (`25%`, `50%`, `80%`), _Eastern Box Turtle_ rescue eligibility, and MVP victory evaluation.
- **Offline Zod-Validated Content (`src/content/`)**: 12-plot _Whispering Woods_ biome, 3 locked MVP tree species (_Serviceberry_, _Paper Birch_, _White Oak_), _Eastern Box Turtle_ (_Terrapene carolina_, IUCN VU), compact Marketplace with guaranteed _Woodland Diversity Bundle_, and 30 cited offline _Nature Trivia_ questions across 6 categories.
- **Interactive Phaser 3 Forest & Accessible React UI**: Live timestamp-driven growth visuals, 3 environmental restoration tiers, synchronized keyboard-accessible 12-plot controls (`AccessiblePlotPanel`), modal focus traps & input isolation, `prefers-reduced-motion` support, and isolated `2×` **Judge Demo Mode** (`InMemoryDemoRepository`).
- **Local-First Persistence (`src/persistence/`)**: Versioned `LocalStorageSaveRepository` with strict Zod validation and safe reload hydration without duplicate payouts or offline decay.

### Added — Landscape Forest Guardian Preview (`?preview=guardian`)

- **Wide 16:9 Freeform 6-Zone Woodland Map**: `2800 × 1760` connected landscape world with 60 natural spaces across _Forest Edge_, _Fern Hollow_, _Creekside Refuge_, _Wildflower Glade_, _Oak Ridge_, and _Deep Woodland Sanctuary_, plus drag-safe 2D camera panning, zoom controls, `Return to Guardian`, and a portrait phone `"Rotate to explore Whispering Woods"` screen.
- **Inclusive Young Forest Ranger Avatar**: Customizable skin tones, hairstyles, hair colors, field outfits, hats, and backpacks with animated `idle`, `walking`, `digging`, `watering`, `celebrating`, and `alert` poses.
- **8 Native & Conservation Tree Species + Visual Field Guide**: Categorized _Trees_ (_Pioneer_, _Canopy_, _Wildlife Food & Shelter_, _Conservation / Special_), _Wildlife_ (_Visitors_, _Residents_, _Protected Species_), and _Discoveries_ (_Zone Habitat Badges_, _Rescued Assets_, _Collectibles_, _Cosmetics_).
- **Real 30-Second Per-Tree Timed Care & Free Shovel**: Immediate first watering, exact `30s` per-tree lockout persisted in isolated preview storage (`canopy_keepers_guardian_preview_v2`), circular water-and-clock countdowns, floating Selected-Tree Care Card, and free obstacle clearing (`brush`, `stump`, `rocks`, `fallen_wood`).
- **Active-Play Ranger Alerts & 5-Question Recovery**: Alternating _Poacher_ and _Illegal Logger_ alerts every 5 minutes of active gameplay, 3-question Rapid Ranger Challenge (`+50 Treelings`), and non-punitive 5-question Recovery Challenge.

### Added — Public Release & Repository Engineering

- Added `README.md`, `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, and `CHANGELOG.md`.
- Updated `.gitignore` and added `.gitattributes`, GitHub issue/PR templates, and GitHub Actions CI workflow (`.github/workflows/ci.yml`).
- Replaced local `file://` documentation links in `docs/` with portable relative Markdown links.

### Known Issues

- 3-person team/coach human playtesting (`docs/PLAYTEST_PROTOCOL.md`) has not yet been completed.
- _Nature Scramble_, _Wildlife Matching_, and _Canopy Climb_ are preview cards in Guardian Preview; only _Nature Trivia_ is currently playable end-to-end.

### Planned

- Complete Phase 3D.2 human playtesting and usability refinements.
- Implement Phases 4–8: full inventory/decorations, remaining mini-games, multi-biome expansions (_Emerald Canopy Rainforest_, _Sunlit Mangrove Coast_), and final audio/art polish.
