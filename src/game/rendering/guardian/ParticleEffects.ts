import type Phaser from 'phaser';
import type { EcoRiseTapEffect } from '../../../store/ecoRiseStore';

export interface AmbientParticleContext {
  readonly viewLeft: number;
  readonly viewTop: number;
  readonly viewWidth: number;
  readonly viewHeight: number;
  readonly lushness: number;
  readonly timeSec: number;
  readonly reducedMotion: boolean;
}

/**
 * Renders lightweight ambient particles inside the visible camera region:
 * - Soft drifting falling leaves (when lushness >= 0.35)
 * - Warm golden fireflies (when lushness >= 0.55)
 * - Gentle forest sparkles (when lushness >= 0.85)
 * Honors prefers-reduced-motion by rendering subtle static firefly accents only.
 */
export function renderAmbientForestParticles(
  g: Phaser.GameObjects.Graphics,
  ctx: AmbientParticleContext,
): void {
  const { viewLeft, viewTop, viewWidth, viewHeight, lushness, timeSec, reducedMotion } =
    ctx;

  // 1. Falling Leaves (suppressed when reducedMotion is active)
  if (lushness >= 0.35 && !reducedMotion) {
    const leafCount = Math.floor(lushness * 9);
    for (let i = 0; i < leafCount; i += 1) {
      const cycle = (timeSec * 0.13 + i * 0.21) % 1;
      const lx =
        viewLeft +
        viewWidth * (((i * 0.19 + 0.08) % 0.86) + 0.07) +
        Math.sin(timeSec * 1.4 + i) * 18;
      const ly = viewTop + viewHeight * (0.08 + cycle * 0.84);
      g.fillStyle(i % 2 === 0 ? 0x84cc6c : 0xe9b44c, 0.78 * (1 - cycle * 0.45));
      g.fillEllipse(lx, ly, 7, 3.6);
    }
  }

  // 2. Warm Golden Fireflies
  if (lushness >= 0.55) {
    const fireflyCount = reducedMotion ? 6 : Math.floor(8 + lushness * 10);
    for (let i = 0; i < fireflyCount; i += 1) {
      const baseX = viewLeft + viewWidth * (((i * 0.271 + 0.09) % 0.84) + 0.08);
      const baseY = viewTop + viewHeight * (0.12 + ((i * 0.193) % 0.76));
      const fx = reducedMotion ? baseX : baseX + Math.sin(timeSec * 1.1 + i * 1.7) * 16;
      const fy = reducedMotion ? baseY : baseY + Math.cos(timeSec * 1.3 + i * 2.1) * 10;
      const glow = reducedMotion
        ? 0.65
        : 0.35 + Math.abs(Math.sin(timeSec * 2.4 + i)) * 0.6;

      g.fillStyle(0xffe066, glow * 0.32);
      g.fillCircle(fx, fy, 7.5);
      g.fillStyle(0xfff7cc, glow);
      g.fillCircle(fx, fy, 2.3);
    }
  }

  // 3. Celebratory Sanctuary Sparkles at high restoration
  if (lushness >= 0.88 && !reducedMotion) {
    for (let i = 0; i < 6; i += 1) {
      const sx = viewLeft + viewWidth * (0.14 + i * 0.14);
      const sy = viewTop + viewHeight * (0.18 + (i % 3) * 0.24);
      const twinkle = Math.max(0, Math.sin(timeSec * 3.5 + i * 1.4));
      if (twinkle < 0.25) continue;
      g.fillStyle(0xffffff, twinkle * 0.85);
      g.fillRect(sx - 4, sy - 0.8, 8, 1.6);
      g.fillRect(sx - 0.8, sy - 4, 1.6, 8);
    }
  }
}

/**
 * Spawns short one-shot Phaser burst particles for tap actions:
 * - dig: earthy dirt clods & warm dust puffs
 * - water: arcing water pour droplets + bright splash sparkle
 * - plant / grow: soil puffs, emerald leaves & golden stage sparkles
 * Automatically skipped under prefers-reduced-motion.
 */
export function spawnActionBurstParticles(
  scene: Phaser.Scene,
  x: number,
  y: number,
  kind: EcoRiseTapEffect['kind'],
  reducedMotion: boolean,
): void {
  if (reducedMotion) return;

  const palette: Record<EcoRiseTapEffect['kind'], readonly number[]> = {
    dig: [0x6b472a, 0x8f6239, 0xc7a278, 0x52b788],
    plant: [0x7c5c3e, 0x52b788, 0xb99d7d],
    water: [0x1d9be0, 0x7bd3f0, 0xd8f3ff, 0x74c69d],
    celebrate: [0x52b788, 0xffe066, 0x95d5b2, 0xffffff],
    protect: [0x52b788, 0xffe066, 0xffffff],
  };

  const colors = palette[kind];

  // Water pour arc from above the tree down into the soil
  if (kind === 'water') {
    for (let d = 0; d < 6; d += 1) {
      const startX = x - 14 + d * 5.5;
      const startY = y - 42 - (d % 2) * 8;
      const drop = scene.add
        .circle(startX, startY, 3.6, d % 2 === 0 ? 0x2ca9eb : 0xb8f0ff, 0.95)
        .setDepth(3090);

      scene.tweens.add({
        targets: drop,
        x: startX + (d - 2.5) * 3.5,
        y: y + 4 + (d % 3) * 2,
        alpha: 0,
        scale: 0.45,
        duration: 380 + d * 28,
        ease: 'Quad.easeIn',
        onComplete: () => drop.destroy(),
      });
    }
  }

  const count = kind === 'celebrate' || kind === 'protect' || kind === 'dig' ? 10 : 7;

  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.2;
    const radius =
      kind === 'dig' ? 36 : kind === 'water' ? 24 : kind === 'protect' ? 44 : 32;
    const color = colors[i % colors.length] ?? 0x52b788;
    const size = kind === 'dig' ? 4.4 : kind === 'water' ? 3.8 : 3.4;

    const dot = scene.add.circle(x, y - 6, size, color, 0.96).setDepth(3095);

    scene.tweens.add({
      targets: dot,
      x: x + Math.cos(angle) * radius,
      y:
        kind === 'dig'
          ? y - 22 + Math.sin(angle) * radius * 0.55
          : kind === 'water'
            ? y + 6 + Math.sin(angle) * 10
            : y - 18 + Math.sin(angle) * radius * 0.75,
      alpha: 0,
      scale: 0.3,
      duration: kind === 'dig' ? 500 : 460,
      ease: 'Quad.easeOut',
      onComplete: () => dot.destroy(),
    });
  }
}
