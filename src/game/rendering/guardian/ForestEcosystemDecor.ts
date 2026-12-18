import type Phaser from 'phaser';
import {
  ECORISE_WORLD_HEIGHT,
  ECORISE_WORLD_WIDTH,
  INITIAL_GUARDIAN_WORLD_X,
  INITIAL_GUARDIAN_WORLD_Y,
} from '../../../content/data/ecoRiseWorld';
import type { ValidatedEcoRiseWorldCatalog } from '../../../content/schemas/ecoRiseContentSchema';
import type { EcoRiseTextureKey } from '../../assets/guardianAssetManifest';
import { getDistanceToWater } from './NaturalWaterSystem';

export type DecorativeFloraKind = 'tree' | 'undergrowth' | 'fallen_log';

export interface DecorativeFloraNode {
  readonly id: string;
  readonly kind: DecorativeFloraKind;
  readonly textureKey: EcoRiseTextureKey;
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly flipX: boolean;
  readonly tint: number;
  readonly minLushness: number;
  readonly shadowRadiusX: number;
  readonly shadowRadiusY: number;
}

export interface GroundDetailNode {
  readonly kind:
    | 'grass_tuft'
    | 'moss_patch'
    | 'wildflower'
    | 'fallen_leaves'
    | 'roots'
    | 'branch'
    | 'rock_mossy'
    | 'mushroom'
    | 'stump';
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly tint: number;
  readonly minLushness: number;
}

export interface ForestEcosystemLayout {
  readonly flora: readonly DecorativeFloraNode[];
  readonly groundDetails: readonly GroundDetailNode[];
}

export const FOREST_CLEARANCE_LANDMARKS: ReadonlyArray<{
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly treeRadius: number;
  readonly shrubRadius: number;
}> = [
  { name: 'nursery', x: 195, y: 365, treeRadius: 132, shrubRadius: 96 },
  { name: 'outpost', x: 425, y: 315, treeRadius: 146, shrubRadius: 108 },
  { name: 'well', x: 640, y: 355, treeRadius: 100, shrubRadius: 72 },
  {
    name: 'guardian_spawn',
    x: INITIAL_GUARDIAN_WORLD_X,
    y: INITIAL_GUARDIAN_WORLD_Y,
    treeRadius: 92,
    shrubRadius: 64,
  },
  { name: 'footbridge', x: 1255, y: 875, treeRadius: 105, shrubRadius: 76 },
];

export const SPACE_TREE_CLEARANCE_PX = 76;
export const SPACE_SHRUB_CLEARANCE_PX = 54;

const TRAIL_POLYLINES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [420, 340],
    [540, 510],
    [930, 560],
    [1380, 480],
    [1820, 540],
    [2240, 490],
  ],
  [
    [520, 1260],
    [940, 1300],
    [1390, 1220],
    [1820, 1290],
    [2260, 1240],
  ],
  [
    [490, 540],
    [460, 910],
    [520, 1260],
  ],
  [
    [1390, 490],
    [1420, 880],
    [1390, 1230],
  ],
  [
    [2240, 500],
    [2210, 890],
    [2260, 1250],
  ],
];

/** Deterministic Mulberry32 PRNG so every load & test gets identical organic woodland groves. */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distanceToTrails(x: number, y: number): number {
  let minD = Number.POSITIVE_INFINITY;
  for (const line of TRAIL_POLYLINES) {
    for (let i = 0; i < line.length - 1; i += 1) {
      const a = line[i];
      const b = line[i + 1];
      if (!a || !b) continue;
      const d = pointToSegmentDistance(x, y, a[0], a[1], b[0], b[1]);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

function hasClearance(
  x: number,
  y: number,
  kind: DecorativeFloraKind,
  catalog: ValidatedEcoRiseWorldCatalog,
  placed: readonly DecorativeFloraNode[],
): boolean {
  if (x < 35 || x > ECORISE_WORLD_WIDTH - 35 || y < 55 || y > ECORISE_WORLD_HEIGHT - 30) {
    return false;
  }

  // Keep interactive planting spaces 100% readable & unblocked
  const spaceClear = kind === 'tree' ? SPACE_TREE_CLEARANCE_PX : SPACE_SHRUB_CLEARANCE_PX;
  for (const space of catalog.spaces) {
    const dx = x - space.worldX;
    const dy = y - space.worldY;
    // Tall trees immediately south (higher Y) of a planting space render in front and could occlude it
    if (kind === 'tree' && dy > 0 && dy < 195 && Math.abs(dx) < 74) {
      return false;
    }
    if (Math.hypot(dx, dy) < spaceClear) {
      return false;
    }
  }

  // Keep Nursery, Ranger Outpost, Stone Well, Footbridge & Guardian spawn crisp and clear
  for (const lm of FOREST_CLEARANCE_LANDMARKS) {
    const dx = x - lm.x;
    const dy = y - lm.y;
    const r = kind === 'tree' ? lm.treeRadius : lm.shrubRadius;
    if (kind === 'tree' && dy > 0 && dy < 175 && Math.abs(dx) < 88) {
      return false;
    }
    if (Math.hypot(dx, dy) < r) {
      return false;
    }
  }

  // Keep zone plaques readable
  for (const zone of catalog.zones) {
    if (Math.abs(x - zone.centerX) < 120 && Math.abs(y - (zone.centerY - 255)) < 48) {
      return false;
    }
  }

  // Keep earthen paths navigable
  const trailMin = kind === 'tree' ? 42 : 26;
  if (distanceToTrails(x, y) < trailMin) {
    return false;
  }

  // Keep out of stream & pond centers (allow lush bank flora right along edges!)
  const waterMin = kind === 'tree' ? 28 : 12;
  if (getDistanceToWater(x, y) < waterMin) {
    return false;
  }

  // Allow overlapping canopies while preventing stacked identical trunks
  const minNeighborDist = kind === 'tree' ? 54 : 44;
  for (const other of placed) {
    if (other.kind === kind && Math.hypot(x - other.x, y - other.y) < minNeighborDist) {
      return false;
    }
  }

  return true;
}

const TREE_TEXTURE_POOL: ReadonlyArray<{
  readonly key: EcoRiseTextureKey;
  readonly baseScale: number;
  readonly tints: readonly number[];
}> = [
  {
    key: 'tree_evergreen_pine',
    baseScale: 0.44,
    tints: [0xffffff, 0xe9f7e9, 0xd9f0e2, 0xf2f9e8],
  },
  {
    key: 'tree_autumn_birch',
    baseScale: 0.42,
    tints: [0xffffff, 0xf7ffd8, 0xfff0c8, 0xe8f9dc],
  },
  {
    key: 'tree_white_oak',
    baseScale: 0.43,
    tints: [0xffffff, 0xeef8dc, 0xfdf2cc, 0xdff2d8],
  },
  {
    key: 'tree_serviceberry',
    baseScale: 0.34,
    tints: [0xffffff, 0xf5ffe4, 0xffe8e0],
  },
];

// Natural grove focal centers (irregular woodland clusters around perimeter, dividers & banks)
const NATURAL_GROVE_CLUSTERS: ReadonlyArray<{
  readonly x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly count: number;
  readonly evergreenBias: number;
}> = [
  // Dense northern & western framing woodland around Forest Edge
  { x: 110, y: 150, radiusX: 160, radiusY: 130, count: 10, evergreenBias: 0.6 },
  { x: 350, y: 115, radiusX: 190, radiusY: 95, count: 8, evergreenBias: 0.5 },
  { x: 760, y: 145, radiusX: 200, radiusY: 120, count: 11, evergreenBias: 0.55 },
  { x: 120, y: 580, radiusX: 120, radiusY: 220, count: 10, evergreenBias: 0.45 },
  { x: 920, y: 365, radiusX: 140, radiusY: 160, count: 9, evergreenBias: 0.5 },
  // Divider groves between Forest Edge / Fern Hollow / Creekside / Wildflower Glade
  { x: 260, y: 890, radiusX: 185, radiusY: 145, count: 10, evergreenBias: 0.55 },
  { x: 860, y: 895, radiusX: 190, radiusY: 160, count: 11, evergreenBias: 0.5 },
  { x: 1245, y: 210, radiusX: 175, radiusY: 145, count: 10, evergreenBias: 0.45 },
  { x: 1685, y: 200, radiusX: 190, radiusY: 140, count: 10, evergreenBias: 0.4 },
  { x: 1845, y: 875, radiusX: 190, radiusY: 170, count: 12, evergreenBias: 0.6 },
  // Fern Hollow & Southern Sanctuary deep forest rim
  { x: 145, y: 1180, radiusX: 130, radiusY: 230, count: 10, evergreenBias: 0.65 },
  { x: 280, y: 1605, radiusX: 240, radiusY: 110, count: 11, evergreenBias: 0.6 },
  { x: 900, y: 1605, radiusX: 250, radiusY: 115, count: 11, evergreenBias: 0.55 },
  { x: 1660, y: 1625, radiusX: 250, radiusY: 105, count: 10, evergreenBias: 0.55 },
  { x: 2380, y: 1600, radiusX: 280, radiusY: 115, count: 12, evergreenBias: 0.7 },
  // Oak Ridge & Eastern Deep Woodland ancient conifer wall
  { x: 2150, y: 155, radiusX: 220, radiusY: 125, count: 11, evergreenBias: 0.5 },
  { x: 2635, y: 240, radiusX: 155, radiusY: 220, count: 12, evergreenBias: 0.7 },
  { x: 2655, y: 780, radiusX: 140, radiusY: 250, count: 12, evergreenBias: 0.75 },
  { x: 2635, y: 1360, radiusX: 150, radiusY: 230, count: 11, evergreenBias: 0.75 },
  // Mid-biome natural tree pockets inside clearings
  { x: 640, y: 740, radiusX: 155, radiusY: 130, count: 8, evergreenBias: 0.4 },
  { x: 1120, y: 1120, radiusX: 140, radiusY: 140, count: 8, evergreenBias: 0.5 },
  { x: 1630, y: 1180, radiusX: 160, radiusY: 140, count: 9, evergreenBias: 0.5 },
  { x: 2040, y: 720, radiusX: 160, radiusY: 145, count: 9, evergreenBias: 0.55 },
  { x: 1960, y: 1130, radiusX: 155, radiusY: 145, count: 9, evergreenBias: 0.6 },
];

let cachedLayout: ForestEcosystemLayout | null = null;
let cachedWorldId = '';

/**
 * Deterministically builds EcoRise's dense, natural, multi-layered forest ecosystem layout.
 * Separated cleanly from interactive planting spaces and responsive to restoration lushness.
 */
export function generateForestEcosystemLayout(
  catalog: ValidatedEcoRiseWorldCatalog,
): ForestEcosystemLayout {
  if (cachedLayout && cachedWorldId === catalog.worldId) {
    return cachedLayout;
  }

  const rand = createSeededRandom(20261218);
  const flora: DecorativeFloraNode[] = [];
  let idCounter = 1;

  const pickTreeSpec = (evergreenBias: number) => {
    const r = rand();
    if (r < evergreenBias) return TREE_TEXTURE_POOL[0];
    if (r < evergreenBias + (1 - evergreenBias) * 0.42) return TREE_TEXTURE_POOL[1];
    if (r < evergreenBias + (1 - evergreenBias) * 0.8) return TREE_TEXTURE_POOL[2];
    return TREE_TEXTURE_POOL[3];
  };

  // 1. Large & Medium Clustered Woodland Trees across all 24 natural groves
  for (const grove of NATURAL_GROVE_CLUSTERS) {
    const attempts = grove.count + 4;
    for (let i = 0; i < attempts; i += 1) {
      // Polar Gaussian-like sampling so groves feel organically clumped
      const angle = rand() * Math.PI * 2;
      const distFactor = Math.sqrt(rand());
      const x = Math.round(grove.x + Math.cos(angle) * grove.radiusX * distFactor);
      const y = Math.round(grove.y + Math.sin(angle) * grove.radiusY * distFactor);

      if (!hasClearance(x, y, 'tree', catalog, flora)) continue;

      const spec = pickTreeSpec(grove.evergreenBias);
      if (!spec) continue;
      const heightVar = 0.76 + rand() * 0.56;
      const widthVar = heightVar * (0.88 + rand() * 0.24);
      const tint =
        spec.tints[Math.floor(rand() * spec.tints.length)] ?? spec.tints[0] ?? 0xffffff;

      // Perimeter & core trees exist from Lushness 0 (establishing an authentic forest immediately);
      // Inner clearing & second-growth saplings progressively fill in at 0.12, 0.35, and 0.62!
      const isPerimeter =
        x < 260 ||
        x > ECORISE_WORLD_WIDTH - 260 ||
        y < 230 ||
        y > ECORISE_WORLD_HEIGHT - 230;
      const tierRoll = rand();
      let minLushness = 0;
      if (!isPerimeter) {
        if (tierRoll > 0.78) minLushness = 0.6;
        else if (tierRoll > 0.56) minLushness = 0.32;
        else if (tierRoll > 0.38) minLushness = 0.12;
      }

      const scaleX = Number((spec.baseScale * widthVar).toFixed(3));
      const scaleY = Number((spec.baseScale * heightVar).toFixed(3));

      flora.push({
        id: `deco_tree_${idCounter++}`,
        kind: 'tree',
        textureKey: spec.key,
        x,
        y,
        scaleX,
        scaleY,
        flipX: rand() > 0.5,
        tint,
        minLushness,
        shadowRadiusX: Math.round(64 * scaleX * 1.45),
        shadowRadiusY: Math.round(28 * scaleY * 1.25),
      });
    }
  }

  // 2. Medium Undergrowth: Lush Fern/Shrub Clusters & Mossy Fallen Logs tucked around groves & stream banks
  const undergrowthTargetAttempts = 190;
  for (let i = 0; i < undergrowthTargetAttempts; i += 1) {
    const grove =
      NATURAL_GROVE_CLUSTERS[Math.floor(rand() * NATURAL_GROVE_CLUSTERS.length)];
    if (!grove) continue;
    const angle = rand() * Math.PI * 2;
    const dist = 0.25 + rand() * 1.2;
    const x = Math.round(grove.x + Math.cos(angle) * grove.radiusX * dist);
    const y = Math.round(grove.y + Math.sin(angle) * grove.radiusY * dist);

    const isLog = i % 5 === 0;
    const kind: DecorativeFloraKind = isLog ? 'fallen_log' : 'undergrowth';
    if (!hasClearance(x, y, kind, catalog, flora)) continue;

    const scale = isLog ? 0.24 + rand() * 0.12 : 0.22 + rand() * 0.16;
    const minLushness = isLog ? 0 : rand() < 0.55 ? 0 : rand() < 0.8 ? 0.18 : 0.45;
    flora.push({
      id: `deco_${kind}_${idCounter++}`,
      kind,
      textureKey: isLog ? 'forest_fallen_log' : 'forest_bush_fern',
      x,
      y,
      scaleX: Number(scale.toFixed(3)),
      scaleY: Number((scale * (0.92 + rand() * 0.16)).toFixed(3)),
      flipX: rand() > 0.5,
      tint: isLog ? 0xffffff : rand() > 0.5 ? 0xffffff : 0xecfae0,
      minLushness,
      shadowRadiusX: Math.round(46 * scale * 2.1),
      shadowRadiusY: Math.round(20 * scale * 1.8),
    });
  }

  // 3. Rich Ground-Level Forest Floor Details (cached onto staticWorldGraphics!)
  const groundDetails: GroundDetailNode[] = [];
  const groundKinds: readonly GroundDetailNode['kind'][] = [
    'grass_tuft',
    'grass_tuft',
    'grass_tuft',
    'moss_patch',
    'wildflower',
    'fallen_leaves',
    'roots',
    'branch',
    'rock_mossy',
    'mushroom',
    'stump',
  ];

  for (let i = 0; i < 480; i += 1) {
    const x = Math.round(50 + rand() * (ECORISE_WORLD_WIDTH - 100));
    const y = Math.round(60 + rand() * (ECORISE_WORLD_HEIGHT - 110));
    if (getDistanceToWater(x, y) < 10) continue;
    if (distanceToTrails(x, y) < 22) continue;

    // Avoid cluttering right on top of tilled soil diamonds
    let nearSpace = false;
    for (const sp of catalog.spaces) {
      if (Math.hypot(x - sp.worldX, y - sp.worldY) < 42) {
        nearSpace = true;
        break;
      }
    }
    if (nearSpace) continue;

    const kind = groundKinds[Math.floor(rand() * groundKinds.length)] ?? 'grass_tuft';
    const scale = 0.75 + rand() * 0.7;
    let minLushness = 0;
    if (kind === 'wildflower') minLushness = rand() < 0.35 ? 0.08 : 0.32;
    else if (kind === 'moss_patch' || kind === 'mushroom')
      minLushness = rand() < 0.6 ? 0 : 0.22;
    else if (kind === 'grass_tuft') minLushness = rand() < 0.7 ? 0 : 0.2;

    const flowerPalette = [0xfef08a, 0xf9a8d4, 0xc4b5fd, 0xffffff, 0xfdba74];
    const tint =
      kind === 'wildflower'
        ? (flowerPalette[Math.floor(rand() * flowerPalette.length)] ?? 0xfef08a)
        : 0xffffff;

    groundDetails.push({ kind, x, y, scale, tint, minLushness });
  }

  cachedLayout = { flora, groundDetails };
  cachedWorldId = catalog.worldId;
  return cachedLayout;
}

/**
 * Draws all cached forest-floor micro-details (wild grass tufts, moss carpets,
 * wildflowers, fallen leaves, tree roots, branches, mossy stones, mushrooms, stumps)
 * onto `staticWorldGraphics` for zero per-frame draw overhead.
 */
export function drawForestGroundDetails(
  g: Phaser.GameObjects.Graphics,
  layout: ForestEcosystemLayout,
  lushness: number,
): void {
  const grassPrimary = lushness >= 0.35 ? 0x3b7a3e : 0x6f7349;
  const grassTip = lushness >= 0.35 ? 0x64ab52 : 0x8d8c57;

  for (const d of layout.groundDetails) {
    if (lushness < d.minLushness) continue;
    const { x, y, scale: s } = d;

    switch (d.kind) {
      case 'grass_tuft': {
        g.lineStyle(1.8 * s, grassPrimary, 0.72);
        g.beginPath();
        g.moveTo(x - 5 * s, y);
        g.lineTo(x - 8 * s, y - 10 * s);
        g.moveTo(x, y + 1);
        g.lineTo(x + 1 * s, y - 13 * s);
        g.moveTo(x + 5 * s, y);
        g.lineTo(x + 9 * s, y - 9 * s);
        g.strokePath();
        g.lineStyle(1.3 * s, grassTip, 0.64);
        g.beginPath();
        g.moveTo(x - 2 * s, y);
        g.lineTo(x - 3 * s, y - 11 * s);
        g.moveTo(x + 3 * s, y);
        g.lineTo(x + 5 * s, y - 10 * s);
        g.strokePath();
        break;
      }
      case 'moss_patch': {
        g.fillStyle(lushness >= 0.3 ? 0x3d7940 : 0x626b46, 0.36);
        g.fillEllipse(x, y, 32 * s, 16 * s);
        g.fillStyle(lushness >= 0.3 ? 0x5ca04d : 0x7a8055, 0.3);
        g.fillEllipse(x - 4 * s, y - 2 * s, 18 * s, 9 * s);
        break;
      }
      case 'wildflower': {
        g.fillStyle(0x3a7a3e, 0.65);
        g.fillEllipse(x, y + 2 * s, 14 * s, 7 * s);
        g.fillStyle(d.tint, 0.92);
        g.fillCircle(x - 4 * s, y - 3 * s, 2.8 * s);
        g.fillCircle(x + 3 * s, y - 4 * s, 2.6 * s);
        g.fillCircle(x + 1 * s, y - 1 * s, 2.4 * s);
        g.fillStyle(0xfbbf24, 0.9);
        g.fillCircle(x - 4 * s, y - 3 * s, 1.1 * s);
        break;
      }
      case 'fallen_leaves': {
        g.fillStyle(0xb97538, 0.55);
        g.fillEllipse(x - 5 * s, y, 7 * s, 3.5 * s);
        g.fillStyle(0xd49b42, 0.5);
        g.fillEllipse(x + 4 * s, y + 3 * s, 6.5 * s, 3 * s);
        g.fillStyle(0x8c562c, 0.5);
        g.fillEllipse(x + 1 * s, y - 3 * s, 5.5 * s, 2.8 * s);
        break;
      }
      case 'roots': {
        g.lineStyle(3 * s, 0x5d3d22, 0.55);
        g.beginPath();
        g.moveTo(x - 14 * s, y + 3 * s);
        g.lineTo(x - 2 * s, y - 2 * s);
        g.lineTo(x + 12 * s, y + 4 * s);
        g.strokePath();
        break;
      }
      case 'branch': {
        g.lineStyle(2.5 * s, 0x6b472b, 0.68);
        g.beginPath();
        g.moveTo(x - 12 * s, y + 2 * s);
        g.lineTo(x + 11 * s, y - 4 * s);
        g.moveTo(x + 2 * s, y - 1 * s);
        g.lineTo(x + 8 * s, y + 4 * s);
        g.strokePath();
        break;
      }
      case 'rock_mossy': {
        g.fillStyle(0x1b2b1e, 0.24);
        g.fillEllipse(x + 2 * s, y + 3 * s, 20 * s, 11 * s);
        g.fillStyle(0x737b73, 0.9);
        g.fillEllipse(x, y, 18 * s, 10 * s);
        g.fillStyle(lushness >= 0.3 ? 0x558d46 : 0x868c7d, 0.72);
        g.fillEllipse(x - 2 * s, y - 2 * s, 11 * s, 5.5 * s);
        break;
      }
      case 'mushroom': {
        g.fillStyle(0xf3ead8, 0.92);
        g.fillRect(x - 2 * s, y - 4 * s, 3.5 * s, 6 * s);
        g.fillStyle(0xc96f38, 0.94);
        g.fillEllipse(x, y - 5 * s, 10 * s, 6 * s);
        g.fillStyle(0xfef3c7, 0.85);
        g.fillCircle(x - 2 * s, y - 6 * s, 1.3 * s);
        g.fillCircle(x + 2 * s, y - 5 * s, 1.1 * s);
        break;
      }
      case 'stump': {
        // Weathered forest stump (less visible once ecosystem is heavily restored)
        if (lushness > 0.75) break;
        g.fillStyle(0x1b2b1e, 0.25);
        g.fillEllipse(x + 2 * s, y + 4 * s, 22 * s, 11 * s);
        g.fillStyle(0x634125, 0.92);
        g.fillRoundedRect(x - 9 * s, y - 8 * s, 18 * s, 13 * s, 4 * s);
        g.fillStyle(0xb9946b, 0.92);
        g.fillEllipse(x, y - 8 * s, 17 * s, 8 * s);
        g.lineStyle(1, 0x886440, 0.65);
        g.strokeEllipse(x, y - 8 * s, 10 * s, 4.5 * s);
        break;
      }
    }
  }
}
