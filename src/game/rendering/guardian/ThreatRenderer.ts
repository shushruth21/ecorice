import type Phaser from 'phaser';
import type { EcoRiseThreatKind } from '../../../simulation/ecorise';

export interface ThreatRenderContext {
  readonly worldX: number;
  readonly worldY: number;
  readonly threatKind: EcoRiseThreatKind;
  readonly timeSec: number;
  readonly reducedMotion: boolean;
  readonly threatPhase: 'idle' | 'warning' | 'quiz';
}

/**
 * Renders child-appropriate alternating Ranger Alert threats on the landscape map:
 * - Poacher: shadowed net-carrying trespasser near protected wildlife
 * - Illegal Logger: shadowed hard-hat logger near a Conservation/Special tree
 * - Defended: calm emerald protection shield confirming the intruder departed safely
 */
export function renderThreatOverlay(
  g: Phaser.GameObjects.Graphics,
  ctx: ThreatRenderContext,
): void {
  const { worldX: tx, worldY: ty, threatKind, timeSec, reducedMotion, threatPhase } = ctx;

  if (threatPhase === 'warning' || threatPhase === 'quiz') {
    const pulse = reducedMotion ? 1 : 0.78 + Math.sin(timeSec * 6.5) * 0.22;

    // Urgent amber/coral alert rings
    g.fillStyle(0xf59e0b, 0.18 * pulse);
    g.fillCircle(tx, ty - 6, 54);
    g.lineStyle(3.5, 0xd95d39, 0.94 * pulse);
    g.strokeCircle(tx, ty - 6, 38);

    // Contact shadow
    g.fillStyle(0x1b241f, 0.32);
    g.fillEllipse(tx, ty + 16, 32, 11);

    // Stylized non-scary silhouette differentiating Poacher vs Illegal Logger
    g.fillStyle(threatKind === 'illegal_logger' ? 0x4b3f35 : 0x333c47, 1);
    g.fillRoundedRect(tx - 12, ty - 13, 24, 27, 6);
    g.fillStyle(0x4b5563, 1);
    g.fillCircle(tx, ty - 21, 9);

    if (threatKind === 'illegal_logger') {
      // Amber hard-hat silhouette + folded saw icon cue
      g.fillStyle(0xd97706, 1);
      g.fillEllipse(tx, ty - 27, 22, 10);
      g.fillStyle(0x94a3b8, 1);
      g.fillRoundedRect(tx + 12, ty - 6, 14, 5, 2);
    } else {
      // Dark brimmed cap + folded net pole cue
      g.fillStyle(0x1f2937, 1);
      g.fillEllipse(tx, ty - 27, 24, 6);
      g.fillRoundedRect(tx - 8, ty - 34, 16, 8, 3);
      g.lineStyle(2.5, 0x9ca3af, 0.9);
      g.beginPath();
      g.moveTo(tx + 13, ty + 10);
      g.lineTo(tx + 19, ty - 18);
      g.strokePath();
    }

    // Pulsing exclamation beacon above head
    const bob = reducedMotion ? 0 : Math.sin(timeSec * 5.5) * 3.5;
    const ay = ty - 54 + bob;
    g.fillStyle(0xd95d39, 1);
    g.fillCircle(tx, ay, 15);
    g.lineStyle(2.5, 0xfaf6ee, 1);
    g.strokeCircle(tx, ay, 15);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(tx - 2.2, ay - 7.5, 4.4, 8.5, 2);
    g.fillCircle(tx, ay + 5.2, 2.3);
    return;
  }

  // Idle phase renders nothing.
}
