import type {
  FieldGuideTreeGroup,
  ValidatedEcoRiseWorldCatalog,
  WoodlandZoneId,
} from '../../content/schemas/ecoRiseContentSchema';
import {
  evaluateEcoRiseTreeGrowth,
  getEcoRiseWaterReadySummary,
  type EcoRiseWaterReadySummary,
  type EvaluatedEcoRiseTreeGrowth,
} from './growth';
import {
  ECORISE_PROTECTED_WILDLIFE_THRESHOLD,
  ECORISE_SMALL_WILDLIFE_THRESHOLD,
  type EcoRiseGameState,
  type EcoRiseRestorationTier,
} from './types';

/**
 * Pure deterministic ecology & progression metrics derived from EcoRiseGameState.
 * Never persisted in save files — always recomputed from authoritative state + timestamp.
 */

export interface EcoRiseZoneSummary {
  readonly zoneId: WoodlandZoneId;
  readonly totalSpaces: number;
  readonly clearedSpaces: number;
  readonly plantedSpaces: number;
  readonly matureSpaces: number;
  readonly badgeEarned: boolean;
}

export interface EcoRiseMissionStatus {
  readonly id: string;
  readonly isComplete: boolean;
  readonly isClaimed: boolean;
  readonly progressLabel: string;
}

export interface EcoRiseDerivedMetrics {
  readonly treeGrowthBySpaceId: Readonly<Record<string, EvaluatedEcoRiseTreeGrowth>>;
  readonly totalPlantedCount: number;
  readonly totalClearedCount: number;
  readonly matureNormalCount: number;
  readonly matureSpecialCount: number;
  readonly totalMatureCount: number;
  readonly distinctSpeciesPlantedCount: number;
  readonly plantedGuideGroups: readonly FieldGuideTreeGroup[];
  readonly smallWildlifeUnlocked: boolean;
  readonly protectedWildlifeUnlocked: boolean;
  readonly activeWildlifeIds: readonly string[];
  readonly ecosystemHealth: number;
  readonly lushness: number;
  readonly restorationTier: EcoRiseRestorationTier;
  readonly guardianLevel: number;
  readonly waterReadySummary: EcoRiseWaterReadySummary;
  readonly zoneSummaries: Readonly<Record<WoodlandZoneId, EcoRiseZoneSummary>>;
  readonly unlockedCollectibleIds: readonly string[];
  readonly missionStatuses: readonly EcoRiseMissionStatus[];
  readonly hasProtectedAssets: boolean;
  readonly isSanctuaryRestored: boolean;
}

export function deriveEcoRiseMetrics(
  state: EcoRiseGameState,
  catalog: ValidatedEcoRiseWorldCatalog,
  nowMs: number,
  speedMultiplier = 1,
): EcoRiseDerivedMetrics {
  const clearedSet = new Set(state.clearedSpaceIds);
  const treeGrowthBySpaceId: Record<string, EvaluatedEcoRiseTreeGrowth> = {};
  const speciesSet = new Set<string>();
  const groupSet = new Set<FieldGuideTreeGroup>();

  let matureNormalCount = 0;
  let matureSpecialCount = 0;
  let growthProgressSum = 0;

  for (const tree of state.plantedTrees) {
    const evaluated = evaluateEcoRiseTreeGrowth(tree, nowMs, speedMultiplier);
    treeGrowthBySpaceId[tree.spaceId] = evaluated;
    speciesSet.add(tree.speciesId);

    const spec = catalog.treesById[tree.speciesId];
    if (spec) {
      groupSet.add(spec.guideGroup);
      if (evaluated.isMature && !tree.rescuePending) {
        if (spec.category === 'special') {
          matureSpecialCount += 1;
        } else {
          matureNormalCount += 1;
        }
      }
    }
    if (!tree.rescuePending) {
      growthProgressSum += evaluated.progress;
    }
  }

  const totalMatureCount = matureNormalCount + matureSpecialCount;
  const smallWildlifeUnlocked = matureNormalCount >= ECORISE_SMALL_WILDLIFE_THRESHOLD;
  const protectedWildlifeUnlocked =
    matureSpecialCount >= ECORISE_PROTECTED_WILDLIFE_THRESHOLD;

  const stolenAnimalNames = new Set(
    state.stolenCases.filter((c) => c.targetKind === 'animal').map((c) => c.targetName),
  );

  const activeWildlifeIds: string[] = [];
  for (const animal of catalog.animals) {
    if (stolenAnimalNames.has(animal.name)) {
      continue;
    }
    if (
      (animal.guideCategory === 'visitors' || animal.guideCategory === 'residents') &&
      smallWildlifeUnlocked
    ) {
      activeWildlifeIds.push(animal.id);
    } else if (animal.guideCategory === 'protected' && protectedWildlifeUnlocked) {
      activeWildlifeIds.push(animal.id);
    }
  }

  // Ecosystem Health (0..100):
  // - Canopy & growth cover: up to 50 pts (based on mature/growing progress up to 25 full trees)
  // - Biodiversity across 4 guide groups & species variety: up to 25 pts
  // - Clearing & habitat preparation: up to 15 pts (up to 15 cleared spaces)
  // - Sanctuary stability (outpost + active wildlife - stolen penalty): up to 10 pts
  const canopyPoints = Math.min(50, (growthProgressSum / 25) * 50);
  const diversityPoints = Math.min(
    25,
    groupSet.size * 4 + Math.min(9, speciesSet.size * 1.5),
  );
  const clearingPoints = Math.min(15, (state.clearedSpaceIds.length / 15) * 15);
  const wildlifeBonus =
    (state.outpostRestored ? 2 : 0) +
    (smallWildlifeUnlocked ? 4 : 0) +
    (protectedWildlifeUnlocked ? 4 : 0);
  const stolenPenalty = Math.min(6, state.stolenCases.length * 2);
  const stabilityPoints = Math.max(0, Math.min(10, wildlifeBonus - stolenPenalty));

  const ecosystemHealth = Math.max(
    0,
    Math.min(
      100,
      Math.round(canopyPoints + diversityPoints + clearingPoints + stabilityPoints),
    ),
  );

  const lushness = Math.min(
    1,
    Math.max(
      0,
      (ecosystemHealth / 100) * 0.85 +
        Math.min(0.15, (state.plantedTrees.length / 40) * 0.15),
    ),
  );

  const restorationTier: EcoRiseRestorationTier =
    ecosystemHealth >= 70 ? 'restored' : ecosystemHealth >= 25 ? 'sprouting' : 'damaged';

  const guardianLevel = Math.max(
    1,
    1 +
      Math.floor(totalMatureCount / 5) +
      Math.floor(state.claimedMissionIds.length / 2) +
      Math.floor(state.rescuedLog.length / 2),
  );

  const waterReadySummary = getEcoRiseWaterReadySummary(
    state.plantedTrees,
    nowMs,
    speedMultiplier,
  );

  const zoneSummariesMap: Partial<Record<WoodlandZoneId, EcoRiseZoneSummary>> = {};
  for (const zone of catalog.zones) {
    const zoneSpaces = catalog.spaces.filter((s) => s.zoneId === zone.id);
    const spaceIdSet = new Set(zoneSpaces.map((s) => s.id));
    let clearedSpaces = 0;
    for (const space of zoneSpaces) {
      if (clearedSet.has(space.id)) {
        clearedSpaces += 1;
      }
    }
    const plantedInZone = state.plantedTrees.filter((t) => spaceIdSet.has(t.spaceId));
    const matureInZone = plantedInZone.filter(
      (t) => treeGrowthBySpaceId[t.spaceId]?.isMature && !t.rescuePending,
    );

    zoneSummariesMap[zone.id] = {
      zoneId: zone.id,
      totalSpaces: zoneSpaces.length,
      clearedSpaces,
      plantedSpaces: plantedInZone.length,
      matureSpaces: matureInZone.length,
      badgeEarned: plantedInZone.length >= 2,
    };
  }
  const zoneSummaries = zoneSummariesMap as Record<WoodlandZoneId, EcoRiseZoneSummary>;

  const unlockedCollectibleIds: string[] = [];
  for (const collectible of catalog.collectibles) {
    const summary = zoneSummaries[collectible.zoneId];
    if (summary && summary.plantedSpaces >= collectible.unlockTreesInZone) {
      unlockedCollectibleIds.push(collectible.id);
    }
  }

  const defendedCount = state.rescuedLog.filter((r) => r.outcome === 'defended').length;
  const clearedBeyondInitial = Math.max(0, state.clearedSpaceIds.length - 3);
  const hasThreeNormalGroups =
    groupSet.has('pioneer') && groupSet.has('canopy') && groupSet.has('wildlife_shelter');

  const claimedSet = new Set(state.claimedMissionIds);
  const missionStatuses: EcoRiseMissionStatus[] = catalog.missions.map((mission) => {
    let isComplete = false;
    let progressLabel = '';
    switch (mission.id) {
      case 'mission_clear_5':
        isComplete = clearedBeyondInitial >= 5;
        progressLabel = `${Math.min(5, clearedBeyondInitial)} / 5 obstacles cleared`;
        break;
      case 'mission_plant_3_groups': {
        const count =
          (groupSet.has('pioneer') ? 1 : 0) +
          (groupSet.has('canopy') ? 1 : 0) +
          (groupSet.has('wildlife_shelter') ? 1 : 0);
        isComplete = hasThreeNormalGroups;
        progressLabel = `${count} / 3 forest layers planted`;
        break;
      }
      case 'mission_reach_15_normal':
        isComplete = matureNormalCount >= ECORISE_SMALL_WILDLIFE_THRESHOLD;
        progressLabel = `${Math.min(ECORISE_SMALL_WILDLIFE_THRESHOLD, matureNormalCount)} / ${ECORISE_SMALL_WILDLIFE_THRESHOLD} mature normal trees`;
        break;
      case 'mission_protect_sanctuary':
        isComplete = defendedCount >= 1;
        progressLabel =
          defendedCount >= 1
            ? `${defendedCount} Ranger Defense completed`
            : '0 / 1 Ranger Defense completed';
        break;
      default:
        isComplete = false;
        progressLabel = 'In progress';
        break;
    }

    return {
      id: mission.id,
      isComplete,
      isClaimed: claimedSet.has(mission.id),
      progressLabel,
    };
  });

  const hasProtectedAssets =
    protectedWildlifeUnlocked ||
    state.plantedTrees.some((t) => {
      const spec = catalog.treesById[t.speciesId];
      return spec?.category === 'special' && !t.rescuePending;
    });

  const isSanctuaryRestored = ecosystemHealth >= 80 && protectedWildlifeUnlocked;

  return {
    treeGrowthBySpaceId,
    totalPlantedCount: state.plantedTrees.length,
    totalClearedCount: state.clearedSpaceIds.length,
    matureNormalCount,
    matureSpecialCount,
    totalMatureCount,
    distinctSpeciesPlantedCount: speciesSet.size,
    plantedGuideGroups: Array.from(groupSet),
    smallWildlifeUnlocked,
    protectedWildlifeUnlocked,
    activeWildlifeIds,
    ecosystemHealth,
    lushness,
    restorationTier,
    guardianLevel,
    waterReadySummary,
    zoneSummaries,
    unlockedCollectibleIds,
    missionStatuses,
    hasProtectedAssets,
    isSanctuaryRestored,
  };
}
