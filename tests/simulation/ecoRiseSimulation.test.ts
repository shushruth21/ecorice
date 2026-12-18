import { describe, expect, it } from 'vitest';
import { loadEcoRiseWorldCatalog } from '../../src/content/data/ecoRiseWorld';
import type { EcoRiseSpeciesId } from '../../src/content/schemas/ecoRiseContentSchema';
import {
  claimEcoRiseMission,
  clearEcoRiseObstacle,
  createInitialEcoRiseState,
  deriveEcoRiseMetrics,
  ECORISE_RANGER_ALERT_INTERVAL_MS,
  hydrateEcoRiseState,
  plantEcoRiseSeed,
  purchaseEcoRiseBundle,
  purchaseEcoRiseSeed,
  resolveEcoRiseRangerChallenge,
  resolveEcoRiseRecoveryChallenge,
  tickEcoRiseAlertTimer,
  type EcoRiseGameState,
  type EcoRisePlantedTree,
} from '../../src/simulation/ecorise';

const catalog = loadEcoRiseWorldCatalog();

function makeMatureTreesState(
  speciesList: readonly EcoRiseSpeciesId[],
  t0: number,
  options: { readonly outpostRestored?: boolean; readonly extraCleared?: number } = {},
): EcoRiseGameState {
  const base = createInitialEcoRiseState(catalog, t0);
  const clearedIds = new Set<string>(base.clearedSpaceIds);
  const trees: EcoRisePlantedTree[] = [];

  speciesList.forEach((speciesId, idx) => {
    const space = catalog.spaces[idx];
    const spec = catalog.treesById[speciesId];
    if (!space || !spec) return;
    clearedIds.add(space.id);
    const durationMs = spec.growthDurationSec * 1000;
    trees.push({
      instanceId: `sim_tree_${idx + 1}`,
      spaceId: space.id,
      speciesId,
      plantedAtMs: t0 - durationMs - 5_000,
      growthDurationMs: durationMs,
      growthBoostMs: 0,
      wateredCount: 1,
      lastWateredAtMs: t0 - durationMs,
      waterReadyAtMs: t0,
      maturityRewardClaimed: true,
      rescuePending: false,
    });
  });

  if (options.extraCleared) {
    for (let i = 0; i < options.extraCleared; i += 1) {
      const sp = catalog.spaces[i];
      if (sp) clearedIds.add(sp.id);
    }
  }

  return {
    ...base,
    outpostRestored: Boolean(options.outpostRestored),
    clearedSpaceIds: Array.from(clearedIds),
    plantedTrees: trees,
  };
}

describe('EcoRise Pure Simulation Transitions & Rules', () => {
  it('clears obstacles permanently for free and prevents planting before clearing', () => {
    const t0 = 1_700_000_000_000;
    const state = createInitialEcoRiseState(catalog, t0);

    // gp_04 starts obstructed
    const blockedPlant = plantEcoRiseSeed(state, 'gp_04', 'serviceberry', catalog, t0);
    expect(blockedPlant.ok).toBe(false);
    expect(blockedPlant.error).toBe('SPACE_OBSTRUCTED');

    // Free shovel clears gp_04 with 0 Treelings spent
    const cleared = clearEcoRiseObstacle(state, 'gp_04', catalog, t0);
    expect(cleared.ok).toBe(true);
    expect(cleared.state.treelings).toBe(state.treelings);
    expect(cleared.state.clearedSpaceIds).toContain('gp_04');

    // Now planting succeeds
    const planted = plantEcoRiseSeed(cleared.state, 'gp_04', 'serviceberry', catalog, t0);
    expect(planted.ok).toBe(true);
    expect(planted.state.plantedTrees).toHaveLength(1);
  });

  it('enforces atomic seed and transparent bundle purchasing with zero negative balance', () => {
    const t0 = 1_700_000_000_000;
    const state = createInitialEcoRiseState(catalog, t0); // 150 Treelings

    const bundleBuy = purchaseEcoRiseBundle(state, 'woodland_starter_pack', catalog, t0);
    expect(bundleBuy.ok).toBe(true);
    expect(bundleBuy.state.treelings).toBe(75);
    expect(bundleBuy.state.seedInventory.serviceberry).toBe(3);
    expect(bundleBuy.state.seedInventory.paper_birch).toBe(2);
    expect(bundleBuy.state.seedInventory.white_oak).toBe(1);

    // Buying 175T pack with only 75T MUST fail cleanly without mutating state
    const failedPack = purchaseEcoRiseBundle(
      bundleBuy.state,
      'sanctuary_refuge_pack',
      catalog,
      t0,
    );
    expect(failedPack.ok).toBe(false);
    expect(failedPack.error).toBe('INSUFFICIENT_FUNDS');
    expect(failedPack.state).toBe(bundleBuy.state);

    // Individual seed buy works
    const seedBuy = purchaseEcoRiseSeed(bundleBuy.state, 'white_oak', catalog, t0);
    expect(seedBuy.ok).toBe(true);
    expect(seedBuy.state.treelings).toBe(30);
    expect(seedBuy.state.seedInventory.white_oak).toBe(2);
  });

  it('tracks conservation missions and awards special seed + Treelings strictly once', () => {
    const t0 = 1_700_000_000_000;
    let state = createInitialEcoRiseState(catalog, t0);

    // Cannot claim mission_clear_5 yet
    const premature = claimEcoRiseMission(state, 'mission_clear_5', catalog, t0);
    expect(premature.ok).toBe(false);

    // Clear 5 obstacles (gp_04..gp_08)
    for (const id of ['gp_04', 'gp_05', 'gp_06', 'gp_07', 'gp_08']) {
      state = clearEcoRiseObstacle(state, id, catalog, t0).state;
    }

    const claimed = claimEcoRiseMission(state, 'mission_clear_5', catalog, t0);
    expect(claimed.ok).toBe(true);
    expect(claimed.state.treelings).toBe(state.treelings + 45);
    expect(claimed.state.seedInventory.american_chestnut).toBe(1);

    // Duplicate claim rejected
    const duplicate = claimEcoRiseMission(claimed.state, 'mission_clear_5', catalog, t0);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.error).toBe('ALREADY_CLAIMED');
  });

  it('handles active-play 5-minute Ranger Alerts, 3Q defense, and recoverable 5Q recovery without losing trees', () => {
    const t0 = 1_700_000_000_000;
    let state = createInitialEcoRiseState(catalog, t0);
    // Give 1 American Chestnut and plant it so a protected asset exists
    state = {
      ...state,
      seedInventory: { ...state.seedInventory, american_chestnut: 1 },
    };
    state = plantEcoRiseSeed(state, 'gp_01', 'american_chestnut', catalog, t0).state;

    // 4 minutes -> no alert yet
    const tick4m = tickEcoRiseAlertTimer(
      state,
      ECORISE_RANGER_ALERT_INTERVAL_MS - 60_000,
      catalog,
      t0,
    );
    expect(tick4m.extra?.shouldTriggerAlert).toBe(false);

    // +1 minute -> reaches 5 minutes active play -> triggers alert!
    const tick5m = tickEcoRiseAlertTimer(tick4m.state, 60_000, catalog, t0);
    expect(tick5m.extra?.shouldTriggerAlert).toBe(true);

    // Failing 3Q creates a recoverable case, marking gp_01 rescuePending (NOT deleting tree!)
    const target = {
      threatKind: 'illegal_logger' as const,
      targetKind: 'special_tree' as const,
      targetName: 'American Chestnut',
      targetSpaceId: 'gp_01',
      zoneId: 'forest_edge' as const,
    };
    const failed = resolveEcoRiseRangerChallenge(tick5m.state, target, 1, 3, t0 + 1000);
    expect(failed.extra?.defended).toBe(false);
    expect(failed.state.plantedTrees).toHaveLength(1);
    expect(failed.state.plantedTrees[0]?.rescuePending).toBe(true);
    expect(failed.state.stolenCases).toHaveLength(1);

    const caseId = failed.state.stolenCases[0]?.id ?? '';
    // Scoring 2/5 fails recovery gently and keeps case open
    const failedRec = resolveEcoRiseRecoveryChallenge(
      failed.state,
      caseId,
      2,
      5,
      t0 + 2000,
    );
    expect(failedRec.extra?.recovered).toBe(false);
    expect(failedRec.state.stolenCases).toHaveLength(1);

    // Scoring 4/5 recovers the tree safely home + awards +35T
    const passedRec = resolveEcoRiseRecoveryChallenge(
      failed.state,
      caseId,
      4,
      5,
      t0 + 3000,
    );
    expect(passedRec.extra?.recovered).toBe(true);
    expect(passedRec.state.stolenCases).toHaveLength(0);
    expect(passedRec.state.plantedTrees[0]?.rescuePending).toBe(false);
    expect(passedRec.state.treelings).toBe(failed.state.treelings + 35);

    const metrics = deriveEcoRiseMetrics(passedRec.state, catalog, t0 + 3000, 1);
    expect(metrics.waterReadySummary.rescuePendingCount).toBe(0);
  });

  it('awards restoration milestones at 25%, 50%, and 80% strictly once (including multi-milestone hydration)', () => {
    const t0 = 1_700_000_000_000;
    // Diverse forest with 25 mature trees across all 4 groups -> crosses 25%, 50%, and 80%
    const diverse25: EcoRiseSpeciesId[] = [
      ...Array<EcoRiseSpeciesId>(5).fill('serviceberry'),
      ...Array<EcoRiseSpeciesId>(5).fill('paper_birch'),
      ...Array<EcoRiseSpeciesId>(5).fill('white_oak'),
      ...Array<EcoRiseSpeciesId>(5).fill('black_cherry'),
      ...Array<EcoRiseSpeciesId>(5).fill('american_chestnut'),
    ];
    const richState = makeMatureTreesState(diverse25, t0, { outpostRestored: true });
    const preMetrics = deriveEcoRiseMetrics(richState, catalog, t0, 1);
    expect(preMetrics.ecosystemHealth).toBeGreaterThanOrEqual(80);

    // Single hydration crossing all 3 thresholds awards +50 + +100 + +200 = +350 Treelings once
    const firstHydrate = hydrateEcoRiseState(richState, catalog, t0 + 1_000, 1);
    expect(firstHydrate.ok).toBe(true);
    expect(firstHydrate.extra?.newlyClaimedMilestones).toEqual([
      'health_25',
      'health_50',
      'health_80',
    ]);
    expect(firstHydrate.extra?.milestoneTreelingsEarned).toBe(350);
    expect(firstHydrate.state.treelings).toBe(richState.treelings + 350);
    expect(firstHydrate.state.claimedMilestoneIds).toEqual([
      'health_25',
      'health_50',
      'health_80',
    ]);

    // Repeated hydration MUST NOT duplicate any milestone payout
    const secondHydrate = hydrateEcoRiseState(firstHydrate.state, catalog, t0 + 5_000, 1);
    expect(secondHydrate.extra?.newlyClaimedMilestones).toEqual([]);
    expect(secondHydrate.extra?.milestoneTreelingsEarned).toBe(0);
    expect(secondHydrate.state.treelings).toBe(richState.treelings + 350);
  });

  it('enforces exact 15-normal and 10-special wildlife thresholds and requires BOTH >=80% health and protected wildlife for victory', () => {
    const t0 = 1_700_000_000_000;

    // 14 mature normal trees -> small wildlife NOT unlocked yet
    const normal14 = makeMatureTreesState(
      Array<EcoRiseSpeciesId>(14).fill('serviceberry'),
      t0,
    );
    const m14 = deriveEcoRiseMetrics(normal14, catalog, t0, 1);
    expect(m14.matureNormalCount).toBe(14);
    expect(m14.smallWildlifeUnlocked).toBe(false);
    expect(m14.activeWildlifeIds).toHaveLength(0);

    // 15 mature normal trees -> unlocks visitors & residents (4 species), NOT protected wildlife
    const normal15 = makeMatureTreesState(
      Array<EcoRiseSpeciesId>(15).fill('serviceberry'),
      t0,
    );
    const m15 = deriveEcoRiseMetrics(normal15, catalog, t0, 1);
    expect(m15.matureNormalCount).toBe(15);
    expect(m15.smallWildlifeUnlocked).toBe(true);
    expect(m15.protectedWildlifeUnlocked).toBe(false);
    expect(m15.activeWildlifeIds).toEqual(
      expect.arrayContaining([
        'eastern_bluebird',
        'monarch_butterfly',
        'gray_squirrel',
        'cottontail_rabbit',
      ]),
    );

    // >= 80% health with diverse normal trees ONLY (0 special) -> NOT victory yet!
    const highHealthNoSpecial = makeMatureTreesState(
      [
        ...Array<EcoRiseSpeciesId>(7).fill('serviceberry'),
        ...Array<EcoRiseSpeciesId>(6).fill('paper_birch'),
        ...Array<EcoRiseSpeciesId>(6).fill('white_oak'),
        ...Array<EcoRiseSpeciesId>(6).fill('black_cherry'),
        ...Array<EcoRiseSpeciesId>(3).fill('sugar_maple'),
      ],
      t0,
      { outpostRestored: true },
    );
    const mNoSpecial = deriveEcoRiseMetrics(highHealthNoSpecial, catalog, t0, 1);
    expect(mNoSpecial.ecosystemHealth).toBeGreaterThanOrEqual(80);
    expect(mNoSpecial.protectedWildlifeUnlocked).toBe(false);
    expect(mNoSpecial.isSanctuaryRestored).toBe(false);

    // 9 mature special trees -> protected wildlife NOT unlocked yet
    const special9 = makeMatureTreesState(
      Array<EcoRiseSpeciesId>(9).fill('american_chestnut'),
      t0,
    );
    expect(deriveEcoRiseMetrics(special9, catalog, t0, 1).protectedWildlifeUnlocked).toBe(
      false,
    );

    // 10 mature special trees ONLY -> protected wildlife unlocked, but health < 80% -> NOT victory yet!
    const special10Only = makeMatureTreesState(
      [
        ...Array<EcoRiseSpeciesId>(5).fill('american_chestnut'),
        ...Array<EcoRiseSpeciesId>(5).fill('eastern_hemlock'),
      ],
      t0,
    );
    const mSpecialOnly = deriveEcoRiseMetrics(special10Only, catalog, t0, 1);
    expect(mSpecialOnly.matureSpecialCount).toBe(10);
    expect(mSpecialOnly.protectedWildlifeUnlocked).toBe(true);
    expect(mSpecialOnly.activeWildlifeIds).toEqual(
      expect.arrayContaining(['eastern_box_turtle', 'red_wolf']),
    );
    expect(mSpecialOnly.ecosystemHealth).toBeLessThan(80);
    expect(mSpecialOnly.isSanctuaryRestored).toBe(false);

    // BOTH >= 80% health AND 10 mature special trees -> Sanctuary Restored (victory)!
    const fullVictory = makeMatureTreesState(
      [
        ...Array<EcoRiseSpeciesId>(5).fill('serviceberry'),
        ...Array<EcoRiseSpeciesId>(5).fill('white_oak'),
        ...Array<EcoRiseSpeciesId>(5).fill('black_cherry'),
        ...Array<EcoRiseSpeciesId>(5).fill('american_chestnut'),
        ...Array<EcoRiseSpeciesId>(5).fill('eastern_hemlock'),
      ],
      t0,
      { outpostRestored: true },
    );
    const mVictory = deriveEcoRiseMetrics(fullVictory, catalog, t0, 1);
    expect(mVictory.ecosystemHealth).toBeGreaterThanOrEqual(80);
    expect(mVictory.protectedWildlifeUnlocked).toBe(true);
    expect(mVictory.isSanctuaryRestored).toBe(true);
  });
});
