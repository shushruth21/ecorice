import {
  GUARDIAN_BACKPACKS,
  GUARDIAN_CHARACTER_PRESETS,
  GUARDIAN_CLOAK_COLORS,
  GUARDIAN_EQUIPMENT_OPTIONS,
  GUARDIAN_HAIR_COLORS,
  GUARDIAN_HAIRSTYLES,
  GUARDIAN_HATS,
  GUARDIAN_OUTFITS,
  GUARDIAN_SKIN_TONES,
} from '../../content/data/ecoRiseWorld';
import type {
  GuardianAvatarConfig,
  GuardianCharacterModel,
} from '../../content/schemas/ecoRiseContentSchema';

export interface GuardianCustomizerControlsProps {
  readonly draft: GuardianAvatarConfig;
  readonly onChange: (next: GuardianAvatarConfig) => void;
  readonly showModelSwitcher?: boolean;
}

/**
 * Shared functional customization controls for both Step 2 of Guardian Onboarding
 * and the in-world Customize Forest Guardian modal. Every option visibly updates
 * the real-time 3D Guardian model.
 */
export function GuardianCustomizerControls({
  draft,
  onChange,
  showModelSwitcher = true,
}: GuardianCustomizerControlsProps) {
  const handleModelSwitch = (model: GuardianCharacterModel) => {
    if (model === draft.characterModel) return;
    const preset = GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === model);
    if (!preset) return;
    const isDefaultName =
      draft.name === 'Elara' ||
      draft.name === 'Rowan' ||
      draft.name === 'Forest Guardian';
    onChange({
      ...draft,
      characterModel: model,
      name: isDefaultName ? preset.displayName : draft.name,
      hairstyle: preset.defaultAvatar.hairstyle,
      hairColor: preset.defaultAvatar.hairColor,
      skinTone: preset.defaultAvatar.skinTone,
    });
  };

  return (
    <div className="ecorise-avatar-form">
      {showModelSwitcher && (
        <div className="ecorise-field-group">
          <span className="ecorise-field-label">Guardian Character</span>
          <div className="ecorise-option-row">
            {GUARDIAN_CHARACTER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`ecorise-choice-pill ${draft.characterModel === preset.id ? 'is-selected' : ''}`}
                aria-pressed={draft.characterModel === preset.id}
                onClick={() => handleModelSwitch(preset.id)}
                data-testid={`switch-model-${preset.id}-btn`}
              >
                {preset.title} ({preset.displayName})
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="ecorise-field-group">
        <label htmlFor="guardian-name-input" className="ecorise-field-label">
          Guardian Name
        </label>
        <input
          id="guardian-name-input"
          type="text"
          maxLength={24}
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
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
              onClick={() => onChange({ ...draft, skinTone: tone.id })}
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
              onClick={() => onChange({ ...draft, hairstyle: style.id })}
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
              onClick={() => onChange({ ...draft, hairColor: c.id })}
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
        <span className="ecorise-field-label">Forest Cloak</span>
        <div className="ecorise-option-row">
          {GUARDIAN_CLOAK_COLORS.map((cloak) => (
            <button
              key={cloak.id}
              type="button"
              className={`ecorise-choice-pill ${draft.cloakColor === cloak.id ? 'is-selected' : ''}`}
              aria-pressed={draft.cloakColor === cloak.id}
              onClick={() => onChange({ ...draft, cloakColor: cloak.id })}
              data-testid={`cloak-${cloak.id}-btn`}
            >
              <span
                className="ecorise-swatch-dot"
                style={{ backgroundColor: cloak.cssHex }}
                aria-hidden="true"
              />
              {cloak.label}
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
              onClick={() => onChange({ ...draft, outfit: outfit.id })}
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

      <div className="ecorise-field-group">
        <span className="ecorise-field-label">Ranger Equipment</span>
        <div className="ecorise-option-row">
          {GUARDIAN_EQUIPMENT_OPTIONS.map((equip) => (
            <button
              key={equip.id}
              type="button"
              className={`ecorise-choice-pill ${draft.equipment === equip.id ? 'is-selected' : ''}`}
              aria-pressed={draft.equipment === equip.id}
              onClick={() => onChange({ ...draft, equipment: equip.id })}
              title={equip.description}
              data-testid={`equip-${equip.id}-btn`}
            >
              {equip.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ecorise-field-grid-2">
        <div className="ecorise-field-group">
          <span className="ecorise-field-label">Hat / Headgear</span>
          <div className="ecorise-option-row">
            {GUARDIAN_HATS.map((hat) => (
              <button
                key={hat.id}
                type="button"
                className={`ecorise-choice-pill ${draft.hat === hat.id ? 'is-selected' : ''}`}
                aria-pressed={draft.hat === hat.id}
                onClick={() => onChange({ ...draft, hat: hat.id })}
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
                onClick={() => onChange({ ...draft, backpack: pack.id })}
              >
                {pack.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
