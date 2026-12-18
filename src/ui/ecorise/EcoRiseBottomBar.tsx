import { useState } from 'react';
import { loadEcoRiseWorldCatalog } from '../../content/data/ecoRiseWorld';
import {
  ECORISE_STAGE_NAMES,
  type EcoRiseDerivedMetrics,
} from '../../simulation/ecorise';
import { useEcoRiseStore } from '../../store/ecoRiseStore';

export interface EcoRiseBottomBarProps {
  readonly metrics: EcoRiseDerivedMetrics;
}

/**
 * Clean 5-button Bottom Action Bar (Tools, Plant, Marketplace, Field Guide, Missions)
 * paired with a Floating Contextual Card when a forest space or wildlife animal is selected.
 */
export function EcoRiseBottomBar({ metrics }: EcoRiseBottomBarProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const selectedTool = useEcoRiseStore((s) => s.selectedTool);
  const selectedSpaceId = useEcoRiseStore((s) => s.selectedSpaceId);
  const inspectedAnimalId = useEcoRiseStore((s) => s.inspectedAnimalId);
  const seedInventory = useEcoRiseStore((s) => s.gameState.seedInventory);
  const clearedSpaceIds = useEcoRiseStore((s) => s.gameState.clearedSpaceIds);
  const plantedTrees = useEcoRiseStore((s) => s.gameState.plantedTrees);
  const stolenCasesCount = useEcoRiseStore((s) => s.gameState.stolenCases.length);
  const isAccessibleDrawerOpen = useEcoRiseStore((s) => s.isAccessibleDrawerOpen);

  const selectTool = useEcoRiseStore((s) => s.selectTool);
  const selectSpace = useEcoRiseStore((s) => s.selectSpace);
  const inspectAnimal = useEcoRiseStore((s) => s.inspectAnimal);
  const clearSpace = useEcoRiseStore((s) => s.clearSpace);
  const plantInSpace = useEcoRiseStore((s) => s.plantInSpace);
  const waterSpace = useEcoRiseStore((s) => s.waterSpace);
  const openModal = useEcoRiseStore((s) => s.openModal);
  const toggleAccessibleDrawer = useEcoRiseStore((s) => s.toggleAccessibleDrawer);
  const requestZoomIn = useEcoRiseStore((s) => s.requestZoomIn);
  const requestZoomOut = useEcoRiseStore((s) => s.requestZoomOut);
  const returnToGuardian = useEcoRiseStore((s) => s.returnToGuardian);

  const [openTray, setOpenTray] = useState<'none' | 'tools' | 'plant'>('none');

  const selectedSpace = selectedSpaceId ? catalog.spacesById[selectedSpaceId] : null;
  const selectedTree = selectedSpaceId
    ? (plantedTrees.find((t) => t.spaceId === selectedSpaceId) ?? null)
    : null;
  const selectedTreeSpec = selectedTree
    ? catalog.treesById[selectedTree.speciesId]
    : null;
  const selectedTreeGrowth = selectedSpaceId
    ? (metrics.treeGrowthBySpaceId[selectedSpaceId] ?? null)
    : null;
  const isSelectedSpaceCleared = selectedSpaceId
    ? clearedSpaceIds.includes(selectedSpaceId)
    : false;
  const inspectedAnimal = inspectedAnimalId
    ? (catalog.animalsById[inspectedAnimalId] ?? null)
    : null;

  const claimableMissionsCount = metrics.missionStatuses.filter(
    (m) => m.isComplete && !m.isClaimed,
  ).length;
  const missionsBadgeCount = claimableMissionsCount + stolenCasesCount;

  const totalOwnedSeeds = Object.values(seedInventory).reduce((acc, n) => acc + n, 0);

  return (
    <div className="ecorise-bottom-chrome">
      {/* Floating Contextual Panel when a Space or Animal is tapped */}
      {inspectedAnimal && (
        <aside
          className="ecorise-context-card"
          aria-label={`${inspectedAnimal.name} habitat info`}
          data-testid="animal-context-card"
        >
          <div className="ecorise-context-header">
            <div>
              <strong>{inspectedAnimal.name}</strong>{' '}
              <em className="ecorise-sci-name">({inspectedAnimal.scientificName})</em>
              <span className="ecorise-mini-badge">
                {inspectedAnimal.conservationBadge}
              </span>
            </div>
            <button
              type="button"
              className="btn-icon-close"
              onClick={() => inspectAnimal(null)}
              aria-label="Close animal info"
            >
              ✕
            </button>
          </div>
          <p className="ecorise-context-text">{inspectedAnimal.habitatFact}</p>
        </aside>
      )}

      {!inspectedAnimal && selectedSpace && (
        <aside
          className="ecorise-context-card"
          aria-label={`Selected space ${selectedSpace.label}`}
          data-testid="space-context-card"
        >
          <div className="ecorise-context-header">
            <div>
              <strong>
                {selectedTreeSpec ? selectedTreeSpec.name : selectedSpace.label}
              </strong>
              <span className="ecorise-mini-badge">{selectedSpace.zoneName}</span>
            </div>
            <button
              type="button"
              className="btn-icon-close"
              onClick={() => selectSpace(null)}
              aria-label="Close space panel"
            >
              ✕
            </button>
          </div>

          {selectedTree && selectedTreeSpec && selectedTreeGrowth ? (
            <div className="ecorise-context-body">
              <div className="ecorise-context-stats tabular-nums">
                <span>
                  Stage {selectedTreeGrowth.stage}/5 (
                  {ECORISE_STAGE_NAMES[selectedTreeGrowth.stage]})
                </span>
                <span>• {selectedTreeGrowth.percent}% grown</span>
                {!selectedTreeGrowth.isMature && (
                  <span>• {Math.ceil(selectedTreeGrowth.remainingMs / 1000)}s left</span>
                )}
              </div>

              <div className="ecorise-context-actions">
                {selectedTree.rescuePending ? (
                  <button
                    type="button"
                    className="btn btn-warning btn-sm"
                    onClick={() => openModal('missions')}
                  >
                    Open Recovery Mission
                  </button>
                ) : selectedTreeGrowth.isMature ? (
                  <span className="ecorise-status-tag is-mature">
                    ★ Thriving Mature Tree
                  </span>
                ) : selectedTreeGrowth.isWaterReady ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => waterSpace(selectedSpace.id)}
                    data-testid="context-water-btn"
                  >
                    💧 Water Now (Speed Boost)
                  </button>
                ) : (
                  <span
                    className="ecorise-status-tag tabular-nums"
                    data-testid="context-water-cooldown"
                  >
                    ⏳ Next water boost in{' '}
                    {Math.max(
                      1,
                      Math.ceil(selectedTreeGrowth.waterCooldownRemainingMs / 1000),
                    )}
                    s (growing automatically)
                  </span>
                )}
              </div>
            </div>
          ) : !isSelectedSpaceCleared ? (
            <div className="ecorise-context-body">
              <p className="ecorise-context-text">
                Natural obstacle ({selectedSpace.obstacle.replace('_', ' ')}). Use your
                permanently free Shovel to prepare this clearing.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => clearSpace(selectedSpace.id)}
                data-testid="context-shovel-btn"
              >
                ⛏ Clear with Free Shovel
              </button>
            </div>
          ) : (
            <div className="ecorise-context-body">
              <p className="ecorise-context-text">
                Cleared soil ready for planting! Choose an owned seed below.
              </p>
              <div className="ecorise-context-actions">
                {selectedTool.kind === 'plant' &&
                (seedInventory[selectedTool.speciesId] ?? 0) > 0 ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => plantInSpace(selectedSpace.id, selectedTool.speciesId)}
                    data-testid="context-plant-btn"
                  >
                    🌱 Plant {catalog.treesById[selectedTool.speciesId]?.name} (
                    {seedInventory[selectedTool.speciesId]} owned)
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openModal('marketplace')}
                  >
                    Buy Seeds in Marketplace
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Expandable Tools Tray */}
      {openTray === 'tools' && (
        <div
          className="ecorise-tray"
          role="region"
          aria-label="Forest care tools"
          data-testid="tools-tray"
        >
          <button
            type="button"
            className={`ecorise-tray-btn ${selectedTool.kind === 'water' ? 'is-selected' : ''}`}
            onClick={() => {
              selectTool({ kind: 'water' });
              setOpenTray('none');
            }}
            data-testid="tool-water-btn"
          >
            💧 Water Can ({metrics.waterReadySummary.waterReadyCount} Ready)
          </button>
          <button
            type="button"
            className={`ecorise-tray-btn ${selectedTool.kind === 'shovel' ? 'is-selected' : ''}`}
            onClick={() => {
              selectTool({ kind: 'shovel' });
              setOpenTray('none');
            }}
            data-testid="tool-shovel-btn"
          >
            ⛏ Free Shovel
          </button>
          <button
            type="button"
            className="ecorise-tray-btn"
            onClick={() => {
              returnToGuardian();
              setOpenTray('none');
            }}
            data-testid="tool-return-guardian-btn"
          >
            🧭 Return to Guardian
          </button>
          <button
            type="button"
            className={`ecorise-tray-btn ${isAccessibleDrawerOpen ? 'is-selected' : ''}`}
            onClick={() => {
              toggleAccessibleDrawer();
              setOpenTray('none');
            }}
            data-testid="tool-accessible-drawer-btn"
          >
            ⌨ 60-Space List
          </button>
        </div>
      )}

      {/* Expandable Seed Plant Tray */}
      {openTray === 'plant' && (
        <div
          className="ecorise-tray ecorise-seed-tray"
          role="region"
          aria-label="Owned seeds to plant"
          data-testid="plant-tray"
        >
          {catalog.trees.map((spec) => {
            const count = seedInventory[spec.id] ?? 0;
            const isActive =
              selectedTool.kind === 'plant' && selectedTool.speciesId === spec.id;
            return (
              <button
                key={spec.id}
                type="button"
                className={`ecorise-seed-chip ${isActive ? 'is-selected' : ''} ${count === 0 ? 'is-empty' : ''}`}
                onClick={() => {
                  selectTool({ kind: 'plant', speciesId: spec.id });
                  setOpenTray('none');
                }}
                data-testid={`seed-chip-${spec.id}`}
              >
                <span
                  className="ecorise-seed-dot"
                  style={{ backgroundColor: spec.cssSwatch }}
                  aria-hidden="true"
                />
                <span className="ecorise-seed-name">{spec.name}</span>
                <strong className="tabular-nums">×{count}</strong>
              </button>
            );
          })}
          {totalOwnedSeeds === 0 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setOpenTray('none');
                openModal('marketplace');
              }}
            >
              No seeds — Visit Marketplace
            </button>
          )}
        </div>
      )}

      {/* Compact Camera Controls (Bottom-Right) */}
      <div className="ecorise-camera-controls" aria-label="Map camera controls">
        <button
          type="button"
          className="ecorise-cam-btn"
          onClick={() => requestZoomIn()}
          aria-label="Zoom in"
          title="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className="ecorise-cam-btn"
          onClick={() => requestZoomOut()}
          aria-label="Zoom out"
          title="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className="ecorise-cam-btn"
          onClick={() => returnToGuardian()}
          aria-label="Return to Guardian"
          title="Return to Guardian"
          data-testid="cam-return-guardian-btn"
        >
          🧭
        </button>
      </div>

      {/* Primary 5-Button Bottom Action Bar */}
      <nav className="ecorise-bottom-nav" aria-label="Primary EcoRise actions">
        <button
          type="button"
          className={`ecorise-nav-btn ${openTray === 'tools' || selectedTool.kind !== 'plant' ? 'is-active' : ''}`}
          onClick={() => setOpenTray((prev) => (prev === 'tools' ? 'none' : 'tools'))}
          aria-expanded={openTray === 'tools'}
          data-testid="nav-tools-btn"
        >
          <span className="ecorise-nav-icon" aria-hidden="true">
            {selectedTool.kind === 'shovel' ? '⛏' : '💧'}
          </span>
          <span>Tools</span>
        </button>

        <button
          type="button"
          className={`ecorise-nav-btn ${openTray === 'plant' || selectedTool.kind === 'plant' ? 'is-active' : ''}`}
          onClick={() => setOpenTray((prev) => (prev === 'plant' ? 'none' : 'plant'))}
          aria-expanded={openTray === 'plant'}
          data-testid="nav-plant-btn"
        >
          <span className="ecorise-nav-icon" aria-hidden="true">
            🌱
          </span>
          <span>Plant ({totalOwnedSeeds})</span>
        </button>

        <button
          type="button"
          className="ecorise-nav-btn"
          onClick={() => {
            setOpenTray('none');
            openModal('marketplace');
          }}
          data-testid="nav-marketplace-btn"
        >
          <span className="ecorise-nav-icon" aria-hidden="true">
            🏪
          </span>
          <span>Marketplace</span>
        </button>

        <button
          type="button"
          className="ecorise-nav-btn"
          onClick={() => {
            setOpenTray('none');
            openModal('field_guide');
          }}
          data-testid="nav-field-guide-btn"
        >
          <span className="ecorise-nav-icon" aria-hidden="true">
            📖
          </span>
          <span>Field Guide</span>
        </button>

        <button
          type="button"
          className="ecorise-nav-btn"
          onClick={() => {
            setOpenTray('none');
            openModal('missions');
          }}
          data-testid="nav-missions-btn"
        >
          <span className="ecorise-nav-icon" aria-hidden="true">
            🎯
          </span>
          <span>Missions</span>
          {missionsBadgeCount > 0 && (
            <span className="ecorise-nav-badge tabular-nums">{missionsBadgeCount}</span>
          )}
        </button>
      </nav>
    </div>
  );
}
