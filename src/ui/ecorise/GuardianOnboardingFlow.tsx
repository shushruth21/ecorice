import { useEffect, useRef, useState } from 'react';
import {
  GUARDIAN_CHARACTER_PRESETS,
  GUARDIAN_CLOAK_COLORS,
  GUARDIAN_EQUIPMENT_OPTIONS,
  GUARDIAN_OUTFITS,
} from '../../content/data/ecoRiseWorld';
import type {
  GuardianAvatarConfig,
  GuardianCharacterModel,
} from '../../content/schemas/ecoRiseContentSchema';
import { useEcoRiseStore } from '../../store/ecoRiseStore';
import { EcoRiseLogo } from './EcoRiseLogo';
import { Guardian3DPreview } from './Guardian3DPreview';
import { GuardianCustomizerControls } from './GuardianCustomizerControls';
import { ScrollAssistBar } from './ScrollAssistBar';

function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type OnboardingStep = 1 | 2 | 3;

/**
 * Dedicated 3-Step First-Time Guardian Onboarding Flow for EcoRise:
 *  - Step 1: Choose Your Guardian (Boy vs Girl full-body 3D character cards)
 *  - Step 2: Customize Your Guardian (live rotatable 3D preview + all functional controls)
 *  - Step 3: Enter Your Forest (final ranger card confirmation -> persists & enters Whispering Woods)
 *
 * Returning players with an existing EcoRise save bypass this flow automatically
 * and can customize anytime from the HUD without losing progress.
 */
export function GuardianOnboardingFlow() {
  const initialAvatar = useEcoRiseStore((s) => s.gameState.avatar);
  const reducedMotionOverride = useEcoRiseStore((s) => s.reducedMotionOverride);
  const completeGuardianOnboarding = useEcoRiseStore((s) => s.completeGuardianOnboarding);
  const returnToEntry = useEcoRiseStore((s) => s.returnToEntry);

  const [step, setStep] = useState<OnboardingStep>(1);
  const bodyScrollRef = useRef<HTMLElement | null>(null);
  const customizeControlsScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
    if (customizeControlsScrollRef.current) {
      customizeControlsScrollRef.current.scrollTop = 0;
    }
  }, [step]);
  const [selectedModel, setSelectedModel] = useState<GuardianCharacterModel>(
    initialAvatar.characterModel,
  );
  const [draft, setDraft] = useState<GuardianAvatarConfig>(() => {
    const preset =
      GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === initialAvatar.characterModel) ??
      GUARDIAN_CHARACTER_PRESETS[0];
    return preset ? { ...preset.defaultAvatar } : { ...initialAvatar };
  });

  const reducedMotion =
    reducedMotionOverride !== null ? reducedMotionOverride : systemPrefersReducedMotion();

  const handleChooseCharacter = (model: GuardianCharacterModel) => {
    if (model === selectedModel) return;
    setSelectedModel(model);
    const preset = GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === model);
    if (preset) {
      setDraft({ ...preset.defaultAvatar });
    }
  };

  const activePreset =
    GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === draft.characterModel) ??
    GUARDIAN_CHARACTER_PRESETS[0];
  const cloakLabel =
    GUARDIAN_CLOAK_COLORS.find((c) => c.id === draft.cloakColor)?.label ?? 'Forest Moss';
  const outfitLabel =
    GUARDIAN_OUTFITS.find((o) => o.id === draft.outfit)?.label ?? 'EcoRise Ranger Vest';
  const equipLabel =
    GUARDIAN_EQUIPMENT_OPTIONS.find((e) => e.id === draft.equipment)?.label ??
    'Signature Ranger Gear';

  return (
    <div
      className="ecorise-onboarding-page"
      data-testid="guardian-onboarding-flow"
      data-onboarding-step={step}
    >
      <div className="ecorise-onboarding-shell">
        <header className="ecorise-onboarding-header">
          <EcoRiseLogo size="sm" showWordmark showTagline={false} />

          <ol className="ecorise-step-indicator" aria-label="Onboarding steps">
            <li className={step === 1 ? 'is-current' : step > 1 ? 'is-done' : ''}>
              <span className="ecorise-step-num">1</span>
              <span>Choose Guardian</span>
            </li>
            <li className={step === 2 ? 'is-current' : step > 2 ? 'is-done' : ''}>
              <span className="ecorise-step-num">2</span>
              <span>Customize</span>
            </li>
            <li className={step === 3 ? 'is-current' : ''}>
              <span className="ecorise-step-num">3</span>
              <span>Enter Forest</span>
            </li>
          </ol>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={returnToEntry}
            data-testid="onboarding-back-home-btn"
          >
            Home
          </button>
        </header>

        {step === 1 && (
          <section
            ref={bodyScrollRef}
            className="ecorise-onboarding-body ecorise-scrollable"
            aria-labelledby="onboarding-choose-title"
            data-testid="onboarding-step-choose"
            tabIndex={0}
          >
            <div className="ecorise-onboarding-intro">
              <span className="ecorise-modal-eyebrow">Step 1 of 3</span>
              <h1 id="onboarding-choose-title" className="ecorise-onboarding-title">
                Choose Your Forest Guardian
              </h1>
              <p className="ecorise-onboarding-subtitle">
                Pick the 3D ranger who will explore Whispering Woods, plant native trees,
                and protect returning wildlife. You can customize or switch anytime!
              </p>
            </div>

            <div className="ecorise-character-grid">
              {GUARDIAN_CHARACTER_PRESETS.map((preset) => {
                const isSelected = selectedModel === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`ecorise-character-card ${isSelected ? 'is-selected' : ''}`}
                    data-testid={`character-card-${preset.id}`}
                    data-selected={isSelected}
                  >
                    <div className="ecorise-character-card-stage">
                      <Guardian3DPreview
                        avatar={preset.defaultAvatar}
                        width={220}
                        height={255}
                        clip={isSelected ? 'interact' : 'idle'}
                        interactiveRotate
                        reducedMotion={reducedMotion}
                        testId={`choose-3d-preview-${preset.id}`}
                      />
                    </div>
                    <div className="ecorise-character-card-info">
                      <div className="ecorise-character-card-head">
                        <div>
                          <h2 className="ecorise-character-name">{preset.displayName}</h2>
                          <span className="ecorise-character-role">{preset.title}</span>
                        </div>
                        {isSelected && (
                          <span className="ecorise-selected-badge">✓ Selected</span>
                        )}
                      </div>
                      <p className="ecorise-character-desc">{preset.description}</p>
                      <span className="ecorise-gear-pill">
                        Signature Gear: {preset.signatureGearLabel}
                      </span>
                      <button
                        type="button"
                        className={`btn ${isSelected ? 'btn-primary' : 'btn-secondary'} ecorise-character-select-btn`}
                        aria-pressed={isSelected}
                        onClick={() => handleChooseCharacter(preset.id)}
                        data-testid={`select-guardian-${preset.id}-btn`}
                      >
                        {isSelected
                          ? `Selected: ${preset.displayName}`
                          : `Choose ${preset.displayName}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {step === 2 && (
          <section
            ref={bodyScrollRef}
            className="ecorise-onboarding-body ecorise-onboarding-body-split ecorise-scrollable"
            aria-labelledby="onboarding-customize-title"
            data-testid="onboarding-step-customize"
          >
            <div className="ecorise-onboarding-intro">
              <span className="ecorise-modal-eyebrow">Step 2 of 3</span>
              <h1 id="onboarding-customize-title" className="ecorise-onboarding-title">
                Customize Your Guardian
              </h1>
              <p className="ecorise-onboarding-subtitle">
                Spin your 3D Guardian, scroll or tap below to browse hair, cloak, outfit
                &amp; gear, and tap Review &amp; Enter Forest anytime.
              </p>
            </div>

            <div className="ecorise-customize-split">
              <div className="ecorise-customize-stage-col">
                <Guardian3DPreview
                  avatar={draft}
                  width={245}
                  height={275}
                  interactiveRotate
                  reducedMotion={reducedMotion}
                  showClipControls
                  testId="customize-3d-preview"
                />
                <div className="ecorise-customize-stage-caption">
                  <strong>{draft.name.trim() || 'Forest Guardian'}</strong>
                  <span>{activePreset?.title ?? 'Forest Guardian'}</span>
                </div>
              </div>

              <div className="ecorise-customize-controls-wrap">
                <div
                  ref={customizeControlsScrollRef}
                  className="ecorise-customize-controls-col ecorise-scrollable"
                  role="region"
                  aria-label="Guardian customization options"
                  tabIndex={0}
                  data-testid="customize-options-scroll"
                >
                  <GuardianCustomizerControls
                    draft={draft}
                    onChange={(next) => {
                      setDraft(next);
                      setSelectedModel(next.characterModel);
                    }}
                  />
                </div>
                <ScrollAssistBar
                  scrollRef={customizeControlsScrollRef}
                  label="Scroll customization options"
                  upLabel="Previous Options"
                  downLabel="More Options"
                  reducedMotion={reducedMotion}
                />
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section
            ref={bodyScrollRef}
            className="ecorise-onboarding-body ecorise-scrollable"
            aria-labelledby="onboarding-enter-title"
            data-testid="onboarding-step-enter"
            tabIndex={0}
          >
            <div className="ecorise-onboarding-intro">
              <span className="ecorise-modal-eyebrow">
                Step 3 of 3 • Ready to Explore
              </span>
              <h1 id="onboarding-enter-title" className="ecorise-onboarding-title">
                Ready for Whispering Woods, {draft.name.trim() || 'Guardian'}!
              </h1>
              <p className="ecorise-onboarding-subtitle">
                Your 3D Forest Guardian is geared up with 150 Treelings, starter native
                seeds, and a free restoration shovel.
              </p>
            </div>

            <div className="ecorise-enter-summary-card">
              <Guardian3DPreview
                avatar={draft}
                width={235}
                height={270}
                clip="interact"
                interactiveRotate
                reducedMotion={reducedMotion}
                testId="enter-3d-preview"
              />
              <div className="ecorise-enter-summary-details">
                <h2>{draft.name.trim() || 'Forest Guardian'}</h2>
                <p className="ecorise-character-role">
                  {activePreset?.title ?? 'Forest Guardian'}
                </p>
                <dl className="ecorise-summary-specs">
                  <div>
                    <dt>Forest Cloak</dt>
                    <dd>{cloakLabel}</dd>
                  </div>
                  <div>
                    <dt>Field Outfit</dt>
                    <dd>{outfitLabel}</dd>
                  </div>
                  <div>
                    <dt>Ranger Gear</dt>
                    <dd>{equipLabel}</dd>
                  </div>
                  <div>
                    <dt>Starting Sanctuary</dt>
                    <dd>Whispering Woods (6 Zones • 60 Spaces)</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        )}

        <footer className="ecorise-onboarding-footer" data-testid="onboarding-footer">
          {step === 1 && (
            <>
              <button type="button" className="btn btn-ghost" onClick={returnToEntry}>
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary ecorise-onboarding-next-btn"
                onClick={() => setStep(2)}
                data-testid="onboarding-continue-to-customize-btn"
              >
                Continue to Customize →
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep(1)}
                data-testid="onboarding-back-to-choose-btn"
              >
                ← Back to Choose
              </button>
              <button
                type="button"
                className="btn btn-primary ecorise-onboarding-next-btn"
                onClick={() => setStep(3)}
                data-testid="onboarding-continue-to-enter-btn"
              >
                Review &amp; Enter Forest →
              </button>
            </>
          )}

          {step === 3 && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep(2)}
                data-testid="onboarding-back-to-customize-btn"
              >
                ← Back to Customize
              </button>
              <button
                type="button"
                className="btn btn-primary ecorise-entry-cta"
                onClick={() => completeGuardianOnboarding(draft)}
                data-testid="onboarding-enter-forest-btn"
              >
                Enter Whispering Woods
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
