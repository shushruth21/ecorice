import { useRef, useState } from 'react';
import {
  loadEcoRiseWorldCatalog,
  TREE_GROUP_LABELS,
  WILDLIFE_CATEGORY_LABELS,
} from '../../../content/data/ecoRiseWorld';
import type {
  FieldGuideTreeGroup,
  WildlifeGuideCategory,
} from '../../../content/schemas/ecoRiseContentSchema';
import type { EcoRiseDerivedMetrics } from '../../../simulation/ecorise';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface EcoRiseFieldGuideModalProps {
  readonly isOpen: boolean;
  readonly metrics: EcoRiseDerivedMetrics;
  readonly onClose: () => void;
}

const TREE_GROUPS: readonly FieldGuideTreeGroup[] = [
  'pioneer',
  'canopy',
  'wildlife_shelter',
  'conservation_special',
];

const WILDLIFE_GROUPS: readonly WildlifeGuideCategory[] = [
  'visitors',
  'residents',
  'protected',
];

/**
 * Kid-friendly EcoRise Field Guide (Trees, Wildlife, Discoveries & Rescued Log).
 */
export function EcoRiseFieldGuideModal({
  isOpen,
  metrics,
  onClose,
}: EcoRiseFieldGuideModalProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const rescuedLog = useEcoRiseStore((s) => s.gameState.rescuedLog);
  const [tab, setTab] = useState<'trees' | 'wildlife' | 'discoveries'>('trees');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogAccessibility(isOpen, dialogRef, closeBtnRef, onClose);

  if (!isOpen) return null;

  const activeWildlifeSet = new Set(metrics.activeWildlifeIds);
  const unlockedCollectibles = new Set(metrics.unlockedCollectibleIds);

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
        aria-labelledby="field-guide-title"
        data-testid="field-guide-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">
              EcoRise Conservation Encyclopedia
            </span>
            <h2 id="field-guide-title" className="ecorise-modal-title">
              Forest Field Guide
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            data-testid="close-field-guide-btn"
          >
            Close (Esc)
          </button>
        </div>

        <div className="ecorise-tab-bar" role="tablist" aria-label="Field guide sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'trees'}
            className={`ecorise-tab-btn ${tab === 'trees' ? 'is-active' : ''}`}
            onClick={() => setTab('trees')}
          >
            🌳 Trees ({catalog.trees.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'wildlife'}
            className={`ecorise-tab-btn ${tab === 'wildlife' ? 'is-active' : ''}`}
            onClick={() => setTab('wildlife')}
          >
            🐢 Wildlife ({metrics.activeWildlifeIds.length}/{catalog.animals.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'discoveries'}
            className={`ecorise-tab-btn ${tab === 'discoveries' ? 'is-active' : ''}`}
            onClick={() => setTab('discoveries')}
          >
            🧭 Discoveries ({metrics.unlockedCollectibleIds.length}/
            {catalog.collectibles.length})
          </button>
        </div>

        <div className="ecorise-modal-body">
          {tab === 'trees' &&
            TREE_GROUPS.map((group) => {
              const info = TREE_GROUP_LABELS[group];
              const trees = catalog.trees.filter((t) => t.guideGroup === group);
              return (
                <section key={group} className="ecorise-section-block">
                  <h3 className="ecorise-section-heading">{info.title}</h3>
                  <p className="ecorise-section-sub">{info.subtitle}</p>
                  <div className="ecorise-card-grid">
                    {trees.map((spec) => (
                      <article key={spec.id} className="ecorise-info-card">
                        <div className="ecorise-shop-card-top">
                          <span className="ecorise-species-heading">
                            <span
                              className="ecorise-swatch-dot"
                              style={{ backgroundColor: spec.cssSwatch }}
                              aria-hidden="true"
                            />
                            <strong>{spec.name}</strong>
                          </span>
                          <span className="ecorise-mini-badge">
                            {spec.costTreelings}T
                          </span>
                        </div>
                        <p className="ecorise-sci-line">
                          <em>{spec.scientificName}</em> • {spec.role}
                        </p>
                        <p className="ecorise-card-desc">{spec.description}</p>
                        <p className="ecorise-citation">
                          Source: {spec.sourceCitation} (Reviewed {spec.reviewedDate})
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}

          {tab === 'wildlife' &&
            WILDLIFE_GROUPS.map((group) => {
              const info = WILDLIFE_CATEGORY_LABELS[group];
              const animals = catalog.animals.filter((a) => a.guideCategory === group);
              return (
                <section key={group} className="ecorise-section-block">
                  <h3 className="ecorise-section-heading">{info.title}</h3>
                  <p className="ecorise-section-sub">{info.unlockNote}</p>
                  <div className="ecorise-card-grid">
                    {animals.map((animal) => {
                      const active = activeWildlifeSet.has(animal.id);
                      return (
                        <article
                          key={animal.id}
                          className={`ecorise-info-card ${active ? 'is-unlocked' : 'is-locked'}`}
                        >
                          <div className="ecorise-shop-card-top">
                            <strong>{animal.name}</strong>
                            <span className="ecorise-mini-badge">
                              {active ? '✓ Living Here' : animal.conservationBadge}
                            </span>
                          </div>
                          <p className="ecorise-sci-line">
                            <em>{animal.scientificName}</em> • {animal.conservationBadge}
                          </p>
                          <p className="ecorise-card-desc">{animal.habitatFact}</p>
                          <p className="ecorise-citation">
                            Habitat Goal: {animal.trustReason} • Source:{' '}
                            {animal.sourceCitation}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}

          {tab === 'discoveries' && (
            <>
              <section className="ecorise-section-block">
                <h3 className="ecorise-section-heading">Zone Habitat Collectibles</h3>
                <div className="ecorise-card-grid">
                  {catalog.collectibles.map((item) => {
                    const unlocked = unlockedCollectibles.has(item.id);
                    const zone = catalog.zonesById[item.zoneId];
                    return (
                      <article
                        key={item.id}
                        className={`ecorise-info-card ${unlocked ? 'is-unlocked' : 'is-locked'}`}
                      >
                        <div className="ecorise-shop-card-top">
                          <strong>
                            {item.icon} {item.name}
                          </strong>
                          <span className="ecorise-mini-badge">
                            {unlocked
                              ? 'Discovered'
                              : `Plant ${item.unlockTreesInZone} in ${zone?.name}`}
                          </span>
                        </div>
                        <p className="ecorise-card-desc">{item.fact}</p>
                      </article>
                    );
                  })}
                </div>
              </section>

              <section className="ecorise-section-block">
                <h3 className="ecorise-section-heading">
                  Sanctuary Protection Log ({rescuedLog.length})
                </h3>
                {rescuedLog.length === 0 ? (
                  <p className="ecorise-section-sub">
                    Defend protected wildlife or recover heritage trees during Ranger
                    Alerts to build your Conservation Log.
                  </p>
                ) : (
                  <ul className="ecorise-log-list">
                    {rescuedLog.map((entry) => (
                      <li key={entry.id}>
                        <strong>{entry.assetName}</strong> —{' '}
                        {entry.outcome === 'defended'
                          ? 'Protected from threat'
                          : 'Safely recovered home'}{' '}
                        ({catalog.zonesById[entry.zoneId]?.name})
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
