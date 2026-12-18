import type Phaser from 'phaser';
import { loadEcoRiseWorldCatalog } from '../../../content/data/ecoRiseWorld';
import type { EcoRiseAnimalSpec } from '../../../content/schemas/ecoRiseContentSchema';

export interface AnimalRenderContext {
  readonly timeSec: number;
  readonly reducedMotion: boolean;
  readonly activeAnimalIds: readonly string[];
}

export interface RenderedAnimalPosition {
  readonly animal: EcoRiseAnimalSpec;
  readonly x: number;
  readonly y: number;
}

/**
 * Computes current purely-visual world positions for active animals (never stored in Zustand).
 * Returns world coordinates so the scene can hit-test animal taps cleanly after camera panning.
 */
export function computeAnimalPositions(
  ctx: AnimalRenderContext,
): RenderedAnimalPosition[] {
  const activeSet = new Set(ctx.activeAnimalIds);
  const animals = loadEcoRiseWorldCatalog().animals;
  const result: RenderedAnimalPosition[] = [];

  for (let i = 0; i < animals.length; i += 1) {
    const animal = animals[i];
    if (!animal || !activeSet.has(animal.id)) continue;

    const baseX = animal.homeWorldX;
    const baseY = animal.homeWorldY;

    // Under prefers-reduced-motion, animals rest calmly in place without continuous roaming
    const dx = ctx.reducedMotion
      ? 0
      : Math.sin(
          ctx.timeSec * (animal.id === 'monarch_butterfly' ? 1.8 : 0.7) + i * 1.9,
        ) * (animal.id === 'monarch_butterfly' ? 24 : 14);
    const dy = ctx.reducedMotion
      ? 0
      : Math.cos(
          ctx.timeSec * (animal.id === 'monarch_butterfly' ? 2.4 : 0.9) + i * 1.3,
        ) * (animal.id === 'monarch_butterfly' ? 12 : 6);

    result.push({
      animal,
      x: baseX + dx,
      y: baseY + dy,
    });
  }

  return result;
}

/**
 * Draws original cozy 2.5D woodland wildlife with soft shadows and clear tap readability.
 */
export function renderAnimals(
  g: Phaser.GameObjects.Graphics,
  positions: readonly RenderedAnimalPosition[],
  timeSec: number,
  reducedMotion: boolean,
): void {
  for (const { animal, x, y } of positions) {
    // Soft cast shadow beneath every animal
    g.fillStyle(0x16271d, 0.24);
    g.fillEllipse(
      x,
      animal.id === 'monarch_butterfly' ? y + 18 : y + 8,
      animal.id === 'red_wolf' ? 38 : 22,
      animal.id === 'red_wolf' ? 12 : 8,
    );

    switch (animal.id) {
      case 'eastern_bluebird':
        drawSongbird(g, x, y, timeSec, reducedMotion);
        break;
      case 'gray_squirrel':
        drawSquirrel(g, x, y);
        break;
      case 'cottontail_rabbit':
        drawRabbit(g, x, y);
        break;
      case 'monarch_butterfly':
        drawMonarch(g, x, y, timeSec, reducedMotion);
        break;
      case 'eastern_box_turtle':
        drawBoxTurtle(g, x, y);
        break;
      case 'red_wolf':
        drawRedWolf(g, x, y);
        break;
      default:
        break;
    }
  }
}

function drawSongbird(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const wingFlap = reducedMotion ? 0 : Math.sin(timeSec * 8) * 3;
  g.fillStyle(0x2c6eb5, 1);
  g.fillEllipse(x, y, 18, 12);
  g.fillStyle(0xd96b38, 1);
  g.fillEllipse(x + 3, y + 2, 10, 8);
  g.fillStyle(0x2c6eb5, 1);
  g.fillCircle(x + 8, y - 5, 5.5);
  g.fillStyle(0xf59e0b, 1);
  g.fillTriangle(x + 13, y - 6, x + 13, y - 3, x + 17, y - 4.5);
  g.fillStyle(0x4b93db, 1);
  g.fillEllipse(x - 3, y - 3 + wingFlap, 11, 6);
  g.fillStyle(0x1f4f85, 1);
  g.fillTriangle(x - 8, y, x - 15, y - 3, x - 14, y + 3);
  g.fillStyle(0x1a1f1c, 1);
  g.fillCircle(x + 9.5, y - 6, 1.2);
}

function drawSquirrel(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(0x8c7a6b, 1);
  g.fillCircle(x - 9, y - 8, 7.5);
  g.fillCircle(x - 11, y - 1, 6.5);
  g.fillStyle(0x9e8c7b, 1);
  g.fillEllipse(x, y, 16, 13);
  g.fillStyle(0xe8dfd1, 1);
  g.fillEllipse(x + 3, y + 2, 8, 8);
  g.fillStyle(0x9e8c7b, 1);
  g.fillCircle(x + 7, y - 6, 5.5);
  g.fillTriangle(x + 4, y - 10, x + 7, y - 15, x + 9, y - 10);
  g.fillStyle(0x1f2421, 1);
  g.fillCircle(x + 9, y - 7, 1.3);
  g.fillStyle(0xb97b32, 1);
  g.fillCircle(x + 9, y + 2, 3);
  g.fillStyle(0x634124, 1);
  g.fillEllipse(x + 9, y, 6, 3);
}

function drawRabbit(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - 11, y + 1, 4.5);
  g.fillStyle(0xb89674, 1);
  g.fillEllipse(x, y + 1, 20, 14);
  g.fillStyle(0xe8d9c5, 1);
  g.fillEllipse(x + 2, y + 4, 12, 7);
  g.fillStyle(0xb89674, 1);
  g.fillCircle(x + 8, y - 5, 6.5);
  g.fillEllipse(x + 5, y - 14, 4, 11);
  g.fillEllipse(x + 10, y - 14, 4, 11);
  g.fillStyle(0xf2b5b5, 0.9);
  g.fillEllipse(x + 10, y - 14, 2, 7);
  g.fillStyle(0x1f2421, 1);
  g.fillCircle(x + 10.5, y - 6, 1.3);
}

function drawMonarch(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const flap = reducedMotion ? 1 : 0.62 + Math.abs(Math.sin(timeSec * 9)) * 0.45;
  g.fillStyle(0xf47c20, 0.96);
  g.fillEllipse(x - 7 * flap, y - 2, 12 * flap, 9);
  g.fillEllipse(x + 7 * flap, y - 2, 12 * flap, 9);
  g.fillEllipse(x - 5 * flap, y + 4, 8 * flap, 6);
  g.fillEllipse(x + 5 * flap, y + 4, 8 * flap, 6);
  g.lineStyle(1.4, 0x1e1b18, 0.95);
  g.strokeEllipse(x - 7 * flap, y - 2, 12 * flap, 9);
  g.strokeEllipse(x + 7 * flap, y - 2, 12 * flap, 9);
  g.fillStyle(0x1e1b18, 1);
  g.fillEllipse(x, y, 3, 10);
}

function drawBoxTurtle(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(0x6b7f3e, 1);
  g.fillCircle(x - 9, y + 4, 3.2);
  g.fillCircle(x + 8, y + 4, 3.2);
  g.fillStyle(0xe88b2e, 1);
  g.fillCircle(x + 13, y - 1, 4.2);
  g.fillStyle(0x1a1f1c, 1);
  g.fillCircle(x + 14.5, y - 2, 1.1);
  g.fillStyle(0x4a3420, 1);
  g.fillEllipse(x, y, 24, 16);
  g.fillStyle(0xf2b73b, 0.95);
  g.fillCircle(x - 5, y - 2, 2.5);
  g.fillCircle(x + 1, y - 4, 2.8);
  g.fillCircle(x + 6, y - 1, 2.3);
  g.fillCircle(x - 1, y + 2, 2.4);
  g.lineStyle(1.5, 0x2c1e12, 0.85);
  g.strokeEllipse(x, y, 24, 16);
}

function drawRedWolf(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(0xa65432, 1);
  g.fillEllipse(x - 18, y - 3, 14, 7);
  g.fillStyle(0x3a261c, 0.85);
  g.fillCircle(x - 23, y - 4, 3);
  g.fillStyle(0x8f4729, 1);
  g.fillRoundedRect(x - 10, y + 2, 4, 10, 2);
  g.fillRoundedRect(x - 3, y + 3, 4, 9, 2);
  g.fillRoundedRect(x + 6, y + 2, 4, 10, 2);
  g.fillStyle(0xb55d37, 1);
  g.fillEllipse(x, y - 2, 28, 15);
  g.fillStyle(0xeedcc5, 1);
  g.fillEllipse(x + 10, y - 1, 10, 9);
  g.fillStyle(0xb55d37, 1);
  g.fillCircle(x + 15, y - 9, 7);
  g.fillTriangle(x + 10, y - 14, x + 12, y - 22, x + 16, y - 15);
  g.fillTriangle(x + 15, y - 14, x + 18, y - 21, x + 20, y - 14);
  g.fillStyle(0xeedcc5, 1);
  g.fillEllipse(x + 21, y - 8, 8, 4.5);
  g.fillStyle(0x231915, 1);
  g.fillCircle(x + 24, y - 8.5, 1.5);
  g.fillStyle(0xf5b82e, 1);
  g.fillCircle(x + 17.5, y - 10, 1.4);
}
