/**
 * Pure deterministic timestamp-based growth calculator.
 * Accepts explicit timestamps so tests never depend on Date.now() or wall-clock timers.
 */

export interface GrowthCalculationInput {
  readonly plantedAtMs: number;
  readonly nowMs: number;
  readonly durationMs: number;
  readonly boostMs?: number;
  readonly speedMultiplier?: number;
}

export interface GrowthCalculationResult {
  /** Clamped normalized progress in [0, 1]. */
  readonly progress: number;
  /** Discrete 4-stage legacy helper (0 = Seed, 1 = Sprout, 2 = Sapling, 3 = Mature). */
  readonly stage: 0 | 1 | 2 | 3;
  readonly isMature: boolean;
  /** Remaining wall-clock milliseconds before reaching maturity (0 when mature). */
  readonly remainingMs: number;
}

export function deriveGrowthStage(progress: number): 0 | 1 | 2 | 3 {
  if (progress >= 1) {
    return 3;
  }
  if (progress >= 0.5) {
    return 2;
  }
  if (progress >= 0.15) {
    return 1;
  }
  return 0;
}

/**
 * Computes deterministic growth state for a planted tree given explicit timestamps.
 */
export function calculateGrowthProgress(
  input: GrowthCalculationInput,
): GrowthCalculationResult {
  const { plantedAtMs, nowMs, durationMs, boostMs = 0, speedMultiplier = 1 } = input;

  if (!Number.isFinite(plantedAtMs) || !Number.isFinite(nowMs)) {
    throw new RangeError('Timestamps plantedAtMs and nowMs must be finite numbers.');
  }

  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    throw new RangeError(
      `Tree growth durationMs must be a positive finite number, received: ${String(durationMs)}`,
    );
  }

  if (!Number.isFinite(boostMs) || boostMs < 0) {
    throw new RangeError(
      `Tree growth boostMs must be a non-negative finite number, received: ${String(boostMs)}`,
    );
  }

  if (!Number.isFinite(speedMultiplier) || speedMultiplier <= 0) {
    throw new RangeError(
      `Tree growth speedMultiplier must be a positive finite number, received: ${String(speedMultiplier)}`,
    );
  }

  const rawElapsedMs = Math.max(0, nowMs - plantedAtMs);
  const effectiveElapsedMs = rawElapsedMs * speedMultiplier + boostMs;
  const progress = Math.min(1, Math.max(0, effectiveElapsedMs / durationMs));
  const stage = deriveGrowthStage(progress);
  const isMature = progress >= 1;
  const remainingEffectiveMs = Math.max(0, durationMs - effectiveElapsedMs);
  const remainingMs = isMature ? 0 : Math.ceil(remainingEffectiveMs / speedMultiplier);

  return {
    progress,
    stage,
    isMature,
    remainingMs,
  };
}
