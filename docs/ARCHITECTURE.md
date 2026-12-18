# EcoRise — Technical Architecture (Batch 1 Unified)

> **Status**: Batch 1 — Architectural Unification, Rebranding, Persistence Hardening & Forest-First UX Complete  
> **Companion Documents**: [docs/GDD.md](./GDD.md), [docs/DECISIONS.md](./DECISIONS.md), [docs/ROADMAP.md](./ROADMAP.md)

---

## 1. Architectural Overview ("One Game, One Engine")

**EcoRise** replaces the earlier dual Classic/Preview split stack with a single layered architecture at `/`:

```mermaid
flowchart TD
    subgraph UI["React UI Layer (src/app, src/ui/ecorise, src/ui/components)"]
        Entry["EcoRiseEntryScreen + Legacy Migration Choice"]
        HUD["EcoRiseTopHud + EcoRiseBottomBar + EcoRiseAccessibleDrawer"]
        Modals["Avatar, Marketplace, Field Guide, Missions, Nature Trivia, Ranger Defense/Recovery, Settings, Demo"]
    end

    subgraph State["Unified Zustand Store (src/store/ecoRiseStore.ts)"]
        Store["subscribeWithSelector + Normal/Demo Repository Routing"]
    end

    subgraph Sim["Pure TypeScript Simulation (src/simulation/ecorise)"]
        Growth["Continuous Timestamp Offline Growth + Watering Cooldown Boost"]
        Actions["Immutable Forest, Economy, Mission, Alert & Recovery Transitions"]
        Metrics["Derived Ecosystem Health, Wildlife, Zones & Water Ready Summary"]
        Trivia["Pure Nature Trivia Selector & Session-Capped Reward Engine"]
    end

    subgraph Content["Zod-Validated Static Content (src/content)"]
        World["ecoRiseWorld.ts (6 Zones, 60 Spaces, 8 Species, 6 Wildlife, Tailored Quizzes)"]
        TriviaBank["natureTriviaBank.ts (30 Cited Offline Questions)"]
    end

    subgraph Game["Phaser 3 Canvas Layer (src/game)"]
        Host["EcoRiseCanvas.tsx (Single-Instance StrictMode Host)"]
        Scene["EcoRiseWorldScene.ts (Cached Static Terrain + Dynamic Shimmer/Actors)"]
    end

    subgraph Persist["Hardened Persistence (src/persistence/ecorise)"]
        Schema["Strict Zod .strict() SaveEnvelope Validator (ecorise_save_v1)"]
        LocalRepo["EcoRiseLocalStorageRepository + Export/Import"]
        DemoRepo["EcoRiseInMemoryDemoRepository (Isolated 2× Judge Demo)"]
        Migration["Non-Destructive Legacy Detector & Migrator"]
    end

    Entry --> Store
    HUD --> Store
    Modals --> Store
    Store --> Actions
    Store --> Metrics
    Store --> Trivia
    Store --> LocalRepo
    Store --> DemoRepo
    Migration --> Schema
    LocalRepo --> Schema
    DemoRepo --> Schema
    Scene -->|"Read State + Dispatch Tap Intents Only"| Store
```

---

## 2. Strict Layer Boundaries

1. **Pure Simulation (`src/simulation/`)**: Zero imports of React, Phaser, Zustand, browser DOM, `localStorage`, or `Date.now()`. Every time-dependent transition accepts explicit `nowMs` and `speedMultiplier`.
2. **Hardened Persistence (`src/persistence/ecorise/`)**: All normal saves, demo snapshots, migrations, and imported JSON backups pass through strict Zod `.strict()` schema & catalog cross-reference validation before entering store state.
3. **Isolated Judge Demo Mode**: `EcoRiseInMemoryDemoRepository` performs zero `localStorage` I/O. All Judge Demo presentation shortcuts are strictly gated to `mode === 'demo'` and cannot alter normal player saves.
4. **Non-Authoritative Phaser Renderer (`src/game/scenes/EcoRiseWorldScene.ts`)**: Renders the 2.5D woodland, caches static terrain/trails/ponds/zone-decor onto `staticWorldGraphics` (redrawn only on lushness bucket or outpost change), and forwards user taps to store actions.
5. **Accessible Forest-First React UI (`src/ui/ecorise/`, `src/styles/`)**: Uses fine-grained Zustand selectors, keeps `>= 75%` of `1280×720` open for the forest canvas, fixes all modals to viewport with sticky headers/footers, and provides a fixed slide-over 60-space keyboard-accessible drawer.
6. **Future Batch 2–6 Readiness**: `EcoRiseGameState.extensionHooks` reserves validated empty slots for global biomes, multi-category inventory, pets, equipment upgrades, and daily streaks without implementing those future features in Batch 1.
