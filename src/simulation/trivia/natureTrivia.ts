import type {
  TriviaDifficulty,
  TriviaQuestionRecord,
} from '../../content/schemas/triviaSchema';

/**
 * Pure deterministic Nature Trivia engine & reward integrity logic.
 * Zero React, Phaser, Zustand, localStorage, or Date.now() dependencies.
 */

export const TRIVIA_QUESTIONS_PER_ROUND = 5;
export const TRIVIA_FULL_REWARD_SESSION_CAP = 3;
export const TRIVIA_PRACTICE_REWARD_MULTIPLIER = 0.35;
export const TRIVIA_COMPLETION_BASE_REWARD = 10;
export const TRIVIA_PERFECT_ROUND_BONUS = 10;

export const TRIVIA_DIFFICULTY_REWARDS: Record<TriviaDifficulty, number> = {
  easy: 6,
  medium: 9,
  hard: 12,
};

export interface TriviaAnswerSummary {
  readonly questionId: string;
  readonly difficulty: TriviaDifficulty;
  readonly selectedIndex: number;
  readonly correctIndex: number;
  readonly isCorrect: boolean;
}

export interface TriviaRewardBreakdown {
  readonly correctCount: number;
  readonly totalQuestions: number;
  readonly baseCompletionReward: number;
  readonly answerReward: number;
  readonly perfectBonus: number;
  readonly fullReward: number;
  readonly finalReward: number;
  readonly isPracticeRound: boolean;
}

/**
 * Deterministically selects `count` unique questions from the bank using an injectable PRNG.
 * Uses Fisher-Yates shuffle on a copy so the static bank is never mutated.
 */
export function selectTriviaRoundQuestions(
  bank: readonly TriviaQuestionRecord[],
  count = TRIVIA_QUESTIONS_PER_ROUND,
  rng: () => number = Math.random,
): readonly TriviaQuestionRecord[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError(
      `Trivia round question count must be a positive integer, received: ${String(count)}`,
    );
  }
  if (bank.length < count) {
    throw new RangeError(
      `Trivia bank contains only ${bank.length} questions; need at least ${count}.`,
    );
  }

  const pool = [...bank];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const rawRandom = rng();
    const clampedRandom = Number.isFinite(rawRandom)
      ? Math.min(0.999999999, Math.max(0, rawRandom))
      : 0;
    const j = Math.floor(clampedRandom * (i + 1));
    const current = pool[i];
    const swap = pool[j];
    if (current && swap) {
      pool[i] = swap;
      pool[j] = current;
    }
  }

  return pool.slice(0, count);
}

/**
 * Deterministic Trivia reward formula:
 *   fullReward = 10 (completion base)
 *              + sum(easy: 6, medium: 9, hard: 12 for each correct answer)
 *              + (all 5 correct ? 10 : 0)
 *
 * Session cap:
 * - First 3 completed rounds in a session receive 100% fullReward.
 * - Round 4+ in the same session receives Math.floor(fullReward * 0.35) practice reward.
 */
export function calculateTriviaRoundReward(
  answers: readonly TriviaAnswerSummary[],
  completedRoundsPriorInSession: number,
): TriviaRewardBreakdown {
  if (answers.length !== TRIVIA_QUESTIONS_PER_ROUND) {
    throw new RangeError(
      `Trivia reward calculation requires exactly ${TRIVIA_QUESTIONS_PER_ROUND} completed answers, received ${answers.length}.`,
    );
  }

  if (
    !Number.isFinite(completedRoundsPriorInSession) ||
    !Number.isInteger(completedRoundsPriorInSession) ||
    completedRoundsPriorInSession < 0
  ) {
    throw new RangeError(
      `completedRoundsPriorInSession must be a non-negative integer, received: ${String(completedRoundsPriorInSession)}`,
    );
  }

  let correctCount = 0;
  let answerReward = 0;

  for (const answer of answers) {
    if (answer.isCorrect) {
      correctCount += 1;
      answerReward += TRIVIA_DIFFICULTY_REWARDS[answer.difficulty];
    }
  }

  const perfectBonus =
    correctCount === TRIVIA_QUESTIONS_PER_ROUND ? TRIVIA_PERFECT_ROUND_BONUS : 0;
  const fullReward = TRIVIA_COMPLETION_BASE_REWARD + answerReward + perfectBonus;
  const isPracticeRound = completedRoundsPriorInSession >= TRIVIA_FULL_REWARD_SESSION_CAP;
  const finalReward = isPracticeRound
    ? Math.floor(fullReward * TRIVIA_PRACTICE_REWARD_MULTIPLIER)
    : fullReward;

  return {
    correctCount,
    totalQuestions: answers.length,
    baseCompletionReward: TRIVIA_COMPLETION_BASE_REWARD,
    answerReward,
    perfectBonus,
    fullReward,
    finalReward,
    isPracticeRound,
  };
}
