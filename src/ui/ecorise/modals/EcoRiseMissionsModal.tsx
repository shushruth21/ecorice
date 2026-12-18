import { useRef } from 'react';
import { loadEcoRiseWorldCatalog } from '../../../content/data/ecoRiseWorld';
import type { EcoRiseDerivedMetrics } from '../../../simulation/ecorise';
import { TRIVIA_FULL_REWARD_SESSION_CAP } from '../../../simulation/trivia/natureTrivia';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface EcoRiseMissionsModalProps {
  readonly isOpen: boolean;
  readonly metrics: EcoRiseDerivedMetrics;
  readonly onClose: () => void;
}

/**
 * Unified EcoRise Missions & Activities Hub:
 * - Playable Nature Trivia (30 Zod-validated cited offline questions!)
 * - Open Recovery Cases (with accurate singular/plural copy)
 * - Conservation Missions awarding Treelings & guaranteed Special Seeds
 */
export function EcoRiseMissionsModal({
  isOpen,
  metrics,
  onClose,
}: EcoRiseMissionsModalProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const stolenCases = useEcoRiseStore((s) => s.gameState.stolenCases);
  const completedTriviaRounds = useEcoRiseStore((s) => s.completedTriviaRoundsInSession);
  const claimMission = useEcoRiseStore((s) => s.claimMission);
  const openModal = useEcoRiseStore((s) => s.openModal);
  const openRecoveryQuiz = useEcoRiseStore((s) => s.openRecoveryQuiz);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogAccessibility(isOpen, dialogRef, closeBtnRef, onClose);

  if (!isOpen) return null;

  const isPracticeTier = completedTriviaRounds >= TRIVIA_FULL_REWARD_SESSION_CAP;

  return (
    <div
      className="ecorise-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ecorise-modal-card ecorise-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="missions-modal-title"
        data-testid="missions-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">EcoRise Conservation Activities</span>
            <h2 id="missions-modal-title" className="ecorise-modal-title">
              Missions &amp; Nature Trivia
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            data-testid="close-missions-btn"
          >
            Close (Esc)
          </button>
        </div>

        <div className="ecorise-modal-body">
          {/* Playable Nature Trivia Card */}
          <section className="ecorise-section-block" aria-label="Playable Nature Trivia">
            <div className="ecorise-featured-activity" data-testid="missions-trivia-card">
              <div>
                <span className="ecorise-mini-badge">
                  Playable Mini-Game • 100% Offline
                </span>
                <h3 className="ecorise-featured-title">🧠 Nature Trivia</h3>
                <p className="ecorise-card-desc">
                  Answer 5 real conservation science questions with instant explanations
                  and authoritative sources to earn Treelings for your sanctuary!
                </p>
                <p className="ecorise-section-sub tabular-nums">
                  {isPracticeTier
                    ? 'Practice mode active (35% Treelings rewards for extra rounds).'
                    : `Full-reward rounds remaining this session: ${TRIVIA_FULL_REWARD_SESSION_CAP - completedTriviaRounds} of ${TRIVIA_FULL_REWARD_SESSION_CAP}`}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openModal('trivia')}
                data-testid="launch-trivia-btn"
              >
                Play Nature Trivia
              </button>
            </div>
          </section>

          {/* Open Recovery Cases (fixes Audit Bug #6 grammar & direct recovery launch) */}
          {stolenCases.length > 0 && (
            <section className="ecorise-section-block" aria-label="Open recovery cases">
              <h3 className="ecorise-section-heading">
                ⚠ Open Recovery {stolenCases.length === 1 ? 'Case' : 'Cases'} (
                {stolenCases.length})
              </h3>
              <div className="ecorise-mission-list">
                {stolenCases.map((stolen) => (
                  <article
                    key={stolen.id}
                    className="ecorise-mission-row ecorise-recovery-row"
                  >
                    <div>
                      <strong>Recover {stolen.targetName}</strong>
                      <p className="ecorise-card-desc">
                        Zone: {catalog.zonesById[stolen.zoneId]?.name} •{' '}
                        {stolen.targetKind === 'special_tree'
                          ? '5-question Heritage Tree Recovery'
                          : '5-question Wildlife Recovery'}{' '}
                        (Score 3/5 to bring safely home)
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-warning btn-sm"
                      onClick={() => openRecoveryQuiz(stolen.id)}
                      data-testid={`start-recovery-${stolen.id}`}
                    >
                      Start Recovery
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Conservation Missions */}
          <section className="ecorise-section-block" aria-label="Conservation missions">
            <h3 className="ecorise-section-heading">Conservation Missions</h3>
            <div className="ecorise-mission-list">
              {catalog.missions.map((mission) => {
                const status = metrics.missionStatuses.find((m) => m.id === mission.id);
                const rewardSeed = mission.rewardSpecialSeed
                  ? catalog.treesById[mission.rewardSpecialSeed]?.name
                  : null;
                return (
                  <article key={mission.id} className="ecorise-mission-row">
                    <div>
                      <strong>{mission.title}</strong>
                      <p className="ecorise-card-desc">{mission.description}</p>
                      <p className="ecorise-section-sub tabular-nums">
                        Progress: {status?.progressLabel ?? 'In progress'} • Reward: +
                        {mission.rewardTreelings}T
                        {rewardSeed ? ` + 1 ${rewardSeed} seed` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!status?.isComplete || status.isClaimed}
                      onClick={() => claimMission(mission.id)}
                      data-testid={`claim-mission-${mission.id}`}
                    >
                      {status?.isClaimed
                        ? 'Claimed ✓'
                        : status?.isComplete
                          ? 'Claim Reward'
                          : 'In Progress'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
