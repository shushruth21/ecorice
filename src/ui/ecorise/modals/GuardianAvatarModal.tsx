import { useEffect, useRef, useState } from 'react';
import {
  GUARDIAN_BACKPACKS,
  GUARDIAN_HAIR_COLORS,
  GUARDIAN_HAIRSTYLES,
  GUARDIAN_HATS,
  GUARDIAN_OUTFITS,
  GUARDIAN_SKIN_TONES,
} from '../../../content/data/ecoRiseWorld';
import type { GuardianAvatarConfig } from '../../../content/schemas/ecoRiseContentSchema';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface GuardianAvatarModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/**
 * Inclusive Forest Guardian Avatar Customizer.
 * Uses sticky header/footer + internal scroll body so it NEVER clips at 1280×720.
 */
export function GuardianAvatarModal({ isOpen, onClose }: GuardianAvatarModalProps) {
  const savedAvatar = useEcoRiseStore((s) => s.gameState.avatar);
  const saveAvatar = useEcoRiseStore((s) => s.saveAvatar);

  const [draft, setDraft] = useState<GuardianAvatarConfig>(savedAvatar);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(savedAvatar);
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
        className="ecorise-modal-card ecorise-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-modal-title"
        data-testid="avatar-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">EcoRise Ranger Profile</span>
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

        <div className="ecorise-modal-body ecorise-avatar-form">
          <div className="ecorise-field-group">
            <label htmlFor="guardian-name-input" className="ecorise-field-label">
              Guardian Name
            </label>
            <input
              id="guardian-name-input"
              type="text"
              maxLength={24}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="ecorise-text-input"
              data-testid="avatar-name-input"
            />
          </div>

          <div className="ecorise-field-group">
            <span className="ecorise-field-label">Skin Tone</span>
            <div className="ecorise-option-row">
              {GUARDIAN_SKIN_TONES.map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  className={`ecorise-choice-pill ${draft.skinTone === tone.id ? 'is-selected' : ''}`}
                  aria-pressed={draft.skinTone === tone.id}
                  onClick={() => setDraft({ ...draft, skinTone: tone.id })}
                >
                  <span
                    className="ecorise-swatch-dot"
                    style={{ backgroundColor: tone.cssHex }}
                    aria-hidden="true"
                  />
                  {tone.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ecorise-field-group">
            <span className="ecorise-field-label">Hairstyle</span>
            <div className="ecorise-option-row">
              {GUARDIAN_HAIRSTYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  className={`ecorise-choice-pill ${draft.hairstyle === style.id ? 'is-selected' : ''}`}
                  aria-pressed={draft.hairstyle === style.id}
                  onClick={() => setDraft({ ...draft, hairstyle: style.id })}
                >
                  {style.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ecorise-field-group">
            <span className="ecorise-field-label">Hair Color</span>
            <div className="ecorise-option-row">
              {GUARDIAN_HAIR_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ecorise-choice-pill ${draft.hairColor === c.id ? 'is-selected' : ''}`}
                  aria-pressed={draft.hairColor === c.id}
                  onClick={() => setDraft({ ...draft, hairColor: c.id })}
                >
                  <span
                    className="ecorise-swatch-dot"
                    style={{ backgroundColor: c.cssHex }}
                    aria-hidden="true"
                  />
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ecorise-field-group">
            <span className="ecorise-field-label">Field Outfit</span>
            <div className="ecorise-option-row">
              {GUARDIAN_OUTFITS.map((outfit) => (
                <button
                  key={outfit.id}
                  type="button"
                  className={`ecorise-choice-pill ${draft.outfit === outfit.id ? 'is-selected' : ''}`}
                  aria-pressed={draft.outfit === outfit.id}
                  onClick={() => setDraft({ ...draft, outfit: outfit.id })}
                >
                  <span
                    className="ecorise-swatch-dot"
                    style={{ backgroundColor: outfit.cssHex }}
                    aria-hidden="true"
                  />
                  {outfit.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ecorise-field-grid-2">
            <div className="ecorise-field-group">
              <span className="ecorise-field-label">Hat</span>
              <div className="ecorise-option-row">
                {GUARDIAN_HATS.map((hat) => (
                  <button
                    key={hat.id}
                    type="button"
                    className={`ecorise-choice-pill ${draft.hat === hat.id ? 'is-selected' : ''}`}
                    aria-pressed={draft.hat === hat.id}
                    onClick={() => setDraft({ ...draft, hat: hat.id })}
                  >
                    {hat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ecorise-field-group">
              <span className="ecorise-field-label">Field Pack</span>
              <div className="ecorise-option-row">
                {GUARDIAN_BACKPACKS.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    className={`ecorise-choice-pill ${draft.backpack === pack.id ? 'is-selected' : ''}`}
                    aria-pressed={draft.backpack === pack.id}
                    onClick={() => setDraft({ ...draft, backpack: pack.id })}
                  >
                    {pack.label}
                  </button>
                ))}
              </div>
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
