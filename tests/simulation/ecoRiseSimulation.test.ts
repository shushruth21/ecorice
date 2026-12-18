import { describe, expect, it } from 'vitest';
import { loadEcoRiseWorldCatalog } from '../../src/content/data/ecoRiseWorld';
import {
  claimEcoRiseMission,
  clearEcoRiseObstacle,
  createInitialEcoRiseState,
  deriveEcoRiseMetrics,
  ECORISE_RANGER_ALERT_INTERVAL_MS,
  plantEcoRiseSeed,
  purchaseEcoRiseBundle,
  purchaseEcoRiseSeed,
  resolveEcoRiseRangerChallenge,
  resolveEcoRiseRecoveryChallenge,
  tickEcoRiseAlertTimer,
} from '../../src/simulation/ecorise';

const catalog = loadEcoRiseWorldCatalog();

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
});
