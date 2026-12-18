import type Phaser from 'phaser';

export interface CreekSamplePoint {
  readonly x: number;
  readonly y: number;
  readonly tx: number;
  readonly ty: number;
  readonly nx: number;
  readonly ny: number;
  readonly halfWidth: number;
  readonly t: number;
}

export interface CascadePoint {
  readonly x: number;
  readonly y: number;
  readonly nx: number;
  readonly ny: number;
  readonly tx: number;
  readonly ty: number;
  readonly width: number;
}

interface StreamBoulder {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly tx: number;
  readonly ty: number;
}

const RAW_CREEK_CONTROL_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [930, -20, 28],
  [945, 130, 30],
  [975, 310, 32],
  [1015, 495, 27], // Upper Rock Cascade (west of gp_31/gp_35)
  [1090, 690, 33],
  [1245, 875, 31], // Footbridge Crossing
  [1345, 1085, 28], // Lower Mossy Cascade
  [1390, 1265, 38], // Creekside Refuge Pool
  [1585, 1425, 32],
  [1845, 1470, 31],
  [2065, 1395, 29],
  [2170, 1210, 29], // Curves gracefully north of gp_56 & south of gp_52
  [2295, 1245, 33], // Deep Woodland Spring Pool
  [2475, 1185, 31],
  [2795, 1265, 30],
];

const PONDS: ReadonlyArray<{
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
}> = [
  { x: 1390, y: 1265, rx: 94, ry: 52 },
  { x: 2295, y: 1245, rx: 82, ry: 46 },
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildSmoothCreekSamples(): {
  readonly samples: readonly CreekSamplePoint[];
  readonly cascades: readonly CascadePoint[];
  readonly boulders: readonly StreamBoulder[];
} {
  const pts = RAW_CREEK_CONTROL_POINTS;
  const raw: Array<{ x: number; y: number; hw: number }> = [];
  const subSteps = 9;

  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)] ?? pts[0];
    const p1 = pts[i] ?? pts[0];
    const p2 = pts[i + 1] ?? pts[pts.length - 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)] ?? pts[pts.length - 1];
    if (!p0 || !p1 || !p2 || !p3) continue;

    for (let s = 0; s < subSteps; s += 1) {
      const u = s / subSteps;
      const x = catmullRom(p0[0], p1[0], p2[0], p3[0], u);
      const y = catmullRom(p0[1], p1[1], p2[1], p3[1], u);
      const hw = catmullRom(p0[2], p1[2], p2[2], p3[2], u);
      raw.push({ x, y, hw: Math.max(22, Math.min(54, hw)) });
    }
  }
  const last = pts[pts.length - 1];
  if (last) raw.push({ x: last[0], y: last[1], hw: last[2] });

  const samples: CreekSamplePoint[] = raw.map((curr, i) => {
    const prev = raw[Math.max(0, i - 1)] ?? curr;
    const next = raw[Math.min(raw.length - 1, i + 1)] ?? curr;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    return {
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx,
      ny,
      halfWidth: curr.hw,
      t: i / Math.max(1, raw.length - 1),
    };
  });

  // Natural rock cascades at indices corresponding to control points 3 and 6
  const cascadeIndices = [27, 54];
  const cascades: CascadePoint[] = [];
  for (const idx of cascadeIndices) {
    const s = samples[idx];
    if (!s) continue;
    cascades.push({
      x: s.x,
      y: s.y,
      nx: s.nx,
      ny: s.ny,
      tx: s.tx,
      ty: s.ty,
      width: s.halfWidth * 1.9,
    });
  }

  // In-stream mossy boulders creating natural flow wakes
  const boulderSpecs: ReadonlyArray<{
    idx: number;
    side: number;
    rx: number;
    ry: number;
  }> = [
    { idx: 14, side: -0.42, rx: 14, ry: 9 },
    { idx: 33, side: 0.45, rx: 16, ry: 10 },
    { idx: 48, side: -0.35, rx: 13, ry: 8 },
    { idx: 68, side: 0.38, rx: 15, ry: 10 },
    { idx: 82, side: -0.4, rx: 17, ry: 11 },
    { idx: 96, side: 0.36, rx: 14, ry: 9 },
  ];
  const boulders: StreamBoulder[] = [];
  for (const b of boulderSpecs) {
    const s = samples[b.idx];
    if (!s) continue;
    boulders.push({
      x: s.x + s.nx * s.halfWidth * b.side,
      y: s.y + s.ny * s.halfWidth * b.side,
      rx: b.rx,
      ry: b.ry,
      tx: s.tx,
      ty: s.ty,
    });
  }

  return { samples, cascades, boulders };
}

const CREEK_DATA = buildSmoothCreekSamples();

export function getCreekSplineSamples(): readonly CreekSamplePoint[] {
  return CREEK_DATA.samples;
}

export function getDistanceToWater(x: number, y: number): number {
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < CREEK_DATA.samples.length; i += 2) {
    const s = CREEK_DATA.samples[i];
    if (!s) continue;
    const d = Math.hypot(x - s.x, y - s.y) - s.halfWidth;
    if (d < minDist) minDist = d;
  }
  for (const pond of PONDS) {
    const nx = (x - pond.x) / pond.rx;
    const ny = (y - pond.y) / pond.ry;
    const ellipDist = (Math.hypot(nx, ny) - 1) * Math.min(pond.rx, pond.ry);
    if (ellipDist < minDist) minDist = ellipDist;
  }
  return minDist;
}

function strokeRibbon(
  g: Phaser.GameObjects.Graphics,
  samples: readonly CreekSamplePoint[],
  widthMult: number,
  color: number,
  alpha: number,
  offsetNormal = 0,
): void {
  if (samples.length < 2) return;
  g.fillStyle(color, alpha);
  g.beginPath();
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    if (!s) continue;
    const w = s.halfWidth * widthMult;
    const px = s.x + s.nx * (w + offsetNormal);
    const py = s.y + s.ny * (w + offsetNormal);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const s = samples[i];
    if (!s) continue;
    const w = s.halfWidth * widthMult;
    const px = s.x - s.nx * (w - offsetNormal);
    const py = s.y - s.ny * (w - offsetNormal);
    g.lineTo(px, py);
  }
  g.closePath();
  g.fillPath();
}

function drawNaturalPondStatic(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lushness: number,
): void {
  const bankMoss = lushness >= 0.35 ? 0x3b6c40 : 0x675b45;
  const shallowCol = lushness >= 0.35 ? 0x43a8be : 0x627a72;
  const midCol = lushness >= 0.35 ? 0x1e7496 : 0x4b615d;
  const deepCol = lushness >= 0.35 ? 0x134f6d : 0x384b49;

  // Soft mossy shoreline bank
  g.fillStyle(bankMoss, 0.5);
  g.fillEllipse(cx, cy + 4, rx * 2.26, ry * 2.34);

  // Pebble rim & shallow shoal
  g.fillStyle(0x9a8c70, 0.42);
  g.fillEllipse(cx, cy + 2, rx * 2.1, ry * 2.14);

  // Depth gradient rings
  g.fillStyle(shallowCol, 0.88);
  g.fillEllipse(cx, cy, rx * 1.98, ry * 1.98);
  g.fillStyle(midCol, 0.88);
  g.fillEllipse(cx + 3, cy + 2, rx * 1.62, ry * 1.56);
  g.fillStyle(deepCol, 0.82);
  g.fillEllipse(cx + 5, cy + 4, rx * 1.12, ry * 1.05);

  // Subtle submerged reflected canopy shade near upper bank
  g.fillStyle(0x1f533a, 0.24);
  g.fillEllipse(cx - rx * 0.22, cy - ry * 0.34, rx * 1.15, ry * 0.62);

  // Shoreline smooth stones & lush reeds
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + 0.2;
    const bx = cx + Math.cos(angle) * (rx * 1.04);
    const by = cy + Math.sin(angle) * (ry * 1.06);
    if (i % 3 === 0) {
      g.fillStyle(0x6d756c, 0.88);
      g.fillEllipse(bx, by, 18, 11);
      g.fillStyle(lushness >= 0.3 ? 0x5c8c44 : 0x80877a, 0.68);
      g.fillEllipse(bx - 2, by - 2, 11, 6);
    } else {
      // Cattails / shoreline reeds
      const reedCol = lushness >= 0.3 ? 0x3b7a42 : 0x6f754e;
      g.lineStyle(2.1, reedCol, 0.82);
      for (let r = -1; r <= 1; r += 1) {
        g.beginPath();
        g.moveTo(bx + r * 4, by + 3);
        g.lineTo(bx + r * 7, by - 13 - (i % 2) * 4);
        g.strokePath();
      }
      if (i % 2 === 0 && lushness >= 0.25) {
        g.fillStyle(0x6e4226, 0.92);
        g.fillEllipse(bx + 7, by - 13, 4, 8);
      }
    }
  }

  // Lily pads & blossoms when ecosystem is healing
  if (lushness >= 0.2) {
    const pads = [
      [cx - rx * 0.44, cy + ry * 0.12, 16],
      [cx - rx * 0.32, cy + ry * 0.26, 13],
      [cx + rx * 0.38, cy - ry * 0.14, 15],
      [cx + rx * 0.48, cy + ry * 0.1, 12],
    ] as const;
    for (const [lx, ly, r] of pads) {
      g.fillStyle(0x3a8c4a, 0.9);
      g.fillEllipse(lx, ly, r * 1.5, r * 0.95);
      g.fillStyle(0x69b864, 0.55);
      g.fillEllipse(lx - 2, ly - 1, r * 0.85, r * 0.52);
      if (lushness >= 0.45) {
        g.fillStyle(0xfef2f2, 0.95);
        g.fillCircle(lx + 1, ly - 2, 3.6);
        g.fillStyle(0xfbbf24, 0.95);
        g.fillCircle(lx + 1, ly - 2, 1.5);
      }
    }
  }
}

/**
 * Draws the static organic meandering woodland creek, layered depth channel,
 * shoreline banks, mossy boulders, rock cascade ledges, ponds, and wooden footbridge.
 * Cached on `staticWorldGraphics` so zero static water redraw occurs per frame.
 */
export function drawNaturalWaterStatic(
  g: Phaser.GameObjects.Graphics,
  lushness: number,
): void {
  const { samples, cascades, boulders } = CREEK_DATA;

  const bankMoss = lushness >= 0.35 ? 0x3f7144 : 0x6b5c46;
  const pebbleBank = lushness >= 0.35 ? 0x998b6f : 0x85755c;
  const shallowWater = lushness >= 0.35 ? 0x4ab4c8 : 0x688078;
  const midWater = lushness >= 0.35 ? 0x207ea0 : 0x516864;
  const deepChannel = lushness >= 0.35 ? 0x155675 : 0x3b504e;

  // 1. Multi-layer organic stream ribbons (bank -> pebbles -> shallow -> mid -> deep core)
  strokeRibbon(g, samples, 1.58, bankMoss, 0.44);
  strokeRibbon(g, samples, 1.24, pebbleBank, 0.48);
  strokeRibbon(g, samples, 1.05, shallowWater, 0.9);
  strokeRibbon(g, samples, 0.78, midWater, 0.88, -2);
  strokeRibbon(g, samples, 0.44, deepChannel, 0.8, 3);

  // 2. Natural ponds along Creekside Refuge & Deep Woodland Sanctuary
  for (const pond of PONDS) {
    drawNaturalPondStatic(g, pond.x, pond.y, pond.rx, pond.ry, lushness);
  }

  // 3. Rock Cascade Ledges (2 natural mini-waterfalls along the stream gradient)
  for (const cas of cascades) {
    // Upper stone shelf
    g.fillStyle(0x5d655e, 0.92);
    g.fillEllipse(cas.x - cas.tx * 7, cas.y - cas.ty * 7, cas.width * 1.12, 18);
    g.fillStyle(0x7d877c, 0.82);
    g.fillEllipse(cas.x - cas.tx * 8, cas.y - cas.ty * 9, cas.width * 0.88, 10);
    // Flanking mossy boulders framing the waterfall chute
    for (const side of [-1, 1]) {
      const bx = cas.x + cas.nx * (cas.width * 0.56 * side);
      const by = cas.y + cas.ny * (cas.width * 0.56 * side);
      g.fillStyle(0x525a54, 0.94);
      g.fillEllipse(bx, by, 28, 19);
      g.fillStyle(lushness >= 0.3 ? 0x4f8443 : 0x6d745c, 0.75);
      g.fillEllipse(bx - 2, by - 4, 18, 10);
    }
    // Plunge pool darkening directly below cascade
    g.fillStyle(deepChannel, 0.78);
    g.fillEllipse(cas.x + cas.tx * 18, cas.y + cas.ty * 18, cas.width * 1.05, 34);
  }

  // 4. In-stream boulders & riverbank stones/reeds
  for (const b of boulders) {
    g.fillStyle(0x13323e, 0.38);
    g.fillEllipse(b.x + 2, b.y + 4, b.rx * 2.1, b.ry * 2.1);
    g.fillStyle(0x6e756e, 0.94);
    g.fillEllipse(b.x, b.y, b.rx * 1.9, b.ry * 1.85);
    g.fillStyle(lushness >= 0.3 ? 0x5d9048 : 0x868c7d, 0.74);
    g.fillEllipse(b.x - 2, b.y - 3, b.rx * 1.2, b.ry * 0.95);
  }

  // Dense shoreline reeds, river pebbles & bank fern clumps along the meandering creek
  for (let i = 4; i < samples.length - 4; i += 5) {
    const s = samples[i];
    if (!s) continue;
    const side = i % 2 === 0 ? 1 : -1;
    const dist = s.halfWidth * 1.22;
    const bx = s.x + s.nx * dist * side;
    const by = s.y + s.ny * dist * side;
    // Skip right next to footbridge
    if (Math.hypot(bx - 1255, by - 875) < 75) continue;

    if (i % 10 === 4) {
      g.fillStyle(0x70776d, 0.84);
      g.fillEllipse(bx, by, 16, 10);
      g.fillStyle(lushness >= 0.3 ? 0x578942 : 0x808476, 0.65);
      g.fillEllipse(bx - 2, by - 2, 10, 5);
    } else {
      const reedCol = lushness >= 0.3 ? 0x3b7b43 : 0x6b724f;
      g.lineStyle(2, reedCol, 0.82);
      for (let k = -1; k <= 1; k += 1) {
        g.beginPath();
        g.moveTo(bx + k * 4, by + 3);
        g.lineTo(bx + k * 7, by - 12);
        g.strokePath();
      }
    }
  }

  // 5. Cozy Rustic Timber Footbridge over Creekside Refuge Stream
  drawNaturalFootbridge(g, 1245, 875);
}

function drawNaturalFootbridge(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
): void {
  // Cast shadow onto the stream beneath bridge
  g.fillStyle(0x0f2730, 0.38);
  g.fillRoundedRect(cx - 56, cy - 16, 112, 48, 8);

  // Support beams
  g.fillStyle(0x52341b, 0.96);
  g.fillRoundedRect(cx - 56, cy - 26, 112, 44, 7);

  // Individual timber deck planks
  for (let p = -44; p <= 44; p += 11) {
    g.fillStyle(p % 22 === 0 ? 0x9b6b3e : 0x8a5d34, 0.96);
    g.fillRoundedRect(cx + p - 4, cy - 23, 8.5, 38, 2);
  }

  // Timber posts & handrails
  g.lineStyle(3.5, 0x5c3a1e, 0.96);
  g.beginPath();
  g.moveTo(cx - 52, cy - 28);
  g.lineTo(cx + 52, cy - 28);
  g.moveTo(cx - 52, cy + 16);
  g.lineTo(cx + 52, cy + 16);
  g.strokePath();

  g.fillStyle(0x472a13, 1);
  for (const px of [-50, 0, 50]) {
    g.fillRect(cx + px - 3, cy - 35, 6, 12);
    g.fillRect(cx + px - 3, cy + 10, 6, 12);
  }
}

/**
 * Lightweight animated flowing water layer:
 * - Directional current streamlines gliding smoothly along the spline tangents
 * - Soft sunlight caustics & sky reflections
 * - Animated waterfall whitewater foam streaks & rising mist at both rock cascades
 * - V-shaped boulder wakes & expanding pond ripples
 */
export function drawNaturalWaterDynamic(
  g: Phaser.GameObjects.Graphics,
  options: {
    readonly lushness: number;
    readonly timeSec: number;
    readonly reducedMotion: boolean;
  },
): void {
  const { lushness, timeSec, reducedMotion } = options;
  const { samples, cascades, boulders } = CREEK_DATA;

  const flowPhase = reducedMotion ? 0.35 : (timeSec * 0.42) % 1;
  const foamAlpha = lushness >= 0.3 ? 0.72 : 0.42;
  const sheenColor = lushness >= 0.35 ? 0xd9f7ff : 0xcbdad4;

  // 1. Multi-lane directional flowing current ribbons
  const laneCount = 3;
  const ribbonCount = 26;
  for (let lane = 0; lane < laneCount; lane += 1) {
    const laneOffset = (lane - 1) * 0.38;
    const speedMult = lane === 1 ? 1.25 : 0.9;
    const alpha = lane === 1 ? foamAlpha * 0.92 : foamAlpha * 0.56;
    g.lineStyle(lane === 1 ? 2.4 : 1.7, sheenColor, alpha);

    for (let r = 0; r < ribbonCount; r += 1) {
      const u = (r / ribbonCount + flowPhase * speedMult * 0.14 + lane * 0.03) % 1;
      const idx = Math.floor(u * (samples.length - 3));
      const s0 = samples[idx];
      const s1 = samples[idx + 1];
      const s2 = samples[idx + 2];
      if (!s0 || !s1 || !s2) continue;

      g.beginPath();
      g.moveTo(
        s0.x + s0.nx * s0.halfWidth * laneOffset,
        s0.y + s0.ny * s0.halfWidth * laneOffset,
      );
      g.lineTo(
        s1.x + s1.nx * s1.halfWidth * laneOffset,
        s1.y + s1.ny * s1.halfWidth * laneOffset,
      );
      g.lineTo(
        s2.x + s2.nx * s2.halfWidth * laneOffset,
        s2.y + s2.ny * s2.halfWidth * laneOffset,
      );
      g.strokePath();
    }
  }

  // 2. Soft moving sunlight caustic glints along the creek
  for (let i = 3; i < samples.length - 3; i += 6) {
    const s = samples[i];
    if (!s) continue;
    const shimmer = reducedMotion
      ? 0.55
      : 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 3.1 + i * 0.9));
    g.fillStyle(0xffffff, shimmer * (lushness >= 0.35 ? 0.42 : 0.2));
    g.fillEllipse(
      s.x + s.nx * Math.sin(i * 2.1) * s.halfWidth * 0.35,
      s.y + s.ny * Math.sin(i * 2.1) * s.halfWidth * 0.35,
      11,
      4.5,
    );
  }

  // 3. Animated Rock Cascade Waterfalls (whitewater streaks + plunge foam + subtle mist)
  for (let c = 0; c < cascades.length; c += 1) {
    const cas = cascades[c];
    if (!cas) continue;
    const fallPhase = reducedMotion ? 0.5 : (timeSec * 2.6 + c * 0.4) % 1;

    // Cascading whitewater threads falling over the ledge
    for (let strand = -2; strand <= 2; strand += 1) {
      const lat = strand * (cas.width * 0.16);
      const sx = cas.x + cas.nx * lat;
      const sy = cas.y + cas.ny * lat;
      const dropStart = -4 + ((fallPhase + (strand + 2) * 0.17) % 1) * 14;
      g.lineStyle(3.2, 0xf0fcff, 0.84);
      g.beginPath();
      g.moveTo(sx + cas.tx * dropStart, sy + cas.ty * dropStart);
      g.lineTo(sx + cas.tx * (dropStart + 11), sy + cas.ty * (dropStart + 11));
      g.strokePath();
    }

    // Churning whitewater plunge foam rings
    const foamPulse = reducedMotion ? 1 : 0.85 + Math.sin(timeSec * 5.2 + c) * 0.18;
    const px = cas.x + cas.tx * 16;
    const py = cas.y + cas.ty * 16;
    g.fillStyle(0xe8fbff, 0.62);
    g.fillEllipse(px, py, cas.width * 0.82 * foamPulse, 13 * foamPulse);
    g.lineStyle(2, 0xffffff, 0.65);
    g.strokeEllipse(px + cas.tx * 6, py + cas.ty * 6, cas.width * 0.95 * foamPulse, 19);

    // Subtle rising cool mist veil
    g.fillStyle(0xffffff, 0.18);
    g.fillCircle(px - cas.nx * 12, py - 8 - fallPhase * 6, 14);
    g.fillCircle(px + cas.nx * 10, py - 6 - ((fallPhase + 0.5) % 1) * 6, 12);
  }

  // 4. Boulder Wake Ripples (downstream V-foam)
  for (let i = 0; i < boulders.length; i += 1) {
    const b = boulders[i];
    if (!b) continue;
    const wakePulse = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(timeSec * 4 + i * 1.4);
    const nx = -b.ty;
    const ny = b.tx;
    g.lineStyle(2, 0xe8fbff, 0.6 * wakePulse);
    g.beginPath();
    g.moveTo(b.x + b.tx * b.rx * 0.8, b.y + b.ty * b.ry * 0.8);
    g.lineTo(b.x + b.tx * (b.rx + 14) + nx * 10, b.y + b.ty * (b.ry + 14) + ny * 10);
    g.moveTo(b.x + b.tx * b.rx * 0.8, b.y + b.ty * b.ry * 0.8);
    g.lineTo(b.x + b.tx * (b.rx + 14) - nx * 10, b.y + b.ty * (b.ry + 14) - ny * 10);
    g.strokePath();
  }

  // 5. Shimmering Pond Concentric Reflections & Edge Ripples
  for (let i = 0; i < PONDS.length; i += 1) {
    const pond = PONDS[i];
    if (!pond) continue;
    const waveA = reducedMotion ? 0.75 : (timeSec * 0.35 + i * 0.45) % 1;
    const waveB = reducedMotion ? 0.45 : (timeSec * 0.35 + i * 0.45 + 0.5) % 1;

    g.lineStyle(1.8, sheenColor, (1 - waveA) * 0.55);
    g.strokeEllipse(
      pond.x - 6,
      pond.y - 2,
      pond.rx * (0.45 + waveA * 1.25),
      pond.ry * (0.45 + waveA * 1.2),
    );
    g.lineStyle(1.5, 0xffffff, (1 - waveB) * 0.42);
    g.strokeEllipse(
      pond.x + 12,
      pond.y + 4,
      pond.rx * (0.35 + waveB * 1.1),
      pond.ry * (0.35 + waveB * 1.05),
    );

    // Subtle sunlit surface glint dots
    const glint = reducedMotion ? 0.5 : 0.35 + 0.45 * Math.sin(timeSec * 2.7 + i * 2);
    g.fillStyle(0xffffff, glint * 0.5);
    g.fillEllipse(pond.x - pond.rx * 0.24, pond.y - pond.ry * 0.14, 18, 5);
    g.fillEllipse(pond.x + pond.rx * 0.18, pond.y + pond.ry * 0.12, 13, 4);
  }
}
