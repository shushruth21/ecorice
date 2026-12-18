import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  TRIVIA_CATEGORY_LABELS,
  type TriviaQuestionRecord,
} from '../../content/schemas/triviaSchema';
import {
  selectTriviaRoundQuestions,
  TRIVIA_FULL_REWARD_SESSION_CAP,
  TRIVIA_QUESTIONS_PER_ROUND,
  type TriviaAnswerSummary,
  type TriviaRewardBreakdown,
} from '../../simulation/trivia/natureTrivia';
import { useEcoRiseStore } from '../../store/ecoRiseStore';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

export interface NatureTriviaModalProps {
  readonly isOpen: boolean;
  readonly questionBank: readonly TriviaQuestionRecord[];
  readonly onClose: () => void;
  /** Optional deterministic PRNG injected in tests. */
  readonly rng?: () => number;
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface ActiveTriviaSession {
  readonly roundId: string;
  readonly questions: readonly TriviaQuestionRecord[];
  readonly currentIndex: number;
  readonly selectedChoiceIndex: number | null;
  readonly answers: readonly TriviaAnswerSummary[];
  readonly completedBreakdown: TriviaRewardBreakdown | null;
  readonly claimError: string | null;
}

let triviaRoundCounter = 0;

function createTriviaSession(
  bank: readonly TriviaQuestionRecord[],
  rng: () => number,
): ActiveTriviaSession {
  triviaRoundCounter += 1;
  return {
    roundId: `trivia_round_${triviaRoundCounter}_${Date.now()}`,
    questions: selectTriviaRoundQuestions(bank, TRIVIA_QUESTIONS_PER_ROUND, rng),
    currentIndex: 0,
    selectedChoiceIndex: null,
    answers: [],
    completedBreakdown: null,
    claimError: null,
  };
}

/**
 * Accessible React-owned Nature Trivia mini-game modal (Phase 3C.1).
 * - 5 unique curated offline questions per round
 * - Immediate non-color-only correctness feedback + educational explanation + source
 * - Keyboard support (1–4 shortcuts + Tab/Enter/Space + Escape with exit confirmation)
 * - Reward claimed strictly once upon completing the 5th question
 */
export function NatureTriviaModal({
  isOpen,
  questionBank,
  onClose,
  rng = Math.random,
}: NatureTriviaModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const stayButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnButtonRef = useRef<HTMLButtonElement | null>(null);

  const completedRoundsInSession = useEcoRiseStore(
    (state) => state.completedTriviaRoundsInSession,
  );
  const claimTriviaRoundReward = useEcoRiseStore((state) => state.claimTriviaRoundReward);

  const [session, setSession] = useState<ActiveTriviaSession | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);

  // Initialize a fresh 5-question round whenever the modal opens.
  useEffect(() => {
    if (!isOpen) {
      setSession(null);
      setConfirmExit(false);
      return;
    }

    setSession(createTriviaSession(questionBank, rng));
    setConfirmExit(false);
  }, [isOpen, questionBank, rng]);

  const currentQuestion = useMemo(() => {
    if (!session || session.completedBreakdown) {
      return null;
    }
    return session.questions[session.currentIndex] ?? null;
  }, [session]);

  const isRoundIncomplete = Boolean(session && !session.completedBreakdown);

  const requestClose = useCallback(() => {
    if (isRoundIncomplete) {
      setConfirmExit(true);
      return;
    }
    onClose();
  }, [isRoundIncomplete, onClose]);

  const handleSelectChoice = useCallback((choiceIndex: number) => {
    setSession((prev) => {
      if (!prev || prev.completedBreakdown || prev.selectedChoiceIndex !== null) {
        return prev;
      }
      const q = prev.questions[prev.currentIndex];
      if (!q) {
        return prev;
      }
      const answer: TriviaAnswerSummary = {
        questionId: q.id,
        difficulty: q.difficulty,
        selectedIndex: choiceIndex,
        correctIndex: q.correctIndex,
        isCorrect: choiceIndex === q.correctIndex,
      };
      return {
        ...prev,
        selectedChoiceIndex: choiceIndex,
        answers: [...prev.answers, answer],
      };
    });
  }, []);

  const handleAdvance = useCallback(() => {
    if (!session || session.selectedChoiceIndex === null) {
      return;
    }

    const isLastQuestion = session.currentIndex >= session.questions.length - 1;
    if (!isLastQuestion) {
      setSession((prev) =>
        prev
          ? {
              ...prev,
              currentIndex: prev.currentIndex + 1,
              selectedChoiceIndex: null,
            }
          : prev,
      );
      return;
    }

    // Final question completed: claim reward strictly once through Zustand + pure simulation.
    const claim = claimTriviaRoundReward(session.roundId, session.answers);
    if (claim.ok) {
      setSession((prev) =>
        prev
          ? {
              ...prev,
              completedBreakdown: claim.breakdown,
              claimError: null,
            }
          : prev,
      );
    } else {
      setSession((prev) =>
        prev
          ? {
              ...prev,
              claimError: claim.message,
            }
          : prev,
      );
    }
  }, [session, claimTriviaRoundReward]);

  const handlePlayAgain = useCallback(() => {
    setSession(createTriviaSession(questionBank, rng));
    setConfirmExit(false);
  }, [questionBank, rng]);

  const handleEscapeKey = useCallback(() => {
    if (confirmExit) {
      setConfirmExit(false);
    } else {
      requestClose();
    }
  }, [confirmExit, requestClose]);

  useDialogAccessibility(isOpen, dialogRef, closeButtonRef, handleEscapeKey);

  // Number-key answer selection shortcuts (1–4) while unanswered.
  useEffect(() => {
    if (!isOpen || confirmExit || !session || session.completedBreakdown) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (session.selectedChoiceIndex === null) {
        if (event.key >= '1' && event.key <= '4') {
          event.preventDefault();
          handleSelectChoice(Number(event.key) - 1);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, confirmExit, session, handleSelectChoice]);

  useEffect(() => {
    if (isOpen && confirmExit) {
      stayButtonRef.current?.focus();
    }
  }, [isOpen, confirmExit]);

  useEffect(() => {
    if (
      isOpen &&
      session &&
      session.selectedChoiceIndex === null &&
      !session.completedBreakdown &&
      !confirmExit
    ) {
      closeButtonRef.current?.focus();
    }
  }, [
    isOpen,
    session?.currentIndex,
    session?.selectedChoiceIndex,
    session?.completedBreakdown,
    confirmExit,
    session,
  ]);

  useEffect(() => {
    if (isOpen && session?.selectedChoiceIndex !== null && !session?.completedBreakdown) {
      nextButtonRef.current?.focus();
    }
  }, [isOpen, session?.selectedChoiceIndex, session?.completedBreakdown]);

  useEffect(() => {
    if (isOpen && session?.completedBreakdown) {
      returnButtonRef.current?.focus();
    }
  }, [isOpen, session?.completedBreakdown]);

  if (!isOpen || !session) {
    return null;
  }

  const isPracticeTierNext = completedRoundsInSession >= TRIVIA_FULL_REWARD_SESSION_CAP;

  return (
    <div
      className="ecorise-modal-backdrop"
      data-testid="trivia-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          requestClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="ecorise-modal-card ecorise-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trivia-title"
        aria-describedby="trivia-round-tier"
        data-testid="trivia-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span id="trivia-round-tier" className="ecorise-modal-eyebrow">
              EcoRise Nature Academy •{' '}
              {session.completedBreakdown
                ? 'Round Complete'
                : isPracticeTierNext
                  ? 'Practice Round (35% Reward)'
                  : `Full Reward Round (${completedRoundsInSession + 1}/${TRIVIA_FULL_REWARD_SESSION_CAP})`}
            </span>
            <h2 id="trivia-title" className="ecorise-modal-title">
              Nature Trivia
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-ghost"
            onClick={requestClose}
            aria-label="Close Nature Trivia"
            data-testid="close-trivia-btn"
          >
            {session.completedBreakdown ? 'Close (Esc)' : 'Exit Round (Esc)'}
          </button>
        </div>

        {confirmExit && (
          <div
            className="exit-confirm-box"
            role="alertdialog"
            aria-labelledby="trivia-exit-heading"
            data-testid="trivia-exit-confirm"
          >
            <p id="trivia-exit-heading" className="exit-confirm-text">
              <strong>Leave this Trivia round early?</strong> Incomplete rounds do not
              award Treelings.
            </p>
            <div className="exit-confirm-actions">
              <button
                ref={stayButtonRef}
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setConfirmExit(false)}
                data-testid="trivia-stay-btn"
              >
                Stay in Round
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                data-testid="trivia-confirm-leave-btn"
              >
                Leave Without Reward
              </button>
            </div>
          </div>
        )}

        <div className="ecorise-modal-body">
          {session.completedBreakdown ? (
            <div className="trivia-summary" data-testid="trivia-summary">
              <h3 className="trivia-summary-heading">
                You answered {session.completedBreakdown.correctCount} of{' '}
                {session.completedBreakdown.totalQuestions} correctly!
              </h3>

              <div className="trivia-reward-box">
                <div className="trivia-reward-total tabular-nums">
                  Reward Earned:{' '}
                  <strong data-testid="trivia-reward-earned">
                    +{session.completedBreakdown.finalReward} Treelings
                  </strong>
                </div>
                <p className="trivia-reward-detail tabular-nums">
                  Base completion: +{session.completedBreakdown.baseCompletionReward}T •
                  Correct answers: +{session.completedBreakdown.answerReward}T
                  {session.completedBreakdown.perfectBonus > 0
                    ? ` • Perfect 5/5 bonus: +${session.completedBreakdown.perfectBonus}T`
                    : ''}
                  {session.completedBreakdown.isPracticeRound
                    ? ` (35% practice reward of ${session.completedBreakdown.fullReward}T after first 3 session rounds)`
                    : ''}
                </p>
              </div>

              <div className="trivia-summary-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handlePlayAgain}
                  data-testid="trivia-play-again-btn"
                >
                  Play Another Round
                </button>
                <button
                  ref={returnButtonRef}
                  type="button"
                  className="btn btn-ghost"
                  onClick={onClose}
                  data-testid="trivia-return-btn"
                >
                  Return to Forest
                </button>
              </div>
            </div>
          ) : currentQuestion ? (
            <div className="trivia-stage">
              <div className="trivia-progress-bar-row">
                <span
                  className="trivia-progress-label tabular-nums"
                  data-testid="trivia-progress"
                >
                  Question {session.currentIndex + 1} of {session.questions.length}
                </span>
                <span className="trivia-meta-badges">
                  <span className="meta-pill">
                    {TRIVIA_CATEGORY_LABELS[currentQuestion.category]}
                  </span>
                  <span className="meta-pill">
                    Difficulty:{' '}
                    {currentQuestion.difficulty.charAt(0).toUpperCase() +
                      currentQuestion.difficulty.slice(1)}
                  </span>
                </span>
              </div>

              <div
                className="trivia-progress-track"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={session.questions.length}
                aria-valuenow={session.currentIndex + 1}
                aria-label={`Question ${session.currentIndex + 1} of ${session.questions.length}`}
              >
                <div
                  className="trivia-progress-fill"
                  style={{
                    width: `${((session.currentIndex + 1) / session.questions.length) * 100}%`,
                  }}
                />
              </div>

              <h3 className="trivia-prompt" data-testid="trivia-prompt">
                {currentQuestion.prompt}
              </h3>

              <p className="trivia-keyboard-hint">
                Choose an answer with click, touch, Tab + Enter, or number keys 1–4.
              </p>

              <div className="trivia-choices" role="group" aria-label="Answer choices">
                {currentQuestion.choices.map((choiceText, idx) => {
                  const answered = session.selectedChoiceIndex !== null;
                  const isChosen = session.selectedChoiceIndex === idx;
                  const isCorrectChoice = currentQuestion.correctIndex === idx;

                  let stateClass = '';
                  let marker = '';
                  if (answered) {
                    if (isCorrectChoice) {
                      stateClass = 'trivia-choice-correct';
                      marker = '✓ Correct';
                    } else if (isChosen) {
                      stateClass = 'trivia-choice-incorrect';
                      marker = '✕ Your choice';
                    }
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}_choice_${idx}`}
                      type="button"
                      className={`btn trivia-choice-btn ${stateClass}`}
                      disabled={answered}
                      data-testid={`trivia-choice-${idx}`}
                      aria-label={`Choice ${CHOICE_LETTERS[idx] ?? String(idx + 1)}: ${choiceText}${marker ? `, ${marker}` : ''}`}
                      onClick={() => handleSelectChoice(idx)}
                    >
                      <span className="choice-letter">{CHOICE_LETTERS[idx]}</span>
                      <span className="choice-text">{choiceText}</span>
                      {marker && <span className="choice-marker">{marker}</span>}
                    </button>
                  );
                })}
              </div>

              {session.selectedChoiceIndex !== null && (
                <div
                  className={`trivia-explanation-card ${
                    session.selectedChoiceIndex === currentQuestion.correctIndex
                      ? 'explanation-correct'
                      : 'explanation-incorrect'
                  }`}
                  role="status"
                  aria-live="polite"
                  data-testid="trivia-feedback"
                >
                  <p className="explanation-verdict">
                    {session.selectedChoiceIndex === currentQuestion.correctIndex
                      ? '✓ Correct! Nice ecological thinking.'
                      : `✕ Not quite — the correct answer is ${CHOICE_LETTERS[currentQuestion.correctIndex]}: ${currentQuestion.choices[currentQuestion.correctIndex]}.`}
                  </p>
                  <p className="explanation-body" data-testid="trivia-explanation">
                    {currentQuestion.explanation}
                  </p>
                  <p className="explanation-source">
                    Source: {currentQuestion.sourceTitle} (Reviewed{' '}
                    {currentQuestion.reviewedDate})
                  </p>

                  {session.claimError && (
                    <p className="claim-error" role="alert">
                      {session.claimError}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {!session.completedBreakdown && session.selectedChoiceIndex !== null && (
          <div className="ecorise-modal-footer">
            <button
              ref={nextButtonRef}
              type="button"
              className="btn btn-primary"
              onClick={handleAdvance}
              data-testid="trivia-next-btn"
            >
              {session.currentIndex >= session.questions.length - 1
                ? 'Finish & Claim Reward'
                : 'Next Question'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
