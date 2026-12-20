import { useEffect, useRef, useState } from 'react';
import type { GuardianAvatarConfig } from '../../../content/schemas/ecoRiseContentSchema';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { Guardian3DPreview } from '../Guardian3DPreview';
import { GuardianCustomizerControls } from '../GuardianCustomizerControls';
import { ScrollAssistBar } from '../ScrollAssistBar';

function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface GuardianAvatarModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/**
 * In-World 3D Forest Guardian Customizer Modal.
 * Allows existing & returning players to switch Boy/Girl 3D Guardian models and
 * customize hair, cloak, outfit, gear, hat, and field pack live without resetting progress.
 */
export function GuardianAvatarModal({ isOpen, onClose }: GuardianAvatarModalProps) {
  const savedAvatar = useEcoRiseStore((s) => s.gameState.avatar);
  const reducedMotionOverride = useEcoRiseStore((s) => s.reducedMotionOverride);
  const saveAvatar = useEcoRiseStore((s) => s.saveAvatar);

  const [draft, setDraft] = useState<GuardianAvatarConfig>(savedAvatar);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const controlsScrollRef = useRef<HTMLDivElement | null>(null);

  const reducedMotion =
    reducedMotionOverride !== null ? reducedMotionOverride : systemPrefersReducedMotion();

  useEffect(() => {
    if (isOpen) {
      setDraft(savedAvatar);
      if (controlsScrollRef.current) {
        controlsScrollRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, savedAvatar]);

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
        className="ecorise-modal-card ecorise-modal-wide ecorise-modal-avatar-3d"
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-modal-title"
        data-testid="avatar-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">EcoRise 3D Ranger Profile</span>
            <h2 id="avatar-modal-title" className="ecorise-modal-title">
              Customize Forest Guardian
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            data-testid="close-avatar-modal-btn"
          >
            Close (Esc)
          </button>
        </div>

        <div className="ecorise-modal-body ecorise-modal-body-split ecorise-scrollable">
          <div className="ecorise-customize-split">
            <div className="ecorise-customize-stage-col">
              <Guardian3DPreview
                avatar={draft}
                width={230}
                height={260}
                interactiveRotate
                reducedMotion={reducedMotion}
                showClipControls
                testId="modal-3d-preview"
              />
            </div>
            <div className="ecorise-customize-controls-wrap">
              <div
                ref={controlsScrollRef}
                className="ecorise-customize-controls-col ecorise-scrollable"
                role="region"
                aria-label="Guardian customization options"
                tabIndex={0}
              >
                <GuardianCustomizerControls draft={draft} onChange={setDraft} />
              </div>
              <ScrollAssistBar
                scrollRef={controlsScrollRef}
                label="Scroll customization options"
                upLabel="Previous Options"
                downLabel="More Options"
                reducedMotion={reducedMotion}
              />
            </div>
          </div>
        </div>

        <div className="ecorise-modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => saveAvatar(draft)}
            data-testid="save-avatar-btn"
          >
            Save Guardian
          </button>
        </div>
      </div>
    </div>
  );
}
