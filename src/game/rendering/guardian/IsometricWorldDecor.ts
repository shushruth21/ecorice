import type Phaser from 'phaser';
import {
  ECORISE_WORLD_HEIGHT,
  ECORISE_WORLD_WIDTH,
} from '../../../content/data/ecoRiseWorld';
import type {
  EcoRiseObstacleKind,
  EcoRiseTreeSpec,
  RestorationSpaceSpec,
  WoodlandZoneSpec,
} from '../../../content/schemas/ecoRiseContentSchema';
import {
  evaluateEcoRiseTreeGrowth,
  getEffectiveWaterCooldownMs,
  type EcoRisePlantedTree,
} from '../../../simulation/ecorise';
import type { EcoRiseTool } from '../../../store/ecoRiseStore';

const STREAM_POINTS: ReadonlyArray<readonly [number, number]> = [
  [1020, 40],
  [1080, 320],
  [1180, 640],
  [1320, 960],
  [1390, 1270],
  [1540, 1480],
  [1880, 1510],
  [2190, 1340],
  [2480, 1210],
  [2760, 1310],
];

/**
 * Draws the static wide freeform 6-zone landscape woodland (2800 × 1760).
 * Cached on a dedicated Graphics layer and redrawn ONLY when lushness tier or outpost state changes.
 */
export function drawStaticWoodlandWorld(
  g: Phaser.GameObjects.Graphics,
  options: {
    readonly lushness: number;
    readonly outpostRestored: boolean;
    readonly zones: readonly WoodlandZoneSpec[];
  },
): void {
  const { lushness, outpostRestored, zones } = options;

  // 1. Soft Canopy Edge Framing Shadows around outer map borders
  g.fillStyle(0x163322, 0.22);
  g.fillRect(0, 0, ECORISE_WORLD_WIDTH, 70);
  g.fillRect(0, ECORISE_WORLD_HEIGHT - 70, ECORISE_WORLD_WIDTH, 70);
  g.fillRect(0, 0, 75, ECORISE_WORLD_HEIGHT);
  g.fillRect(ECORISE_WORLD_WIDTH - 75, 0, 75, ECORISE_WORLD_HEIGHT);

  // 2. Interconnected Winding Earthen Woodland Footpaths (Looping smoothly through all 6 zones!)
  const drawTrailCurve = (points: ReadonlyArray<readonly [number, number]>) => {
    g.lineStyle(54, 0xa88a63, 0.32);
    g.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.strokePath();

    g.lineStyle(28, 0xcab087, 0.34);
    g.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.strokePath();
  };

  // Northern Loop: Forest Edge -> Wildflower Glade -> Oak Ridge
  drawTrailCurve([
    [420, 340],
    [540, 510],
    [930, 560],
    [1380, 480],
    [1820, 540],
    [2240, 490],
  ]);
  // Southern Loop: Fern Hollow -> Creekside Refuge -> Deep Woodland Sanctuary
  drawTrailCurve([
    [520, 1260],
    [940, 1300],
    [1390, 1220],
    [1820, 1290],
    [2260, 1240],
  ]);
  // Natural north-south woodland connectors
  drawTrailCurve([
    [490, 540],
    [460, 910],
    [520, 1260],
  ]);
  drawTrailCurve([
    [1390, 490],
    [1420, 880],
    [1390, 1230],
  ]);
  drawTrailCurve([
    [2240, 500],
    [2210, 890],
    [2260, 1250],
  ]);

  // 3. Woodland Stream + Creekside Pond + Sanctuary Spring Pond (static base)
  const bankColor = lushness >= 0.4 ? 0x4b7746 : 0x73634a;
  const waterOuter = lushness >= 0.4 ? 0x2682a8 : 0x5c6f68;
  const waterInner = lushness >= 0.4 ? 0x67c8e8 : 0x7a8a80;

  g.lineStyle(84, bankColor, 0.42);
  g.beginPath();
  STREAM_POINTS.forEach(([sx, sy], i) => (i === 0 ? g.moveTo(sx, sy) : g.lineTo(sx, sy)));
  g.strokePath();

  g.lineStyle(52, waterOuter, 0.8);
  g.beginPath();
  STREAM_POINTS.forEach(([sx, sy], i) => (i === 0 ? g.moveTo(sx, sy) : g.lineTo(sx, sy)));
  g.strokePath();

  g.lineStyle(28, waterInner, 0.72);
  g.beginPath();
  STREAM_POINTS.forEach(([sx, sy], i) =>
    i === 0 ? g.moveTo(sx - 3, sy) : g.lineTo(sx - 3, sy),
  );
  g.strokePath();

  // Creekside Refuge Clear Basking Pond & Deep Woodland Spring Pond (static bases)
  drawWoodlandPondStatic(g, 1390, 1285, 132, 68, waterOuter, waterInner);
  drawWoodlandPondStatic(g, 2295, 1265, 118, 62, waterOuter, waterInner);

  // Cozy Wooden Footbridge over Creekside Refuge Stream
  drawWoodenFootbridge(g, 1250, 885);

  // 4. Natural Terrain Features & Boundaries for All 6 Connected Zones
  for (const zone of zones) {
    drawZoneBiomeDetails(g, zone, lushness);
  }

  // 5. Outpost Split-Rail Fences & Trailhead Signboard in Forest Edge
  drawSplitRailFence(g, 275, 365, 345, 392, outpostRestored);
  drawSplitRailFence(g, 505, 392, 585, 360, outpostRestored);
  drawTrailSign(g, 710, 468, lushness >= 0.25);
}

/**
 * Lightweight animated shimmer drawn on the dynamic water overlay without redrawing static world terrain.
 */
export function drawDynamicWaterShimmer(
  g: Phaser.GameObjects.Graphics,
  options: {
    readonly lushness: number;
    readonly timeSec: number;
    readonly reducedMotion: boolean;
  },
): void {
  const { lushness, timeSec, reducedMotion } = options;
  const rippleShift = reducedMotion ? 0 : (timeSec * 28) % 60;
  g.lineStyle(2.2, 0xe8f9ff, lushness >= 0.3 ? 0.68 : 0.28);
  for (let i = 0; i < STREAM_POINTS.length - 1; i += 1) {
    const p1 = STREAM_POINTS[i];
    const p2 = STREAM_POINTS[i + 1];
    if (!p1 || !p2) continue;
    const t = 0.25 + (rippleShift / 60) * 0.5;
    const rx = p1[0] + (p2[0] - p1[0]) * t;
    const ry = p1[1] + (p2[1] - p1[1]) * t;
    g.beginPath();
    g.moveTo(rx - 10, ry - 2);
    g.lineTo(rx + 10, ry + 3);
    g.strokePath();
  }

  const pulse = reducedMotion ? 1 : 0.7 + Math.sin(timeSec * 2.2) * 0.25;
  g.lineStyle(1.8, 0xe8f9ff, 0.52 * pulse);
  g.strokeEllipse(1380, 1281, 132 * 0.9 * pulse, 68 * 0.75 * pulse);
  g.strokeEllipse(2285, 1261, 118 * 0.9 * pulse, 62 * 0.75 * pulse);
}

/**
 * Draws all 60 organic woodland restoration spaces across the 6 zones:
 * - Uncleared space: natural obstacle (brush, stump, rocks, fallen_wood) requiring free Shovel
 * - Cleared space: rich 3/4 isometric tilled soil bed (darkens temporarily when watered)
 */
export function drawLandscapeRestorationSpaces(
  g: Phaser.GameObjects.Graphics,
  options: {
    readonly plots: readonly RestorationSpaceSpec[];
    readonly clearedPlotIds: readonly string[];
    readonly plantedTrees: readonly EcoRisePlantedTree[];
    readonly selectedTool: EcoRiseTool;
    readonly selectedPlotId: string | null;
    readonly hoveredPlotId: string | null;
    readonly nowMs: number;
    readonly timeSec: number;
    readonly reducedMotion: boolean;
  },
): void {
  const {
    plots,
    clearedPlotIds,
    plantedTrees,
    selectedTool,
    selectedPlotId,
    hoveredPlotId,
    nowMs,
    timeSec,
    reducedMotion,
  } = options;

  const clearedSet = new Set(clearedPlotIds);
  const plantedById = new Map(plantedTrees.map((t) => [t.spaceId, t]));

  for (const plot of plots) {
    const px = plot.worldX;
    const py = plot.worldY;
    const s = plot.scale;
    const hw = 40 * s;
    const hh = 20 * s;
    const tree = plantedById.get(plot.id);
    const isCleared = clearedSet.has(plot.id) || Boolean(tree);
    const isSelected = selectedPlotId === plot.id;
    const isHovered = hoveredPlotId === plot.id;

    // 1. Natural obstacle awaiting the free Shovel
    if (!isCleared) {
      g.fillStyle(0x4c4030, 0.3);
      g.fillEllipse(px, py + 3 * s, hw * 1.7, hh * 1.6);

      drawPlotObstacle(g, px, py, s, plot.obstacle);

      if (selectedTool.kind === 'shovel' || isSelected || isHovered) {
        const pulse = reducedMotion
          ? 0.9
          : 0.62 + Math.sin(timeSec * 4.4 + plot.index) * 0.28;
        const strokeColor = isSelected ? 0xffd166 : isHovered ? 0xffffff : 0xf4b942;
        g.lineStyle(isSelected ? 3 : 2.1, strokeColor, pulse);
        strokeIsoDiamond(g, px, py, hw + 3 * s, hh + 2 * s);
      }
      continue;
    }

    // 2. Cleared plantable space (empty or planted)
    const freshlyWatered =
      tree?.lastWateredAtMs !== null &&
      tree?.lastWateredAtMs !== undefined &&
      nowMs - tree.lastWateredAtMs < 6_000;

    // Soft ambient shadow
    g.fillStyle(0x162418, 0.26);
    drawIsoDiamond(g, px, py + 4 * s, hw + 4 * s, hh + 3 * s);

    // Rich 3/4 soil bed (darkens when freshly watered!)
    const outerSoil = freshlyWatered ? 0x352010 : 0x5c3c24;
    const innerSoil = freshlyWatered ? 0x452b16 : 0x734d30;
    g.fillStyle(outerSoil, 0.96);
    drawIsoDiamond(g, px, py, hw, hh);
    g.fillStyle(innerSoil, 0.95);
    drawIsoDiamond(g, px, py - 1 * s, hw - 4.5 * s, hh - 2.5 * s);

    if (freshlyWatered) {
      g.fillStyle(0x63c5e8, 0.24);
      drawIsoDiamond(g, px, py - 1 * s, hw - 8 * s, hh - 4.5 * s);
    }

    // Subtle hand-tilled earth texture lines
    g.lineStyle(1.5 * s, freshlyWatered ? 0x26160a : 0x452b18, 0.6);
    for (let f = -1; f <= 1; f += 1) {
      const off = f * 7.5 * s;
      g.beginPath();
      g.moveTo(px - hw * 0.45 + off * 0.5, py + off * 0.32 - 3 * s);
      g.lineTo(px + hw * 0.45 + off * 0.5, py + off * 0.32 + 3 * s);
      g.strokePath();
    }

    // Wooden corner stakes framing cleared spaces ready for a seed
    if (!tree) {
      g.fillStyle(0x8c633e, 0.94);
      g.fillRect(px - hw + 3 * s, py - 7 * s, 3.2 * s, 9 * s);
      g.fillRect(px + hw - 6 * s, py - 7 * s, 3.2 * s, 9 * s);
      if (selectedTool.kind === 'plant') {
        g.lineStyle(2.2, 0x74c69d, 0.8);
        strokeIsoDiamond(g, px, py, hw + 2.5 * s, hh + 1.8 * s);
      }
    }

    if (isSelected || isHovered) {
      const pulse = reducedMotion ? 1 : 0.72 + Math.sin(timeSec * 5.2) * 0.28;
      g.lineStyle(isSelected ? 3 : 2.4, isSelected ? 0xffd166 : 0xffffff, pulse);
      strokeIsoDiamond(g, px, py, hw + 5 * s, hh + 3.5 * s);
    }
  }
}

/**
 * Draws:
 * - Warm golden-hour diagonal sunlight beams across visible camera region
 * - Bright floating water-drop prompt above ready trees
 * - Clear circular water-and-clock 30-second countdown ring while waiting
 * - Care progress bar beneath each growing tree
 * - Luminous golden canopy halo & sparkles on mature Conservation/Special trees
 */
export function drawTreeCareOverlaysAndSunbeams(
  g: Phaser.GameObjects.Graphics,
  options: {
    readonly viewLeft: number;
    readonly viewTop: number;
    readonly viewWidth: number;
    readonly viewHeight: number;
    readonly lushness: number;
    readonly nowMs: number;
    readonly speedMultiplier: number;
    readonly timeSec: number;
    readonly reducedMotion: boolean;
    readonly plotsById: Readonly<Record<string, RestorationSpaceSpec>>;
    readonly treesById: Readonly<Record<string, EcoRiseTreeSpec>>;
    readonly plantedTrees: readonly EcoRisePlantedTree[];
  },
): void {
  const {
    viewLeft,
    viewTop,
    viewWidth,
    viewHeight,
    lushness,
    nowMs,
    speedMultiplier,
    timeSec,
    reducedMotion,
    plotsById,
    treesById,
    plantedTrees,
  } = options;

  // 1. Warm diagonal golden-hour sunbeams across active camera view
  if (lushness >= 0.22) {
    const rayAlpha = Math.min(0.11, (lushness - 0.18) * 0.11);
    const drift = reducedMotion ? 0 : Math.sin(timeSec * 0.45) * 14;
    for (let i = 0; i < 3; i += 1) {
      const topX = viewLeft + viewWidth * (0.52 + i * 0.19) + drift;
      g.fillStyle(0xfff1bf, rayAlpha);
      g.fillTriangle(
        topX,
        viewTop,
        topX + 78,
        viewTop,
        topX - viewWidth * 0.26,
        viewTop + viewHeight,
      );
    }
  }

  const fullCooldownMs = getEffectiveWaterCooldownMs(speedMultiplier);

  // 2. Tree growth progress bars, water-ready drops, circular cooldown arcs & Special Tree glow
  for (const tree of plantedTrees) {
    const plot = plotsById[tree.spaceId];
    const spec = treesById[tree.speciesId];
    if (!plot || !spec) continue;

    const px = plot.worldX;
    const py = plot.worldY;
    const s = plot.scale;
    const growth = evaluateEcoRiseTreeGrowth(tree, nowMs, speedMultiplier);
    const stage = growth.stage;

    // Distinctive luminous golden-emerald aura on mature Conservation/Special trees
    if (spec.category === 'special' && growth.isMature && !tree.rescuePending) {
      const shimmer = reducedMotion
        ? 0.68
        : 0.48 + Math.sin(timeSec * 2.8 + plot.index) * 0.25;
      g.lineStyle(2.6, 0xffd166, shimmer);
      g.strokeEllipse(px, py - 44 * s, 102 * s, 72 * s);
      for (let sp = 0; sp < 4; sp += 1) {
        const ang = (Math.PI * 2 * sp) / 4 + (reducedMotion ? 0 : timeSec * 0.75);
        const sx = px + Math.cos(ang) * 46 * s;
        const sy = py - 46 * s + Math.sin(ang) * 28 * s;
        g.fillStyle(0xfff3b0, shimmer);
        g.fillCircle(sx, sy, 3.3);
      }
    }

    if (tree.rescuePending) {
      const pulse = reducedMotion ? 0.9 : 0.68 + Math.sin(timeSec * 4.5) * 0.25;
      g.lineStyle(3, 0xf59e0b, pulse);
      g.strokeCircle(px, py - 24 * s, 32 * s);
      g.fillStyle(0xfef3c7, 0.96);
      g.fillRoundedRect(px - 18, py - 70 * s, 36, 24, 8);
      g.lineStyle(2, 0xd97706, 1);
      g.strokeRoundedRect(px - 18, py - 70 * s, 36, 24, 8);
      g.fillStyle(0xd97706, 1);
      g.fillCircle(px, py - 58 * s, 5.5);
      continue;
    }

    if (!growth.isMature) {
      const barW = 50 * s;
      const barX = px - barW / 2;
      const barY = py + 18 * s;
      g.fillStyle(0x1b2b1e, 0.72);
      g.fillRoundedRect(barX, barY, barW, 6.5, 3);
      g.fillStyle(spec.category === 'special' ? 0xffc43d : 0x52d68a, 1);
      g.fillRoundedRect(barX, barY, Math.max(5, barW * growth.progress), 6.5, 3);

      const bob = reducedMotion ? 0 : Math.sin(timeSec * 3.8 + plot.index) * 4;
      const bubbleY = py - (34 + stage * 14) * s + (growth.isWaterReady ? bob : 0);

      if (growth.isWaterReady) {
        g.fillStyle(0x162418, 0.3);
        g.fillCircle(px + 1, bubbleY + 3, 18.5);
        g.fillStyle(0x157db8, 0.98);
        g.fillCircle(px, bubbleY, 18);
        g.fillStyle(0xfaf6ee, 0.99);
        g.fillCircle(px, bubbleY, 15);
        g.fillStyle(0x1d9be0, 1);
        g.fillCircle(px, bubbleY + 3.2, 6.6);
        g.fillTriangle(
          px,
          bubbleY - 8.5,
          px - 6.4,
          bubbleY + 2.6,
          px + 6.4,
          bubbleY + 2.6,
        );
        g.fillStyle(0xc8f4ff, 0.92);
        g.fillEllipse(px - 2.2, bubbleY + 1.5, 3.2, 4.8);
      } else {
        const fraction = Math.max(
          0,
          Math.min(1, growth.waterCooldownRemainingMs / fullCooldownMs),
        );

        g.fillStyle(0x162418, 0.32);
        g.fillCircle(px + 1, bubbleY + 3, 21.5);
        g.fillStyle(0x1f3328, 0.95);
        g.fillCircle(px, bubbleY, 21);
        g.fillStyle(0xfaf6ee, 0.97);
        g.fillCircle(px, bubbleY, 17);

        g.lineStyle(3.8, 0xd8e2dc, 0.95);
        g.strokeCircle(px, bubbleY, 18.5);

        const startAngle = -Math.PI / 2;
        const endAngle = startAngle + Math.PI * 2 * fraction;
        g.lineStyle(3.8, 0x2692c9, 1);
        g.beginPath();
        g.arc(px, bubbleY, 18.5, startAngle, endAngle, false);
        g.strokePath();

        // Mini water drop
        const dx = px - 5.2;
        const dy = bubbleY + 1;
        g.fillStyle(0x2692c9, 0.95);
        g.fillCircle(dx, dy + 2, 3.6);
        g.fillTriangle(dx, dy - 5, dx - 3.6, dy + 1.5, dx + 3.6, dy + 1.5);

        // Mini clock face
        const cx = px + 5.6;
        const cy = bubbleY + 0.5;
        g.fillStyle(0xfff4d6, 1);
        g.fillCircle(cx, cy, 5.2);
        g.lineStyle(1.4, 0x5c4223, 1);
        g.strokeCircle(cx, cy, 5.2);
        g.lineStyle(1.3, 0x2c1e12, 1);
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx, cy - 3.2);
        g.moveTo(cx, cy);
        g.lineTo(cx + 2.6, cy + 1);
        g.strokePath();
      }
    }
  }
}

function drawWoodlandPondStatic(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  outer: number,
  inner: number,
): void {
  g.fillStyle(0x4b7746, 0.45);
  g.fillEllipse(cx, cy, rx * 2.18, ry * 2.2);
  g.fillStyle(outer, 0.86);
  g.fillEllipse(cx, cy, rx * 2, ry * 2);
  g.fillStyle(inner, 0.72);
  g.fillEllipse(cx - 8, cy - 5, rx * 1.45, ry * 1.38);

  // Lily pads
  g.fillStyle(0x3a8c52, 0.85);
  g.fillCircle(cx + rx * 0.42, cy - ry * 0.25, 10);
  g.fillCircle(cx - rx * 0.48, cy + ry * 0.22, 8);
}

function drawWoodenFootbridge(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
): void {
  g.fillStyle(0x162418, 0.28);
  g.fillRoundedRect(cx - 52, cy - 16, 106, 40, 8);
  g.fillStyle(0x7c502b, 1);
  g.fillRoundedRect(cx - 54, cy - 20, 108, 36, 6);
  g.lineStyle(2, 0x4d3118, 0.85);
  for (let p = -40; p <= 40; p += 16) {
    g.beginPath();
    g.moveTo(cx + p, cy - 20);
    g.lineTo(cx + p, cy + 16);
    g.strokePath();
  }
  // Wooden side rails
  g.fillStyle(0xa87544, 1);
  g.fillRoundedRect(cx - 56, cy - 24, 112, 6, 3);
  g.fillRoundedRect(cx - 56, cy + 12, 112, 6, 3);
}

function drawZoneBiomeDetails(
  g: Phaser.GameObjects.Graphics,
  zone: WoodlandZoneSpec,
  lushness: number,
): void {
  const { centerX: cx, centerY: cy, id } = zone;
  g.fillStyle(zone.terrainTint, 0.16);
  g.fillEllipse(cx, cy, 820, 560);

  if (id === 'fern_hollow') {
    for (let i = 0; i < 16; i += 1) {
      const fx = cx - 340 + ((i * 113) % 690);
      const fy = cy - 220 + ((i * 89) % 440);
      drawFernCluster(g, fx, fy, 0x2f7d47);
    }
    // Natural mossy log boundary between Forest Edge & Fern Hollow
    g.fillStyle(0x5c3d24, 0.9);
    g.fillRoundedRect(cx - 180, cy - 295, 110, 18, 8);
    g.fillStyle(0x4b8f52, 0.85);
    g.fillEllipse(cx - 135, cy - 292, 46, 9);
  } else if (id === 'wildflower_glade') {
    for (let i = 0; i < 34; i += 1) {
      const wx = cx - 350 + ((i * 97) % 700);
      const wy = cy - 230 + ((i * 71) % 460);
      const petal = i % 3 === 0 ? 0xf7d046 : i % 3 === 1 ? 0xc084fc : 0xfff5e6;
      g.fillStyle(petal, 0.65 + lushness * 0.32);
      g.fillCircle(wx, wy, 4.4);
      g.fillStyle(0x3a7d44, 0.6);
      g.fillEllipse(wx, wy + 5, 10, 4);
    }
  } else if (id === 'oak_ridge') {
    // Granite boulder outcrops & natural ridge stones
    for (let i = 0; i < 12; i += 1) {
      const rx = cx - 330 + ((i * 127) % 680);
      const ry = cy - 225 + ((i * 93) % 450);
      g.fillStyle(0x5e6661, 0.84);
      g.fillEllipse(rx, ry, 42, 22);
      g.fillStyle(0x8a938d, 0.9);
      g.fillEllipse(rx - 4, ry - 4, 28, 12);
      g.fillStyle(0x4f8d52, 0.72);
      g.fillEllipse(rx + 8, ry - 5, 14, 6);
    }
  } else if (id === 'creekside_refuge') {
    // Stepping stones, mossy basking log for Eastern Box Turtle & reeds
    g.fillStyle(0x5c3d24, 0.92);
    g.fillRoundedRect(cx - 125, cy + 58, 72, 16, 7);
    g.fillStyle(0x4d8f52, 0.85);
    g.fillEllipse(cx - 95, cy + 60, 34, 8);
    for (let i = 0; i < 10; i += 1) {
      const rx = cx - 260 + i * 62;
      const ry = cy + 120 + (i % 2) * 55;
      g.fillStyle(0x7c8782, 0.85);
      g.fillEllipse(rx, ry, 22, 12);
    }
  } else if (id === 'deep_woodland_sanctuary') {
    for (let i = 0; i < 14; i += 1) {
      const fx = cx - 330 + ((i * 107) % 680);
      const fy = cy - 225 + ((i * 79) % 450);
      drawFernCluster(g, fx, fy, 0x246b42);
      if (i % 2 === 0) {
        g.fillStyle(0xffe066, 0.24 + lushness * 0.25);
        g.fillCircle(fx + 14, fy - 6, 9);
      }
    }
  }
}

function drawFernCluster(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  color: number,
): void {
  g.fillStyle(color, 0.84);
  g.fillEllipse(x - 10, y - 3, 18, 6);
  g.fillEllipse(x + 10, y - 3, 18, 6);
  g.fillEllipse(x, y - 8, 12, 14);
  g.fillStyle(0x6bbf72, 0.7);
  g.fillEllipse(x, y - 9, 7, 9);
}

function drawPlotObstacle(
  g: Phaser.GameObjects.Graphics,
  px: number,
  py: number,
  s: number,
  obstacle: EcoRiseObstacleKind,
): void {
  switch (obstacle) {
    case 'brush':
      g.fillStyle(0x4a5e35, 1);
      g.fillEllipse(px - 11 * s, py - 3 * s, 26 * s, 18 * s);
      g.fillEllipse(px + 12 * s, py - 1 * s, 24 * s, 16 * s);
      g.fillStyle(0x637843, 1);
      g.fillEllipse(px, py - 9 * s, 28 * s, 20 * s);
      g.lineStyle(2 * s, 0x4f3822, 0.85);
      g.beginPath();
      g.moveTo(px - 16 * s, py + 4 * s);
      g.lineTo(px + 14 * s, py - 11 * s);
      g.moveTo(px - 12 * s, py - 10 * s);
      g.lineTo(px + 15 * s, py + 3 * s);
      g.strokePath();
      break;
    case 'rocks':
      g.fillStyle(0x5b635e, 1);
      g.fillEllipse(px - 9 * s, py + 1 * s, 26 * s, 16 * s);
      g.fillStyle(0x7c857f, 1);
      g.fillEllipse(px + 8 * s, py - 4 * s, 24 * s, 16 * s);
      g.fillStyle(0x9ca69f, 0.9);
      g.fillEllipse(px + 5 * s, py - 7 * s, 14 * s, 8 * s);
      g.fillStyle(0x528f52, 0.82);
      g.fillEllipse(px - 10 * s, py - 3 * s, 11 * s, 5 * s);
      break;
    case 'fallen_wood':
      g.fillStyle(0x593a22, 1);
      g.fillRoundedRect(px - 24 * s, py - 8 * s, 48 * s, 15 * s, 7);
      g.fillStyle(0x7c5334, 1);
      g.fillRoundedRect(px - 22 * s, py - 7 * s, 40 * s, 7 * s, 4);
      g.fillStyle(0xc9a57a, 1);
      g.fillEllipse(px + 21 * s, py - 0.5 * s, 9 * s, 13 * s);
      g.fillStyle(0x4c8f4f, 0.85);
      g.fillEllipse(px - 5 * s, py - 7 * s, 18 * s, 6 * s);
      break;
    case 'stump':
      g.fillStyle(0x5e412c, 1);
      g.fillRoundedRect(px - 12 * s, py - 11 * s, 24 * s, 17 * s, 5);
      g.fillStyle(0xc8a47b, 1);
      g.fillEllipse(px, py - 10 * s, 24 * s, 10 * s);
      g.lineStyle(1.4, 0x7c583c, 0.78);
      g.strokeEllipse(px, py - 10 * s, 13 * s, 5 * s);
      break;
  }
}

function drawIsoDiamond(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): void {
  g.beginPath();
  g.moveTo(cx, cy - hh);
  g.lineTo(cx + hw, cy);
  g.lineTo(cx, cy + hh);
  g.lineTo(cx - hw, cy);
  g.closePath();
  g.fillPath();
}

function strokeIsoDiamond(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): void {
  g.beginPath();
  g.moveTo(cx, cy - hh);
  g.lineTo(cx + hw, cy);
  g.lineTo(cx, cy + hh);
  g.lineTo(cx - hw, cy);
  g.closePath();
  g.strokePath();
}

function drawSplitRailFence(
  g: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  intact: boolean,
): void {
  const posts = 4;
  const woodDark = intact ? 0x6b4423 : 0x59483b;
  const woodLight = intact ? 0xb57b45 : 0x85705d;

  g.lineStyle(4, woodDark, 0.92);
  g.beginPath();
  g.moveTo(x1, y1 - 8);
  g.lineTo(x2, y2 - (intact ? 8 : 3));
  g.moveTo(x1, y1 - 15);
  g.lineTo(intact ? x2 : (x1 + x2) * 0.52, intact ? y2 - 15 : (y1 + y2) * 0.5 - 6);
  g.strokePath();

  g.lineStyle(2.2, woodLight, 0.95);
  g.beginPath();
  g.moveTo(x1, y1 - 9);
  g.lineTo(x2, y2 - (intact ? 9 : 4));
  g.strokePath();

  for (let i = 0; i < posts; i += 1) {
    const t = i / (posts - 1);
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    g.fillStyle(0x162418, 0.25);
    g.fillEllipse(px + 2, py + 2, 8, 4);
    g.fillStyle(woodDark, 1);
    g.fillRoundedRect(px - 2.5, py - 19, 5, 20, 1.5);
    g.fillStyle(woodLight, 1);
    g.fillRect(px - 1.5, py - 18, 2, 16);
  }
}

function drawTrailSign(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  restored: boolean,
): void {
  g.fillStyle(0x162418, 0.24);
  g.fillEllipse(x + 2, y + 4, 24, 9);
  if (!restored) {
    g.fillStyle(0x634a35, 1);
    g.fillRoundedRect(x - 14, y - 5, 24, 8, 2);
    g.fillStyle(0x8c6d51, 1);
    g.fillRoundedRect(x - 10, y - 12, 18, 9, 2);
    return;
  }
  g.fillStyle(0x5e3b1e, 1);
  g.fillRect(x - 10, y - 18, 3.5, 20);
  g.fillRect(x + 6.5, y - 18, 3.5, 20);
  g.fillStyle(0x9c6639, 1);
  g.fillRoundedRect(x - 14, y - 28, 28, 15, 3);
  g.fillStyle(0xfaf6ee, 0.92);
  g.fillRoundedRect(x - 11, y - 25, 22, 9, 2);
  g.fillStyle(0x2d6a4f, 1);
  g.fillCircle(x, y - 20.5, 3.2);
}
