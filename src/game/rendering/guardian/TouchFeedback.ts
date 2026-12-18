import type Phaser from 'phaser';
import { ECORISE_WORLD_WIDTH } from '../../../content/data/ecoRiseWorld';
import type { EcoRiseTapEffect } from '../../../store/ecoRiseStore';

/**
 * Spawns crisp mobile-game touch feedback on canvas taps in world space:
 * - Expanding glowing ripple ring (omitted under prefers-reduced-motion)
 * - Short non-blocking floating toast badge directly above the tapped spot
 */
export function spawnTapFeedback(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  kind: EcoRiseTapEffect['kind'],
  reducedMotion: boolean,
): void {
  const accentByKind: Record<
    EcoRiseTapEffect['kind'],
    { hex: number; textColor: string }
  > = {
    dig: { hex: 0xc97b28, textColor: '#78350f' },
    plant: { hex: 0x52b788, textColor: '#1f5c41' },
    water: { hex: 0x1d9be0, textColor: '#0c4a6e' },
    celebrate: { hex: 0xe9a825, textColor: '#78350f' },
    protect: { hex: 0x2d6a4f, textColor: '#1b4332' },
  };

  const accent = accentByKind[kind];

  if (!reducedMotion) {
    const ring = scene.add
      .circle(x, y + 2, 13, accent.hex, 0)
      .setStrokeStyle(3, accent.hex, 0.92)
      .setDepth(3085);

    scene.tweens.add({
      targets: ring,
      scale: 2.9,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  const clampedX = Math.max(110, Math.min(ECORISE_WORLD_WIDTH - 110, x));
  const clampedY = Math.max(60, y - 42);

  const toast = scene.add
    .text(clampedX, clampedY, label, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: accent.textColor,
      backgroundColor: '#faf6eef5',
      padding: { x: 10, y: 5 },
    })
    .setOrigin(0.5)
    .setDepth(3120);

  scene.tweens.add({
    targets: toast,
    y: reducedMotion ? clampedY : clampedY - 28,
    alpha: 0,
    duration: reducedMotion ? 1050 : 1350,
    ease: 'Cubic.easeOut',
    onComplete: () => toast.destroy(),
  });
}
