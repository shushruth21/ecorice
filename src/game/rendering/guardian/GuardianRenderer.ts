import type Phaser from 'phaser';
import {
  GUARDIAN_HAIR_COLORS,
  GUARDIAN_OUTFITS,
  GUARDIAN_SKIN_TONES,
} from '../../../content/data/ecoRiseWorld';
import type { GuardianAvatarConfig } from '../../../content/schemas/ecoRiseContentSchema';
import type { GuardianReactionKind } from '../../../store/ecoRiseStore';

export interface GuardianRenderContext {
  readonly x: number;
  readonly y: number;
  readonly avatar: GuardianAvatarConfig;
  readonly reaction: GuardianReactionKind;
  readonly facingDir: 1 | -1;
  readonly timeSec: number;
  readonly reducedMotion: boolean;
}

/**
 * Draws the redesigned young Forest Guardian conservation ranger in cozy 2.5D style:
 * - Inclusive skin tones, hairstyles + hair colors, ranger outfits, hats, and field backpacks.
 * - Distinct expressive poses for idle, walking, digging, watering, celebrating, and alert.
 * - Soft contact shadow grounding the Guardian naturally on the woodland floor.
 */
export function renderForestGuardian(
  g: Phaser.GameObjects.Graphics,
  ctx: GuardianRenderContext,
): void {
  const { x, y, avatar, reaction, facingDir, timeSec, reducedMotion } = ctx;

  const skin =
    GUARDIAN_SKIN_TONES.find((s) => s.id === avatar.skinTone) ?? GUARDIAN_SKIN_TONES[2];
  const hair =
    GUARDIAN_HAIR_COLORS.find((h) => h.id === avatar.hairColor) ??
    GUARDIAN_HAIR_COLORS[1];
  const outfit =
    GUARDIAN_OUTFITS.find((o) => o.id === avatar.outfit) ?? GUARDIAN_OUTFITS[0];

  const skinHex = skin?.fillHex ?? 0xd99b6c;
  const hairHex = hair?.fillHex ?? 0x5c3a25;
  const jacketHex = outfit?.jacketHex ?? 0x2d6a4f;
  const jacketHi = outfit?.jacketHighlightHex ?? 0x52b788;
  const shirtHex = outfit?.shirtHex ?? 0xf4ebd9;
  const accentHex = outfit?.accentHex ?? 0xe9a825;

  const isStriding = reaction === 'walk' || reaction === 'run';
  const strideSpeed = reaction === 'run' ? 16 : 12;
  const walkCycle = isStriding && !reducedMotion ? Math.sin(timeSec * strideSpeed) : 0;
  const hopY =
    reaction === 'celebrate' && !reducedMotion
      ? -Math.abs(Math.sin(timeSec * 7.5)) * 10
      : isStriding && !reducedMotion
        ? -Math.abs(walkCycle) * (reaction === 'run' ? 5 : 3.5)
        : reducedMotion
          ? 0
          : Math.sin(timeSec * 2.5) * 1.4;
  const leanX =
    reaction === 'dig' && !reducedMotion
      ? facingDir * (4 + Math.sin(timeSec * 11) * 3)
      : reaction === 'water'
        ? facingDir * 3
        : 0;

  const cy = y + hopY;
  const cx = x + leanX;

  // 1. Soft contact shadow on woodland ground
  g.fillStyle(0x132216, 0.3);
  g.fillEllipse(x, y + 10, 38, 13);

  // 2. Field Backpack behind shoulders
  const packX = cx - facingDir * 13;
  if (avatar.backpack === 'field_pack') {
    g.fillStyle(0x7c5334, 1);
    g.fillRoundedRect(packX - 7, cy - 28, 14, 21, 5);
    g.fillStyle(0xa67449, 1);
    g.fillRoundedRect(packX - 5, cy - 26, 10, 8, 3);
    g.fillStyle(accentHex, 1);
    g.fillCircle(packX, cy - 19, 2.2);
  } else if (avatar.backpack === 'seed_satchel') {
    g.fillStyle(0x9c6639, 1);
    g.fillRoundedRect(packX - 6, cy - 21, 13, 15, 4);
    g.fillStyle(0x52b788, 1);
    g.fillEllipse(packX, cy - 22, 9, 5);
  } else if (avatar.backpack === 'solar_kit') {
    g.fillStyle(0x3a4d5c, 1);
    g.fillRoundedRect(packX - 7, cy - 28, 14, 20, 4);
    g.fillStyle(0x38bdf8, 0.92);
    g.fillRoundedRect(packX - 5, cy - 25, 10, 12, 2);
  } else {
    g.fillStyle(0x4a5d4e, 1);
    g.fillRoundedRect(packX - 6, cy - 27, 13, 19, 4);
    g.fillStyle(0x262d28, 1);
    g.fillCircle(packX - 2, cy - 14, 3);
    g.fillCircle(packX + 3, cy - 14, 3);
  }

  // 3. Trail Boots & Animated Walking Stride
  const leftFootOffset = walkCycle * 5;
  const rightFootOffset = -walkCycle * 5;
  g.fillStyle(0x3f2e22, 1);
  g.fillRoundedRect(cx - 10 + leftFootOffset, cy - 2, 8, 11, 3.5);
  g.fillRoundedRect(cx + 2 + rightFootOffset, cy - 2, 8, 11, 3.5);
  // Khaki trail trousers
  g.fillStyle(0x6b5c49, 1);
  g.fillRoundedRect(cx - 9, cy - 11, 18, 11, 4);

  // 4. Young Ranger Field Tunic & Layered Vest/Jacket
  g.fillStyle(shirtHex, 1);
  g.fillRoundedRect(cx - 11, cy - 30, 22, 22, 7);
  g.fillStyle(jacketHex, 1);
  g.fillRoundedRect(cx - 12, cy - 30, 8, 22, 4);
  g.fillRoundedRect(cx + 4, cy - 30, 8, 22, 4);
  g.fillStyle(jacketHi, 0.65);
  g.fillRect(cx - 10, cy - 28, 3, 16);
  // Ranger kerchief / conservation crest pin
  g.fillStyle(accentHex, 1);
  g.fillTriangle(cx - 6, cy - 28, cx + 6, cy - 28, cx, cy - 21);
  g.fillStyle(0x52b788, 1);
  g.fillCircle(cx + 7, cy - 23, 2.6);

  // 5. Expressive Arms + Active Tool Prop (Shovel / Watering Can / Celebration)
  const armWave =
    reaction === 'celebrate'
      ? -13
      : reaction === 'alert'
        ? -10
        : reaction === 'dig' && !reducedMotion
          ? Math.sin(timeSec * 12) * 5
          : 0;
  g.fillStyle(jacketHex, 1);
  g.fillRoundedRect(cx - 16, cy - 27 + armWave * 0.5, 6, 14, 3);
  g.fillRoundedRect(cx + 10, cy - 27 + armWave * 0.5, 6, 14, 3);
  g.fillStyle(skinHex, 1);
  g.fillCircle(cx - 13, cy - 13 + armWave * 0.5, 3.4);
  g.fillCircle(cx + 13, cy - 13 + armWave * 0.5, 3.4);

  if (reaction === 'dig') {
    const sx = cx + facingDir * 18;
    const sy = cy - 10;
    g.lineStyle(3, 0x6b472b, 1);
    g.beginPath();
    g.moveTo(sx - facingDir * 4, sy - 16);
    g.lineTo(sx + facingDir * 8, sy + 12);
    g.strokePath();
    g.fillStyle(0x94a3b8, 1);
    g.fillTriangle(
      sx + facingDir * 4,
      sy + 8,
      sx + facingDir * 13,
      sy + 10,
      sx + facingDir * 9,
      sy + 19,
    );
  } else if (reaction === 'water') {
    const wx = cx + facingDir * 19;
    const wy = cy - 14;
    g.fillStyle(0x2a8ab8, 1);
    g.fillRoundedRect(wx - 7, wy - 5, 14, 10, 3);
    g.lineStyle(2.5, 0x2a8ab8, 1);
    g.beginPath();
    g.moveTo(wx + facingDir * 6, wy);
    g.lineTo(wx + facingDir * 14, wy - 4);
    g.strokePath();
    // Glistening water arc
    g.fillStyle(0x7bd3f0, 0.9);
    g.fillCircle(wx + facingDir * 18, wy + 2, 2.4);
    g.fillCircle(wx + facingDir * 21, wy + 8, 2.2);
  }

  // 6. Back Hair Layer (for long/wavy/braid styles)
  if (avatar.hairstyle === 'long_flowing') {
    g.fillStyle(hairHex, 1);
    g.fillRoundedRect(cx - 15, cy - 44, 30, 22, 9);
  } else if (avatar.hairstyle === 'wavy_bob') {
    g.fillStyle(hairHex, 1);
    g.fillEllipse(cx, cy - 38, 30, 20);
  } else if (avatar.hairstyle === 'ranger_braid') {
    g.fillStyle(hairHex, 1);
    g.fillCircle(cx - facingDir * 11, cy - 32, 5.5);
    g.fillCircle(cx - facingDir * 12, cy - 25, 4.5);
    g.fillCircle(cx - facingDir * 11, cy - 19, 3.5);
  }

  // 7. Expressive Young Ranger Head & Face
  g.fillStyle(skinHex, 1);
  g.fillCircle(cx, cy - 41, 12.5);

  // Top Hair Style
  g.fillStyle(hairHex, 1);
  if (avatar.hairstyle === 'curly_puff') {
    g.fillCircle(cx - 8, cy - 49, 7.5);
    g.fillCircle(cx, cy - 52, 8.5);
    g.fillCircle(cx + 8, cy - 49, 7.5);
  } else if (avatar.hairstyle === 'spiky_crop') {
    g.fillEllipse(cx, cy - 49, 24, 11);
    g.fillTriangle(cx - 8, cy - 53, cx - 2, cy - 61, cx + 3, cy - 53);
    g.fillTriangle(cx + 1, cy - 53, cx + 7, cy - 60, cx + 11, cy - 51);
  } else {
    g.fillEllipse(cx, cy - 48, 25, 13);
  }

  // Eyes (with occasional friendly blink!) & Smile / Alert expression
  const isBlinking =
    !reducedMotion && Math.floor(timeSec * 0.7) % 5 === 0 && timeSec % 1 < 0.12;
  g.fillStyle(0x1f1916, 1);
  if (isBlinking) {
    g.fillRect(cx - 6, cy - 41, 4, 1.4);
    g.fillRect(cx + 2, cy - 41, 4, 1.4);
  } else {
    g.fillCircle(cx - 4.2, cy - 41, 1.9);
    g.fillCircle(cx + 4.2, cy - 41, 1.9);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(cx - 4.8, cy - 41.8, 0.7);
    g.fillCircle(cx + 3.6, cy - 41.8, 0.7);
  }

  // Rosy cheeks + smile (or open surprised mouth during alert!)
  g.fillStyle(0xe57a6b, 0.35);
  g.fillCircle(cx - 7.5, cy - 38.5, 2.3);
  g.fillCircle(cx + 7.5, cy - 38.5, 2.3);

  if (reaction === 'alert') {
    g.fillStyle(0x5c2b1e, 1);
    g.fillCircle(cx, cy - 35.5, 2.4);
  } else {
    g.lineStyle(1.6, 0x5c3621, 0.9);
    g.beginPath();
    g.arc(cx, cy - 37.5, 3.6, 0.2, Math.PI - 0.2, false);
    g.strokePath();
  }

  // 8. Ranger Hat Customization
  if (avatar.hat === 'ranger_brim') {
    g.fillStyle(0x8c6239, 1);
    g.fillEllipse(cx, cy - 50, 32, 8);
    g.fillStyle(0xa67449, 1);
    g.fillRoundedRect(cx - 10, cy - 59, 20, 10, 4);
    g.fillStyle(jacketHex, 1);
    g.fillRect(cx - 10, cy - 52, 20, 3);
  } else if (avatar.hat === 'sprout_beanie') {
    g.fillStyle(jacketHex, 1);
    g.fillEllipse(cx, cy - 51, 24, 12);
    g.fillStyle(0x74c69d, 1);
    g.fillEllipse(cx - 4, cy - 59, 7, 4);
    g.fillEllipse(cx + 4, cy - 59, 7, 4);
  } else if (avatar.hat === 'acorn_beret') {
    g.fillStyle(0x6e472b, 1);
    g.fillEllipse(cx, cy - 51, 27, 10);
    g.fillStyle(0x4a2e1b, 1);
    g.fillRoundedRect(cx - 2, cy - 60, 4, 6, 2);
  }

  // 9. Reaction Emote Bubble (Celebration sparkle or Urgent Alert beacon)
  if (reaction === 'celebrate') {
    const bob = reducedMotion ? 0 : Math.sin(timeSec * 7) * 3;
    g.fillStyle(0xffe066, 0.96);
    g.fillCircle(cx + 18, cy - 56 + bob, 6);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(cx + 18, cy - 56 + bob, 2.5);
  } else if (reaction === 'alert') {
    const bob = reducedMotion ? 0 : Math.sin(timeSec * 8) * 3;
    g.fillStyle(0xd95d39, 1);
    g.fillCircle(cx + 18, cy - 58 + bob, 10);
    g.lineStyle(2, 0xfaf6ee, 1);
    g.strokeCircle(cx + 18, cy - 58 + bob, 10);
    g.fillStyle(0xffffff, 1);
    g.fillRect(cx + 16.7, cy - 63 + bob, 2.6, 6);
    g.fillCircle(cx + 18, cy - 54.5 + bob, 1.6);
  }
}
