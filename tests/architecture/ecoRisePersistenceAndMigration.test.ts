import { describe, expect, it } from 'vitest';
import { loadEcoRiseWorldCatalog } from '../../src/content/data/ecoRiseWorld';
import {
  detectLegacySaves,
  ECORISE_SAVE_STORAGE_KEY,
  EcoRiseLocalStorageRepository,
  exportEcoRiseSaveJson,
  LEGACY_BACKUP_CLASSIC_KEY,
  LEGACY_BACKUP_PREVIEW_KEY,
  LEGACY_CLASSIC_STORAGE_KEY,
  LEGACY_MIGRATION_DISMISSED_KEY,
  LEGACY_PREVIEW_STORAGE_KEY,
  migrateSelectedLegacySave,
  parseImportedEcoRiseSaveJson,
  startFreshWithLegacyBackup,
  validateEcoRiseSaveEnvelope,
  type EcoRiseStorageLike,
} from '../../src/persistence/ecorise';
import {
  configureEcoRisePersistenceForTests,
  useEcoRiseStore,
} from '../../src/store/ecoRiseStore';
import { CURRENT_SAVE_SCHEMA_VERSION } from '../../src/persistence/interfaces/SaveRepository';
import {
  createInitialEcoRiseState,
  evaluateEcoRiseTreeGrowth,
  plantEcoRiseSeed,
} from '../../src/simulation/ecorise';

const catalog = loadEcoRiseWorldCatalog();

function createMemoryStorage(initial: Record<string, string> = {}): EcoRiseStorageLike & {
  readonly data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe('EcoRise Hardened Zod Persistence & Export/Import', () => {
  it('saves, loads, and validates round-trip EcoRise saves strictly', () => {
    const t0 = 1_700_000_000_000;
    const storage = createMemoryStorage();
    const repo = new EcoRiseLocalStorageRepository(catalog, storage);

    const initial = createInitialEcoRiseState(catalog, t0);
    const planted = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0);

    const saved = repo.save({
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      savedAtMs: t0,
      mode: 'normal',
      payload: planted.state,
    });
    expect(saved.ok).toBe(true);
    expect(storage.getItem(ECORISE_SAVE_STORAGE_KEY)).not.toBeNull();

    const loaded = repo.load();
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.value.payload.treelings).toBe(150);
      expect(loaded.value.payload.plantedTrees).toHaveLength(1);
    }
  });

  it('rejects negative Treelings, unknown species, uncleared planted spaces, derived properties, and bad versions', () => {
    const t0 = 1_700_000_000_000;
    const base = createInitialEcoRiseState(catalog, t0);

    // Negative Treelings
    const negRes = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: { ...base, treelings: -20 },
      },
      catalog,
    );
    expect(negRes.ok).toBe(false);

    // Unknown species in inventory
    const badSpecies = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: {
          ...base,
          seedInventory: { ...base.seedInventory, fake_tree: 3 },
        },
      },
      catalog,
    );
    expect(badSpecies.ok).toBe(false);

    // Unexpected derived field rejected by .strict()
    const derivedProp = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: { ...base, ecosystemHealth: 99 },
      },
      catalog,
    );
    expect(derivedProp.ok).toBe(false);

    // Unsupported schema version
    const futureVer = validateEcoRiseSaveEnvelope(
      { schemaVersion: 99, savedAtMs: t0, mode: 'normal', payload: base },
      catalog,
    );
    expect(futureVer.ok).toBe(false);
    if (!futureVer.ok) {
      expect(futureVer.error).toBe('UNSUPPORTED_VERSION');
    }
  });

  it('exports and imports validated JSON backups while rejecting tampered JSON', () => {
    const t0 = 1_700_000_000_000;
    const state = plantEcoRiseSeed(
      createInitialEcoRiseState(catalog, t0),
      'gp_01',
      'paper_birch',
      catalog,
      t0,
    ).state;

    const exported = exportEcoRiseSaveJson(state, catalog, t0);
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const imported = parseImportedEcoRiseSaveJson(exported.value, catalog);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.value.payload.plantedTrees[0]?.speciesId).toBe('paper_birch');
    }

    // Tampered negative treelings must be rejected
    const tampered = exported.value.replace('"treelings": 150', '"treelings": -999');
    const badImport = parseImportedEcoRiseSaveJson(tampered, catalog);
    expect(badImport.ok).toBe(false);
  });

  it('rejects duplicate tree IDs, unknown forest-space IDs, and trees planted in uncleared spaces', () => {
    const t0 = 1_700_000_000_000;
    const base = createInitialEcoRiseState(catalog, t0);
    const planted1 = plantEcoRiseSeed(base, 'gp_01', 'serviceberry', catalog, t0).state;
    const tree1 = planted1.plantedTrees[0];
    expect(tree1).toBeDefined();
    if (!tree1) return;

    // 1. Duplicate instanceId across two cleared spaces
    const dupInstance = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: {
          ...planted1,
          plantedTrees: [tree1, { ...tree1, spaceId: 'gp_02' }],
        },
      },
      catalog,
    );
    expect(dupInstance.ok).toBe(false);

    // 2. Duplicate spaceId occupied by two trees
    const dupSpace = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: {
          ...planted1,
          plantedTrees: [tree1, { ...tree1, instanceId: 'tree_other_2' }],
        },
      },
      catalog,
    );
    expect(dupSpace.ok).toBe(false);

    // 3. Unknown forest-space ID
    const unknownSpace = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: {
          ...planted1,
          clearedSpaceIds: [...planted1.clearedSpaceIds, 'gp_99'],
          plantedTrees: [{ ...tree1, spaceId: 'gp_99' }],
        },
      },
      catalog,
    );
    expect(unknownSpace.ok).toBe(false);

    // 4. Tree planted in an uncleared space (gp_10 is valid in catalog but NOT in clearedSpaceIds)
    const unclearedSpace = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: {
          ...planted1,
          plantedTrees: [{ ...tree1, spaceId: 'gp_10' }],
        },
      },
      catalog,
    );
    expect(unclearedSpace.ok).toBe(false);

    // 5. Duplicate rescuedLog record ID
    const dupRescued = validateEcoRiseSaveEnvelope(
      {
        schemaVersion: 1,
        savedAtMs: t0,
        mode: 'normal',
        payload: {
          ...planted1,
          rescuedLog: [
            {
              id: 'rec_dup',
              assetName: 'Eastern Box Turtle',
              assetKind: 'animal',
              zoneId: 'creekside_refuge',
              outcome: 'recovered',
              timestampMs: t0,
            },
            {
              id: 'rec_dup',
              assetName: 'Red Wolf',
              assetKind: 'animal',
              zoneId: 'deep_woodland_sanctuary',
              outcome: 'defended',
              timestampMs: t0 + 1000,
            },
          ],
        },
      },
      catalog,
    );
    expect(dupRescued.ok).toBe(false);
  });

  it('leaves existing gameState and persisted save byte-for-byte untouched when importSave() fails', () => {
    const t0 = 1_700_000_000_000;
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage, t0);

    useEcoRiseStore.getState().startOrContinueGame(t0);
    useEcoRiseStore.getState().plantInSpace('gp_01', 'serviceberry', t0);
    const savedBefore = storage.getItem(ECORISE_SAVE_STORAGE_KEY);
    const stateBefore = useEcoRiseStore.getState().gameState;
    expect(savedBefore).not.toBeNull();
    expect(stateBefore.plantedTrees).toHaveLength(1);

    // Attempt importing malformed JSON
    const badJsonResult = useEcoRiseStore
      .getState()
      .importSave('{invalid json', t0 + 1000);
    expect(badJsonResult.ok).toBe(false);
    expect(useEcoRiseStore.getState().gameState).toBe(stateBefore);
    expect(storage.getItem(ECORISE_SAVE_STORAGE_KEY)).toBe(savedBefore);

    // Attempt importing schema-invalid JSON (negative Treelings)
    const exported = useEcoRiseStore.getState().exportSave(t0 + 1000);
    expect(exported.ok).toBe(true);
    const tampered = (exported.json ?? '').replace(
      '"treelings": 150',
      '"treelings": -50',
    );
    const badSchemaResult = useEcoRiseStore.getState().importSave(tampered, t0 + 2000);
    expect(badSchemaResult.ok).toBe(false);
    expect(useEcoRiseStore.getState().gameState).toBe(stateBefore);
    expect(storage.getItem(ECORISE_SAVE_STORAGE_KEY)).toBe(savedBefore);
  });
});

describe('Non-Destructive Legacy Canopy Keepers Migration', () => {
  const t0 = 1_700_000_000_000;

  const sampleLegacyPreview = JSON.stringify({
    schemaVersion: 2,
    savedAtMs: t0 - 60_000,
    treelings: 420,
    outpostRestored: true,
    clearedPlotIds: ['gp_01', 'gp_02', 'gp_03', 'gp_04'],
    seedInventory: { serviceberry: 4, white_oak: 2 },
    plantedTrees: [
      {
        plotId: 'gp_01',
        speciesId: 'white_oak',
        waterings: 12,
        plantedAtMs: t0 - 60_000,
        lastWateredAtMs: t0 - 30_000,
        waterReadyAtMs: t0,
        rescuePending: false,
      },
      {
        plotId: 'gp_02',
        speciesId: 'serviceberry',
        waterings: 25,
        plantedAtMs: t0 - 120_000,
        lastWateredAtMs: t0 - 60_000,
        waterReadyAtMs: t0,
        rescuePending: false,
      },
    ],
    claimedMissionIds: ['mission_clear_5'],
  });

  const sampleLegacyClassic = JSON.stringify({
    schemaVersion: 1,
    savedAtMs: t0 - 90_000,
    mode: 'normal',
    payload: {
      treelings: 310,
      biomeId: 'whispering_woods',
      clearedLitterPlotIds: ['plot_03', 'plot_08'],
      seedInventory: { serviceberry: 2, paper_birch: 1, white_oak: 1 },
      plantedTrees: [
        {
          instanceId: 'classic_1',
          plotId: 'plot_01',
          speciesId: 'serviceberry',
          plantedAtMs: t0 - 20_000,
          wateredCount: 1,
          growthBoostMs: 5_000,
          vitality: 100,
          maturityRewardClaimed: false,
        },
      ],
      rescuedAnimalIds: ['eastern_box_turtle'],
      claimedMilestoneIds: ['health_25'],
      lastHydratedAtMs: t0 - 10_000,
    },
  });

  it('detects both legacy saves separately without merging, backs up originals, and migrates chosen Preview save', () => {
    const storage = createMemoryStorage({
      [LEGACY_PREVIEW_STORAGE_KEY]: sampleLegacyPreview,
      [LEGACY_CLASSIC_STORAGE_KEY]: sampleLegacyClassic,
    });

    const detected = detectLegacySaves(catalog, storage);
    expect(detected.needsUserChoice).toBe(true);
    expect(detected.candidates).toHaveLength(2);
    expect(detected.candidates.every((c) => c.valid)).toBe(true);

    const migrated = migrateSelectedLegacySave('preview', catalog, t0, storage);
    expect(migrated.ok).toBe(true);
    // Original keys preserved AND backup keys created!
    expect(storage.getItem(LEGACY_BACKUP_PREVIEW_KEY)).toBe(sampleLegacyPreview);
    expect(storage.getItem(LEGACY_BACKUP_CLASSIC_KEY)).toBe(sampleLegacyClassic);

    // Did NOT merge Classic's 310 Treelings into Preview's 420 Treelings!
    expect(migrated.state.treelings).toBe(420);
    expect(migrated.state.plantedTrees).toHaveLength(2);
    const matureTree = migrated.state.plantedTrees.find((t) => t.spaceId === 'gp_02');
    expect(matureTree).toBeDefined();
    if (matureTree) {
      expect(evaluateEcoRiseTreeGrowth(matureTree, t0, 1).isMature).toBe(true);
    }
  });

  it('migrates Classic MVP save cleanly and handles corrupted legacy saves safely', () => {
    const classicStorage = createMemoryStorage({
      [LEGACY_CLASSIC_STORAGE_KEY]: sampleLegacyClassic,
    });
    const migrated = migrateSelectedLegacySave('classic', catalog, t0, classicStorage);
    expect(migrated.ok).toBe(true);
    expect(migrated.state.treelings).toBe(310);
    expect(migrated.state.plantedTrees[0]?.spaceId).toBe('gp_01');
    expect(migrated.state.claimedMilestoneIds).toEqual(['health_25']);
    expect(migrated.state.rescuedLog[0]?.assetName).toBe('Eastern Box Turtle');

    // Corrupted legacy JSON never crashes and preserves backup on fresh start
    const corruptStorage = createMemoryStorage({
      [LEGACY_PREVIEW_STORAGE_KEY]: '{broken-json',
    });
    const corruptDetected = detectLegacySaves(catalog, corruptStorage);
    expect(corruptDetected.needsUserChoice).toBe(true);
    expect(corruptDetected.candidates[0]?.valid).toBe(false);

    const fresh = startFreshWithLegacyBackup(catalog, t0, corruptStorage);
    expect(fresh.treelings).toBe(150);
    expect(corruptStorage.getItem(LEGACY_BACKUP_PREVIEW_KEY)).toBe('{broken-json');
  });

  it('does NOT mark migration handled if persisting ecorise_save_v1 fails, and allows clean retry after reload', () => {
    const data = new Map<string, string>([
      [LEGACY_PREVIEW_STORAGE_KEY, sampleLegacyPreview],
    ]);
    let failEcoRiseSaveWrite = true;

    const flakyStorage: EcoRiseStorageLike = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => {
        if (failEcoRiseSaveWrite && k === ECORISE_SAVE_STORAGE_KEY) {
          throw new Error('QuotaExceededError');
        }
        data.set(k, v);
      },
      removeItem: (k) => {
        data.delete(k);
      },
    };

    configureEcoRisePersistenceForTests(flakyStorage, t0);
    useEcoRiseStore.getState().bootstrap(t0);
    expect(useEcoRiseStore.getState().legacyMigration.needsUserChoice).toBe(true);

    // 1. Attempt migration while writing ecorise_save_v1 fails -> MUST fail cleanly!
    const failedMigrate = useEcoRiseStore.getState().chooseLegacyMigration('preview', t0);
    expect(failedMigrate).toBe(false);
    expect(useEcoRiseStore.getState().screen).toBe('entry');
    expect(useEcoRiseStore.getState().lastPersistenceNotice).toMatch(
      /Could not save migrated/i,
    );
    expect(data.get(ECORISE_SAVE_STORAGE_KEY)).toBeUndefined();
    expect(data.get(LEGACY_MIGRATION_DISMISSED_KEY)).toBeUndefined();
    // Original legacy save & backup remain intact!
    expect(data.get(LEGACY_PREVIEW_STORAGE_KEY)).toBe(sampleLegacyPreview);
    expect(data.get(LEGACY_BACKUP_PREVIEW_KEY)).toBe(sampleLegacyPreview);

    // 2. Simulate reload after failed migration -> migration choice MUST still be available!
    useEcoRiseStore.getState().bootstrap(t0 + 5_000);
    expect(useEcoRiseStore.getState().legacyMigration.needsUserChoice).toBe(true);
    expect(useEcoRiseStore.getState().screen).toBe('entry');

    // 3. Also verify chooseFreshStart fails safely without setting dismissed flag when storage fails
    const failedFresh = useEcoRiseStore.getState().chooseFreshStart(t0 + 6_000);
    expect(failedFresh).toBe(false);
    expect(data.get(LEGACY_MIGRATION_DISMISSED_KEY)).toBeUndefined();
    expect(useEcoRiseStore.getState().legacyMigration.needsUserChoice).toBe(true);

    // 4. Storage recovers -> retry migration succeeds, writes ecorise_save_v1, and THEN marks handled!
    failEcoRiseSaveWrite = false;
    const retryOk = useEcoRiseStore
      .getState()
      .chooseLegacyMigration('preview', t0 + 10_000);
    expect(retryOk).toBe(true);
    expect(useEcoRiseStore.getState().screen).toBe('world');
    // 420 legacy Treelings + 60 Treelings one-time maturity payout for the migrated White Oak that finished growing offline
    expect(useEcoRiseStore.getState().gameState.treelings).toBe(480);
    expect(useEcoRiseStore.getState().gameState.plantedTrees).toHaveLength(2);
    expect(data.get(ECORISE_SAVE_STORAGE_KEY)).toBeDefined();
    expect(data.get(LEGACY_MIGRATION_DISMISSED_KEY)).toBe('true');
    expect(useEcoRiseStore.getState().legacyMigration.needsUserChoice).toBe(false);
  });
});
