import { z } from 'zod';
import { DEFAULT_GUARDIAN_AVATAR } from '../../content/data/ecoRiseWorld';
import {
  ecoRiseSpeciesIdSchema,
  guardianAvatarConfigSchema,
  woodlandZoneIdSchema,
  type EcoRiseSpeciesId,
  type ValidatedEcoRiseWorldCatalog,
} from '../../content/schemas/ecoRiseContentSchema';
import {
  createInitialEcoRiseState,
  createInitialSeedInventory,
  type EcoRiseGameState,
  type EcoRiseMilestoneId,
  type EcoRisePlantedTree,
} from '../../simulation/ecorise';
import { createTreelingsBalance } from '../../simulation/economy/treelings';
import { CURRENT_SAVE_SCHEMA_VERSION } from '../interfaces/SaveRepository';
import {
  ECORISE_SAVE_STORAGE_KEY,
  getBrowserLocalStorage,
  type EcoRiseStorageLike,
} from './EcoRiseRepositories';
import { validateEcoRiseSaveEnvelope } from './ecoRiseSaveSchema';

/**
 * Safe, non-destructive legacy migration system for upgrading from Canopy Keepers
 * (`canopy_keepers_save_v1` and/or `canopy_keepers_guardian_preview_v2`) to EcoRise (`ecorise_save_v1`).
 *
 * Guarantees:
 * - Detects legacy saves independently without silently merging incompatible histories.
 * - Validates every legacy save with Zod before migrating; rejects corrupted legacy data safely.
 * - Creates non-destructive backup keys BEFORE writing or clearing anything.
 * - Supports explicit user choice: "Continue with migrated progress" OR "Start a fresh EcoRise forest".
 */

/** Legacy storage keys kept strictly internally for one-time migration detection. */
export const LEGACY_CLASSIC_STORAGE_KEY = 'canopy_keepers_save_v1';
export const LEGACY_PREVIEW_STORAGE_KEY = 'canopy_keepers_guardian_preview_v2';

export const LEGACY_BACKUP_CLASSIC_KEY = 'ecorise_legacy_backup_classic_v1';
export const LEGACY_BACKUP_PREVIEW_KEY = 'ecorise_legacy_backup_preview_v2';
export const LEGACY_MIGRATION_DISMISSED_KEY = 'ecorise_legacy_migration_handled_v1';

export type LegacySaveSource = 'preview' | 'classic';

const legacyPreviewTreeSchema = z.object({
  plotId: z.string().min(1),
  speciesId: ecoRiseSpeciesIdSchema,
  waterings: z.number().finite().min(0).max(25),
  plantedAtMs: z.number().finite().nonnegative(),
  lastWateredAtMs: z.number().finite().nonnegative().nullable().optional(),
  waterReadyAtMs: z.number().finite().nonnegative().optional(),
  rescuePending: z.boolean().optional(),
});

const legacyPreviewSnapshotSchema = z.object({
  schemaVersion: z.literal(2),
  savedAtMs: z.number().finite().nonnegative(),
  avatar: guardianAvatarConfigSchema.optional(),
  hasCompletedIntro: z.boolean().optional(),
  outpostRestored: z.boolean().optional(),
  treelings: z.number().int().nonnegative(),
  seedInventory: z.record(z.string(), z.number().int().nonnegative()).optional(),
  clearedPlotIds: z.array(z.string().min(1)),
  plantedTrees: z.array(legacyPreviewTreeSchema),
  claimedMissionIds: z.array(z.string().min(1)).optional(),
  activePlayAlertMs: z.number().finite().nonnegative().optional(),
  nextThreatKind: z.enum(['poacher', 'illegal_logger']).optional(),
  stolenCases: z
    .array(
      z.object({
        id: z.string().min(1),
        threatKind: z.enum(['poacher', 'illegal_logger']),
        targetKind: z.enum(['animal', 'special_tree']),
        targetName: z.string().min(1),
        targetPlotId: z.string().min(1).optional(),
        zoneId: woodlandZoneIdSchema,
        createdAtMs: z.number().finite().nonnegative(),
      }),
    )
    .optional(),
  rescuedLog: z
    .array(
      z.object({
        id: z.string().min(1),
        assetName: z.string().min(1),
        assetKind: z.enum(['animal', 'special_tree']),
        zoneId: woodlandZoneIdSchema,
        outcome: z.enum(['defended', 'recovered']),
        timestampMs: z.number().finite().nonnegative(),
      }),
    )
    .optional(),
});

const legacyClassicEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  savedAtMs: z.number().finite().nonnegative(),
  mode: z.enum(['normal', 'demo']).optional(),
  payload: z.object({
    treelings: z.number().int().nonnegative(),
    biomeId: z.string().min(1),
    clearedLitterPlotIds: z.array(z.string()),
    seedInventory: z.record(z.string(), z.number().int().nonnegative()),
    plantedTrees: z.array(
      z.object({
        instanceId: z.string().min(1),
        plotId: z.string().min(1),
        speciesId: z.string().min(1),
        plantedAtMs: z.number().finite().nonnegative(),
        wateredCount: z.number().int().nonnegative(),
        growthBoostMs: z.number().finite().nonnegative(),
        vitality: z.number().finite().min(0).max(100),
        maturityRewardClaimed: z.boolean(),
      }),
    ),
    rescuedAnimalIds: z.array(z.string()),
    claimedMilestoneIds: z
      .array(z.enum(['health_25', 'health_50', 'health_80']))
      .optional(),
    lastHydratedAtMs: z.number().finite().nonnegative(),
  }),
});

export interface LegacyMigrationCandidate {
  readonly source: LegacySaveSource;
  readonly storageKey: string;
  readonly label: string;
  readonly valid: boolean;
  readonly treelings: number;
  readonly treeCount: number;
  readonly savedAtMs: number;
  readonly summary: string;
  readonly errorReason?: string;
}

export interface LegacyMigrationDetection {
  readonly hasActiveEcoRiseSave: boolean;
  readonly migrationAlreadyHandled: boolean;
  readonly candidates: readonly LegacyMigrationCandidate[];
  readonly needsUserChoice: boolean;
}

function safeReadKey(storage: EcoRiseStorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteKey(
  storage: EcoRiseStorageLike | null,
  key: string,
  value: string,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function convertPreviewSnapshotToEcoRise(
  raw: z.infer<typeof legacyPreviewSnapshotSchema>,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
): EcoRiseGameState {
  const safeNow = Math.trunc(nowMs);
  const seedInventory: Record<EcoRiseSpeciesId, number> = {
    ...createInitialSeedInventory(catalog),
  };
  for (const tree of catalog.trees) {
    const val = raw.seedInventory?.[tree.id];
    seedInventory[tree.id] = typeof val === 'number' && val >= 0 ? val : 0;
  }

  const clearedSet = new Set<string>(['gp_01', 'gp_02', 'gp_03']);
  for (const plotId of raw.clearedPlotIds) {
    if (catalog.spacesById[plotId]) {
      clearedSet.add(plotId);
    }
  }

  const plantedTrees: EcoRisePlantedTree[] = [];
  const seenSpaceIds = new Set<string>();
  for (let i = 0; i < raw.plantedTrees.length; i += 1) {
    const legacyTree = raw.plantedTrees[i];
    if (!legacyTree) continue;
    const spec = catalog.treesById[legacyTree.speciesId];
    if (
      !spec ||
      !catalog.spacesById[legacyTree.plotId] ||
      seenSpaceIds.has(legacyTree.plotId)
    ) {
      continue;
    }
    seenSpaceIds.add(legacyTree.plotId);
    clearedSet.add(legacyTree.plotId);

    const durationMs = spec.growthDurationSec * 1000;
    const ratio = Math.min(1, Math.max(0, legacyTree.waterings / 25));
    const isAlreadyMature = legacyTree.waterings >= 20;
    const growthBoostMs = isAlreadyMature ? durationMs : Math.round(durationMs * ratio);

    plantedTrees.push({
      instanceId: `migrated_preview_${legacyTree.plotId}_${i + 1}`,
      spaceId: legacyTree.plotId,
      speciesId: legacyTree.speciesId,
      plantedAtMs: Math.min(safeNow, Math.trunc(legacyTree.plantedAtMs)),
      growthDurationMs: durationMs,
      growthBoostMs,
      wateredCount: Math.floor(legacyTree.waterings),
      lastWateredAtMs:
        legacyTree.lastWateredAtMs != null
          ? Math.max(
              Math.trunc(legacyTree.plantedAtMs),
              Math.trunc(legacyTree.lastWateredAtMs),
            )
          : null,
      waterReadyAtMs: legacyTree.waterReadyAtMs ?? safeNow,
      maturityRewardClaimed: isAlreadyMature,
      rescuePending: Boolean(legacyTree.rescuePending),
    });
  }

  const claimedMissionIds = (raw.claimedMissionIds ?? []).filter(
    (id, index, arr) => Boolean(catalog.missionsById[id]) && arr.indexOf(id) === index,
  );

  const stolenCases = (raw.stolenCases ?? []).map((c) => ({
    id: c.id,
    threatKind: c.threatKind,
    targetKind: c.targetKind,
    targetName: c.targetName,
    ...(c.targetPlotId && catalog.spacesById[c.targetPlotId]
      ? { targetSpaceId: c.targetPlotId }
      : {}),
    zoneId: c.zoneId,
    createdAtMs: Math.trunc(c.createdAtMs),
  }));

  const rescuedLog = (raw.rescuedLog ?? []).slice(0, 30).map((r) => ({
    id: r.id,
    assetName: r.assetName,
    assetKind: r.assetKind,
    zoneId: r.zoneId,
    outcome: r.outcome,
    timestampMs: Math.trunc(r.timestampMs),
  }));

  return {
    worldId: catalog.worldId,
    treelings: createTreelingsBalance(raw.treelings),
    avatar: raw.avatar ? { ...raw.avatar } : { ...DEFAULT_GUARDIAN_AVATAR },
    hasCompletedIntro: true,
    outpostRestored: Boolean(raw.outpostRestored),
    clearedSpaceIds: Array.from(clearedSet),
    seedInventory,
    plantedTrees,
    claimedMissionIds,
    claimedMilestoneIds: [],
    activePlayAlertMs: Math.trunc(raw.activePlayAlertMs ?? 0),
    nextThreatKind: raw.nextThreatKind ?? 'poacher',
    stolenCases,
    rescuedLog,
    lastHydratedAtMs: safeNow,
    extensionHooks: {
      unlockedBiomeIds: [catalog.worldId],
      inventoryItems: {},
      equippedPetId: null,
      equipmentTiers: {},
      streakDays: 0,
      lastStreakDateIso: null,
    },
  };
}

function mapClassicPlotIdToEcoRiseSpace(plotId: string, fallbackIndex: number): string {
  const match = /(\d+)$/.exec(plotId);
  const num = match ? Number.parseInt(match[1] ?? '', 10) : fallbackIndex + 1;
  const clamped = Math.max(
    1,
    Math.min(60, Number.isFinite(num) ? num : fallbackIndex + 1),
  );
  return `gp_${String(clamped).padStart(2, '0')}`;
}

function convertClassicEnvelopeToEcoRise(
  raw: z.infer<typeof legacyClassicEnvelopeSchema>,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
): EcoRiseGameState {
  const safeNow = Math.trunc(nowMs);
  const { payload } = raw;

  const seedInventory = Object.fromEntries(catalog.trees.map((t) => [t.id, 0])) as Record<
    EcoRiseSpeciesId,
    number
  >;

  for (const [speciesId, count] of Object.entries(payload.seedInventory)) {
    const valid = ecoRiseSpeciesIdSchema.safeParse(speciesId);
    if (valid.success) {
      seedInventory[valid.data] = count;
    }
  }

  const clearedSet = new Set<string>(['gp_01', 'gp_02', 'gp_03']);
  const plantedTrees: EcoRisePlantedTree[] = [];
  const seenSpaceIds = new Set<string>();

  payload.plantedTrees.forEach((legacyTree, idx) => {
    const validSpecies = ecoRiseSpeciesIdSchema.safeParse(legacyTree.speciesId);
    if (!validSpecies.success) return;
    const spec = catalog.treesById[validSpecies.data];
    if (!spec) return;

    const spaceId = mapClassicPlotIdToEcoRiseSpace(legacyTree.plotId, idx);
    if (!catalog.spacesById[spaceId] || seenSpaceIds.has(spaceId)) return;

    seenSpaceIds.add(spaceId);
    clearedSet.add(spaceId);

    plantedTrees.push({
      instanceId: `migrated_classic_${legacyTree.instanceId}`,
      spaceId,
      speciesId: validSpecies.data,
      plantedAtMs: Math.min(safeNow, Math.trunc(legacyTree.plantedAtMs)),
      growthDurationMs: spec.growthDurationSec * 1000,
      growthBoostMs: Math.trunc(legacyTree.growthBoostMs),
      wateredCount: legacyTree.wateredCount,
      lastWateredAtMs:
        legacyTree.wateredCount > 0
          ? Math.min(safeNow, Math.trunc(legacyTree.plantedAtMs))
          : null,
      waterReadyAtMs: safeNow,
      maturityRewardClaimed: legacyTree.maturityRewardClaimed,
      rescuePending: false,
    });
  });

  const milestones: EcoRiseMilestoneId[] = Array.from(
    new Set(payload.claimedMilestoneIds ?? []),
  );

  return {
    worldId: catalog.worldId,
    treelings: createTreelingsBalance(payload.treelings),
    avatar: { ...DEFAULT_GUARDIAN_AVATAR },
    hasCompletedIntro: true,
    outpostRestored: payload.clearedLitterPlotIds.length >= 2,
    clearedSpaceIds: Array.from(clearedSet),
    seedInventory,
    plantedTrees,
    claimedMissionIds: [],
    claimedMilestoneIds: milestones,
    activePlayAlertMs: 0,
    nextThreatKind: 'poacher',
    stolenCases: [],
    rescuedLog: payload.rescuedAnimalIds.includes('eastern_box_turtle')
      ? [
          {
            id: `migrated_turtle_${safeNow}`,
            assetName: 'Eastern Box Turtle',
            assetKind: 'animal',
            zoneId: 'creekside_refuge',
            outcome: 'recovered',
            timestampMs: safeNow,
          },
        ]
      : [],
    lastHydratedAtMs: Math.max(safeNow, Math.trunc(payload.lastHydratedAtMs)),
    extensionHooks: {
      unlockedBiomeIds: [catalog.worldId],
      inventoryItems: {},
      equippedPetId: null,
      equipmentTiers: {},
      streakDays: 0,
      lastStreakDateIso: null,
    },
  };
}

/**
 * Inspects localStorage for legacy Canopy Keepers saves without modifying any keys.
 */
export function detectLegacySaves(
  catalog: ValidatedEcoRiseWorldCatalog,
  storage: EcoRiseStorageLike | null = getBrowserLocalStorage(),
): LegacyMigrationDetection {
  const hasActiveEcoRiseSave = safeReadKey(storage, ECORISE_SAVE_STORAGE_KEY) !== null;
  const migrationAlreadyHandled =
    safeReadKey(storage, LEGACY_MIGRATION_DISMISSED_KEY) === 'true';

  const candidates: LegacyMigrationCandidate[] = [];

  const rawPreview = safeReadKey(storage, LEGACY_PREVIEW_STORAGE_KEY);
  if (rawPreview !== null) {
    try {
      const parsed: unknown = JSON.parse(rawPreview);
      const checked = legacyPreviewSnapshotSchema.safeParse(parsed);
      if (checked.success) {
        const preview = checked.data;
        candidates.push({
          source: 'preview',
          storageKey: LEGACY_PREVIEW_STORAGE_KEY,
          label: 'Previous Forest Guardian Save',
          valid: true,
          treelings: preview.treelings,
          treeCount: preview.plantedTrees.length,
          savedAtMs: preview.savedAtMs,
          summary: `${preview.plantedTrees.length} planted trees • ${preview.treelings} Treelings • ${preview.clearedPlotIds.length} cleared spaces`,
        });
      } else {
        candidates.push({
          source: 'preview',
          storageKey: LEGACY_PREVIEW_STORAGE_KEY,
          label: 'Previous Forest Guardian Save',
          valid: false,
          treelings: 0,
          treeCount: 0,
          savedAtMs: 0,
          summary: 'Corrupted legacy preview save (cannot be migrated automatically).',
          errorReason: checked.error.issues[0]?.message ?? 'Invalid schema',
        });
      }
    } catch {
      candidates.push({
        source: 'preview',
        storageKey: LEGACY_PREVIEW_STORAGE_KEY,
        label: 'Previous Forest Guardian Save',
        valid: false,
        treelings: 0,
        treeCount: 0,
        savedAtMs: 0,
        summary: 'Malformed JSON in legacy preview save.',
        errorReason: 'Invalid JSON syntax',
      });
    }
  }

  const rawClassic = safeReadKey(storage, LEGACY_CLASSIC_STORAGE_KEY);
  if (rawClassic !== null) {
    try {
      const parsed: unknown = JSON.parse(rawClassic);
      const checked = legacyClassicEnvelopeSchema.safeParse(parsed);
      if (checked.success) {
        const classic = checked.data;
        candidates.push({
          source: 'classic',
          storageKey: LEGACY_CLASSIC_STORAGE_KEY,
          label: 'Previous Classic Woodland Save',
          valid: true,
          treelings: classic.payload.treelings,
          treeCount: classic.payload.plantedTrees.length,
          savedAtMs: classic.savedAtMs,
          summary: `${classic.payload.plantedTrees.length} planted trees • ${classic.payload.treelings} Treelings`,
        });
      } else {
        candidates.push({
          source: 'classic',
          storageKey: LEGACY_CLASSIC_STORAGE_KEY,
          label: 'Previous Classic Woodland Save',
          valid: false,
          treelings: 0,
          treeCount: 0,
          savedAtMs: 0,
          summary: 'Corrupted legacy classic save (cannot be migrated automatically).',
          errorReason: checked.error.issues[0]?.message ?? 'Invalid schema',
        });
      }
    } catch {
      candidates.push({
        source: 'classic',
        storageKey: LEGACY_CLASSIC_STORAGE_KEY,
        label: 'Previous Classic Woodland Save',
        valid: false,
        treelings: 0,
        treeCount: 0,
        savedAtMs: 0,
        summary: 'Malformed JSON in legacy classic save.',
        errorReason: 'Invalid JSON syntax',
      });
    }
  }

  // Silence unused warning while keeping catalog available for future cross-checks.
  void catalog;

  const needsUserChoice =
    !hasActiveEcoRiseSave && !migrationAlreadyHandled && candidates.length > 0;

  return {
    hasActiveEcoRiseSave,
    migrationAlreadyHandled,
    candidates,
    needsUserChoice,
  };
}

/**
 * Copies existing legacy saves into non-destructive backup keys BEFORE any migration or fresh start.
 */
export function backupLegacySaves(
  storage: EcoRiseStorageLike | null = getBrowserLocalStorage(),
): { readonly backedUpClassic: boolean; readonly backedUpPreview: boolean } {
  let backedUpClassic = false;
  let backedUpPreview = false;

  const rawClassic = safeReadKey(storage, LEGACY_CLASSIC_STORAGE_KEY);
  if (rawClassic !== null && safeReadKey(storage, LEGACY_BACKUP_CLASSIC_KEY) === null) {
    backedUpClassic = safeWriteKey(storage, LEGACY_BACKUP_CLASSIC_KEY, rawClassic);
  }

  const rawPreview = safeReadKey(storage, LEGACY_PREVIEW_STORAGE_KEY);
  if (rawPreview !== null && safeReadKey(storage, LEGACY_BACKUP_PREVIEW_KEY) === null) {
    backedUpPreview = safeWriteKey(storage, LEGACY_BACKUP_PREVIEW_KEY, rawPreview);
  }

  return { backedUpClassic, backedUpPreview };
}

export type LegacyMigrationExecutionResult =
  | {
      readonly ok: true;
      readonly state: EcoRiseGameState;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly state: EcoRiseGameState;
      readonly message: string;
    };

/**
 * Migrates ONE explicitly chosen legacy save into a Zod-validated EcoRiseGameState.
 * Never merges two incompatible histories; always creates non-destructive backups first.
 */
export function migrateSelectedLegacySave(
  source: LegacySaveSource,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  storage: EcoRiseStorageLike | null = getBrowserLocalStorage(),
): LegacyMigrationExecutionResult {
  backupLegacySaves(storage);

  const key =
    source === 'preview' ? LEGACY_PREVIEW_STORAGE_KEY : LEGACY_CLASSIC_STORAGE_KEY;
  const raw = safeReadKey(storage, key);
  const fallbackFresh = createInitialEcoRiseState(catalog, nowMs);

  if (raw === null) {
    return {
      ok: false,
      state: fallbackFresh,
      message:
        'Selected legacy save was not found. Ready to start a fresh EcoRise forest.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      state: fallbackFresh,
      message:
        'Legacy save JSON was corrupted and could not be migrated. Your original data remains backed up.',
    };
  }

  let migratedState: EcoRiseGameState | null = null;
  if (source === 'preview') {
    const checked = legacyPreviewSnapshotSchema.safeParse(parsed);
    if (!checked.success) {
      return {
        ok: false,
        state: fallbackFresh,
        message:
          'Legacy Forest Guardian save failed validation. Original save remains safely backed up.',
      };
    }
    migratedState = convertPreviewSnapshotToEcoRise(checked.data, catalog, nowMs);
  } else {
    const checked = legacyClassicEnvelopeSchema.safeParse(parsed);
    if (!checked.success) {
      return {
        ok: false,
        state: fallbackFresh,
        message:
          'Legacy Classic save failed validation. Original save remains safely backed up.',
      };
    }
    migratedState = convertClassicEnvelopeToEcoRise(checked.data, catalog, nowMs);
  }

  // Strictly validate the resulting EcoRise envelope before returning!
  const envelope = {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    savedAtMs: Math.trunc(nowMs),
    mode: 'normal' as const,
    payload: migratedState,
  };
  const verified = validateEcoRiseSaveEnvelope(envelope, catalog);
  if (!verified.ok) {
    return {
      ok: false,
      state: fallbackFresh,
      message: `Migrated save failed strict EcoRise validation: ${verified.errors.join('; ')}`,
    };
  }

  return {
    ok: true,
    state: verified.envelope.payload,
    message:
      source === 'preview'
        ? 'Migrated your previous Forest Guardian progress into EcoRise! Original save safely backed up.'
        : 'Migrated your previous Classic Woodland progress into EcoRise! Original save safely backed up.',
  };
}

/**
 * Marks legacy migration as completed strictly AFTER the new EcoRise save has been
 * successfully persisted. Never call before persistence succeeds.
 */
export function markLegacyMigrationHandled(
  storage: EcoRiseStorageLike | null = getBrowserLocalStorage(),
): boolean {
  return safeWriteKey(storage, LEGACY_MIGRATION_DISMISSED_KEY, 'true');
}

/**
 * Prepares a fresh EcoRise forest while backing up any legacy saves non-destructively.
 * Caller must persist the new EcoRise save before calling `markLegacyMigrationHandled`.
 */
export function startFreshWithLegacyBackup(
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  storage: EcoRiseStorageLike | null = getBrowserLocalStorage(),
): EcoRiseGameState {
  backupLegacySaves(storage);
  return createInitialEcoRiseState(catalog, nowMs);
}
