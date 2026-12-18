import { useRef, useState } from 'react';
import { useEcoRiseStore } from '../../../store/ecoRiseStore';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

export interface EcoRiseSettingsModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

/**
 * EcoRise Settings & Save Management Modal:
 * - Sound & Reduced Motion accessibility controls
 * - Strictly Zod-validated Save Export & Import (normal mode)
 * - Isolated Judge Demo Mode entry / Reset / Exit
 * - Safe Reset Forest with explicit confirmation
 */
export function EcoRiseSettingsModal({ isOpen, onClose }: EcoRiseSettingsModalProps) {
  const mode = useEcoRiseStore((s) => s.mode);
  const soundEnabled = useEcoRiseStore((s) => s.soundEnabled);
  const reducedMotionOverride = useEcoRiseStore((s) => s.reducedMotionOverride);
  const toggleSound = useEcoRiseStore((s) => s.toggleSound);
  const toggleReducedMotion = useEcoRiseStore((s) => s.toggleReducedMotion);
  const exportSave = useEcoRiseStore((s) => s.exportSave);
  const importSave = useEcoRiseStore((s) => s.importSave);
  const openModal = useEcoRiseStore((s) => s.openModal);
  const resetDemoMode = useEcoRiseStore((s) => s.resetDemoMode);
  const exitDemoMode = useEcoRiseStore((s) => s.exitDemoMode);
  const resetNormalSave = useEcoRiseStore((s) => s.resetNormalSave);
  const returnToEntry = useEcoRiseStore((s) => s.returnToEntry);

  const [exportText, setExportText] = useState<string>('');
  const [importText, setImportText] = useState<string>('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogAccessibility(isOpen, dialogRef, closeBtnRef, onClose);

  if (!isOpen) return null;

  const handleExport = () => {
    const res = exportSave();
    if (res.ok && res.json) {
      setExportText(res.json);
      setFeedback({ ok: true, text: res.message });
    } else {
      setFeedback({ ok: false, text: res.message });
    }
  };

  const handleDownloadBackup = () => {
    const res = exportSave();
    if (!res.ok || !res.json) {
      setFeedback({ ok: false, text: res.message });
      return;
    }
    setExportText(res.json);
    try {
      const blob = new Blob([res.json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ecorise-save-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({ ok: true, text: 'Downloaded ecorise-save-backup.json.' });
    } catch {
      setFeedback({ ok: true, text: 'Backup JSON ready to copy below.' });
    }
  };

  const handleImport = () => {
    if (!importText.trim()) {
      setFeedback({ ok: false, text: 'Paste an EcoRise JSON backup first.' });
      return;
    }
    const res = importSave(importText);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setImportText('');
    }
  };

  return (
    <div
      className="ecorise-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ecorise-modal-card ecorise-modal-medium"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        data-testid="settings-modal"
      >
        <div className="ecorise-modal-header">
          <div>
            <span className="ecorise-modal-eyebrow">EcoRise Preferences &amp; Data</span>
            <h2 id="settings-modal-title" className="ecorise-modal-title">
              Settings
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            data-testid="close-settings-btn"
          >
            Close (Esc)
          </button>
        </div>

        <div className="ecorise-modal-body">
          <section className="ecorise-section-block">
            <h3 className="ecorise-section-heading">Accessibility &amp; Audio</h3>
            <div className="ecorise-settings-row">
              <div>
                <strong>Sound Effects</strong>
                <p className="ecorise-card-desc">
                  Gentle water, planting, and celebration chimes.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-pressed={soundEnabled}
                onClick={toggleSound}
              >
                {soundEnabled ? 'Sound: On' : 'Sound: Off'}
              </button>
            </div>

            <div className="ecorise-settings-row">
              <div>
                <strong>Reduced Motion</strong>
                <p className="ecorise-card-desc">
                  Calms camera pans, leaf particles, and animal motion.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-pressed={reducedMotionOverride === true}
                onClick={toggleReducedMotion}
                data-testid="toggle-reduced-motion-btn"
              >
                {reducedMotionOverride === true
                  ? 'Reduced Motion: On'
                  : 'Reduced Motion: Auto/Off'}
              </button>
            </div>
          </section>

          <section className="ecorise-section-block">
            <h3 className="ecorise-section-heading">
              Judge Demo Mode (FLL Presentation)
            </h3>
            {mode === 'demo' ? (
              <div className="ecorise-inline-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openModal('demo_tools')}
                >
                  Open Demo Shortcuts
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => resetDemoMode()}
                  data-testid="settings-reset-demo-btn"
                >
                  Reset Demo State
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => exitDemoMode()}
                  data-testid="settings-exit-demo-btn"
                >
                  Exit Demo Mode
                </button>
              </div>
            ) : (
              <div className="ecorise-settings-row">
                <div>
                  <strong>Isolated 2× Growth Showcase</strong>
                  <p className="ecorise-card-desc">
                    Runs in memory only—never alters your normal saved forest.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openModal('demo_confirm')}
                  data-testid="settings-enter-demo-btn"
                >
                  Enter Demo Mode
                </button>
              </div>
            )}
          </section>

          <section className="ecorise-section-block">
            <h3 className="ecorise-section-heading">Save Backup (Export / Import)</h3>
            {mode === 'demo' ? (
              <p className="ecorise-card-desc">
                Exit Judge Demo Mode to export or import your normal EcoRise save.
              </p>
            ) : (
              <>
                <div className="ecorise-inline-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleExport}
                    data-testid="export-save-btn"
                  >
                    Generate Save JSON
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleDownloadBackup}
                  >
                    Download Backup File
                  </button>
                </div>

                {exportText && (
                  <textarea
                    readOnly
                    rows={4}
                    value={exportText}
                    aria-label="Exported EcoRise save JSON"
                    className="ecorise-json-textarea"
                    data-testid="export-save-output"
                  />
                )}

                <label htmlFor="import-save-textarea" className="ecorise-field-label">
                  Import Validated Save JSON
                </label>
                <textarea
                  id="import-save-textarea"
                  rows={3}
                  placeholder="Paste exported EcoRise JSON here..."
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  className="ecorise-json-textarea"
                  data-testid="import-save-input"
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleImport}
                  data-testid="import-save-btn"
                >
                  Validate &amp; Import Save
                </button>
              </>
            )}

            {feedback && (
              <p
                className={`ecorise-settings-feedback ${feedback.ok ? 'is-ok' : 'is-err'}`}
                role="status"
                data-testid="settings-feedback"
              >
                {feedback.text}
              </p>
            )}
          </section>

          <section className="ecorise-section-block">
            <h3 className="ecorise-section-heading">Navigation &amp; Reset</h3>
            <div className="ecorise-inline-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={returnToEntry}
                data-testid="settings-home-btn"
              >
                Return to EcoRise Home
              </button>
              {mode === 'normal' && !confirmReset && (
                <button
                  type="button"
                  className="btn btn-warning btn-sm"
                  onClick={() => setConfirmReset(true)}
                >
                  Reset My Forest…
                </button>
              )}
            </div>

            {confirmReset && mode === 'normal' && (
              <div className="ecorise-inline-confirm" role="alertdialog">
                <p>
                  <strong>Reset your normal EcoRise forest?</strong> Export a backup above
                  first if you want to keep your trees.
                </p>
                <div className="ecorise-inline-confirm-actions">
                  <button
                    type="button"
                    className="btn btn-warning btn-sm"
                    onClick={() => {
                      setConfirmReset(false);
                      resetNormalSave();
                    }}
                  >
                    Yes, Reset Forest
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
