# EcoRise

> **Grow Forests. Protect Wildlife. Restore Our Planet.**

[![CI](https://github.com/shushruth21/canopy-keepers/actions/workflows/ci.yml/badge.svg)](https://github.com/shushruth21/canopy-keepers/actions/workflows/ci.yml)

**EcoRise** (formerly _Canopy Keepers_) is an educational, offline-first 2.5D conservation sanctuary game built for a **FIRST LEGO League (FLL)** innovation project. Players become Forest Guardians who restore living woodland ecosystems, grow native trees continuously across sessions, protect returning wildlife, answer cited conservation trivia, and learn why biodiversity matters.

---

## Project Overview

**EcoRise** runs as a single, unified, zero-backend browser application on `/`:

- **One Game, One Engine**: Combines the wide 16:9 2.5D landscape sanctuary (6 connected zones, 60 freeform restoration spaces, inclusive customizable Guardian avatar, living wildlife) with a pure TypeScript deterministic simulation core, strict Zod `.strict()` validation, hardened local-first persistence, playable 30-question _Nature Trivia_, and an isolated `2×` **Judge Demo Mode**.
- **Global Conservation Sanctuary Direction**: Whispering Woods (Temperate Woodland Sanctuary) is active in Batch 1, while the architecture and Global Sanctuary Map prepare cleanly for future global biomes and expanded species catalogs in upcoming batches.
- **Safe Legacy Migration**: Players upgrading from earlier _Canopy Keepers_ saves (`canopy_keepers_save_v1` or `canopy_keepers_guardian_preview_v2`) receive a non-destructive first-launch choice to migrate one save or start fresh while original data is backed up safely.

---

## Core Features (Batch 1)

- **6 Connected Woodland Zones (60 Organic Spaces)**: Drag-to-pan landscape exploration (`2800 × 1760`) across _Forest Edge_, _Fern Hollow_, _Creekside Refuge_, _Wildflower Glade_, _Oak Ridge_, and _Deep Woodland Sanctuary_, with a permanently free Shovel (`brush`, `stump`, `rocks`, `fallen_wood`), camera zoom/Return-to-Guardian controls, and a friendly portrait-phone rotate prompt.
- **Unified Timestamp-Based Offline Tree Growth**: Trees grow continuously across screen switches, reloads, and browser closes using explicit timestamps (`plantedAtMs`, `growthDurationMs`, `growthBoostMs`). Watering grants a controlled speed boost protected by a per-tree cooldown so rapid tapping cannot exploit growth.
- **Transparent Marketplace**: 8 native & conservation tree species and 3 guaranteed, non-randomized seed bundles (zero loot boxes, zero real-money monetization).
- **Playable Offline Nature Trivia**: 30 Zod-validated questions across 6 conservation categories with authoritative citations (`IUCN`, `USDA Forest Service`, `USFWS`, `EPA`, `NOAA`, `NASA`, `NPS`) and session-capped deterministic rewards.
- **Forest Field Guide & Living Wildlife**: Categorized _Trees_, _Wildlife_ (_Visitors_, _Residents_, _Protected Species_ including _Eastern Box Turtle_ and _Red Wolf_), _Discoveries_, and _Sanctuary Protection Log_.
- **Active-Play Ranger Alerts & Tailored Recovery**: Alternating _Poacher_ and _Illegal Logger_ alerts every 5 minutes of active play, 3-question Rapid Ranger Defense (`+50 Treelings`), and non-punitive 5-question Recovery Missions with tailored Wildlife vs. Heritage Tree questions.
- **Hardened Persistence & Save Backup**: Strict Zod `.strict()` save validation (`ecorise_save_v1`) plus validated JSON Export & Import in Settings.
- **Isolated `2×` Judge Demo Mode**: Dedicated `EcoRiseInMemoryDemoRepository` with presentation shortcuts that can never modify or overwrite normal player saves.

---

## Technology Stack

| Layer                 | Technology                                                 |
| :-------------------- | :--------------------------------------------------------- |
| **UI Framework**      | React 19 + TypeScript 5.8 (strict mode)                    |
| **Game Renderer**     | Phaser 3.88 (canvas-only renderer with static layer cache) |
| **State Management**  | Zustand 5 (`subscribeWithSelector`)                        |
| **Schema Validation** | Zod 3.24 (`.strict()` content & save validation)           |
| **Build Tool**        | Vite 6                                                     |
| **Testing**           | Vitest 3 + React Testing Library + jsdom                   |

---

## Development & Quality Checks

```bash
npm ci
npm run dev        # Start Vite dev server
npm run typecheck  # Strict TypeScript check
npm run lint       # ESLint (0 warnings)
npm run test       # Run Vitest unit & architecture suite
npm run build      # Production TypeScript + Vite bundle
npm run preview    # Preview built bundle locally
```

---

## Documentation

- [Technical Architecture](./docs/ARCHITECTURE.md)
- [Architecture Decision Records](./docs/DECISIONS.md)
- [Credits & Asset Policy](./CREDITS.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Security Policy](./SECURITY.md)
- [Changelog](./CHANGELOG.md)
- [MIT License](./LICENSE)
