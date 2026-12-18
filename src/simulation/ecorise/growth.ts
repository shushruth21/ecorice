import { calculateGrowthProgress } from '../growth/treeGrowth';
import {
  ECORISE_WATER_BOOST_FRACTION,
  ECORISE_WATER_COOLDOWN_MS,
  ECORISE_WATER_MIN_BOOST_MS,
  type EcoRiseGrowthStage,
  type EcoRisePlantedTree,
} from './types';

/**
 * Unified Pure Timestamp-Based Tree Growth Engine for EcoRise.
 *
 * Guarantees:
 * - Growth progresses continuously offline from `plantedAtMs`, `growthDurationMs`, and `growthBoostMs`.
 * - No manual 25-tap gating is required to advance growth stages.
 * - Watering provides a controlled deterministic speed boost guarded by a per-tree cooldown.
 * - Trees never die, decay, or lose progress when ignored.
 * - Single source of truth for `Water Ready` status (always excludes mature and `rescuePending` trees).
 * - Accepts explicit `nowMs` and `speedMultiplier` for 100% deterministic unit tests.
 */

export interface EvaluatedEcoRiseTreeGrowth {
  /** Normalized growth progress in [0, 1]. */
  readonly progress: number;
  /** Whole-number percentage 0..100 for display. */
  readonly percent: number;
  /** Five visual stages: 1 Seedling, 2 Sprout, 3 Sapling, 4 Young Tree, 5 Mature Tree. */
  readonly stage: EcoRiseGrowthStage;
  readonly isMature: boolean;
  /** Remaining wall-clock milliseconds until maturity (0 when mature). */
  readonly remainingMs: number;
  /** Remaining effective (pre-speedMultiplier) milliseconds until maturity. */
  readonly effectiveRemainingMs: number;
  /** Whether the tree can currently accept a watering boost. */
  readonly isWaterReady: boolean;
  /** Milliseconds until watering is available again (0 when ready or mature/rescuePending). */
  readonly waterCooldownRemainingMs: number;
}

export interface EcoRiseWaterReadySummary {
  readonly waterReadyCount: number;
  readonly coolingDownCount: number;
  readonly matureCount: number;
  readonly rescuePendingCount: number;
  readonly soonestWaterReadyMs: number | null;
}

export function deriveEcoRiseGrowthStage(progress: number): EcoRiseGrowthStage {
  if (!Number.isFinite(progress) || progress <= 0) {
    return 1;
  }
  if (progress >= 1) {
    return 5;
  }
  if (progress >= 0.72) {
    return 4;
  }
  if (progress >= 0.45) {
    return 3;
  }
  if (progress >= 0.2) {
    return 2;
  }
  return 1;
}

export function getEffectiveWaterCooldownMs(speedMultiplier = 1): number {
  if (!Number.isFinite(speedMultiplier) || speedMultiplier <= 0) {
    throw new RangeError(
      `speedMultiplier must be a positive finite number, received: ${String(speedMultiplier)}`,
    );
  }
  return Math.max(1000, Math.round(ECORISE_WATER_COOLDOWN_MS / speedMultiplier));
}

/**
 * Evaluates a planted tree's exact timestamp-driven growth & watering cooldown status.
 */
export function evaluateEcoRiseTreeGrowth(
  tree: EcoRisePlantedTree,
  nowMs: number,
  speedMultiplier = 1,
): EvaluatedEcoRiseTreeGrowth {
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError(
      `nowMs must be a non-negative finite number, received: ${String(nowMs)}`,
    );
  }
  if (!Number.isFinite(speedMultiplier) || speedMultiplier <= 0) {
    throw new RangeError(
      `speedMultiplier must be a positive finite number, received: ${String(speedMultiplier)}`,
    );
  }

  const base = calculateGrowthProgress({
    plantedAtMs: tree.plantedAtMs,
    nowMs,
    durationMs: tree.growthDurationMs,
    boostMs: tree.growthBoostMs,
    speedMultiplier,
  });

  const rawElapsedMs = Math.max(0, nowMs - tree.plantedAtMs);
  const effectiveElapsedMs = rawElapsedMs * speedMultiplier + tree.growthBoostMs;
  const effectiveRemainingMs = Math.max(0, tree.growthDurationMs - effectiveElapsedMs);
  const stage = deriveEcoRiseGrowthStage(base.progress);
  const isMature = base.isMature;
  const percent = isMature ? 100 : Math.min(99, Math.floor(base.progress * 100));

  const waterCooldownRemainingMs =
    isMature || tree.rescuePending
      ? 0
      : Math.max(0, Math.ceil(tree.waterReadyAtMs - nowMs));
  const isWaterReady = !isMature && !tree.rescuePending && waterCooldownRemainingMs === 0;

  return {
    progress: base.progress,
    percent,
    stage,
    isMature,
    remainingMs: base.remainingMs,
    effectiveRemainingMs,
    isWaterReady,
    waterCooldownRemainingMs,
  };
}

/**
 * Computes the deterministic growth boost (in effective ms) granted by a valid watering.
 */
export function calculateWateringBoostMs(
  tree: EcoRisePlantedTree,
  nowMs: number,
  speedMultiplier = 1,
): number {
  const evaluated = evaluateEcoRiseTreeGrowth(tree, nowMs, speedMultiplier);
  if (evaluated.isMature || evaluated.effectiveRemainingMs <= 0) {
    return 0;
  }
  const proportionalBoost = Math.round(
    evaluated.effectiveRemainingMs * ECORISE_WATER_BOOST_FRACTION,
  );
  const desiredBoost = Math.max(ECORISE_WATER_MIN_BOOST_MS, proportionalBoost);
  return Math.min(evaluated.effectiveRemainingMs, desiredBoost);
}

/**
 * Single authoritative helper for checking if a planted tree is ready to be watered.
 * Used identically by HUD counters, Phaser water-drop prompts, and the 60-spaces drawer.
 */
export function isEcoRiseTreeWaterReady(
  tree: EcoRisePlantedTree,
  nowMs: number,
  speedMultiplier = 1,
): boolean {
  return evaluateEcoRiseTreeGrowth(tree, nowMs, speedMultiplier).isWaterReady;
}

/**
 * Single authoritative summary of watering readiness across all planted trees.
 */
export function getEcoRiseWaterReadySummary(
  trees: readonly EcoRisePlantedTree[],
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseWaterReadySummary {
  let waterReadyCount = 0;
  let coolingDownCount = 0;
  let matureCount = 0;
  let rescuePendingCount = 0;
  let soonestWaterReadyMs: number | null = null;

  for (const tree of trees) {
    if (tree.rescuePending) {
      rescuePendingCount += 1;
      continue;
    }
    const evaluated = evaluateEcoRiseTreeGrowth(tree, nowMs, speedMultiplier);
    if (evaluated.isMature) {
      matureCount += 1;
      continue;
    }
    if (evaluated.isWaterReady) {
      waterReadyCount += 1;
    } else {
      coolingDownCount += 1;
      if (
        soonestWaterReadyMs === null ||
        evaluated.waterCooldownRemainingMs < soonestWaterReadyMs
      ) {
        soonestWaterReadyMs = evaluated.waterCooldownRemainingMs;
      }
    }
  }

  return {
    waterReadyCount,
    coolingDownCount,
    matureCount,
    rescuePendingCount,
    soonestWaterReadyMs,
  };
}
