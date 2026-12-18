import { DEFAULT_GUARDIAN_AVATAR } from '../../content/data/ecoRiseWorld';
import type {
  EcoRiseSpeciesId,
  GuardianAvatarConfig,
  ValidatedEcoRiseWorldCatalog,
  WoodlandZoneId,
} from '../../content/schemas/ecoRiseContentSchema';
import {
  createTreelingsBalance,
  earnTreelings,
  spendTreelings,
} from '../economy/treelings';
import {
  calculateWateringBoostMs,
  evaluateEcoRiseTreeGrowth,
  getEffectiveWaterCooldownMs,
} from './growth';
import { deriveEcoRiseMetrics } from './metrics';
import {
  ECORISE_DEFENSE_REWARD_TREELINGS,
  ECORISE_RANGER_ALERT_INTERVAL_MS,
  ECORISE_RECOVERY_REWARD_TREELINGS,
  ECORISE_RESTORATION_MILESTONES,
  ECORISE_STARTING_TREELINGS,
  type EcoRiseGameState,
  type EcoRiseMilestoneId,
  type EcoRisePlantedTree,
  type EcoRiseRescuedRecord,
  type EcoRiseStolenCase,
  type EcoRiseThreatKind,
} from './types';

/**
 * Pure immutable gameplay transitions for EcoRise (Batch 1).
 * Zero React, Phaser, Zustand, DOM, localStorage, or Date.now() dependencies.
 */

export interface EcoRiseActionResult<TExtra = Record<string, never>> {
  readonly ok: boolean;
  readonly state: EcoRiseGameState;
  readonly message: string;
  readonly error?: string;
  readonly extra?: TExtra;
}

export interface HydrationPayoutSummary {
  readonly newlyMaturedSpaceIds: readonly string[];
  readonly maturityTreelingsEarned: number;
  readonly newlyClaimedMilestones: readonly EcoRiseMilestoneId[];
  readonly milestoneTreelingsEarned: number;
}

function isValidTimestamp(nowMs: number): boolean {
  return Number.isFinite(nowMs) && nowMs >= 0;
}

export function createInitialSeedInventory(
  catalog: ValidatedEcoRiseWorldCatalog,
): Readonly<Record<EcoRiseSpeciesId, number>> {
  const inv: Record<string, number> = {};
  for (const tree of catalog.trees) {
    inv[tree.id] = 0;
  }
  inv.serviceberry = 2;
  inv.paper_birch = 1;
  return inv as Record<EcoRiseSpeciesId, number>;
}

/**
 * Creates a clean, fresh EcoRise starting state with explicit timestamp.
 */
export function createInitialEcoRiseState(
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  avatar: GuardianAvatarConfig = DEFAULT_GUARDIAN_AVATAR,
): EcoRiseGameState {
  const safeNow = isValidTimestamp(nowMs) ? Math.trunc(nowMs) : 0;
  return {
    worldId: catalog.worldId,
    treelings: createTreelingsBalance(ECORISE_STARTING_TREELINGS),
    avatar: { ...avatar },
    hasCompletedIntro: false,
    outpostRestored: false,
    clearedSpaceIds: ['gp_01', 'gp_02', 'gp_03'],
    seedInventory: createInitialSeedInventory(catalog),
    plantedTrees: [],
    claimedMissionIds: [],
    claimedMilestoneIds: [],
    activePlayAlertMs: 0,
    nextThreatKind: 'poacher',
    stolenCases: [],
    rescuedLog: [],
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

/**
 * Evaluates offline tree maturity and one-time restoration milestone rewards.
 * Guaranteed idempotent: repeated calls at the same or later timestamps NEVER double-pay.
 */
export function hydrateEcoRiseState(
  state: EcoRiseGameState,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult<HydrationPayoutSummary> {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Timestamp must be a non-negative finite number.',
    };
  }

  const safeNow = Math.max(state.lastHydratedAtMs, Math.trunc(nowMs));
  let treelings = state.treelings;
  const newlyMaturedSpaceIds: string[] = [];
  let maturityTreelingsEarned = 0;

  const updatedTrees = state.plantedTrees.map((tree): EcoRisePlantedTree => {
    if (tree.maturityRewardClaimed || tree.rescuePending) {
      return tree;
    }
    const growth = evaluateEcoRiseTreeGrowth(tree, safeNow, speedMultiplier);
    if (!growth.isMature) {
      return tree;
    }
    const spec = catalog.treesById[tree.speciesId];
    const reward = spec ? spec.maturityRewardTreelings : 30;
    const earn = earnTreelings(treelings, reward);
    if (earn.ok) {
      treelings = earn.balance;
      maturityTreelingsEarned += earn.earned;
    }
    newlyMaturedSpaceIds.push(tree.spaceId);
    return {
      ...tree,
      maturityRewardClaimed: true,
    };
  });

  const intermediateState: EcoRiseGameState = {
    ...state,
    treelings,
    plantedTrees: updatedTrees,
    lastHydratedAtMs: safeNow,
  };

  const metrics = deriveEcoRiseMetrics(
    intermediateState,
    catalog,
    safeNow,
    speedMultiplier,
  );

  const claimedMilestones = new Set<EcoRiseMilestoneId>(state.claimedMilestoneIds);
  const newlyClaimedMilestones: EcoRiseMilestoneId[] = [];
  let milestoneTreelingsEarned = 0;

  for (const milestone of ECORISE_RESTORATION_MILESTONES) {
    if (
      !claimedMilestones.has(milestone.id) &&
      metrics.ecosystemHealth >= milestone.thresholdPercent
    ) {
      const earn = earnTreelings(treelings, milestone.rewardTreelings);
      if (earn.ok) {
        treelings = earn.balance;
        milestoneTreelingsEarned += earn.earned;
        claimedMilestones.add(milestone.id);
        newlyClaimedMilestones.push(milestone.id);
      }
    }
  }

  const nextState: EcoRiseGameState = {
    ...intermediateState,
    treelings,
    claimedMilestoneIds: Array.from(claimedMilestones),
  };

  const totalEarned = maturityTreelingsEarned + milestoneTreelingsEarned;
  const message =
    totalEarned > 0
      ? `Forest grew! Earned +${totalEarned} Treelings from mature trees & milestones.`
      : 'Forest synced.';

  return {
    ok: true,
    state: nextState,
    message,
    extra: {
      newlyMaturedSpaceIds,
      maturityTreelingsEarned,
      newlyClaimedMilestones,
      milestoneTreelingsEarned,
    },
  };
}

/**
 * Permanently free Shovel obstacle clearing.
 */
export function clearEcoRiseObstacle(
  state: EcoRiseGameState,
  spaceId: string,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const space = catalog.spacesById[spaceId];
  if (!space) {
    return {
      ok: false,
      state,
      error: 'UNKNOWN_SPACE',
      message: 'That restoration space does not exist.',
    };
  }
  if (state.clearedSpaceIds.includes(spaceId)) {
    return {
      ok: false,
      state,
      error: 'ALREADY_CLEARED',
      message: `${space.label} is already cleared and ready to plant!`,
    };
  }

  const nextState: EcoRiseGameState = {
    ...state,
    clearedSpaceIds: [...state.clearedSpaceIds, spaceId],
    lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
  };

  const hydrated = hydrateEcoRiseState(nextState, catalog, nowMs, speedMultiplier);
  return {
    ok: true,
    state: hydrated.state,
    message: `New planting space restored in ${space.zoneName}! (Free Shovel)`,
  };
}

/**
 * Plants an owned seed into a cleared, unoccupied space.
 * Sets `waterReadyAtMs = safeNow` so the first watering boost is immediately available.
 */
export function plantEcoRiseSeed(
  state: EcoRiseGameState,
  spaceId: string,
  speciesId: EcoRiseSpeciesId,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult<{ readonly plantedTree: EcoRisePlantedTree }> {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const space = catalog.spacesById[spaceId];
  if (!space) {
    return {
      ok: false,
      state,
      error: 'UNKNOWN_SPACE',
      message: 'That forest space does not exist.',
    };
  }
  const species = catalog.treesById[speciesId];
  if (!species) {
    return {
      ok: false,
      state,
      error: 'UNKNOWN_SPECIES',
      message: 'Unknown tree species.',
    };
  }
  if (!state.clearedSpaceIds.includes(spaceId)) {
    return {
      ok: false,
      state,
      error: 'SPACE_OBSTRUCTED',
      message: 'Clear the obstacle with your free Shovel before planting here.',
    };
  }
  if (state.plantedTrees.some((t) => t.spaceId === spaceId)) {
    return {
      ok: false,
      state,
      error: 'SPACE_OCCUPIED',
      message: 'A tree is already growing in this clearing.',
    };
  }
  const ownedCount = state.seedInventory[speciesId] ?? 0;
  if (ownedCount < 1) {
    return {
      ok: false,
      state,
      error: 'NO_SEEDS',
      message: `No ${species.name} seeds left! Visit the Marketplace or earn seeds from Missions.`,
    };
  }

  const safeNow = Math.max(state.lastHydratedAtMs, Math.trunc(nowMs));
  const plantedTree: EcoRisePlantedTree = {
    instanceId: `tree_${spaceId}_${safeNow}_${state.plantedTrees.length + 1}`,
    spaceId,
    speciesId,
    plantedAtMs: safeNow,
    growthDurationMs: species.growthDurationSec * 1000,
    growthBoostMs: 0,
    wateredCount: 0,
    lastWateredAtMs: null,
    waterReadyAtMs: safeNow,
    maturityRewardClaimed: false,
    rescuePending: false,
  };

  const nextState: EcoRiseGameState = {
    ...state,
    seedInventory: {
      ...state.seedInventory,
      [speciesId]: ownedCount - 1,
    },
    plantedTrees: [...state.plantedTrees, plantedTree],
    lastHydratedAtMs: Math.max(state.lastHydratedAtMs, safeNow),
  };

  const hydrated = hydrateEcoRiseState(nextState, catalog, safeNow, speedMultiplier);
  return {
    ok: true,
    state: hydrated.state,
    message: `Planted ${species.name} in ${space.zoneName}! Tap to water for a growth boost.`,
    extra: { plantedTree },
  };
}

/**
 * Applies a controlled watering speed boost with per-tree cooldown anti-exploit.
 */
export function waterEcoRiseTree(
  state: EcoRiseGameState,
  spaceId: string,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult<{
  readonly boostMs: number;
  readonly maturedNow: boolean;
  readonly cooldownSec: number;
}> {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const tree = state.plantedTrees.find((t) => t.spaceId === spaceId);
  if (!tree) {
    return {
      ok: false,
      state,
      error: 'NO_TREE',
      message: 'Select a planted tree to water it.',
    };
  }
  const spec = catalog.treesById[tree.speciesId];
  const treeName = spec?.name ?? tree.speciesId;

  if (tree.rescuePending) {
    return {
      ok: false,
      state,
      error: 'RESCUE_PENDING',
      message: `${treeName} is awaiting recovery! Open Missions to complete its 5-question Recovery Challenge.`,
    };
  }

  const safeNow = Math.max(state.lastHydratedAtMs, Math.trunc(nowMs));
  const currentGrowth = evaluateEcoRiseTreeGrowth(tree, safeNow, speedMultiplier);
  if (currentGrowth.isMature) {
    const hydrated = hydrateEcoRiseState(state, catalog, safeNow, speedMultiplier);
    return {
      ok: false,
      state: hydrated.state,
      error: 'ALREADY_MATURE',
      message: `${treeName} is already fully mature and thriving!`,
    };
  }

  if (!currentGrowth.isWaterReady) {
    const waitSec = Math.max(1, Math.ceil(currentGrowth.waterCooldownRemainingMs / 1000));
    return {
      ok: false,
      state,
      error: 'WATER_COOLDOWN_ACTIVE',
      message: `${treeName} was just watered! Next boost ready in ${waitSec}s (still growing naturally).`,
    };
  }

  const boostMs = calculateWateringBoostMs(tree, safeNow, speedMultiplier);
  const cooldownMs = getEffectiveWaterCooldownMs(speedMultiplier);
  const updatedTree: EcoRisePlantedTree = {
    ...tree,
    growthBoostMs: tree.growthBoostMs + boostMs,
    wateredCount: tree.wateredCount + 1,
    lastWateredAtMs: safeNow,
    waterReadyAtMs: safeNow + cooldownMs,
  };

  const nextState: EcoRiseGameState = {
    ...state,
    plantedTrees: state.plantedTrees.map((t) =>
      t.spaceId === spaceId ? updatedTree : t,
    ),
    lastHydratedAtMs: Math.max(state.lastHydratedAtMs, safeNow),
  };

  const hydrated = hydrateEcoRiseState(nextState, catalog, safeNow, speedMultiplier);
  const afterGrowth = evaluateEcoRiseTreeGrowth(updatedTree, safeNow, speedMultiplier);
  const boostSec = Math.round(boostMs / 1000);
  const cooldownSec = Math.round(cooldownMs / 1000);

  return {
    ok: true,
    state: hydrated.state,
    message: afterGrowth.isMature
      ? `${treeName} reached full maturity! +${spec?.maturityRewardTreelings ?? 30} Treelings!`
      : `Watered ${treeName} (-${boostSec}s growth time, ${afterGrowth.percent}% grown). Next water boost in ${cooldownSec}s.`,
    extra: {
      boostMs,
      maturedNow: afterGrowth.isMature,
      cooldownSec,
    },
  };
}

/**
 * Atomic single-seed purchase using pure spendTreelings.
 */
export function purchaseEcoRiseSeed(
  state: EcoRiseGameState,
  speciesId: EcoRiseSpeciesId,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
): EcoRiseActionResult {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const spec = catalog.treesById[speciesId];
  if (!spec) {
    return {
      ok: false,
      state,
      error: 'UNKNOWN_SPECIES',
      message: 'Seed species is not in the active catalog.',
    };
  }

  const spend = spendTreelings(state.treelings, spec.costTreelings);
  if (!spend.ok) {
    return {
      ok: false,
      state,
      error: spend.error,
      message: `Need ${spec.costTreelings} Treelings to buy ${spec.name} (you have ${state.treelings}).`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      treelings: spend.balance,
      seedInventory: {
        ...state.seedInventory,
        [speciesId]: (state.seedInventory[speciesId] ?? 0) + 1,
      },
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
    },
    message: `Bought 1 ${spec.name} seed for ${spec.costTreelings} Treelings.`,
  };
}

/**
 * Atomic transparent bundle purchase — never randomized, validates all items before mutating.
 */
export function purchaseEcoRiseBundle(
  state: EcoRiseGameState,
  bundleId: string,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
): EcoRiseActionResult {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const bundle = catalog.bundlesById[bundleId];
  if (!bundle) {
    return {
      ok: false,
      state,
      error: 'UNKNOWN_BUNDLE',
      message: 'That seed pack is unavailable.',
    };
  }

  for (const item of bundle.contents) {
    if (!catalog.treesById[item.speciesId] || item.quantity <= 0) {
      return {
        ok: false,
        state,
        error: 'INVALID_BUNDLE_CONTENTS',
        message: 'Bundle contents failed validation.',
      };
    }
  }

  const spend = spendTreelings(state.treelings, bundle.costTreelings);
  if (!spend.ok) {
    return {
      ok: false,
      state,
      error: spend.error,
      message: `Need ${bundle.costTreelings} Treelings for ${bundle.name} (you have ${state.treelings}).`,
    };
  }

  const nextInventory: Record<EcoRiseSpeciesId, number> = { ...state.seedInventory };
  for (const item of bundle.contents) {
    nextInventory[item.speciesId] = (nextInventory[item.speciesId] ?? 0) + item.quantity;
  }

  return {
    ok: true,
    state: {
      ...state,
      treelings: spend.balance,
      seedInventory: nextInventory,
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
    },
    message: `Purchased ${bundle.name}! All guaranteed seeds added to your pack.`,
  };
}

/**
 * Claims a completed conservation mission strictly once.
 */
export function claimEcoRiseMission(
  state: EcoRiseGameState,
  missionId: string,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const mission = catalog.missionsById[missionId];
  if (!mission) {
    return { ok: false, state, error: 'UNKNOWN_MISSION', message: 'Mission not found.' };
  }
  if (state.claimedMissionIds.includes(missionId)) {
    return {
      ok: false,
      state,
      error: 'ALREADY_CLAIMED',
      message: `${mission.title} has already been claimed.`,
    };
  }

  const metrics = deriveEcoRiseMetrics(state, catalog, nowMs, speedMultiplier);
  const status = metrics.missionStatuses.find((m) => m.id === missionId);
  if (!status?.isComplete) {
    return {
      ok: false,
      state,
      error: 'INCOMPLETE_MISSION',
      message: `Complete "${mission.title}" first (${status?.progressLabel ?? 'in progress'}).`,
    };
  }

  const earn = earnTreelings(state.treelings, mission.rewardTreelings);
  if (!earn.ok) {
    return { ok: false, state, error: earn.error, message: earn.message };
  }

  const nextInventory: Record<EcoRiseSpeciesId, number> = { ...state.seedInventory };
  let seedNote = '';
  if (mission.rewardSpecialSeed) {
    nextInventory[mission.rewardSpecialSeed] =
      (nextInventory[mission.rewardSpecialSeed] ?? 0) + 1;
    const spec = catalog.treesById[mission.rewardSpecialSeed];
    seedNote = spec ? ` + 1 ${spec.name} seed` : '';
  }

  return {
    ok: true,
    state: {
      ...state,
      treelings: earn.balance,
      seedInventory: nextInventory,
      claimedMissionIds: [...state.claimedMissionIds, missionId],
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
    },
    message: `Mission claimed! +${mission.rewardTreelings} Treelings${seedNote}.`,
  };
}

/**
 * Pure validated transition awarding Nature Trivia Treelings into EcoRiseGameState.
 */
export function awardEcoRiseTriviaReward(
  state: EcoRiseGameState,
  rewardTreelings: number,
  nowMs: number,
): EcoRiseActionResult<{ readonly earned: number }> {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const earn = earnTreelings(state.treelings, rewardTreelings);
  if (!earn.ok) {
    return { ok: false, state, error: earn.error, message: earn.message };
  }

  return {
    ok: true,
    state: {
      ...state,
      treelings: earn.balance,
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
    },
    message: `Nature Trivia complete! Earned +${earn.earned} Treelings.`,
    extra: { earned: earn.earned },
  };
}

export function restoreEcoRiseOutpost(
  state: EcoRiseGameState,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  if (state.outpostRestored) {
    return { ok: true, state, message: 'Ranger Outpost is already restored.' };
  }
  const nextState: EcoRiseGameState = {
    ...state,
    outpostRestored: true,
    lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
  };
  const hydrated = hydrateEcoRiseState(nextState, catalog, nowMs, speedMultiplier);
  return {
    ok: true,
    state: hydrated.state,
    message: 'Ranger Outpost restored! The sanctuary beacon is shining.',
  };
}

export function updateEcoRiseAvatar(
  state: EcoRiseGameState,
  avatar: GuardianAvatarConfig,
  nowMs: number,
): EcoRiseActionResult {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const trimmedName = avatar.name.trim().slice(0, 24) || 'Forest Guardian';
  return {
    ok: true,
    state: {
      ...state,
      avatar: { ...avatar, name: trimmedName },
      hasCompletedIntro: true,
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, Math.trunc(nowMs)),
    },
    message: `Welcome, ${trimmedName}!`,
  };
}

/**
 * Advances active-play Ranger Alert timer strictly when protected assets exist.
 * Returns `shouldTriggerAlert: true` once 5 minutes of active play accumulate.
 */
export function tickEcoRiseAlertTimer(
  state: EcoRiseGameState,
  deltaMs: number,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseActionResult<{ readonly shouldTriggerAlert: boolean }> {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0 || !isValidTimestamp(nowMs)) {
    return {
      ok: true,
      state,
      message: 'No timer advance.',
      extra: { shouldTriggerAlert: false },
    };
  }
  const metrics = deriveEcoRiseMetrics(state, catalog, nowMs, speedMultiplier);
  if (!metrics.hasProtectedAssets) {
    return {
      ok: true,
      state,
      message: 'No protected assets yet.',
      extra: { shouldTriggerAlert: false },
    };
  }

  const nextAccum = state.activePlayAlertMs + Math.trunc(deltaMs);
  if (nextAccum >= ECORISE_RANGER_ALERT_INTERVAL_MS) {
    return {
      ok: true,
      state: {
        ...state,
        activePlayAlertMs: 0,
      },
      message: 'Ranger Alert triggered!',
      extra: { shouldTriggerAlert: true },
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      activePlayAlertMs: nextAccum,
    },
    message: 'Alert timer ticked.',
    extra: { shouldTriggerAlert: false },
  };
}

export interface AlertTargetChoice {
  readonly threatKind: EcoRiseThreatKind;
  readonly targetKind: 'animal' | 'special_tree';
  readonly targetName: string;
  readonly targetSpaceId?: string;
  readonly zoneId: WoodlandZoneId;
}

/**
 * Picks a deterministic protected target for a Ranger Alert based on alternating threat kind.
 */
export function selectRangerAlertTarget(
  state: EcoRiseGameState,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): AlertTargetChoice | null {
  const metrics = deriveEcoRiseMetrics(state, catalog, nowMs, speedMultiplier);
  const specialTrees = state.plantedTrees.filter((t) => {
    const spec = catalog.treesById[t.speciesId];
    return spec?.category === 'special' && !t.rescuePending;
  });
  const stolenNames = new Set(state.stolenCases.map((c) => c.targetName));
  const protectedAnimals = catalog.animals.filter(
    (a) =>
      a.guideCategory === 'protected' &&
      metrics.protectedWildlifeUnlocked &&
      !stolenNames.has(a.name),
  );

  const preferredThreat = state.nextThreatKind;

  if (preferredThreat === 'poacher' && protectedAnimals.length > 0) {
    const target = protectedAnimals[0];
    if (target) {
      return {
        threatKind: 'poacher',
        targetKind: 'animal',
        targetName: target.name,
        zoneId: target.zoneId,
      };
    }
  }

  if (specialTrees.length > 0) {
    const targetTree = specialTrees[0];
    if (targetTree) {
      const spec = catalog.treesById[targetTree.speciesId];
      const space = catalog.spacesById[targetTree.spaceId];
      return {
        threatKind: 'illegal_logger',
        targetKind: 'special_tree',
        targetName: spec?.name ?? targetTree.speciesId,
        targetSpaceId: targetTree.spaceId,
        zoneId: space?.zoneId ?? 'deep_woodland_sanctuary',
      };
    }
  }

  if (protectedAnimals.length > 0) {
    const target = protectedAnimals[0];
    if (target) {
      return {
        threatKind: 'poacher',
        targetKind: 'animal',
        targetName: target.name,
        zoneId: target.zoneId,
      };
    }
  }

  return null;
}

/**
 * Resolves a 3-question Rapid Ranger Challenge (pass >= 2/3 defends + +50T; fail/timeout creates a recoverable case).
 */
export function resolveEcoRiseRangerChallenge(
  state: EcoRiseGameState,
  target: AlertTargetChoice,
  correctCount: number,
  totalQuestions: number,
  nowMs: number,
): EcoRiseActionResult<{ readonly defended: boolean; readonly caseId?: string }> {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const safeNow = Math.max(state.lastHydratedAtMs, Math.trunc(nowMs));
  const nextThreat: EcoRiseThreatKind =
    target.threatKind === 'poacher' ? 'illegal_logger' : 'poacher';
  const passed = totalQuestions > 0 && correctCount >= 2;

  if (passed) {
    const earn = earnTreelings(state.treelings, ECORISE_DEFENSE_REWARD_TREELINGS);
    const nextBalance = earn.ok ? earn.balance : state.treelings;
    const record: EcoRiseRescuedRecord = {
      id: `def_${safeNow}_${state.rescuedLog.length + 1}`,
      assetName: target.targetName,
      assetKind: target.targetKind,
      zoneId: target.zoneId,
      outcome: 'defended',
      timestampMs: safeNow,
    };
    return {
      ok: true,
      state: {
        ...state,
        treelings: nextBalance,
        activePlayAlertMs: 0,
        nextThreatKind: nextThreat,
        rescuedLog: [record, ...state.rescuedLog].slice(0, 30),
        lastHydratedAtMs: Math.max(state.lastHydratedAtMs, safeNow),
      },
      message: `Sanctuary defended! ${target.targetName} is safe (+${ECORISE_DEFENSE_REWARD_TREELINGS} Treelings).`,
      extra: { defended: true },
    };
  }

  // Never delete progress — create a recoverable stolen-asset case.
  const caseId = `case_${safeNow}_${state.stolenCases.length + 1}`;
  const newCase: EcoRiseStolenCase = {
    id: caseId,
    threatKind: target.threatKind,
    targetKind: target.targetKind,
    targetName: target.targetName,
    ...(target.targetSpaceId ? { targetSpaceId: target.targetSpaceId } : {}),
    zoneId: target.zoneId,
    createdAtMs: safeNow,
  };

  const updatedTrees = target.targetSpaceId
    ? state.plantedTrees.map((t) =>
        t.spaceId === target.targetSpaceId ? { ...t, rescuePending: true } : t,
      )
    : state.plantedTrees;

  return {
    ok: true,
    state: {
      ...state,
      activePlayAlertMs: 0,
      nextThreatKind: nextThreat,
      plantedTrees: updatedTrees,
      stolenCases: [...state.stolenCases, newCase],
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, safeNow),
    },
    message: `${target.targetName} needs recovery! Complete a 5-question Recovery Mission to bring it home.`,
    extra: { defended: false, caseId },
  };
}

/**
 * Resolves a 5-question Recovery Challenge (pass >= 3/5 safely restores the stolen animal or special tree).
 */
export function resolveEcoRiseRecoveryChallenge(
  state: EcoRiseGameState,
  caseId: string,
  correctCount: number,
  totalQuestions: number,
  nowMs: number,
): EcoRiseActionResult<{ readonly recovered: boolean }> {
  if (!isValidTimestamp(nowMs)) {
    return {
      ok: false,
      state,
      error: 'INVALID_TIMESTAMP',
      message: 'Invalid timestamp.',
    };
  }
  const targetCase = state.stolenCases.find((c) => c.id === caseId);
  if (!targetCase) {
    return {
      ok: false,
      state,
      error: 'UNKNOWN_CASE',
      message: 'That recovery case is already resolved.',
    };
  }

  const passed = totalQuestions > 0 && correctCount >= 3;
  if (!passed) {
    return {
      ok: true,
      state,
      message: `Scored ${correctCount}/${totalQuestions}. Score at least 3/5 to bring ${targetCase.targetName} home—try again anytime!`,
      extra: { recovered: false },
    };
  }

  const safeNow = Math.max(state.lastHydratedAtMs, Math.trunc(nowMs));
  const earn = earnTreelings(state.treelings, ECORISE_RECOVERY_REWARD_TREELINGS);
  const nextBalance = earn.ok ? earn.balance : state.treelings;

  const updatedTrees = targetCase.targetSpaceId
    ? state.plantedTrees.map((t) =>
        t.spaceId === targetCase.targetSpaceId ? { ...t, rescuePending: false } : t,
      )
    : state.plantedTrees;

  const record: EcoRiseRescuedRecord = {
    id: `rec_${safeNow}_${state.rescuedLog.length + 1}`,
    assetName: targetCase.targetName,
    assetKind: targetCase.targetKind,
    zoneId: targetCase.zoneId,
    outcome: 'recovered',
    timestampMs: safeNow,
  };

  return {
    ok: true,
    state: {
      ...state,
      treelings: nextBalance,
      plantedTrees: updatedTrees,
      stolenCases: state.stolenCases.filter((c) => c.id !== caseId),
      rescuedLog: [record, ...state.rescuedLog].slice(0, 30),
      lastHydratedAtMs: Math.max(state.lastHydratedAtMs, safeNow),
    },
    message: `Recovered ${targetCase.targetName} safely home! (+${ECORISE_RECOVERY_REWARD_TREELINGS} Treelings)`,
    extra: { recovered: true },
  };
}
