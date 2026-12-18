import { useEffect, useRef, useState } from 'react';
import { loadEcoRiseWorldCatalog } from '../../../content/data/ecoRiseWorld';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface EcoRiseRangerChallengeModalProps {
  readonly mode: 'threat' | 'recovery';
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/**
 * Accessible Ranger Defense (3Q, >=2/3) & Recovery Mission (5Q, >=3/5) Modal.
 * - Fixed-viewport modal backdrop (NEVER opens off-viewport — fixes Audit Bug #5).
 * - Selects tailored `animalRecoveryQuestions` vs `treeRecoveryQuestions` so a stolen
 *   heritage tree NEVER displays Eastern Box Turtle recovery copy (fixes Audit Bug #6).
 */
export function EcoRiseRangerChallengeModal({
  mode,
  isOpen,
  onClose,
}: EcoRiseRangerChallengeModalProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const activeAlert = useEcoRiseStore((s) => s.activeAlert);
  const stolenCases = useEcoRiseStore((s) => s.gameState.stolenCases);
  const activeRecoveryCaseId = useEcoRiseStore((s) => s.activeRecoveryCaseId);
  const completeThreatQuiz = useEcoRiseStore((s) => s.completeThreatQuiz);
  const completeRecoveryQuiz = useEcoRiseStore((s) => s.completeRecoveryQuiz);

  const recoveryCase =
    mode === 'recovery' && activeRecoveryCaseId
      ? (stolenCases.find((c) => c.id === activeRecoveryCaseId) ?? null)
      : null;

  const questions =
    mode === 'threat'
      ? catalog.rapidRangerQuestions
      : recoveryCase?.targetKind === 'special_tree'
        ? catalog.treeRecoveryQuestions
        : catalog.animalRecoveryQuestions;

  const [index, setIndex] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIndex(0);
      setSelectedIdx(null);
      setCorrectCount(0);
    }
  }, [isOpen, mode, activeRecoveryCaseId]);

  useDialogAccessibility(isOpen, dialogRef, closeBtnRef, onClose);

  if (!isOpen) return null;
  if (mode === 'threat' && !activeAlert) return null;
  if (mode === 'recovery' && !recoveryCase) return null;

  const currentQuestion = questions[index];
  if (!currentQuestion) return null;

  const targetName =
    mode === 'threat'
      ? (activeAlert?.targetName ?? 'Sanctuary')
      : (recoveryCase?.targetName ?? 'Protected Asset');
  const passGoal = mode === 'threat' ? 2 : 3;
  const isAnswered = selectedIdx !== null;
  const isCorrect = selectedIdx === currentQuestion.correctIndex;
  const isLast = index >= questions.length - 1;

  const handleChoose = (choiceIndex: number) => {
    if (isAnswered) return;
    setSelectedIdx(choiceIndex);
    if (choiceIndex === currentQuestion.correctIndex) {
      setCorrectCount((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (!isAnswered) return;
    if (!isLast) {
      setIndex((prev) => prev + 1);
      setSelectedIdx(null);
      return;
    }

    if (mode === 'threat') {
      completeThreatQuiz(correctCount, questions.length);
    } else {
      completeRecoveryQuiz(correctCount, questions.length);
    }
  };

  return (
    <div
      className="ecorise-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ecorise-modal-card ecorise-modal-medium"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ranger-quiz-title"
        data-testid={mode === 'threat' ? 'threat-quiz-modal' : 'recovery-quiz-modal'}
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">
              {mode === 'threat'
                ? `Rapid Ranger Defense • Need ${passGoal}/${questions.length}`
                : recoveryCase?.targetKind === 'special_tree'
                  ? `Heritage Tree Recovery • Need ${passGoal}/${questions.length}`
                  : `Wildlife Recovery Mission • Need ${passGoal}/${questions.length}`}
            </span>
            <h2 id="ranger-quiz-title" className="ecorise-modal-title">
              {mode === 'threat' ? `Protect ${targetName}` : `Recover ${targetName}`}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            data-testid="close-ranger-quiz-btn"
          >
            Close (Esc)
          </button>
        </div>

        <div className="ecorise-modal-body">
          <div className="ecorise-quiz-progress tabular-nums">
            <span>
              Question {index + 1} of {questions.length}
            </span>
            <span>Score: {correctCount}</span>
          </div>

          <p className="ecorise-quiz-prompt" data-testid="ranger-quiz-prompt">
            {currentQuestion.prompt}
          </p>

          <div className="ecorise-quiz-choices" role="group" aria-label="Answer choices">
            {currentQuestion.choices.map((choice, cIdx) => {
              let stateClass = '';
              let statusText = '';
              if (isAnswered) {
                if (cIdx === currentQuestion.correctIndex) {
                  stateClass = 'is-correct';
                  statusText = ' ✓ Correct';
                } else if (cIdx === selectedIdx) {
                  stateClass = 'is-wrong';
                  statusText = ' ✕ Incorrect';
                }
              }
              return (
                <button
                  key={choice}
                  type="button"
                  className={`ecorise-quiz-choice ${stateClass}`}
                  disabled={isAnswered}
                  onClick={() => handleChoose(cIdx)}
                  data-testid={`ranger-choice-${cIdx}`}
                >
                  <span>{choice}</span>
                  {statusText && <strong>{statusText}</strong>}
                </button>
              );
            })}
          </div>

          {isAnswered && (
            <div
              className={`ecorise-quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`}
              role="status"
            >
              <strong>{isCorrect ? '✓ Great ranger call!' : '✕ Not quite:'}</strong>{' '}
              {currentQuestion.explanation}
            </div>
          )}
        </div>

        <div className="ecorise-modal-footer">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!isAnswered}
            onClick={handleNext}
            data-testid="ranger-quiz-next-btn"
          >
            {isLast ? 'Finish Challenge' : 'Next Question →'}
          </button>
        </div>
      </div>
    </div>
  );
}
