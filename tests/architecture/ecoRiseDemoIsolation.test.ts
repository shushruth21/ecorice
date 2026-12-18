import { describe, expect, it } from 'vitest';
import {
  ECORISE_SAVE_STORAGE_KEY,
  type EcoRiseStorageLike,
} from '../../src/persistence/ecorise';
import {
  configureEcoRisePersistenceForTests,
  useEcoRiseStore,
} from '../../src/store/ecoRiseStore';

function createMemoryStorage(): EcoRiseStorageLike & {
  readonly data: Map<string, string>;
} {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe('Judge Demo Mode Isolation & Shortcut Protection', () => {
  it('refuses demo shortcuts in normal mode and keeps normal localStorage untouched during Demo Mode', () => {
    const t0 = 1_700_000_000_000;
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage, t0);

    // 1. Player starts normal forest and plants 1 Serviceberry on gp_01
    useEcoRiseStore.getState().startOrContinueGame(t0);
    const plantedNormal = useEcoRiseStore
      .getState()
      .plantInSpace('gp_01', 'serviceberry', t0);
    expect(plantedNormal).toBe(true);
    expect(useEcoRiseStore.getState().gameState.plantedTrees).toHaveLength(1);

    // Attempting a demo shortcut in normal mode MUST be refused and leave trees untouched!
    expect(useEcoRiseStore.getState().demoUnlock15NormalTrees(t0)).toBe(false);
    expect(useEcoRiseStore.getState().gameState.plantedTrees).toHaveLength(1);

    const normalRawBeforeDemo = storage.getItem(ECORISE_SAVE_STORAGE_KEY);
    expect(normalRawBeforeDemo).not.toBeNull();

    // 2. Enter isolated Judge Demo Mode (2x speed, in-memory repository)
    useEcoRiseStore.getState().enterDemoMode(t0 + 1_000);
    expect(useEcoRiseStore.getState().mode).toBe('demo');
    expect(useEcoRiseStore.getState().growthSpeedMultiplier).toBe(2);
    expect(useEcoRiseStore.getState().gameState.plantedTrees).toHaveLength(0);

    // 3. Fire EVERY heavy demo shortcut inside Demo Mode
    expect(useEcoRiseStore.getState().demoShowcaseRestoredSanctuary(t0 + 2_000)).toBe(
      true,
    );
    expect(useEcoRiseStore.getState().demoCreateRecoveryCase(t0 + 3_000)).toBe(true);
    expect(
      useEcoRiseStore.getState().gameState.plantedTrees.length,
    ).toBeGreaterThanOrEqual(25);

    // Normal localStorage key MUST remain byte-for-byte identical!
    expect(storage.getItem(ECORISE_SAVE_STORAGE_KEY)).toBe(normalRawBeforeDemo);

    // 4. Reset demo resets only demo state
    useEcoRiseStore.getState().resetDemoMode(t0 + 4_000);
    expect(useEcoRiseStore.getState().gameState.plantedTrees).toHaveLength(0);
    expect(storage.getItem(ECORISE_SAVE_STORAGE_KEY)).toBe(normalRawBeforeDemo);

    // 5. Exit Judge Demo Mode restores the player's exact untouched normal forest AND trivia cap
    useEcoRiseStore.getState().exitDemoMode(t0 + 5_000);
    expect(useEcoRiseStore.getState().mode).toBe('normal');
    expect(useEcoRiseStore.getState().growthSpeedMultiplier).toBe(1);
    expect(useEcoRiseStore.getState().gameState.plantedTrees).toHaveLength(1);
    expect(useEcoRiseStore.getState().gameState.plantedTrees[0]?.spaceId).toBe('gp_01');
    expect(useEcoRiseStore.getState().completedTriviaRoundsInSession).toBe(0);
  });

  it('isolates Nature Trivia session reward counters across Demo Mode transitions', () => {
    const t0 = 1_700_000_000_000;
    const storage = createMemoryStorage();
    configureEcoRisePersistenceForTests(storage, t0);

    const sampleAnswers = Array.from({ length: 5 }, (_, i) => ({
      questionId: `q_${i}`,
      difficulty: 'easy' as const,
      selectedIndex: 0,
      correctIndex: 0,
      isCorrect: true,
    }));

    // Complete 1 normal round, enter Demo Mode, complete 3 demo rounds, exit -> normal stays at 1!
    expect(
      useEcoRiseStore.getState().claimTriviaRoundReward('norm_1', sampleAnswers, t0).ok,
    ).toBe(true);
    expect(useEcoRiseStore.getState().completedTriviaRoundsInSession).toBe(1);

    useEcoRiseStore.getState().enterDemoMode(t0 + 1000);
    expect(useEcoRiseStore.getState().completedTriviaRoundsInSession).toBe(0);
    useEcoRiseStore.getState().claimTriviaRoundReward('demo_1', sampleAnswers, t0 + 2000);
    useEcoRiseStore.getState().claimTriviaRoundReward('demo_2', sampleAnswers, t0 + 3000);
    useEcoRiseStore.getState().claimTriviaRoundReward('demo_3', sampleAnswers, t0 + 4000);
    expect(useEcoRiseStore.getState().completedTriviaRoundsInSession).toBe(3);

    useEcoRiseStore.getState().exitDemoMode(t0 + 5000);
    expect(useEcoRiseStore.getState().completedTriviaRoundsInSession).toBe(1);
  });
});
