// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app/App';
import {
  GUARDIAN_CHARACTER_PRESETS,
  loadEcoRiseWorldCatalog,
} from '../../src/content/data/ecoRiseWorld';
import { ECORISE_ASSET_MANIFEST } from '../../src/game/assets/guardianAssetManifest';
import { mapReactionToClip } from '../../src/game/characters/Guardian3DController';
import {
  FOREST_CLEARANCE_LANDMARKS,
  generateForestEcosystemLayout,
  SPACE_SHRUB_CLEARANCE_PX,
  SPACE_TREE_CLEARANCE_PX,
} from '../../src/game/rendering/guardian/ForestEcosystemDecor';
import {
  getCreekSplineSamples,
  getDistanceToWater,
} from '../../src/game/rendering/guardian/NaturalWaterSystem';
import {
  ECORISE_SAVE_STORAGE_KEY,
  validateEcoRiseSaveEnvelope,
  type EcoRiseStorageLike,
} from '../../src/persistence/ecorise';
import {
  configureEcoRisePersistenceForTests,
  useEcoRiseStore,
} from '../../src/store/ecoRiseStore';

vi.mock('../../src/game/EcoRiseCanvas', () => ({
  EcoRiseCanvas: () => <div data-testid="mock-ecorise-canvas">Mock EcoRise Canvas</div>,
}));

function createMemoryStorage(): EcoRiseStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('EcoRise Level 1 — 3D Rigged Guardians, Dense Forest, Dynamic Water & 3-Step Onboarding', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { writable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { writable: true, value: 720 });
  });

  afterEach(() => {
    cleanup();
  });

  it('registers both Boy and Girl 3D Guardian presets, maps all 6 animation clips, and registers new woodland flora sprites', () => {
    expect(GUARDIAN_CHARACTER_PRESETS).toHaveLength(2);
    const girl = GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === 'girl');
    const boy = GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === 'boy');
    expect(girl?.modelPath).toBe('/assets/guardian/models/guardian_girl.glb');
    expect(boy?.modelPath).toBe('/assets/guardian/models/guardian_boy.glb');

    expect(mapReactionToClip('idle')).toBe('idle');
    expect(mapReactionToClip('walk')).toBe('walk');
    expect(mapReactionToClip('run')).toBe('run');
    expect(mapReactionToClip('plant')).toBe('plant');
    expect(mapReactionToClip('dig')).toBe('plant');
    expect(mapReactionToClip('water')).toBe('water');
    expect(mapReactionToClip('celebrate')).toBe('interact');
    expect(mapReactionToClip('alert')).toBe('interact');

    const keys = new Set(ECORISE_ASSET_MANIFEST.map((a) => a.key));
    expect(keys.has('tree_evergreen_pine')).toBe(true);
    expect(keys.has('tree_autumn_birch')).toBe(true);
    expect(keys.has('forest_bush_fern')).toBe(true);
    expect(keys.has('forest_fallen_log')).toBe(true);
  });

  it('generates a dense, progressive, non-grid woodland layout with strict clearance from all 60 spaces & landmarks', () => {
    const catalog = loadEcoRiseWorldCatalog();
    const layout = generateForestEcosystemLayout(catalog);

    const trees = layout.flora.filter((n) => n.kind === 'tree');
    const undergrowth = layout.flora.filter((n) => n.kind !== 'tree');

    // Dense multi-layer woodland expectations
    expect(trees.length).toBeGreaterThanOrEqual(110);
    expect(undergrowth.length).toBeGreaterThanOrEqual(35);
    expect(layout.groundDetails.length).toBeGreaterThanOrEqual(250);

    // Progressive restoration responsiveness across lushness thresholds
    const baseTrees = trees.filter((t) => t.minLushness === 0).length;
    const restoredTrees = trees.filter((t) => t.minLushness > 0).length;
    expect(baseTrees).toBeGreaterThan(60);
    expect(restoredTrees).toBeGreaterThan(20);

    // Zero decorative trees or shrubs blocking any of the 60 interactive planting spaces
    for (const node of layout.flora) {
      const minSpaceClear =
        node.kind === 'tree' ? SPACE_TREE_CLEARANCE_PX : SPACE_SHRUB_CLEARANCE_PX;
      for (const space of catalog.spaces) {
        const dist = Math.hypot(node.x - space.worldX, node.y - space.worldY);
        expect(dist).toBeGreaterThanOrEqual(minSpaceClear);
      }
      for (const lm of FOREST_CLEARANCE_LANDMARKS) {
        const minLm = node.kind === 'tree' ? lm.treeRadius : lm.shrubRadius;
        const dist = Math.hypot(node.x - lm.x, node.y - lm.y);
        expect(dist).toBeGreaterThanOrEqual(minLm);
      }
    }

    // Smooth organic Catmull-Rom meandering creek spline with varied widths
    const creek = getCreekSplineSamples();
    expect(creek.length).toBeGreaterThan(80);
    const widths = creek.map((s) => s.halfWidth);
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(10);

    // Every single one of the 60 interactive planting spaces MUST sit cleanly on dry land (zero submerged spaces!)
    for (const space of catalog.spaces) {
      const distToWater = getDistanceToWater(space.worldX, space.worldY);
      expect(
        distToWater,
        `${space.id} (${space.worldX}, ${space.worldY}) must sit on dry land, got ${distToWater.toFixed(1)}px`,
      ).toBeGreaterThanOrEqual(8);
    }
  });

  it('loads pre-Level-1 Batch 1 saves backward-compatibly without resetting progress', () => {
    const catalog = loadEcoRiseWorldCatalog();
    const preLevel1Envelope = {
      schemaVersion: 1,
      savedAtMs: 1_700_000_050_000,
      mode: 'normal',
      payload: {
        worldId: catalog.worldId,
        treelings: 320,
        // Pre-Level-1 avatar omitted characterModel, cloakColor, and equipment
        avatar: {
          name: 'Legacy Ranger',
          skinTone: 'golden_tan',
          hairstyle: 'wavy_bob',
          hairColor: 'chestnut',
          outfit: 'moss_vest',
          hat: 'ranger_brim',
          backpack: 'field_pack',
        },
        hasCompletedIntro: true,
        outpostRestored: true,
        clearedSpaceIds: ['gp_01', 'gp_02', 'gp_03', 'gp_04'],
        seedInventory: { serviceberry: 2, paper_birch: 1 },
        plantedTrees: [],
        claimedMissionIds: [],
        claimedMilestoneIds: [],
        activePlayAlertMs: 0,
        nextThreatKind: 'poacher',
        stolenCases: [],
        rescuedLog: [],
        lastHydratedAtMs: 1_700_000_050_000,
        extensionHooks: {
          unlockedBiomeIds: ['whispering_woods'],
          inventoryItems: {},
          equippedPetId: null,
          equipmentTiers: {},
          streakDays: 0,
          lastStreakDateIso: null,
        },
      },
    };

    const validated = validateEcoRiseSaveEnvelope(preLevel1Envelope, catalog);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    expect(validated.envelope.payload.treelings).toBe(320);
    expect(validated.envelope.payload.avatar.name).toBe('Legacy Ranger');
    expect(validated.envelope.payload.avatar.characterModel).toBe('girl');
    expect(validated.envelope.payload.avatar.cloakColor).toBe('forest_moss');
    expect(validated.envelope.payload.avatar.equipment).toBe('signature');
  });

  it('runs the 3-step first-time Guardian Onboarding flow, persists Boy Guardian choice, and lets returning players enter directly', () => {
    const t0 = 1_700_000_000_000;
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage, t0);

    render(<App />);

    // Brand-new player clicks Play EcoRise -> enters Step 1: Choose Your Guardian
    fireEvent.click(screen.getByTestId('entry-play-btn'));
    expect(screen.getByTestId('onboarding-step-choose')).toBeTruthy();
    expect(screen.getByTestId('character-card-girl')).toBeTruthy();
    expect(screen.getByTestId('character-card-boy')).toBeTruthy();

    // Select Boy Guardian (Rowan) -> Step 1 live 3D preview clip switches to interact (wave) on Boy & idle on Girl
    fireEvent.click(screen.getByTestId('select-guardian-boy-btn'));
    expect(screen.getByTestId('character-card-boy').getAttribute('data-selected')).toBe(
      'true',
    );
    expect(
      screen.getByTestId('choose-3d-preview-boy').getAttribute('data-active-clip'),
    ).toBe('interact');
    expect(
      screen.getByTestId('choose-3d-preview-girl').getAttribute('data-active-clip'),
    ).toBe('idle');
    fireEvent.click(screen.getByTestId('onboarding-continue-to-customize-btn'));

    // Step 2: Customize name, cloak, equipment, and test animation clip button
    expect(screen.getByTestId('onboarding-step-customize')).toBeTruthy();
    fireEvent.change(screen.getByTestId('avatar-name-input'), {
      target: { value: 'Kai' },
    });
    fireEvent.click(screen.getByTestId('cloak-emerald_pine-btn'));
    fireEvent.click(screen.getByTestId('equip-lantern_kit-btn'));
    fireEvent.click(screen.getByTestId('clip-btn-run'));
    expect(
      screen.getByTestId('customize-3d-preview').getAttribute('data-active-clip'),
    ).toBe('run');

    // Step 3: Enter Your Forest
    fireEvent.click(screen.getByTestId('onboarding-continue-to-enter-btn'));
    expect(screen.getByTestId('onboarding-step-enter')).toBeTruthy();
    expect(screen.getByText(/Ready for Whispering Woods, Kai/i)).toBeTruthy();

    // Confirm entry -> persists & loads world!
    fireEvent.click(screen.getByTestId('onboarding-enter-forest-btn'));
    expect(screen.getByTestId('ecorise-world-shell')).toBeTruthy();

    const savedState = useEcoRiseStore.getState().gameState;
    expect(savedState.avatar.characterModel).toBe('boy');
    expect(savedState.avatar.name).toBe('Kai');
    expect(savedState.avatar.cloakColor).toBe('emerald_pine');
    expect(savedState.avatar.equipment).toBe('lantern_kit');
    expect(storage.getItem(ECORISE_SAVE_STORAGE_KEY)).not.toBeNull();

    // Simulate reload: returning player MUST bypass onboarding & keep Boy Guardian!
    cleanup();
    useEcoRiseStore.setState({ screen: 'entry' });
    useEcoRiseStore.getState().bootstrap(t0 + 5_000);
    render(<App />);
    expect(screen.getByText('Continue Forest')).toBeTruthy();
    fireEvent.click(screen.getByTestId('entry-play-btn'));
    expect(screen.getByTestId('ecorise-world-shell')).toBeTruthy();
    expect(useEcoRiseStore.getState().gameState.avatar.characterModel).toBe('boy');
    expect(useEcoRiseStore.getState().gameState.avatar.name).toBe('Kai');
  });
});
