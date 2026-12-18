import { useState } from 'react';
import { loadEcoRiseWorldCatalog } from '../../content/data/ecoRiseWorld';
import type { EcoRiseDerivedMetrics } from '../../simulation/ecorise';
import { useEcoRiseStore } from '../../store/ecoRiseStore';
import { EcoRiseLogo } from './EcoRiseLogo';

export interface EcoRiseTopHudProps {
  readonly metrics: EcoRiseDerivedMetrics;
}

/**
 * Compact floating Top HUD designed to keep >= 75% of the viewport open for the 2.5D forest.
 * - Top-Left: EcoRise mark, Guardian profile trigger, Level, Treelings
 * - Top-Center: Ecosystem Health progress + single-source Water Ready count
 * - Top-Right: Active Event/Recovery badge (only when active), compact Zone dropdown, Settings
 */
export function EcoRiseTopHud({ metrics }: EcoRiseTopHudProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const avatarName = useEcoRiseStore((s) => s.gameState.avatar.name);
  const treelings = useEcoRiseStore((s) => s.gameState.treelings);
  const mode = useEcoRiseStore((s) => s.mode);
  const activeZoneId = useEcoRiseStore((s) => s.activeZoneId);
  const activeAlert = useEcoRiseStore((s) => s.activeAlert);
  const stolenCases = useEcoRiseStore((s) => s.gameState.stolenCases);

  const openModal = useEcoRiseStore((s) => s.openModal);
  const focusZone = useEcoRiseStore((s) => s.focusZone);
  const openThreatQuiz = useEcoRiseStore((s) => s.openThreatQuiz);
  const openRecoveryQuiz = useEcoRiseStore((s) => s.openRecoveryQuiz);
  const exitDemoMode = useEcoRiseStore((s) => s.exitDemoMode);

  const [zoneMenuOpen, setZoneMenuOpen] = useState(false);

  const activeZone = catalog.zonesById[activeZoneId];
  const recoveryCount = stolenCases.length;
  const firstCase = stolenCases[0];

  return (
    <header className="ecorise-top-hud" aria-label="EcoRise sanctuary status bar">
      {/* Top-Left: Guardian & Treelings */}
      <div className="ecorise-hud-group ecorise-hud-left">
        <button
          type="button"
          className="ecorise-hud-chip ecorise-guardian-chip"
          onClick={() => openModal('avatar')}
          aria-label={`Customize Guardian ${avatarName}, Level ${metrics.guardianLevel}`}
          data-testid="hud-avatar-btn"
        >
          <EcoRiseLogo size="sm" showWordmark={false} />
          <span className="ecorise-guardian-meta">
            <strong>{avatarName}</strong>
            <span className="ecorise-hud-sub">Lv {metrics.guardianLevel}</span>
          </span>
        </button>

        <div
          className="ecorise-hud-chip ecorise-treelings-chip tabular-nums"
          aria-label={`${treelings} Treelings`}
          data-testid="hud-treelings"
        >
          <span aria-hidden="true">🌿</span>
          <strong>{treelings}</strong>
        </div>
      </div>

      {/* Top-Center: Compact Ecosystem Health & Single-Source Water Ready */}
      <div className="ecorise-hud-group ecorise-hud-center">
        <div
          className="ecorise-health-pill"
          role="status"
          aria-label={`Ecosystem health ${metrics.ecosystemHealth} percent`}
          data-testid="hud-health-pill"
        >
          <span className="ecorise-health-label tabular-nums">
            Health <strong>{metrics.ecosystemHealth}%</strong>
          </span>
          <span className="ecorise-health-track" aria-hidden="true">
            <span
              className="ecorise-health-fill"
              style={{ width: `${metrics.ecosystemHealth}%` }}
            />
          </span>
        </div>

        <div
          className="ecorise-hud-chip ecorise-water-chip tabular-nums"
          data-testid="hud-water-ready"
          aria-label={`${metrics.waterReadySummary.waterReadyCount} trees ready for watering`}
        >
          <span aria-hidden="true">💧</span>
          <span>
            Water Ready: <strong>{metrics.waterReadySummary.waterReadyCount}</strong>
          </span>
        </div>
      </div>

      {/* Top-Right: Active Event Badge (conditional), Zone Selector, Demo controls, Settings */}
      <div className="ecorise-hud-group ecorise-hud-right">
        {activeAlert && (
          <button
            type="button"
            className="ecorise-alert-pill ecorise-alert-urgent tabular-nums"
            onClick={() => openThreatQuiz()}
            data-testid="hud-active-alert-btn"
          >
            ⚠ Protect {activeAlert.targetName} ({activeAlert.countdownSec}s)
          </button>
        )}

        {!activeAlert && recoveryCount > 0 && firstCase && (
          <button
            type="button"
            className="ecorise-alert-pill ecorise-alert-recovery tabular-nums"
            onClick={() => openRecoveryQuiz(firstCase.id)}
            data-testid="hud-recover-btn"
          >
            ⚠ Recover ({recoveryCount} {recoveryCount === 1 ? 'Case' : 'Cases'})
          </button>
        )}

        {mode === 'demo' && (
          <div className="ecorise-demo-badge-group" data-testid="demo-mode-banner">
            <button
              type="button"
              className="ecorise-demo-pill"
              onClick={() => openModal('demo_tools')}
              data-testid="hud-demo-tools-btn"
            >
              Demo 2× • Shortcuts
            </button>
            <button
              type="button"
              className="ecorise-hud-icon-btn"
              onClick={() => exitDemoMode()}
              title="Exit Judge Demo Mode"
              aria-label="Exit Judge Demo Mode"
              data-testid="hud-exit-demo-btn"
            >
              ✕
            </button>
          </div>
        )}

        <div className="ecorise-zone-picker">
          <button
            type="button"
            className="ecorise-hud-chip ecorise-zone-btn"
            onClick={() => setZoneMenuOpen((prev) => !prev)}
            aria-expanded={zoneMenuOpen}
            aria-haspopup="menu"
            data-testid="hud-zone-btn"
          >
            <span aria-hidden="true">🗺</span>
            <span>{activeZone?.name ?? 'Forest Edge'}</span>
            <span aria-hidden="true">▾</span>
          </button>

          {zoneMenuOpen && (
            <div
              className="ecorise-zone-popover"
              role="menu"
              aria-label="Jump to woodland zone"
              data-testid="hud-zone-menu"
            >
              {catalog.zones.map((zone) => {
                const summary = metrics.zoneSummaries[zone.id];
                const isActive = zone.id === activeZoneId;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    role="menuitem"
                    className={`ecorise-zone-option ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      focusZone(zone.id);
                      setZoneMenuOpen(false);
                    }}
                    data-testid={`zone-option-${zone.id}`}
                  >
                    <span>{zone.name}</span>
                    <span className="ecorise-zone-count tabular-nums">
                      {summary.plantedSpaces}/{summary.totalSpaces}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                role="menuitem"
                className="ecorise-zone-option ecorise-zone-worldmap"
                onClick={() => {
                  setZoneMenuOpen(false);
                  openModal('world_map');
                }}
                data-testid="open-world-map-btn"
              >
                <span>🌍 Global Sanctuary Map</span>
                <span>→</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="ecorise-hud-icon-btn"
          onClick={() => openModal('settings')}
          aria-label="Settings and Save Management"
          title="Settings"
          data-testid="hud-settings-btn"
        >
          ⚙
        </button>
      </div>
    </header>
  );
}
