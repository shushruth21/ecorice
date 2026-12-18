import { useEffect, useMemo, useState } from 'react';
import {
  isPortraitPhoneViewport,
  loadEcoRiseWorldCatalog,
} from '../../content/data/ecoRiseWorld';
import { loadNatureTriviaBank } from '../../content/data/natureTriviaBank';
import { EcoRiseCanvas } from '../../game/EcoRiseCanvas';
import { deriveEcoRiseMetrics } from '../../simulation/ecorise';
import { useEcoRiseStore } from '../../store/ecoRiseStore';
import { NatureTriviaModal } from '../components/NatureTriviaModal';
import { EcoRiseAccessibleDrawer } from './EcoRiseAccessibleDrawer';
import { EcoRiseBottomBar } from './EcoRiseBottomBar';
import { EcoRiseLogo } from './EcoRiseLogo';
import { EcoRiseTopHud } from './EcoRiseTopHud';
import {
  EcoRiseDemoConfirmModal,
  EcoRiseDemoToolsModal,
  EcoRiseVictoryModal,
  EcoRiseWorldMapModal,
} from './modals/EcoRiseDemoModals';
import { EcoRiseFieldGuideModal } from './modals/EcoRiseFieldGuideModal';
import { EcoRiseMarketplaceModal } from './modals/EcoRiseMarketplaceModal';
import { EcoRiseMissionsModal } from './modals/EcoRiseMissionsModal';
import { EcoRiseRangerChallengeModal } from './modals/EcoRiseRangerChallengeModal';
import { EcoRiseSettingsModal } from './modals/EcoRiseSettingsModal';
import { GuardianAvatarModal } from './modals/GuardianAvatarModal';

/**
 * Primary full-bleed landscape EcoRise Gameplay Shell.
 * - Uses fine-grained selectors so the canvas & chrome stay crisp and responsive.
 * - Renders a friendly "Rotate to explore EcoRise" prompt on narrow portrait phones.
 * - Drives live offline-safe growth display ticks & 1s active-play Ranger Alert timers.
 */
export function EcoRiseWorldShell() {
  const catalog = useMemo(() => loadEcoRiseWorldCatalog(), []);
  const triviaBank = useMemo(() => loadNatureTriviaBank(), []);

  const gameState = useEcoRiseStore((s) => s.gameState);
  const growthSpeedMultiplier = useEcoRiseStore((s) => s.growthSpeedMultiplier);
  const activeModal = useEcoRiseStore((s) => s.activeModal);
  const statusToast = useEcoRiseStore((s) => s.statusToast);
  const threatPhase = useEcoRiseStore((s) => s.threatPhase);
  const hasAnnouncedVictory = useEcoRiseStore((s) => s.hasAnnouncedVictoryInSession);

  const closeModal = useEcoRiseStore((s) => s.closeModal);
  const dismissToast = useEcoRiseStore((s) => s.dismissToast);
  const hydrateNow = useEcoRiseStore((s) => s.hydrateNow);
  const tickActivePlayAlert = useEcoRiseStore((s) => s.tickActivePlayAlert);
  const tickAlertCountdown = useEcoRiseStore((s) => s.tickAlertCountdown);
  const openModal = useEcoRiseStore((s) => s.openModal);
  const markVictoryAnnounced = useEcoRiseStore((s) => s.markVictoryAnnounced);

  const [uiClockMs, setUiClockMs] = useState(() => Date.now());
  const [isPortraitPhone, setIsPortraitPhone] = useState(() =>
    typeof window !== 'undefined'
      ? isPortraitPhoneViewport(window.innerWidth, window.innerHeight)
      : false,
  );

  // Track responsive portrait-phone orientation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setIsPortraitPhone(isPortraitPhoneViewport(window.innerWidth, window.innerHeight));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const evalNowMs = Math.max(uiClockMs, gameState.lastHydratedAtMs);
  const metrics = useMemo(
    () => deriveEcoRiseMetrics(gameState, catalog, evalNowMs, growthSpeedMultiplier),
    [gameState, catalog, evalNowMs, growthSpeedMultiplier],
  );

  // Live growth display & maturity hydration ticker (runs ONLY while trees are growing or cooling down!)
  const needsGrowthClock =
    metrics.waterReadySummary.waterReadyCount > 0 ||
    metrics.waterReadySummary.coolingDownCount > 0 ||
    gameState.plantedTrees.some((t) => !t.maturityRewardClaimed && !t.rescuePending);

  useEffect(() => {
    if (!needsGrowthClock) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      hydrateNow(now);
      setUiClockMs(now);
    }, 500);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        hydrateNow(now);
        setUiClockMs(now);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [needsGrowthClock, hydrateNow]);

  // 1-second active-play Ranger Alert & warning countdown ticker
  useEffect(() => {
    if (isPortraitPhone) return;
    const id = window.setInterval(() => {
      if (threatPhase === 'warning') {
        tickAlertCountdown(Date.now());
      } else {
        tickActivePlayAlert(1000, Date.now());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPortraitPhone, threatPhase, tickActivePlayAlert, tickAlertCountdown]);

  // Auto-dismiss transient toasts cleanly after 4.5s
  useEffect(() => {
    if (!statusToast) return;
    const id = window.setTimeout(() => {
      dismissToast();
    }, 4500);
    return () => window.clearTimeout(id);
  }, [statusToast, dismissToast]);

  // Trigger Victory Summary once per session when restored
  useEffect(() => {
    if (metrics.isSanctuaryRestored && !hasAnnouncedVictory && activeModal === 'none') {
      markVictoryAnnounced();
      openModal('victory');
    }
  }, [
    metrics.isSanctuaryRestored,
    hasAnnouncedVictory,
    activeModal,
    markVictoryAnnounced,
    openModal,
  ]);

  if (isPortraitPhone) {
    return (
      <div className="ecorise-rotate-overlay" data-testid="portrait-rotate-prompt">
        <div className="ecorise-rotate-card">
          <EcoRiseLogo size="md" showWordmark showTagline />
          <h2>Rotate to explore EcoRise</h2>
          <p>
            Turn your phone sideways to landscape mode to explore all 6 connected woodland
            zones comfortably with touch controls.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="ecorise-world-shell" data-testid="ecorise-world-shell">
      {/* Full-Bleed 2.5D Interactive Forest Canvas (>= 75% viewport dominance) */}
      <main className="ecorise-canvas-stage" aria-label="EcoRise interactive forest">
        <EcoRiseCanvas />
      </main>

      {/* Compact Top HUD */}
      <EcoRiseTopHud metrics={metrics} />

      {/* Non-blocking Status Toast (positioned cleanly below Top HUD) */}
      {statusToast && (
        <div
          className={`ecorise-toast ecorise-toast-${statusToast.tone}`}
          role="status"
          aria-live="polite"
          data-testid="ecorise-status-toast"
        >
          <span>{statusToast.text}</span>
          <button
            type="button"
            className="ecorise-toast-close"
            onClick={dismissToast}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Fixed Slide-Over 60-Space Accessible Drawer */}
      <EcoRiseAccessibleDrawer metrics={metrics} />

      {/* 5-Button Bottom Action Bar + Contextual Selection Card */}
      <EcoRiseBottomBar metrics={metrics} />

      {/* Fixed-Viewport Accessible Modals */}
      <GuardianAvatarModal isOpen={activeModal === 'avatar'} onClose={closeModal} />
      <EcoRiseMarketplaceModal
        isOpen={activeModal === 'marketplace'}
        onClose={closeModal}
      />
      <EcoRiseFieldGuideModal
        isOpen={activeModal === 'field_guide'}
        metrics={metrics}
        onClose={closeModal}
      />
      <EcoRiseMissionsModal
        isOpen={activeModal === 'missions'}
        metrics={metrics}
        onClose={closeModal}
      />
      <NatureTriviaModal
        isOpen={activeModal === 'trivia'}
        questionBank={triviaBank}
        onClose={closeModal}
      />
      <EcoRiseRangerChallengeModal
        mode="threat"
        isOpen={activeModal === 'threat_quiz'}
        onClose={closeModal}
      />
      <EcoRiseRangerChallengeModal
        mode="recovery"
        isOpen={activeModal === 'recovery_quiz'}
        onClose={closeModal}
      />
      <EcoRiseSettingsModal isOpen={activeModal === 'settings'} onClose={closeModal} />
      <EcoRiseDemoConfirmModal
        isOpen={activeModal === 'demo_confirm'}
        onClose={closeModal}
      />
      <EcoRiseDemoToolsModal isOpen={activeModal === 'demo_tools'} onClose={closeModal} />
      <EcoRiseWorldMapModal isOpen={activeModal === 'world_map'} onClose={closeModal} />
      <EcoRiseVictoryModal
        isOpen={activeModal === 'victory'}
        metrics={metrics}
        onClose={closeModal}
      />
    </div>
  );
}
