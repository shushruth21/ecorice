# Contributing to EcoRise

Thank you for your interest in contributing to **EcoRise**! This project is designed to be clean, modular, accessible, and understandable for student developers and open-source contributors alike.

---

## Development Setup

1. Ensure you have **Node.js 20+** and **npm 10+** installed.
2. Fork the repository and clone your fork locally:
   ```bash
   git clone https://github.com/shushruth21/canopy-keepers.git
   cd canopy-keepers
   npm ci
   ```
3. Start the local dev server:
   ```bash
   npm run dev
   ```

---

## Architectural Boundaries

Before making changes, review [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md):

- **`src/simulation/`** must remain 100% pure TypeScript—never import React, Phaser, Zustand, browser DOM APIs, `localStorage`, or `Date.now()`. Pass timestamps explicitly.
- **`src/game/` (Phaser)** is strictly a visual renderer and input forwarder—never store authoritative economy, ecology, or persistence logic inside Phaser scenes.
- **`src/content/`** must remain 100% locally bundled and validated by Zod schemas (`src/content/schemas/`). All educational facts require authoritative citations and `YYYY-MM-DD` review dates.
- **Asset Policy**: Only original, CC0, or CC-BY 4.0 assets bundled locally under `public/assets/` are permitted. Log any third-party asset in [CREDITS.md](./CREDITS.md). Never introduce copyrighted commercial assets or external runtime CDNs.

---

## Branching & Commit Conventions

- Create focused feature or fix branches from `main`:
  - `feat/<short-description>`
  - `fix/<short-description>`
  - `docs/<short-description>`
  - `test/<short-description>`
- Use clear, concise, imperative commit messages (e.g., `feat: add keyboard shortcut hints to Field Guide`, `fix: prevent duplicate toast on rapid plot focus`).
- Keep pull requests small and focused on one logical change.

---

## Coding Standards

- Strict TypeScript (`tsconfig.json` strict mode, zero `any`, zero non-null `!` assertions).
- Format all code with Prettier (`npm run format`).
- Pass ESLint with zero errors and zero warnings (`npm run lint`).
- Maintain accessibility guarantees: keyboard operability, focus management for dialogs, `>= 44×44 px` touch targets, non-color-only state indicators, and `prefers-reduced-motion` support.

---

## Testing Requirements

Every pull request must pass all quality gates locally before opening a PR:

```bash
npm run format
npm run typecheck
npm run lint
npm run test
npm run build
```

- Add or update unit tests in `tests/simulation/` for pure domain changes.
- Add or update integration/UI tests in `tests/architecture/` for store, content validation, persistence, or accessibility changes.
- Never weaken existing tests or skip validation checks.

---

## Pull Request Procedure & Code Review Expectations

1. Fill out the pull request template completely (`.github/PULL_REQUEST_TEMPLATE.md`).
2. Confirm GitHub Actions CI (`Lint`, `Typecheck`, `Test`, `Build`) is green.
3. Describe any visual or UX changes clearly and include before/after screenshots when modifying UI or Phaser scenes.
4. Keep reviews constructive, welcoming, and educational in accordance with our [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
