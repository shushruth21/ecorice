import { describe, expect, it } from 'vitest';
import { loadEcoRiseWorldCatalog } from '../../src/content/data/ecoRiseWorld';
import { loadNatureTriviaBank } from '../../src/content/data/natureTriviaBank';
import {
  awardEcoRiseTriviaReward,
  calculateTriviaRoundReward,
  createInitialEcoRiseState,
  selectTriviaRoundQuestions,
  TRIVIA_COMPLETION_BASE_REWARD,
  TRIVIA_QUESTIONS_PER_ROUND,
  type TriviaAnswerSummary,
} from '../../src/simulation';

const triviaBank = loadNatureTriviaBank();
const catalog = loadEcoRiseWorldCatalog();

function makeAnswers(
  specs: ReadonlyArray<{ difficulty: 'easy' | 'medium' | 'hard'; isCorrect: boolean }>,
): readonly TriviaAnswerSummary[] {
  return specs.map((spec, idx) => ({
    questionId: `q_${idx}`,
    difficulty: spec.difficulty,
    selectedIndex: spec.isCorrect ? 0 : 1,
    correctIndex: 0,
    isCorrect: spec.isCorrect,
  }));
}

describe('Pure Nature Trivia selection and deterministic reward calculation', () => {
  it('selects 5 unique questions deterministically when given an explicit PRNG', () => {
    let seed = 42;
    const deterministicRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const roundA = selectTriviaRoundQuestions(
      triviaBank,
      TRIVIA_QUESTIONS_PER_ROUND,
      deterministicRng,
    );
    expect(roundA).toHaveLength(5);
    expect(new Set(roundA.map((q) => q.id)).size).toBe(5);

    // Same PRNG seed reproduces identical question order
    seed = 42;
    const roundB = selectTriviaRoundQuestions(
      triviaBank,
      TRIVIA_QUESTIONS_PER_ROUND,
      deterministicRng,
    );
    expect(roundB.map((q) => q.id)).toEqual(roundA.map((q) => q.id));
  });

  it('computes deterministic rewards including base floor, difficulty bonuses, perfect bonus, and 35% practice cap after 3 session rounds', () => {
    // 0/5 -> encouraging 10T completion base floor
    const zeroAnswers = makeAnswers([
      { difficulty: 'easy', isCorrect: false },
      { difficulty: 'easy', isCorrect: false },
      { difficulty: 'medium', isCorrect: false },
      { difficulty: 'medium', isCorrect: false },
      { difficulty: 'hard', isCorrect: false },
    ]);
    const zeroReward = calculateTriviaRoundReward(zeroAnswers, 0);
    expect(zeroReward.finalReward).toBe(TRIVIA_COMPLETION_BASE_REWARD);
    expect(zeroReward.isPracticeRound).toBe(false);

    // 5/5 mixed (2 easy=12 + 2 med=18 + 1 hard=12 + base 10 + perfect 10 = 62T)
    const perfectMixed = makeAnswers([
      { difficulty: 'easy', isCorrect: true },
      { difficulty: 'easy', isCorrect: true },
      { difficulty: 'medium', isCorrect: true },
      { difficulty: 'medium', isCorrect: true },
      { difficulty: 'hard', isCorrect: true },
    ]);

    // Rounds 1, 2, 3 (prior = 0, 1, 2) -> full reward (62T)
    expect(calculateTriviaRoundReward(perfectMixed, 0).finalReward).toBe(62);
    expect(calculateTriviaRoundReward(perfectMixed, 1).finalReward).toBe(62);
    expect(calculateTriviaRoundReward(perfectMixed, 2).finalReward).toBe(62);

    // Round 4+ (prior = 3, 4) -> 35% practice reward rounded down: floor(62 * 0.35) = floor(21.7) = 21T
    const practice = calculateTriviaRoundReward(perfectMixed, 3);
    expect(practice.isPracticeRound).toBe(true);
    expect(practice.fullReward).toBe(62);
    expect(practice.finalReward).toBe(21);
  });

  it('awards Trivia rewards via a pure validated EcoRise state transition', () => {
    const state = createInitialEcoRiseState(catalog, 1_000);
    const awarded = awardEcoRiseTriviaReward(state, 50, 2_000);
    expect(awarded.ok).toBe(true);
    expect(awarded.state.treelings).toBe(200);
    expect(awarded.extra?.earned).toBe(50);

    const rejected = awardEcoRiseTriviaReward(state, -10, 2_000);
    expect(rejected.ok).toBe(false);
    expect(rejected.state.treelings).toBe(150);
  });
});
