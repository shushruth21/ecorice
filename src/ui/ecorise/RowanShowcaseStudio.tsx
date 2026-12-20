import { useEffect, useRef, useState } from 'react';
import { GUARDIAN_CHARACTER_PRESETS } from '../../content/data/ecoRiseWorld';
import {
  Guardian3DController,
  type Guardian3DRigInfo,
  type GuardianAnimationClipName,
  type GuardianCameraPreset,
} from '../../game/characters/Guardian3DController';

interface ShowcaseCardProps {
  readonly title: string;
  readonly subtitle: string;
  readonly preset: GuardianCameraPreset;
  readonly clip: GuardianAnimationClipName;
  readonly width?: number;
  readonly height?: number;
}

const ROWAN_AVATAR =
  GUARDIAN_CHARACTER_PRESETS.find((p) => p.id === 'boy')?.defaultAvatar ??
  GUARDIAN_CHARACTER_PRESETS[0]?.defaultAvatar;

function StudioViewCard({
  title,
  subtitle,
  preset,
  clip,
  width = 360,
  height = 420,
}: ShowcaseCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<Guardian3DController | null>(null);
  const [rigInfo, setRigInfo] = useState<Guardian3DRigInfo | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ROWAN_AVATAR) return;

    const controller = new Guardian3DController({
      canvas,
      width,
      height,
      mode: 'preview',
      cameraPreset: preset,
      initialAvatar: ROWAN_AVATAR,
      reducedMotion: false,
      onReady: (info) => {
        setRigInfo(info);
        controller.applyCameraPreset(preset);
      },
    });

    if (!controller.webglAvailable) {
      controller.dispose();
      return;
    }

    controllerRef.current = controller;
    controller.playClip(clip);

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
      controller.dispose();
      controllerRef.current = null;
    };
    // Mount once per studio card
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, width, height]);

  useEffect(() => {
    controllerRef.current?.playClip(clip);
  }, [clip]);

  return (
    <figure
      data-testid={`studio-view-${preset}`}
      data-bones={rigInfo?.boneCount ?? 0}
      style={{
        margin: 0,
        background: '#ffffff',
        borderRadius: 16,
        border: '1.5px solid #d5dce0',
        overflow: 'hidden',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          background:
            'radial-gradient(circle at 50% 35%, #f8fafc 0%, #e5eaee 62%, #d4dde3 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          style={{ width: '100%', height: 'auto', display: 'block' }}
        />
      </div>
      <figcaption
        style={{
          padding: '0.65rem 0.9rem',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: '0.5rem',
        }}
      >
        <strong style={{ color: '#0f172a', fontSize: '0.94rem' }}>{title}</strong>
        <span style={{ color: '#475569', fontSize: '0.78rem' }}>{subtitle}</span>
      </figcaption>
    </figure>
  );
}

const CLIPS: readonly GuardianAnimationClipName[] = [
  'idle',
  'walk',
  'run',
  'plant',
  'water',
  'interact',
];

/**
 * Neutral 6-View 3D Character Presentation Studio for Rowan — Boy Forest Guardian.
 * Accessible via `?showcase=rowan` for judge demonstrations and 3D model QA.
 */
export function RowanShowcaseStudio() {
  const [clip, setClip] = useState<GuardianAnimationClipName>('idle');

  return (
    <div
      data-testid="rowan-showcase-studio"
      style={{
        minHeight: '100dvh',
        background: '#eef2f5',
        color: '#0f172a',
        padding: '1.25rem 1.5rem 2.5rem',
        overflowY: 'auto',
      }}
    >
      <header
        style={{
          maxWidth: 1180,
          margin: '0 auto 1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div>
          <span
            style={{
              display: 'block',
              fontSize: '0.75rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#2d6a4f',
            }}
          >
            EcoRise • 3D Character Presentation (guardian_boy.glb)
          </span>
          <h1 style={{ margin: '0.1rem 0 0', fontSize: '1.5rem' }}>
            Rowan — Boy Forest Guardian
          </h1>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.4rem',
            alignItems: 'center',
          }}
        >
          {CLIPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setClip(c)}
              className={`ecorise-3d-clip-btn ${clip === c ? 'is-selected' : ''}`}
              data-testid={`studio-clip-${c}`}
            >
              {c.charAt(0).toUpperCase() + c.slice(1)}
            </button>
          ))}
          <a
            href="/"
            className="btn btn-secondary"
            style={{ textDecoration: 'none', marginLeft: '0.4rem' }}
          >
            ← Back to EcoRise
          </a>
        </div>
      </header>

      <main
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '1rem',
        }}
      >
        <StudioViewCard
          title="1. Front View"
          subtitle="Full body • Natural stance"
          preset="front"
          clip={clip}
        />
        <StudioViewCard
          title="2. Side Profile"
          subtitle="Folded hood • Layered hair"
          preset="side"
          clip={clip}
        />
        <StudioViewCard
          title="3. Back View"
          subtitle="Frayed cloak • Belt pouches"
          preset="back"
          clip={clip}
        />
        <StudioViewCard
          title="4. Three-Quarter View"
          subtitle="Hero angle • Ranger staff"
          preset="three_quarter"
          clip={clip}
        />
        <StudioViewCard
          title="5. Close-Up Face"
          subtitle="Hazel eyes • Freckles • Wavy hair"
          preset="closeup_face"
          clip={clip}
        />
        <StudioViewCard
          title="6. Equipment Details"
          subtitle="Wooden staff • Belt & pouches"
          preset="equipment"
          clip={clip}
        />
      </main>
    </div>
  );
}
