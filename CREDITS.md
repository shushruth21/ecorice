# EcoRise — Art, Audio & Educational Content Credits

All assets currently shipped in **EcoRise** (formerly _Canopy Keepers_) are **100% original** and locally bundled with zero external runtime CDN dependencies.

---

## 1. Original Visual Assets (`public/`, `public/assets/guardian/` & `src/game/rendering/`)

- **EcoRise Vector Logo & Favicon (`public/ecorise-logo.svg`, `public/favicon.svg`, `src/ui/ecorise/EcoRiseLogo.tsx`)**: Original lightweight SVG emblem created exclusively for **EcoRise**.
- **3/4 Isometric Terrain Backdrops (`terrain_damaged.jpg`, `terrain_restored.jpg`)**: Original hand-painted 3/4 isometric woodland clearing illustrations.
- **Isometric Architecture, Trees & Wildlife Sprites (`public/assets/guardian/sprites/*.png`)**:
  - Original Cedar Timber **Ranger Outpost** (damaged & restored states)
  - Original **EcoRise Seed Nursery** market stand
  - Original **Mossy Stone Spring Well** prop
  - Original **White Oak**, **Serviceberry**, and canopy variant sprites
  - Original **Eastern Box Turtle** (_Terrapene carolina_) and **Red Wolf** (_Canis rufus_) sprites
- **Procedural 2.5D Fallback & Dynamic Effects (`src/game/rendering/`)**:
  - Original TypeScript/Phaser Graphics modules for ecological soil plots, split-rail fences, stumps, litter, water-drop icons, pooled ambient fireflies, falling leaves, soil puffs, water droplets, and touch ripples.

---

## 2. Educational Content Citations

All wildlife conservation statuses and 30 offline _Nature Trivia_ questions cite primary public educational and scientific authorities (IUCN Red List, USDA Forest Service, U.S. Fish & Wildlife Service, EPA, NOAA, NASA, National Park Service) with `reviewedDate` fields enforced by Zod schemas in `src/content/schemas/`.

---

## 3. Policy for Future Non-Original Assets (Phases 4–8)

Before any student-created replacement sprite, sound effect, music loop, or open-licensed asset is added to this repository:

1. **License Check**: Only **original team-created art**, **CC0 (Public Domain)**, or **CC-BY 4.0** assets are permitted. Never copy copyrighted assets, characters, UI, textures, or branding from commercial games.
2. **Local Bundling Only**: Place approved files under `public/assets/` and register them in `src/game/assets/guardianAssetManifest.ts` so the game remains 100% offline-compatible.
3. **Required Attribution Row**: Every third-party asset must be logged in the table below before merging:

| Asset Path                        | Creator / Author | License | Source URL | Date Added | Notes                                    |
| :-------------------------------- | :--------------- | :------ | :--------- | :--------- | :--------------------------------------- |
| _None yet — 100% original assets_ | —                | —       | —          | —          | Future CC0 / CC-BY additions logged here |
