import { useRef } from 'react';
import { loadEcoRiseWorldCatalog } from '../../../content/data/ecoRiseWorld';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface EcoRiseMarketplaceModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/**
 * Transparent, non-random EcoRise Seed Nursery Marketplace.
 * Preserves the existing 8 native tree species and 3 guaranteed seed bundles.
 */
export function EcoRiseMarketplaceModal({
  isOpen,
  onClose,
}: EcoRiseMarketplaceModalProps) {
  const catalog = loadEcoRiseWorldCatalog();
  const treelings = useEcoRiseStore((s) => s.gameState.treelings);
  const seedInventory = useEcoRiseStore((s) => s.gameState.seedInventory);
  const buySeed = useEcoRiseStore((s) => s.buySeed);
  const buyBundle = useEcoRiseStore((s) => s.buyBundle);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogAccessibility(isOpen, dialogRef, closeBtnRef, onClose);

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
        aria-labelledby="marketplace-modal-title"
        data-testid="marketplace-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">
              EcoRise Seed Nursery • 100% Transparent • No Random Packs
            </span>
            <h2 id="marketplace-modal-title" className="ecorise-modal-title">
              Seed Marketplace
            </h2>
          </div>
          <div className="ecorise-modal-header-right">
            <span
              className="ecorise-balance-badge tabular-nums"
              data-testid="market-treelings"
            >
              🌿 {treelings} Treelings
            </span>
            <button
              ref={closeBtnRef}
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              data-testid="close-marketplace-btn"
            >
              Close (Esc)
            </button>
          </div>
        </div>

        <div className="ecorise-modal-body">
          <section className="ecorise-section-block" aria-label="Guaranteed seed packs">
            <h3 className="ecorise-section-heading">Transparent Seed Bundles</h3>
            <div className="ecorise-card-grid">
              {catalog.bundles.map((bundle) => {
                const canAfford = treelings >= bundle.costTreelings;
                return (
                  <article
                    key={bundle.id}
                    className="ecorise-shop-card ecorise-bundle-card"
                  >
                    <div className="ecorise-shop-card-top">
                      <strong>{bundle.name}</strong>
                      <span className="ecorise-mini-badge">{bundle.savingsText}</span>
                    </div>
                    <p className="ecorise-card-desc">{bundle.description}</p>
                    <ul className="ecorise-bundle-contents">
                      {bundle.contents.map((item) => (
                        <li key={item.speciesId}>
                          {item.quantity}× {catalog.treesById[item.speciesId]?.name}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!canAfford}
                      onClick={() => buyBundle(bundle.id)}
                      data-testid={`buy-bundle-${bundle.id}`}
                    >
                      {canAfford
                        ? `Buy Pack (${bundle.costTreelings}T)`
                        : `Need ${bundle.costTreelings}T`}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="ecorise-section-block" aria-label="Individual native seeds">
            <h3 className="ecorise-section-heading">Native Tree Seeds</h3>
            <div className="ecorise-card-grid">
              {catalog.trees.map((spec) => {
                const owned = seedInventory[spec.id] ?? 0;
                const canAfford = treelings >= spec.costTreelings;
                return (
                  <article key={spec.id} className="ecorise-shop-card">
                    <div className="ecorise-shop-card-top">
                      <span className="ecorise-species-heading">
                        <span
                          className="ecorise-swatch-dot"
                          style={{ backgroundColor: spec.cssSwatch }}
                          aria-hidden="true"
                        />
                        <strong>{spec.name}</strong>
                      </span>
                      <span className="ecorise-mini-badge tabular-nums">
                        Owned: {owned}
                      </span>
                    </div>
                    <p className="ecorise-sci-line">
                      <em>{spec.scientificName}</em> • {spec.role}
                    </p>
                    <p className="ecorise-card-desc">
                      Grows in ~{spec.growthDurationSec}s (faster with watering) • +
                      {spec.maturityRewardTreelings}T maturity reward
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!canAfford}
                      onClick={() => buySeed(spec.id)}
                      data-testid={`buy-seed-${spec.id}`}
                    >
                      {canAfford
                        ? `Buy Seed (${spec.costTreelings}T)`
                        : `Need ${spec.costTreelings}T`}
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
