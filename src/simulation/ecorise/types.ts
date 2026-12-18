import type {
  EcoRiseSpeciesId,
  GuardianAvatarConfig,
  WoodlandZoneId,
} from '../../content/schemas/ecoRiseContentSchema';
import type { TreelingsBalance } from '../economy/treelings';

/**
 * Unified authoritative domain types for EcoRise (Batch 1).
 * Pure TypeScript — ZERO React, Phaser, Zustand, DOM, or storage imports.
 */

export const ECORISE_STARTING_TREELINGS = 150;
export const ECORISE_WATER_COOLDOWN_MS = 15_000;
export const ECORISE_WATER_BOOST_FRACTION = 0.25;
export const ECORISE_WATER_MIN_BOOST_MS = 6_000;
export const ECORISE_RANGER_ALERT_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes active play
export const ECORISE_RANGER_WARNING_SEC = 25;
export const ECORISE_DEFENSE_REWARD_TREELINGS = 50;
export const ECORISE_RECOVERY_REWARD_TREELINGS = 35;

export const ECORISE_SMALL_WILDLIFE_THRESHOLD = 15;
export const ECORISE_PROTECTED_WILDLIFE_THRESHOLD = 10;

export const ECORISE_RESTORATION_MILESTONES = [
  { id: 'health_25', thresholdPercent: 25, rewardTreelings: 50 },
  { id: 'health_50', thresholdPercent: 50, rewardTreelings: 100 },
  { id: 'health_80', thresholdPercent: 80, rewardTreelings: 200 },
] as const;

export type EcoRiseMilestoneId = (typeof ECORISE_RESTORATION_MILESTONES)[number]['id'];

export type EcoRiseGrowthStage = 1 | 2 | 3 | 4 | 5;

export const ECORISE_STAGE_NAMES: Readonly<Record<EcoRiseGrowthStage, string>> = {
  1: 'Seedling',
  2: 'Sprout',
  3: 'Sapling',
  4: 'Young Tree',
  5: 'Mature Tree',
};

export type EcoRiseRestorationTier = 'damaged' | 'sprouting' | 'restored';

export type EcoRiseThreatKind = 'poacher' | 'illegal_logger';

export interface EcoRisePlantedTree {
  readonly instanceId: string;
  readonly spaceId: string;
  readonly speciesId: EcoRiseSpeciesId;
  /** Explicit epoch ms when the seed was planted. */
  readonly plantedAtMs: number;
  /** Total base effective growth duration in ms (persisted for future rarity/upgrade support). */
  readonly growthDurationMs: number;
  /** Accumulated watering boost in effective ms. */
  readonly growthBoostMs: number;
  /** Total valid waterings applied to this tree. */
  readonly wateredCount: number;
  /** Explicit epoch ms when last watered (null if never watered). */
  readonly lastWateredAtMs: number | null;
  /** Explicit epoch ms when the next watering becomes available. */
  readonly waterReadyAtMs: number;
  /** Ensures maturity payout is awarded strictly once even across reloads. */
  readonly maturityRewardClaimed: boolean;
  /** True while a protected special tree is temporarily held in an open Recovery Case. */
  readonly rescuePending: boolean;
}

export interface EcoRiseStolenCase {
  readonly id: string;
  readonly threatKind: EcoRiseThreatKind;
  readonly targetKind: 'animal' | 'special_tree';
  readonly targetName: string;
  readonly targetSpaceId?: string;
  readonly zoneId: WoodlandZoneId;
  readonly createdAtMs: number;
}

export interface EcoRiseRescuedRecord {
  readonly id: string;
  readonly assetName: string;
  readonly assetKind: 'animal' | 'special_tree';
  readonly zoneId: WoodlandZoneId;
  readonly outcome: 'defended' | 'recovered';
  readonly timestampMs: number;
}

/**
 * Cleanly typed, validated extension hooks reserved for Batches 2–6
 * (global biomes, multi-category inventory, pets, equipment upgrades, daily streaks).
 * Inactive/empty in Batch 1 so future batches can adopt them without breaking saves.
 */
export interface EcoRiseExtensionHooks {
  readonly unlockedBiomeIds: readonly string[];
  readonly inventoryItems: Readonly<Record<string, number>>;
  readonly equippedPetId: string | null;
  readonly equipmentTiers: Readonly<Record<string, number>>;
  readonly streakDays: number;
  readonly lastStreakDateIso: string | null;
}

export interface EcoRiseGameState {
  readonly worldId: string;
  readonly treelings: TreelingsBalance;
  readonly avatar: GuardianAvatarConfig;
  readonly hasCompletedIntro: boolean;
  readonly outpostRestored: boolean;
  readonly clearedSpaceIds: readonly string[];
  readonly seedInventory: Readonly<Record<EcoRiseSpeciesId, number>>;
  readonly plantedTrees: readonly EcoRisePlantedTree[];
  readonly claimedMissionIds: readonly string[];
  readonly claimedMilestoneIds: readonly EcoRiseMilestoneId[];
  readonly activePlayAlertMs: number;
  readonly nextThreatKind: EcoRiseThreatKind;
  readonly stolenCases: readonly EcoRiseStolenCase[];
  readonly rescuedLog: readonly EcoRiseRescuedRecord[];
  readonly lastHydratedAtMs: number;
  readonly extensionHooks: EcoRiseExtensionHooks;
}
