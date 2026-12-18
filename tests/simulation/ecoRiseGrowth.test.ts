import { describe, expect, it } from 'vitest';
import { loadEcoRiseWorldCatalog } from '../../src/content/data/ecoRiseWorld';
import {
  createInitialEcoRiseState,
  ECORISE_WATER_COOLDOWN_MS,
  evaluateEcoRiseTreeGrowth,
  getEcoRiseWaterReadySummary,
  hydrateEcoRiseState,
  plantEcoRiseSeed,
  waterEcoRiseTree,
} from '../../src/simulation/ecorise';

const catalog = loadEcoRiseWorldCatalog();

describe('EcoRise Unified Timestamp-Based Tree Growth Engine', () => {
  it('progresses continuously through all 5 stages offline without manual tap gating', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    const planted = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0);
    expect(planted.ok).toBe(true);

    const tree = planted.state.plantedTrees[0];
    expect(tree).toBeDefined();
    if (!tree) return;

    // Serviceberry duration is 45s (45,000 ms)
    expect(evaluateEcoRiseTreeGrowth(tree, t0, 1)).toMatchObject({
      stage: 1,
      percent: 0,
      isMature: false,
      isWaterReady: true,
    });

    // Offline 12s later -> 26.6% (Stage 2: Sprout)
    expect(evaluateEcoRiseTreeGrowth(tree, t0 + 12_000, 1).stage).toBe(2);
    // Offline 25s later -> 55.5% (Stage 3: Sapling)
    expect(evaluateEcoRiseTreeGrowth(tree, t0 + 25_000, 1).stage).toBe(3);
    // Offline 36s later -> 80% (Stage 4: Young Tree)
    expect(evaluateEcoRiseTreeGrowth(tree, t0 + 36_000, 1).stage).toBe(4);

    // Offline 60s later (browser closed/reopened!) -> Mature (Stage 5, 100%)
    const mature = evaluateEcoRiseTreeGrowth(tree, t0 + 60_000, 1);
    expect(mature.stage).toBe(5);
    expect(mature.percent).toBe(100);
    expect(mature.isMature).toBe(true);
    expect(mature.isWaterReady).toBe(false);
    expect(mature.remainingMs).toBe(0);
  });

  it('applies controlled watering speed boost and rejects rapid repeat clicks during cooldown', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    const planted = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0);

    // First watering immediately available after planting
    const firstWater = waterEcoRiseTree(planted.state, 'gp_01', catalog, t0 + 1_000, 1);
    expect(firstWater.ok).toBe(true);
    expect((firstWater.extra?.boostMs ?? 0) > 0).toBe(true);

    // Rapid second tap 2 seconds later MUST be rejected by cooldown
    const rapidTap = waterEcoRiseTree(firstWater.state, 'gp_01', catalog, t0 + 3_000, 1);
    expect(rapidTap.ok).toBe(false);
    expect(rapidTap.error).toBe('WATER_COOLDOWN_ACTIVE');
    expect(rapidTap.state).toBe(firstWater.state);

    // After exact cooldown elapses, watering unlocks cleanly again
    const secondWater = waterEcoRiseTree(
      firstWater.state,
      'gp_01',
      catalog,
      t0 + 1_000 + ECORISE_WATER_COOLDOWN_MS,
      1,
    );
    expect(secondWater.ok).toBe(true);
    expect(secondWater.state.plantedTrees[0]?.wateredCount).toBe(2);
  });

  it('awards maturity Treelings strictly once across repeated offline hydrations', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    const planted = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0);
    const startingBalance = planted.state.treelings;

    const firstHydrate = hydrateEcoRiseState(planted.state, catalog, t0 + 120_000, 1);
    expect(firstHydrate.ok).toBe(true);
    expect(firstHydrate.extra?.newlyMaturedSpaceIds).toEqual(['gp_01']);
    expect(firstHydrate.extra?.maturityTreelingsEarned).toBe(35);
    expect(firstHydrate.state.treelings).toBe(startingBalance + 35);

    // Hydrating again later MUST NOT double-pay!
    const secondHydrate = hydrateEcoRiseState(
      firstHydrate.state,
      catalog,
      t0 + 240_000,
      1,
    );
    expect(secondHydrate.extra?.newlyMaturedSpaceIds).toEqual([]);
    expect(secondHydrate.extra?.maturityTreelingsEarned).toBe(0);
    expect(secondHydrate.state.treelings).toBe(startingBalance + 35);
  });

  it('excludes mature and rescuePending trees from Water Ready summary (Audit Bug #3 regression)', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    const p1 = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0);
    const p2 = plantEcoRiseSeed(p1.state, 'gp_02', 'serviceberry', catalog, t0);
    const p3 = plantEcoRiseSeed(p2.state, 'gp_03', 'paper_birch', catalog, t0);

    // Mark gp_02 as rescuePending and gp_03 as mature via boost
    const modifiedTrees = p3.state.plantedTrees.map((tree) => {
      if (tree.spaceId === 'gp_02') return { ...tree, rescuePending: true };
      if (tree.spaceId === 'gp_03')
        return { ...tree, growthBoostMs: tree.growthDurationMs };
      return tree;
    });

    const summary = getEcoRiseWaterReadySummary(modifiedTrees, t0 + 5_000, 1);
    expect(summary.waterReadyCount).toBe(1);
    expect(summary.rescuePendingCount).toBe(1);
    expect(summary.matureCount).toBe(1);
  });

  it('rejects invalid negative or NaN timestamps safely', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    const planted = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0);
    const tree = planted.state.plantedTrees[0];
    expect(tree).toBeDefined();
    if (!tree) return;

    expect(() => evaluateEcoRiseTreeGrowth(tree, Number.NaN, 1)).toThrow(RangeError);
    expect(() => evaluateEcoRiseTreeGrowth(tree, -50, 1)).toThrow(RangeError);
    expect(() => evaluateEcoRiseTreeGrowth(tree, t0, 0)).toThrow(RangeError);

    const badWater = waterEcoRiseTree(planted.state, 'gp_01', catalog, -1, 1);
    expect(badWater.ok).toBe(false);
    expect(badWater.error).toBe('INVALID_TIMESTAMP');
  });

  it('prevents clock-rollback instant-maturity exploits via monotonic timestamps', () => {
    const t0 = 1_700_000_120_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    // Simulate system clock rolling back 60s earlier than lastHydratedAtMs
    const planted = plantEcoRiseSeed(
      initial,
      'gp_01',
      'serviceberry',
      catalog,
      t0 - 60_000,
    );
    expect(planted.ok).toBe(true);
    const tree = planted.state.plantedTrees[0];
    expect(tree?.plantedAtMs).toBe(t0);
    expect(tree?.maturityRewardClaimed).toBe(false);
    expect(planted.state.treelings).toBe(initial.treelings);
  });

  it('applies exact 2× growth speed multiplier for Judge Demo Mode across evaluation and hydration', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialEcoRiseState(catalog, t0);
    // Serviceberry duration is 45,000 ms
    const planted = plantEcoRiseSeed(initial, 'gp_01', 'serviceberry', catalog, t0, 2);
    const tree = planted.state.plantedTrees[0];
    expect(tree).toBeDefined();
    if (!tree) return;

    // At 15s elapsed: 1× progress = 15/45 (33%), 2× progress = 30/45 (66%)
    const at15sNormal = evaluateEcoRiseTreeGrowth(tree, t0 + 15_000, 1);
    const at15sDemo = evaluateEcoRiseTreeGrowth(tree, t0 + 15_000, 2);
    expect(at15sNormal.percent).toBe(33);
    expect(at15sDemo.percent).toBe(66);
    expect(at15sDemo.remainingMs).toBe(7_500);

    // At 22.5s elapsed: still growing at 1× (50%), already mature at 2× (100%)
    expect(evaluateEcoRiseTreeGrowth(tree, t0 + 22_500, 1).isMature).toBe(false);
    expect(evaluateEcoRiseTreeGrowth(tree, t0 + 22_500, 2).isMature).toBe(true);

    // Hydrating at 22.5s in 2× Demo Mode awards maturity reward once
    const hydrated = hydrateEcoRiseState(planted.state, catalog, t0 + 22_500, 2);
    expect(hydrated.extra?.newlyMaturedSpaceIds).toEqual(['gp_01']);
    expect(hydrated.extra?.maturityTreelingsEarned).toBe(35);
  });
});
