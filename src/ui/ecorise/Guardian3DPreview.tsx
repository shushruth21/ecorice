import { useEffect, useRef, useState } from 'react';
import {
  GUARDIAN_CLOAK_COLORS,
  GUARDIAN_HAIR_COLORS,
  GUARDIAN_OUTFITS,
  GUARDIAN_SKIN_TONES,
} from '../../content/data/ecoRiseWorld';
import type { GuardianAvatarConfig } from '../../content/schemas/ecoRiseContentSchema';
import {
  Guardian3DController,
  type Guardian3DRigInfo,
  type GuardianAnimationClipName,
} from '../../game/characters/Guardian3DController';

interface Guardian3DPreviewProps {
  readonly avatar: GuardianAvatarConfig;
  readonly width?: number;
  readonly height?: number;
  readonly clip?: GuardianAnimationClipName;
  readonly interactiveRotate?: boolean;
  readonly reducedMotion?: boolean;
  readonly showClipControls?: boolean;
  readonly onClipChange?: (clip: GuardianAnimationClipName) => void;
  readonly testId?: string;
}

const PREVIEW_CLIPS: ReadonlyArray<{
  readonly id: GuardianAnimationClipName;
  readonly label: string;
}> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'plant', label: 'Plant' },
  { id: 'water', label: 'Water' },
  { id: 'interact', label: 'Wave' },
];

/**
 * Interactive 3D WebGL preview component for EcoRise's rigged Boy & Girl Guardian GLB models.
 * Supports smooth drag-to-rotate turntable inspection, skeletal animation clip switching,
 * and automatic graceful fallback when WebGL is unavailable (e.g., headless jsdom tests).
 */
export function Guardian3DPreview({
  avatar,
  width = 240,
  height = 290,
  clip = 'idle',
  interactiveRotate = true,
  reducedMotion = false,
  showClipControls = false,
  onClipChange,
  testId = 'guardian-3d-preview',
}: Guardian3DPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<Guardian3DController | null>(null);
  const draggingRef = useRef(false);
  const pointerDownRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lastXRef = useRef(0);

  const [fallbackMode, setFallbackMode] = useState(false);
  const [rigInfo, setRigInfo] = useState<Guardian3DRigInfo | null>(null);
  const [localClip, setLocalClip] = useState<GuardianAnimationClipName>(clip);

  const activeClip = onClipChange ? clip : localClip;

  useEffect(() => {
    setLocalClip(clip);
  }, [clip]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new Guardian3DController({
      canvas,
      width,
      height,
      mode: 'preview',
      initialAvatar: avatar,
      reducedMotion,
      onReady: (info) => {
        setRigInfo(info);
      },
      onError: () => {
        setFallbackMode(true);
      },
    });

    if (!controller.webglAvailable) {
      setFallbackMode(true);
      controller.dispose();
      return;
    }

    controllerRef.current = controller;
    controller.playClip(activeClip);

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
    // Intentionally mount WebGL controller once per canvas/size; avatar/clip/motion sync below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);

  // Run rAF loop ONLY when motion is enabled; under reducedMotion render cleanly on-demand
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || fallbackMode) return;
    controller.setReducedMotion(reducedMotion);
    if (reducedMotion) {
      controller.renderFrame(0);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      controller.renderFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, fallbackMode]);

  useEffect(() => {
    controllerRef.current?.updateAvatar(avatar);
  }, [avatar]);

  useEffect(() => {
    controllerRef.current?.playClip(activeClip);
  }, [activeClip]);

  const handleSelectClip = (next: GuardianAnimationClipName) => {
    setLocalClip(next);
    onClipChange?.(next);
  };

  return (
    <div
      className="ecorise-3d-preview-wrap"
      data-testid={testId}
      data-character-model={avatar.characterModel}
      data-active-clip={activeClip}
      data-webgl-active={!fallbackMode}
      data-bone-count={rigInfo?.boneCount ?? 0}
    >
      <div
        className="ecorise-3d-stage"
        style={{ width, height }}
        onPointerDown={(e) => {
          if (!interactiveRotate || fallbackMode) return;
          pointerDownRef.current = true;
          draggingRef.current = false;
          startXRef.current = e.clientX;
          startYRef.current = e.clientY;
          lastXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!pointerDownRef.current || !interactiveRotate) return;
          if (!draggingRef.current) {
            const totalDx = Math.abs(e.clientX - startXRef.current);
            const totalDy = Math.abs(e.clientY - startYRef.current);
            // Allow vertical finger swipes on iPad/touch devices to scroll naturally
            if (totalDy > 6 && totalDy > totalDx) {
              pointerDownRef.current = false;
              return;
            }
            if (totalDx > 5 && totalDx >= totalDy) {
              draggingRef.current = true;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore if pointer capture is unavailable
              }
            } else {
              return;
            }
          }
          const dx = e.clientX - lastXRef.current;
          lastXRef.current = e.clientX;
          controllerRef.current?.nudgeOrbitYaw(dx * 0.015);
        }}
        onPointerUp={() => {
          pointerDownRef.current = false;
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          pointerDownRef.current = false;
          draggingRef.current = false;
        }}
      >
        {fallbackMode ? (
          <div className="ecorise-3d-fallback" data-testid={`${testId}-fallback`}>
            <svg
              width={Math.min(width, height) - 52}
              height={Math.min(width, height) - 52}
              viewBox="0 0 120 140"
              role="img"
              aria-label={`${avatar.name} (${avatar.characterModel === 'boy' ? 'Boy' : 'Girl'} Forest Guardian)`}
            >
              <ellipse cx="60" cy="128" rx="28" ry="8" fill="#183021" opacity="0.25" />
              <path
                d="M32 76 L60 56 L88 76 L96 122 L24 122 Z"
                fill={
                  GUARDIAN_CLOAK_COLORS.find((c) => c.id === avatar.cloakColor)?.cssHex ??
                  '#4c7140'
                }
              />
              <rect
                x="42"
                y="70"
                width="36"
                height="42"
                rx="10"
                fill={
                  GUARDIAN_OUTFITS.find((o) => o.id === avatar.outfit)?.cssHex ??
                  '#2d6a4f'
                }
              />
              <circle
                cx="60"
                cy="42"
                r="22"
                fill={
                  GUARDIAN_SKIN_TONES.find((t) => t.id === avatar.skinTone)?.cssHex ??
                  '#d99b6c'
                }
              />
              <path
                d="M36 40 C36 18 84 18 84 40 C78 28 42 28 36 40 Z"
                fill={
                  GUARDIAN_HAIR_COLORS.find((h) => h.id === avatar.hairColor)?.cssHex ??
                  '#5c3a25'
                }
              />
              <circle cx="52" cy="43" r="3" fill="#231712" />
              <circle cx="68" cy="43" r="3" fill="#231712" />
            </svg>
            <span className="ecorise-3d-fallback-note">
              {avatar.characterModel === 'boy' ? 'Rowan • 3D Model' : 'Elara • 3D Model'}
            </span>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="ecorise-3d-canvas"
            aria-label={`Interactive 3D preview of ${avatar.name} (${avatar.characterModel === 'boy' ? 'Boy' : 'Girl'} Forest Guardian)`}
          />
        )}

        {interactiveRotate && !fallbackMode && (
          <div className="ecorise-3d-rotate-controls">
            <button
              type="button"
              className="ecorise-3d-rotate-btn"
              aria-label="Rotate Guardian left"
              onClick={(e) => {
                e.stopPropagation();
                controllerRef.current?.nudgeOrbitYaw(-0.55);
              }}
              data-testid={`${testId}-rotate-left`}
            >
              ↺
            </button>
            <span className="ecorise-3d-hint" aria-hidden="true">
              Spin 3D
            </span>
            <button
              type="button"
              className="ecorise-3d-rotate-btn"
              aria-label="Rotate Guardian right"
              onClick={(e) => {
                e.stopPropagation();
                controllerRef.current?.nudgeOrbitYaw(0.55);
              }}
              data-testid={`${testId}-rotate-right`}
            >
              ↻
            </button>
          </div>
        )}
      </div>

      {showClipControls && (
        <div
          className="ecorise-3d-clip-bar"
          role="group"
          aria-label="Preview 3D Guardian animation"
        >
          {PREVIEW_CLIPS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`ecorise-3d-clip-btn ${activeClip === item.id ? 'is-selected' : ''}`}
              aria-pressed={activeClip === item.id}
              onClick={() => handleSelectClip(item.id)}
              data-testid={`clip-btn-${item.id}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
