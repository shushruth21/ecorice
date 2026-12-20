import { useRef } from 'react';
import { loadEcoRiseWorldCatalog } from '../../content/data/ecoRiseWorld';
import {
  ECORISE_STAGE_NAMES,
  type EcoRiseDerivedMetrics,
} from '../../simulation/ecorise';
import { useEcoRiseStore } from '../../store/ecoRiseStore';
import { ScrollAssistBar } from './ScrollAssistBar';

export interface EcoRiseAccessibleDrawerProps {
  readonly metrics: EcoRiseDerivedMetrics;
}

/**
 * Fixed slide-over keyboard-accessible panel for all 60 restoration spaces.
 * - Positioned fixed so it NEVER pushes the bottom bar offscreen (fixes Audit Bug #7).
 * - Uses the exact same `metrics.treeGrowthBySpaceId` and `metrics.waterReadySummary`
 *   as the Top HUD so Water Ready status ALWAYS matches 100% (fixes Audit Bug #3).
 */
export function EcoRiseAccessibleDrawer({ metrics }: EcoRiseAccessibleDrawerProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const isOpen = useEcoRiseStore((s) => s.isAccessibleDrawerOpen);
  const activeZoneId = useEcoRiseStore((s) => s.activeZoneId);
  const clearedSpaceIds = useEcoRiseStore((s) => s.gameState.clearedSpaceIds);
  const plantedTrees = useEcoRiseStore((s) => s.gameState.plantedTrees);
  const selectedTool = useEcoRiseStore((s) => s.selectedTool);

  const toggleAccessibleDrawer = useEcoRiseStore((s) => s.toggleAccessibleDrawer);
  const focusZone = useEcoRiseStore((s) => s.focusZone);
  const panToSpace = useEcoRiseStore((s) => s.panToSpace);
  const clearSpace = useEcoRiseStore((s) => s.clearSpace);
  const plantInSpace = useEcoRiseStore((s) => s.plantInSpace);
  const waterSpace = useEcoRiseStore((s) => s.waterSpace);
  const openModal = useEcoRiseStore((s) => s.openModal);
  const reducedMotionOverride = useEcoRiseStore((s) => s.reducedMotionOverride);
  const listScrollRef = useRef<HTMLUListElement | null>(null);

  if (!isOpen) return null;

  const clearedSet = new Set(clearedSpaceIds);
  const plantedBySpaceId = new Map(plantedTrees.map((t) => [t.spaceId, t]));
  const zoneSpaces = catalog.spaces.filter((s) => s.zoneId === activeZoneId);

  return (
    <aside
      className="ecorise-accessible-drawer"
      aria-label="Keyboard-accessible 60 forest restoration spaces"
      data-testid="accessible-space-drawer"
    >
      <div className="ecorise-drawer-header">
        <div>
          <h2 className="ecorise-drawer-title">60 Forest Spaces</h2>
          <p className="ecorise-drawer-sub tabular-nums">
            Water Ready: <strong>{metrics.waterReadySummary.waterReadyCount}</strong> •
            Mature: <strong>{metrics.totalMatureCount}</strong>
          </p>
        </div>
        <button
          type="button"
          className="btn-icon-close"
          onClick={() => toggleAccessibleDrawer(false)}
          aria-label="Close 60-space panel"
          data-testid="close-accessible-drawer-btn"
        >
          ✕
        </button>
      </div>

      <div
        className="ecorise-drawer-zones"
        role="tablist"
        aria-label="Select woodland zone"
      >
        {catalog.zones.map((z) => (
          <button
            key={z.id}
            type="button"
            role="tab"
            aria-selected={z.id === activeZoneId}
            className={`ecorise-drawer-zone-tab ${z.id === activeZoneId ? 'is-active' : ''}`}
            onClick={() => focusZone(z.id)}
          >
            {z.name}
          </button>
        ))}
      </div>

      <ul
        ref={listScrollRef}
        className="ecorise-drawer-list ecorise-scrollable"
        tabIndex={0}
        aria-label="Forest spaces in active zone"
      >
        {zoneSpaces.map((space) => {
          const tree = plantedBySpaceId.get(space.id);
          const isCleared = clearedSet.has(space.id);
          const growth = metrics.treeGrowthBySpaceId[space.id];
          const spec = tree ? catalog.treesById[tree.speciesId] : null;

          let statusLabel = `Obstacle (${space.obstacle.replace('_', ' ')})`;
          if (tree && spec && growth) {
            if (tree.rescuePending) {
              statusLabel = `${spec.name} • Recovery Needed`;
            } else if (growth.isMature) {
              statusLabel = `${spec.name} • Mature ★`;
            } else if (growth.isWaterReady) {
              statusLabel = `${spec.name} • ${growth.percent}% (${ECORISE_STAGE_NAMES[growth.stage]}) • Water Ready`;
            } else {
              const sec = Math.max(1, Math.ceil(growth.waterCooldownRemainingMs / 1000));
              statusLabel = `${spec.name} • ${growth.percent}% • Cooldown ${sec}s`;
            }
          } else if (isCleared) {
            statusLabel = 'Cleared — Ready to Plant';
          }

          return (
            <li key={space.id} className="ecorise-drawer-item">
              <div className="ecorise-drawer-item-info">
                <strong>{space.label}</strong>
                <span>{statusLabel}</span>
              </div>
              <div className="ecorise-drawer-item-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => panToSpace(space.id)}
                >
                  Focus
                </button>
                {!isCleared && !tree && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => clearSpace(space.id)}
                    data-testid={`drawer-clear-${space.id}`}
                  >
                    Shovel
                  </button>
                )}
                {isCleared && !tree && (
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={() =>
                      plantInSpace(
                        space.id,
                        selectedTool.kind === 'plant'
                          ? selectedTool.speciesId
                          : 'serviceberry',
                      )
                    }
                    data-testid={`drawer-plant-${space.id}`}
                  >
                    Plant
                  </button>
                )}
                {tree && tree.rescuePending && (
                  <button
                    type="button"
                    className="btn btn-warning btn-xs"
                    onClick={() => openModal('missions')}
                  >
                    Recover
                  </button>
                )}
                {tree && !tree.rescuePending && growth && !growth.isMature && (
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    disabled={!growth.isWaterReady}
                    onClick={() => waterSpace(space.id)}
                    data-testid={`drawer-water-${space.id}`}
                  >
                    {growth.isWaterReady ? 'Water' : 'Wait'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ScrollAssistBar
        scrollRef={listScrollRef}
        label="Scroll forest spaces"
        upLabel="Up"
        downLabel="More Spaces"
        reducedMotion={reducedMotionOverride === true}
      />
    </aside>
  );
}
