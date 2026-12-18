import { useState } from 'react';
import { useEcoRiseStore } from '../../store/ecoRiseStore';
import { EcoRiseLogo } from './EcoRiseLogo';

/**
 * Clean, welcoming EcoRise homepage / entry screen.
 * - Immediately prioritizes starting/continuing the forest restoration journey.
 * - Surfaces an explicit, non-destructive Legacy Save Migration choice whenever
 *   previous Canopy Keepers saves exist (never merges incompatible histories).
 * - Offers isolated Judge Demo Mode with clear confirmation.
 */
export function EcoRiseEntryScreen() {
  const hasNormalSave = useEcoRiseStore((s) => s.hasNormalSave);
  const hasCompletedIntro = useEcoRiseStore((s) => s.gameState.hasCompletedIntro);
  const legacyMigration = useEcoRiseStore((s) => s.legacyMigration);
  const lastPersistenceNotice = useEcoRiseStore((s) => s.lastPersistenceNotice);
  const plantedCount = useEcoRiseStore((s) => s.gameState.plantedTrees.length);
  const treelings = useEcoRiseStore((s) => s.gameState.treelings);
  const startOnboarding = useEcoRiseStore((s) => s.startOnboarding);
  const startOrContinueGame = useEcoRiseStore((s) => s.startOrContinueGame);
  const chooseLegacyMigration = useEcoRiseStore((s) => s.chooseLegacyMigration);
  const chooseFreshStart = useEcoRiseStore((s) => s.chooseFreshStart);
  const enterDemoMode = useEcoRiseStore((s) => s.enterDemoMode);

  const [showDemoConfirm, setShowDemoConfirm] = useState(false);

  const validCandidates = legacyMigration.candidates.filter((c) => c.valid);
  const invalidCandidates = legacyMigration.candidates.filter((c) => !c.valid);

  return (
    <div className="ecorise-entry-page" data-testid="ecorise-entry-screen">
      <div className="ecorise-entry-card">
        <div className="ecorise-entry-hero">
          <EcoRiseLogo size="lg" showWordmark showTagline />
          <p className="ecorise-entry-subtitle">
            Restore a living 6-zone woodland sanctuary, nurture native trees that grow
            even while you are away, protect returning wildlife, and sharpen your ecology
            skills offline.
          </p>
          <div className="ecorise-entry-pills" aria-label="Game highlights">
            <span className="ecorise-pill">Global Conservation Sanctuary</span>
            <span className="ecorise-pill">60 Organic Forest Spaces</span>
            <span className="ecorise-pill">100% Offline • Kid-Safe</span>
          </div>
        </div>

        {lastPersistenceNotice && (
          <div className="ecorise-notice-banner" role="status">
            {lastPersistenceNotice}
          </div>
        )}

        {legacyMigration.needsUserChoice ? (
          <section
            className="ecorise-migration-box"
            aria-labelledby="legacy-migration-heading"
            data-testid="legacy-migration-panel"
          >
            <h2 id="legacy-migration-heading" className="ecorise-migration-title">
              Previous Canopy Keepers Save Found
            </h2>
            <p className="ecorise-migration-desc">
              Welcome to <strong>EcoRise</strong>! We found saved progress from an earlier
              version. Choose whether to continue with one migrated save or start a fresh
              EcoRise forest. Your previous data will be backed up safely either way.
            </p>

            {validCandidates.length > 0 && (
              <div className="ecorise-migration-list">
                {validCandidates.map((candidate) => (
                  <div
                    key={candidate.storageKey}
                    className="ecorise-migration-candidate"
                    data-testid={`legacy-candidate-${candidate.source}`}
                  >
                    <div>
                      <strong>{candidate.label}</strong>
                      <p className="ecorise-migration-summary">{candidate.summary}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => chooseLegacyMigration(candidate.source)}
                      data-testid={`migrate-${candidate.source}-btn`}
                    >
                      Continue with Migrated Progress
                    </button>
                  </div>
                ))}
              </div>
            )}

            {invalidCandidates.length > 0 && (
              <div className="ecorise-migration-warning" role="status">
                {invalidCandidates.map((bad) => (
                  <p key={bad.storageKey}>
                    <strong>{bad.label}:</strong> {bad.summary}
                  </p>
                ))}
              </div>
            )}

            <div className="ecorise-migration-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => chooseFreshStart()}
                data-testid="migration-fresh-start-btn"
              >
                Start a Fresh EcoRise Forest
              </button>
            </div>
          </section>
        ) : (
          <div className="ecorise-entry-actions">
            <button
              type="button"
              className="btn btn-primary ecorise-entry-cta"
              onClick={() =>
                hasNormalSave || hasCompletedIntro
                  ? startOrContinueGame()
                  : startOnboarding()
              }
              data-testid="entry-play-btn"
            >
              {hasNormalSave ? 'Continue Forest' : 'Play EcoRise'}
            </button>

            {hasNormalSave && (
              <p className="ecorise-save-meta" data-testid="entry-save-summary">
                Saved sanctuary: <strong>{plantedCount} trees</strong> •{' '}
                <strong>{treelings} Treelings</strong>
              </p>
            )}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowDemoConfirm(true)}
              data-testid="entry-demo-btn"
            >
              Judge Demo Mode (2× Growth)
            </button>
          </div>
        )}

        {showDemoConfirm && (
          <div
            className="ecorise-inline-confirm"
            role="alertdialog"
            aria-labelledby="entry-demo-confirm-title"
            data-testid="entry-demo-confirm"
          >
            <h3 id="entry-demo-confirm-title">Start Isolated Judge Demo Mode?</h3>
            <p>
              Judge Demo Mode runs with <strong>2× growth speed</strong> and presentation
              shortcuts in temporary memory only. It will{' '}
              <strong>never overwrite or change</strong> your normal saved forest.
            </p>
            <div className="ecorise-inline-confirm-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setShowDemoConfirm(false);
                  enterDemoMode();
                }}
                data-testid="confirm-enter-demo-btn"
              >
                Enter Judge Demo Mode
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowDemoConfirm(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
