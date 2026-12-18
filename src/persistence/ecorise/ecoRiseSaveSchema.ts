import { z } from 'zod';
import {
  ecoRiseSpeciesIdSchema,
  guardianAvatarConfigSchema,
  woodlandZoneIdSchema,
  type EcoRiseSpeciesId,
  type ValidatedEcoRiseWorldCatalog,
} from '../../content/schemas/ecoRiseContentSchema';
import type {
  EcoRiseGameState,
  EcoRiseMilestoneId,
  EcoRisePlantedTree,
} from '../../simulation/ecorise';
import { createTreelingsBalance } from '../../simulation/economy/treelings';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  type SaveEnvelope,
} from '../interfaces/SaveRepository';

/**
 * Strict Zod validation for EcoRise versioned save envelopes (`ecorise_save_v1`).
 * Rejects negative balances, unknown species/spaces, duplicate IDs, invalid timestamps,
 * invalid avatar configs, malformed payloads, and unexpected derived properties (.strict()).
 */

const ecoRiseMilestoneIdSchema = z.enum(['health_25', 'health_50', 'health_80']);
const ecoRiseThreatKindSchema = z.enum(['poacher', 'illegal_logger']);

const plantedTreeSchema = z
  .object({
    instanceId: z.string().min(1).max(120),
    spaceId: z.string().min(1).max(40),
    speciesId: ecoRiseSpeciesIdSchema,
    plantedAtMs: z.number().finite().nonnegative(),
    growthDurationMs: z
      .number()
      .finite()
      .positive()
      .max(86_400_000 * 7),
    growthBoostMs: z.number().finite().nonnegative(),
    wateredCount: z.number().int().nonnegative().max(10_000),
    lastWateredAtMs: z.number().finite().nonnegative().nullable(),
    waterReadyAtMs: z.number().finite().nonnegative(),
    maturityRewardClaimed: z.boolean(),
    rescuePending: z.boolean(),
  })
  .strict();

const stolenCaseSchema = z
  .object({
    id: z.string().min(1).max(120),
    threatKind: ecoRiseThreatKindSchema,
    targetKind: z.enum(['animal', 'special_tree']),
    targetName: z.string().min(1).max(80),
    targetSpaceId: z.string().min(1).max(40).optional(),
    zoneId: woodlandZoneIdSchema,
    createdAtMs: z.number().finite().nonnegative(),
  })
  .strict();

const rescuedRecordSchema = z
  .object({
    id: z.string().min(1).max(120),
    assetName: z.string().min(1).max(80),
    assetKind: z.enum(['animal', 'special_tree']),
    zoneId: woodlandZoneIdSchema,
    outcome: z.enum(['defended', 'recovered']),
    timestampMs: z.number().finite().nonnegative(),
  })
  .strict();

const extensionHooksSchema = z
  .object({
    unlockedBiomeIds: z.array(z.string().min(1).max(60)).max(50),
    inventoryItems: z.record(z.string().min(1).max(60), z.number().int().nonnegative()),
    equippedPetId: z.string().min(1).max(60).nullable(),
    equipmentTiers: z.record(z.string().min(1).max(60), z.number().int().nonnegative()),
    streakDays: z.number().int().nonnegative().max(100_000),
    lastStreakDateIso: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
  })
  .strict();

const ecoRisePayloadSchema = z
  .object({
    worldId: z.string().min(2).max(60),
    treelings: z.number().int().nonnegative().max(100_000_000),
    avatar: guardianAvatarConfigSchema,
    hasCompletedIntro: z.boolean(),
    outpostRestored: z.boolean(),
    clearedSpaceIds: z.array(z.string().min(1).max(40)),
    seedInventory: z.record(z.string(), z.number().int().nonnegative().max(100_000)),
    plantedTrees: z.array(plantedTreeSchema),
    claimedMissionIds: z.array(z.string().min(1).max(80)),
    claimedMilestoneIds: z.array(ecoRiseMilestoneIdSchema),
    activePlayAlertMs: z.number().finite().nonnegative().max(86_400_000),
    nextThreatKind: ecoRiseThreatKindSchema,
    stolenCases: z.array(stolenCaseSchema).max(50),
    rescuedLog: z.array(rescuedRecordSchema).max(50),
    lastHydratedAtMs: z.number().finite().nonnegative(),
    extensionHooks: extensionHooksSchema,
  })
  .strict();

const ecoRiseEnvelopeSchema = z
  .object({
    schemaVersion: z.number().int().positive(),
    savedAtMs: z.number().finite().nonnegative(),
    mode: z.enum(['normal', 'demo']),
    payload: ecoRisePayloadSchema,
  })
  .strict();

export type EcoRiseSaveValidationResult =
  | { readonly ok: true; readonly envelope: SaveEnvelope<EcoRiseGameState> }
  | {
      readonly ok: false;
      readonly error: 'UNSUPPORTED_VERSION' | 'CORRUPTED_DATA';
      readonly errors: readonly string[];
    };

function extractSchemaVersion(input: unknown): number | null {
  if (typeof input !== 'object' || input === null) {
    return null;
  }
  const versionDesc = Object.getOwnPropertyDescriptor(input, 'schemaVersion');
  if (versionDesc && typeof versionDesc.value === 'number') {
    return versionDesc.value;
  }
  return null;
}

/**
 * Strictly validates an unknown parsed JSON object against both the Zod envelope schema
 * and the active EcoRise world catalog. Zero unsafe casts.
 */
export function validateEcoRiseSaveEnvelope(
  input: unknown,
  catalog: ValidatedEcoRiseWorldCatalog,
): EcoRiseSaveValidationResult {
  const rawVersion = extractSchemaVersion(input);
  if (rawVersion !== null && rawVersion !== CURRENT_SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: 'UNSUPPORTED_VERSION',
      errors: [
        `Save schemaVersion ${String(rawVersion)} does not match supported version ${CURRENT_SAVE_SCHEMA_VERSION}.`,
      ],
    };
  }

  const parsed = ecoRiseEnvelopeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'CORRUPTED_DATA',
      errors: parsed.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
        return `${path}: ${issue.message}`;
      }),
    };
  }

  const envelope = parsed.data;
  const { payload } = envelope;
  const errors: string[] = [];

  if (payload.worldId !== catalog.worldId) {
    errors.push(
      `payload.worldId: Expected "${catalog.worldId}", received "${payload.worldId}".`,
    );
  }

  const seenCleared = new Set<string>();
  for (const spaceId of payload.clearedSpaceIds) {
    if (!catalog.spacesById[spaceId]) {
      errors.push(`payload.clearedSpaceIds: Unknown spaceId "${spaceId}".`);
    }
    if (seenCleared.has(spaceId)) {
      errors.push(`payload.clearedSpaceIds: Duplicate spaceId "${spaceId}".`);
    }
    seenCleared.add(spaceId);
  }

  for (const speciesId of Object.keys(payload.seedInventory)) {
    const validSpecies = ecoRiseSpeciesIdSchema.safeParse(speciesId);
    if (!validSpecies.success || !catalog.treesById[validSpecies.data]) {
      errors.push(
        `payload.seedInventory: Unknown speciesId "${speciesId}" outside active catalog.`,
      );
    }
  }

  const seenInstanceIds = new Set<string>();
  const seenSpaceIds = new Set<string>();
  payload.plantedTrees.forEach((tree, index) => {
    if (seenInstanceIds.has(tree.instanceId)) {
      errors.push(
        `payload.plantedTrees.${index}.instanceId: Duplicate instanceId "${tree.instanceId}".`,
      );
    }
    seenInstanceIds.add(tree.instanceId);

    if (!catalog.spacesById[tree.spaceId]) {
      errors.push(
        `payload.plantedTrees.${index}.spaceId: Unknown spaceId "${tree.spaceId}".`,
      );
    }
    if (seenSpaceIds.has(tree.spaceId)) {
      errors.push(
        `payload.plantedTrees.${index}.spaceId: Duplicate planted tree on space "${tree.spaceId}".`,
      );
    }
    seenSpaceIds.add(tree.spaceId);

    if (!seenCleared.has(tree.spaceId)) {
      errors.push(
        `payload.plantedTrees.${index}.spaceId: Tree planted on uncleared space "${tree.spaceId}".`,
      );
    }

    if (tree.lastWateredAtMs !== null && tree.lastWateredAtMs < tree.plantedAtMs) {
      errors.push(
        `payload.plantedTrees.${index}.lastWateredAtMs: Cannot precede plantedAtMs.`,
      );
    }
  });

  const seenMissions = new Set<string>();
  for (const missionId of payload.claimedMissionIds) {
    if (!catalog.missionsById[missionId]) {
      errors.push(`payload.claimedMissionIds: Unknown missionId "${missionId}".`);
    }
    if (seenMissions.has(missionId)) {
      errors.push(`payload.claimedMissionIds: Duplicate missionId "${missionId}".`);
    }
    seenMissions.add(missionId);
  }

  const seenMilestones = new Set<EcoRiseMilestoneId>();
  for (const milestoneId of payload.claimedMilestoneIds) {
    if (seenMilestones.has(milestoneId)) {
      errors.push(`payload.claimedMilestoneIds: Duplicate milestoneId "${milestoneId}".`);
    }
    seenMilestones.add(milestoneId);
  }

  const seenCases = new Set<string>();
  for (const stolen of payload.stolenCases) {
    if (seenCases.has(stolen.id)) {
      errors.push(`payload.stolenCases: Duplicate case id "${stolen.id}".`);
    }
    seenCases.add(stolen.id);
    if (stolen.targetSpaceId && !catalog.spacesById[stolen.targetSpaceId]) {
      errors.push(
        `payload.stolenCases.${stolen.id}: Unknown targetSpaceId "${stolen.targetSpaceId}".`,
      );
    }
  }

  const seenRescued = new Set<string>();
  for (const record of payload.rescuedLog) {
    if (seenRescued.has(record.id)) {
      errors.push(`payload.rescuedLog: Duplicate record id "${record.id}".`);
    }
    seenRescued.add(record.id);
  }

  if (errors.length > 0) {
    return { ok: false, error: 'CORRUPTED_DATA', errors };
  }

  // Normalize full species inventory map with zero defaults for missing catalog keys.
  const normalizedInventory = Object.fromEntries(
    catalog.trees.map((tree) => [tree.id, payload.seedInventory[tree.id] ?? 0]),
  ) as Record<EcoRiseSpeciesId, number>;

  const validatedTrees: EcoRisePlantedTree[] = payload.plantedTrees.map((tree) => ({
    instanceId: tree.instanceId,
    spaceId: tree.spaceId,
    speciesId: tree.speciesId,
    plantedAtMs: tree.plantedAtMs,
    growthDurationMs: tree.growthDurationMs,
    growthBoostMs: tree.growthBoostMs,
    wateredCount: tree.wateredCount,
    lastWateredAtMs: tree.lastWateredAtMs,
    waterReadyAtMs: tree.waterReadyAtMs,
    maturityRewardClaimed: tree.maturityRewardClaimed,
    rescuePending: tree.rescuePending,
  }));

  const validatedState: EcoRiseGameState = {
    worldId: payload.worldId,
    treelings: createTreelingsBalance(payload.treelings),
    avatar: { ...payload.avatar },
    hasCompletedIntro: payload.hasCompletedIntro,
    outpostRestored: payload.outpostRestored,
    clearedSpaceIds: [...payload.clearedSpaceIds],
    seedInventory: normalizedInventory,
    plantedTrees: validatedTrees,
    claimedMissionIds: [...payload.claimedMissionIds],
    claimedMilestoneIds: [...payload.claimedMilestoneIds],
    activePlayAlertMs: payload.activePlayAlertMs,
    nextThreatKind: payload.nextThreatKind,
    stolenCases: payload.stolenCases.map((c) => ({ ...c })),
    rescuedLog: payload.rescuedLog.map((r) => ({ ...r })),
    lastHydratedAtMs: payload.lastHydratedAtMs,
    extensionHooks: {
      unlockedBiomeIds: [...payload.extensionHooks.unlockedBiomeIds],
      inventoryItems: { ...payload.extensionHooks.inventoryItems },
      equippedPetId: payload.extensionHooks.equippedPetId,
      equipmentTiers: { ...payload.extensionHooks.equipmentTiers },
      streakDays: payload.extensionHooks.streakDays,
      lastStreakDateIso: payload.extensionHooks.lastStreakDateIso,
    },
  };

  return {
    ok: true,
    envelope: {
      schemaVersion: envelope.schemaVersion,
      savedAtMs: envelope.savedAtMs,
      mode: envelope.mode,
      payload: validatedState,
    },
  };
}

export { createTreelingsBalance };
