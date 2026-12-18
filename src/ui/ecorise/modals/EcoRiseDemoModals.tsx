import { useRef } from 'react';
import { loadEcoRiseWorldCatalog } from '../../../content/data/ecoRiseWorld';
import type { EcoRiseDerivedMetrics } from '../../../simulation/ecorise';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

/**
 * Confirmation modal before entering Isolated Judge Demo Mode.
 */
export function EcoRiseDemoConfirmModal({
  isOpen,
  onClose,
}: {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  const enterDemoMode = useEcoRiseStore((s) => s.enterDemoMode);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useDialogAccessibility(isOpen, dialogRef, cancelRef, onClose);
  if (!isOpen) return null;

  return (
    <div
      className="ecorise-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ecorise-modal-card ecorise-modal-narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-confirm-title"
        data-testid="demo-confirm-modal"
      >
        <div className="ecorise-modal-header">
          <h2 id="demo-confirm-title" className="ecorise-modal-title">
            Enter Judge Demo Mode?
          </h2>
        </div>
        <div className="ecorise-modal-body">
          <p className="ecorise-card-desc">
            Judge Demo Mode starts a fresh <strong>2× growth speed</strong> EcoRise
            sanctuary in isolated memory for FLL presentations. Your normal saved forest
            in browser storage is <strong>never modified or overwritten</strong>.
          </p>
        </div>
        <div className="ecorise-modal-footer">
          <button
            ref={cancelRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => enterDemoMode()}
            data-testid="modal-confirm-demo-btn"
          >
            Start Isolated Demo
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Strictly Demo-Mode-only presentation shortcuts modal.
 */
export function EcoRiseDemoToolsModal({
  isOpen,
  onClose,
}: {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  const mode = useEcoRiseStore((s) => s.mode);
  const demoReadyWaterTimers = useEcoRiseStore((s) => s.demoReadyWaterTimers);
  const demoAdvanceGrowthStage = useEcoRiseStore((s) => s.demoAdvanceGrowthStage);
  const demoUnlock15NormalTrees = useEcoRiseStore((s) => s.demoUnlock15NormalTrees);
  const demoUnlock10SpecialTrees = useEcoRiseStore((s) => s.demoUnlock10SpecialTrees);
  const demoTriggerRangerAlert = useEcoRiseStore((s) => s.demoTriggerRangerAlert);
  const demoWinRangerDefense = useEcoRiseStore((s) => s.demoWinRangerDefense);
  const demoCreateRecoveryCase = useEcoRiseStore((s) => s.demoCreateRecoveryCase);
  const demoShowcaseRestoredSanctuary = useEcoRiseStore(
    (s) => s.demoShowcaseRestoredSanctuary,
  );
  const resetDemoMode = useEcoRiseStore((s) => s.resetDemoMode);
  const exitDemoMode = useEcoRiseStore((s) => s.exitDemoMode);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useDialogAccessibility(isOpen && mode === 'demo', dialogRef, closeRef, onClose);
  if (!isOpen || mode !== 'demo') return null;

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
        aria-labelledby="demo-tools-title"
        data-testid="demo-tools-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">
              Demo Mode Only • Isolated In Memory (Normal Save Safe)
            </span>
            <h2 id="demo-tools-title" className="ecorise-modal-title">
              Judge Presentation Shortcuts
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
          >
            Close (Esc)
          </button>
        </div>

        <div className="ecorise-modal-body ecorise-demo-grid">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => demoReadyWaterTimers()}
            data-testid="demo-ready-timers-btn"
          >
            💧 Ready All Water Timers
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => demoAdvanceGrowthStage()}
            data-testid="demo-advance-stage-btn"
          >
            🌱 Advance Planted Trees +1 Stage
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => demoUnlock15NormalTrees()}
            data-testid="demo-15-normal-btn"
          >
            🐦 Showcase 15 Mature Normal Trees
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => demoUnlock10SpecialTrees()}
            data-testid="demo-10-special-btn"
          >
            🐢 Showcase 10 Mature Special Trees
          </button>
          <button
            type="button"
            className="btn btn-warning"
            onClick={() => demoTriggerRangerAlert()}
            data-testid="demo-trigger-alert-btn"
          >
            ⚠ Trigger Ranger Alert
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => demoWinRangerDefense()}
          >
            🛡 Simulate Successful Defense (+50T)
          </button>
          <button
            type="button"
            className="btn btn-warning"
            onClick={() => demoCreateRecoveryCase()}
            data-testid="demo-create-recovery-btn"
          >
            🔎 Create Sample Recovery Case
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => demoShowcaseRestoredSanctuary()}
            data-testid="demo-restored-sanctuary-btn"
          >
            ✨ Full Restored Sanctuary
          </button>
        </div>

        <div className="ecorise-modal-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => resetDemoMode()}
            data-testid="demo-modal-reset-btn"
          >
            Reset Demo
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => exitDemoMode()}
            data-testid="demo-modal-exit-btn"
          >
            Exit Demo Mode
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Global Conservation Sanctuary World Map modal showing Whispering Woods + planned global biomes.
 */
export function EcoRiseWorldMapModal({
  isOpen,
  onClose,
}: {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  const catalog = loadEcoRiseWorldCatalog();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useDialogAccessibility(isOpen, dialogRef, closeRef, onClose);
  if (!isOpen) return null;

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
        aria-labelledby="world-map-title"
        data-testid="world-map-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">
              EcoRise Global Conservation Sanctuary
            </span>
            <h2 id="world-map-title" className="ecorise-modal-title">
              Global Sanctuary Map
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
          >
            Close (Esc)
          </button>
        </div>
        <div className="ecorise-modal-body ecorise-card-grid">
          {catalog.globalBiomes.map((biome) => (
            <article
              key={biome.id}
              className="ecorise-biome-card"
              style={{ background: biome.gradientCss }}
            >
              <span className="ecorise-biome-badge">{biome.unlockHint}</span>
              <h3>{biome.name}</h3>
              <p className="ecorise-biome-region">{biome.region}</p>
              <p>{biome.teaserFact}</p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Victory Summary modal triggered once per session when Ecosystem Health >= 80% & Protected Wildlife thrive.
 */
export function EcoRiseVictoryModal({
  isOpen,
  metrics,
  onClose,
}: {
  readonly isOpen: boolean;
  readonly metrics: EcoRiseDerivedMetrics;
  readonly onClose: () => void;
}) {
  const treelings = useEcoRiseStore((s) => s.gameState.treelings);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const continueRef = useRef<HTMLButtonElement | null>(null);
  useDialogAccessibility(isOpen, dialogRef, continueRef, onClose);
  if (!isOpen) return null;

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
        aria-labelledby="victory-modal-title"
        data-testid="victory-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">EcoRise Sanctuary Milestone</span>
            <h2 id="victory-modal-title" className="ecorise-modal-title">
              Whispering Woods Restored!
            </h2>
          </div>
        </div>
        <div className="ecorise-modal-body">
          <p className="ecorise-card-desc">
            Your forest has reached{' '}
            <strong>{metrics.ecosystemHealth}% Ecosystem Health</strong> with{' '}
            <strong>{metrics.totalMatureCount} mature trees</strong> across{' '}
            <strong>{metrics.distinctSpeciesPlantedCount} native species</strong>,
            welcoming <strong>{metrics.activeWildlifeIds.length} wildlife species</strong>{' '}
            back home!
          </p>
          <p className="ecorise-card-desc">
            <strong>Conservation Takeaway:</strong> Healthy forests need diverse
            layers—from pioneer berry shrubs to tall oaks and streamside hemlocks—so
            pollinators, turtles, and endangered wildlife have food and shelter
            year-round.
          </p>
          <p className="ecorise-section-sub tabular-nums">
            Current Balance: <strong>{treelings} Treelings</strong>
          </p>
        </div>
        <div className="ecorise-modal-footer">
          <button
            ref={continueRef}
            type="button"
            className="btn btn-primary"
            onClick={onClose}
            data-testid="victory-continue-btn"
          >
            Continue Exploring EcoRise
          </button>
        </div>
      </div>
    </div>
  );
}
