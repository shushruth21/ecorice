import {
  validateEcoRiseWorldCatalog,
  type ConservationMissionSpec,
  type DiscoveryCollectibleSpec,
  type EcoRiseAnimalSpec,
  type EcoRiseBundleSpec,
  type EcoRiseObstacleKind,
  type EcoRiseTreeSpec,
  type FieldGuideTreeGroup,
  type GlobalBiomeTeaser,
  type GuardianAvatarConfig,
  type GuardianBackpackId,
  type GuardianCharacterModel,
  type GuardianCloakColorId,
  type GuardianEquipmentId,
  type GuardianHairColorId,
  type GuardianHairstyleId,
  type GuardianHatId,
  type GuardianOutfitId,
  type GuardianSkinToneId,
  type RangerQuizQuestion,
  type RestorationSpaceSpec,
  type ValidatedEcoRiseWorldCatalog,
  type WildlifeGuideCategory,
  type WoodlandZoneId,
  type WoodlandZoneSpec,
} from '../schemas/ecoRiseContentSchema';

/**
 * Authoritative offline static catalog for EcoRise — Global Conservation Sanctuary.
 *
 * Batch 1 ships the unified Whispering Woods temperate sanctuary (6 connected zones,
 * 60 freeform restoration spaces, 8 native tree species, 6 wildlife species, 4 missions,
 * transparent bundles, and tailored Ranger Defense + Animal/Tree Recovery challenges),
 * structured to support future global biomes and expanded catalogs in Batches 2–6.
 */

export const ECORISE_BRAND_NAME = 'EcoRise';
export const ECORISE_TAGLINE = 'Grow Forests. Protect Wildlife. Restore Our Planet.';

export const ECORISE_WORLD_WIDTH = 2800;
export const ECORISE_WORLD_HEIGHT = 1760;
export const ECORISE_TOTAL_ZONES = 6;
export const ECORISE_TOTAL_SPACES = 60;

export const INITIAL_GUARDIAN_WORLD_X = 435;
export const INITIAL_GUARDIAN_WORLD_Y = 470;

export interface SkinToneOption {
  readonly id: GuardianSkinToneId;
  readonly label: string;
  readonly fillHex: number;
  readonly cssHex: string;
  readonly blushCss: string;
}

export const GUARDIAN_SKIN_TONES: readonly SkinToneOption[] = [
  {
    id: 'porcelain',
    label: 'Light Ivory',
    fillHex: 0xf7d7c4,
    cssHex: '#f7d7c4',
    blushCss: '#e99f8c',
  },
  {
    id: 'warm_peach',
    label: 'Warm Peach',
    fillHex: 0xeec09b,
    cssHex: '#eec09b',
    blushCss: '#df8c76',
  },
  {
    id: 'golden_tan',
    label: 'Golden Tan',
    fillHex: 0xd99b6c,
    cssHex: '#d99b6c',
    blushCss: '#c67355',
  },
  {
    id: 'warm_caramel',
    label: 'Warm Caramel',
    fillHex: 0xb97a4f,
    cssHex: '#b97a4f',
    blushCss: '#9e5638',
  },
  {
    id: 'rich_chestnut',
    label: 'Rich Chestnut',
    fillHex: 0x8d5533,
    cssHex: '#8d5533',
    blushCss: '#743d25',
  },
  {
    id: 'deep_espresso',
    label: 'Deep Umber',
    fillHex: 0x5c3622,
    cssHex: '#5c3622',
    blushCss: '#4b2819',
  },
];

export const GUARDIAN_HAIRSTYLES: ReadonlyArray<{
  readonly id: GuardianHairstyleId;
  readonly label: string;
}> = [
  { id: 'wavy_bob', label: 'Wavy Bob' },
  { id: 'curly_puff', label: 'Curly Puff' },
  { id: 'ranger_braid', label: 'Trail Braid' },
  { id: 'spiky_crop', label: 'Breezy Crop' },
  { id: 'long_flowing', label: 'Long Waves' },
];

export const GUARDIAN_HAIR_COLORS: ReadonlyArray<{
  readonly id: GuardianHairColorId;
  readonly label: string;
  readonly fillHex: number;
  readonly cssHex: string;
}> = [
  { id: 'espresso', label: 'Dark Bark', fillHex: 0x2e211b, cssHex: '#2e211b' },
  { id: 'chestnut', label: 'Dark Chocolate', fillHex: 0x54321e, cssHex: '#54321e' },
  { id: 'auburn', label: 'Autumn Copper', fillHex: 0x9b4522, cssHex: '#9b4522' },
  { id: 'golden', label: 'Sunlit Honey', fillHex: 0xc99642, cssHex: '#c99642' },
  { id: 'midnight', label: 'Raven Night', fillHex: 0x1b202b, cssHex: '#1b202b' },
];

export interface GuardianOutfitSpec {
  readonly id: GuardianOutfitId;
  readonly label: string;
  readonly jacketHex: number;
  readonly jacketHighlightHex: number;
  readonly shirtHex: number;
  readonly accentHex: number;
  readonly cssHex: string;
  readonly badgeNote: string;
}

export const GUARDIAN_OUTFITS: readonly GuardianOutfitSpec[] = [
  {
    id: 'moss_vest',
    label: 'EcoRise Ranger Vest',
    jacketHex: 0x2d6a4f,
    jacketHighlightHex: 0x52b788,
    shirtHex: 0xf4ebd9,
    accentHex: 0xe9a825,
    cssHex: '#2d6a4f',
    badgeNote: 'Standard Sanctuary field uniform',
  },
  {
    id: 'sunleaf_parka',
    label: 'Sunleaf Field Parka',
    jacketHex: 0xc26d27,
    jacketHighlightHex: 0xf0a84b,
    shirtHex: 0xf8f0e0,
    accentHex: 0x2d6a4f,
    cssHex: '#c26d27',
    badgeNote: 'High-visibility autumn trail gear',
  },
  {
    id: 'brook_tunic',
    label: 'Creekside Explorer',
    jacketHex: 0x236f96,
    jacketHighlightHex: 0x59b2d8,
    shirtHex: 0xf2ece1,
    accentHex: 0xe9a825,
    cssHex: '#236f96',
    badgeNote: 'Waterproof stream-survey tunic',
  },
  {
    id: 'berry_windbreaker',
    label: 'Wildberry Jacket',
    jacketHex: 0x7b3e62,
    jacketHighlightHex: 0xb96c98,
    shirtHex: 0xf5ecd9,
    accentHex: 0x74c69d,
    cssHex: '#7b3e62',
    badgeNote: 'Ridge-climbing conservation windbreaker',
  },
];

export const GUARDIAN_HATS: ReadonlyArray<{
  readonly id: GuardianHatId;
  readonly label: string;
}> = [
  { id: 'ranger_brim', label: 'Ranger Field Hat' },
  { id: 'sprout_beanie', label: 'Sprout Cap' },
  { id: 'acorn_beret', label: 'Acorn Beret' },
  { id: 'none', label: 'No Hat' },
];

export const GUARDIAN_BACKPACKS: ReadonlyArray<{
  readonly id: GuardianBackpackId;
  readonly label: string;
}> = [
  { id: 'field_pack', label: 'Canvas Field Pack' },
  { id: 'seed_satchel', label: 'Botanist Satchel' },
  { id: 'solar_kit', label: 'Solar Trail Kit' },
  { id: 'binoculars_pack', label: 'Wildlife Spotter Pack' },
];

export const GUARDIAN_CLOAK_COLORS: ReadonlyArray<{
  readonly id: GuardianCloakColorId;
  readonly label: string;
  readonly fillHex: number;
  readonly cssHex: string;
}> = [
  { id: 'forest_moss', label: 'Forest Moss', fillHex: 0x4c7140, cssHex: '#4c7140' },
  { id: 'emerald_pine', label: 'Emerald Pine', fillHex: 0x265d45, cssHex: '#265d45' },
  { id: 'autumn_fern', label: 'Autumn Fern', fillHex: 0x8f5b2c, cssHex: '#8f5b2c' },
  { id: 'twilight_sage', label: 'Twilight Sage', fillHex: 0x3b6064, cssHex: '#3b6064' },
];

export const GUARDIAN_EQUIPMENT_OPTIONS: ReadonlyArray<{
  readonly id: GuardianEquipmentId;
  readonly label: string;
  readonly description: string;
}> = [
  {
    id: 'signature',
    label: 'Signature Ranger Gear',
    description: 'Woodland Bow & Quiver (Elara) or Emerald Forest Staff (Rowan)',
  },
  {
    id: 'water_flask',
    label: 'Spring Watering Can',
    description: 'Handy watering vessel for tending young saplings',
  },
  {
    id: 'lantern_kit',
    label: 'Firefly Trail Lantern',
    description: 'Warm woodland lantern for deep-forest exploration',
  },
  {
    id: 'none',
    label: 'Hands Free',
    description: 'Light exploration kit with no handheld equipment',
  },
];

export interface GuardianCharacterPreset {
  readonly id: GuardianCharacterModel;
  readonly displayName: string;
  readonly title: string;
  readonly description: string;
  readonly signatureGearLabel: string;
  readonly modelPath: string;
  readonly defaultAvatar: GuardianAvatarConfig;
}

export const GUARDIAN_CHARACTER_PRESETS: readonly GuardianCharacterPreset[] = [
  {
    id: 'girl',
    displayName: 'Elara',
    title: 'Girl Forest Guardian',
    description:
      'Keen-eyed woodland scout with braided golden hair, hooded forest cloak, and her signature curved woodland bow & quiver.',
    signatureGearLabel: 'Woodland Bow & Quiver',
    modelPath: '/assets/guardian/models/guardian_girl.glb',
    defaultAvatar: {
      characterModel: 'girl',
      name: 'Elara',
      skinTone: 'warm_peach',
      hairstyle: 'ranger_braid',
      hairColor: 'golden',
      cloakColor: 'forest_moss',
      outfit: 'moss_vest',
      hat: 'none',
      equipment: 'signature',
      backpack: 'field_pack',
    },
  },
  {
    id: 'boy',
    displayName: 'Rowan',
    title: 'Boy Forest Guardian',
    description:
      'Resourceful grove keeper with thick wavy dark-chocolate hair, weathered forest-moss cloak, ranger utility belt, and a gnarled wooden staff.',
    signatureGearLabel: 'Wooden Ranger Staff',
    modelPath: '/assets/guardian/models/guardian_boy.glb',
    defaultAvatar: {
      characterModel: 'boy',
      name: 'Rowan',
      skinTone: 'warm_peach',
      hairstyle: 'wavy_bob',
      hairColor: 'chestnut',
      cloakColor: 'forest_moss',
      outfit: 'moss_vest',
      hat: 'none',
      equipment: 'signature',
      backpack: 'field_pack',
    },
  },
];

export const DEFAULT_GUARDIAN_AVATAR: GuardianAvatarConfig = {
  characterModel: 'girl',
  name: 'Elara',
  skinTone: 'warm_peach',
  hairstyle: 'ranger_braid',
  hairColor: 'golden',
  cloakColor: 'forest_moss',
  outfit: 'moss_vest',
  hat: 'none',
  equipment: 'signature',
  backpack: 'field_pack',
};

export const TREE_GROUP_LABELS: Readonly<
  Record<FieldGuideTreeGroup, { readonly title: string; readonly subtitle: string }>
> = {
  pioneer: {
    title: 'Pioneer Trees',
    subtitle:
      'Hardy first-wave native species that heal worn soil and shade young sprouts.',
  },
  canopy: {
    title: 'Canopy Giants',
    subtitle:
      'Tall broad-crowned woodland leaders that cool streams and shelter the forest.',
  },
  wildlife_shelter: {
    title: 'Wildlife Food & Shelter',
    subtitle:
      'Berry, fruit, and dense evergreen cover that sustain birds, squirrels, and pollinators.',
  },
  conservation_special: {
    title: 'Conservation / Special Trees',
    subtitle:
      'Iconic refuge trees earned from Conservation Missions or purchased transparently—zero random packs.',
  },
};

export const WILDLIFE_CATEGORY_LABELS: Readonly<
  Record<WildlifeGuideCategory, { readonly title: string; readonly unlockNote: string }>
> = {
  visitors: {
    title: 'Woodland Visitors',
    unlockNote:
      'Arrive once 15 mature normal trees provide blossoms, insects, and perches.',
  },
  residents: {
    title: 'Forest Residents',
    unlockNote:
      'Move in after 15 mature normal trees create year-round food and nesting shelter.',
  },
  protected: {
    title: 'Protected Species',
    unlockNote:
      'Eligible after 10 mature Conservation/Special trees plus restored woodland habitat.',
  },
};

const ECORISE_ZONES: readonly WoodlandZoneSpec[] = [
  {
    id: 'forest_edge',
    order: 1,
    name: 'Forest Edge',
    subtitle: 'Sunlit clearing beside the Ranger Outpost & Nursery Stand',
    badgeTitle: 'Edge Restorer',
    centerX: 490,
    centerY: 560,
    terrainTint: 0x8db861,
    accentCss: '#4c956c',
  },
  {
    id: 'fern_hollow',
    order: 2,
    name: 'Fern Hollow',
    subtitle: 'Cool shaded mossy bowl carpeted with forest ferns and nurse logs',
    badgeTitle: 'Fern Steward',
    centerX: 520,
    centerY: 1270,
    terrainTint: 0x2f7546,
    accentCss: '#2d6a4f',
  },
  {
    id: 'creekside_refuge',
    order: 3,
    name: 'Creekside Refuge',
    subtitle: 'Winding woodland stream, stepping stones, and turtle basking bank',
    badgeTitle: 'Watershed Keeper',
    centerX: 1390,
    centerY: 1250,
    terrainTint: 0x3b8c7c,
    accentCss: '#236f96',
  },
  {
    id: 'wildflower_glade',
    order: 4,
    name: 'Wildflower Glade',
    subtitle: 'Bright pollinator meadow bursting with native woodland blossoms',
    badgeTitle: 'Pollinator Ally',
    centerX: 1390,
    centerY: 510,
    terrainTint: 0x7cb85a,
    accentCss: '#d99b26',
  },
  {
    id: 'oak_ridge',
    order: 5,
    name: 'Oak Ridge',
    subtitle: 'Elevated granite boulder ridge and sunlit canopy overlook',
    badgeTitle: 'Canopy Climber',
    centerX: 2240,
    centerY: 520,
    terrainTint: 0x757f5d,
    accentCss: '#8c6239',
  },
  {
    id: 'deep_woodland_sanctuary',
    order: 6,
    name: 'Deep Woodland Sanctuary',
    subtitle: 'Quiet old-growth spring pond and protected wildlife refuge',
    badgeTitle: 'Sanctuary Guardian',
    centerX: 2260,
    centerY: 1260,
    terrainTint: 0x1d5c3d,
    accentCss: '#1b4332',
  },
];

const ZONE_SPACE_OFFSETS: Readonly<
  Record<WoodlandZoneId, ReadonlyArray<readonly [number, number, EcoRiseObstacleKind]>>
> = {
  forest_edge: [
    [-255, -20, 'brush'],
    [-105, 55, 'stump'],
    [70, -10, 'fallen_wood'],
    [225, 40, 'rocks'],
    [-280, 155, 'stump'],
    [-125, 225, 'brush'],
    [45, 165, 'rocks'],
    [215, 200, 'fallen_wood'],
    [-40, 315, 'brush'],
    [160, 330, 'stump'],
  ],
  fern_hollow: [
    [-295, -145, 'fallen_wood'],
    [-120, -185, 'brush'],
    [75, -135, 'stump'],
    [245, -165, 'rocks'],
    [-265, 25, 'brush'],
    [-85, 5, 'fallen_wood'],
    [115, 45, 'brush'],
    [265, 10, 'stump'],
    [-165, 185, 'rocks'],
    [55, 210, 'fallen_wood'],
  ],
  creekside_refuge: [
    [-315, -160, 'rocks'],
    [-145, -125, 'brush'],
    [45, -175, 'fallen_wood'],
    [255, -140, 'stump'],
    [-280, 35, 'brush'],
    [-110, 85, 'rocks'],
    [145, 30, 'fallen_wood'],
    [295, 70, 'brush'],
    [-190, 225, 'stump'],
    [80, 215, 'rocks'],
  ],
  wildflower_glade: [
    [-300, -140, 'brush'],
    [-130, -175, 'stump'],
    [65, -120, 'brush'],
    [245, -160, 'fallen_wood'],
    [-250, 30, 'rocks'],
    [-65, 10, 'brush'],
    [120, 55, 'stump'],
    [275, 25, 'brush'],
    [-145, 195, 'fallen_wood'],
    [95, 215, 'rocks'],
  ],
  oak_ridge: [
    [-285, -150, 'rocks'],
    [-105, -185, 'fallen_wood'],
    [80, -140, 'rocks'],
    [255, -165, 'stump'],
    [-255, 30, 'stump'],
    [-60, 15, 'rocks'],
    [125, 50, 'fallen_wood'],
    [290, 15, 'brush'],
    [-150, 195, 'rocks'],
    [105, 210, 'stump'],
  ],
  deep_woodland_sanctuary: [
    [-295, -145, 'fallen_wood'],
    [-115, -180, 'brush'],
    [85, -135, 'stump'],
    [260, -155, 'fallen_wood'],
    [-270, 25, 'rocks'],
    [-85, 60, 'brush'],
    [160, 15, 'fallen_wood'],
    [295, 70, 'stump'],
    [-170, 210, 'brush'],
    [85, 225, 'rocks'],
  ],
};

function buildFreeformSpaces(): readonly RestorationSpaceSpec[] {
  const list: RestorationSpaceSpec[] = [];
  let idx = 1;
  for (const zone of ECORISE_ZONES) {
    const offsets = ZONE_SPACE_OFFSETS[zone.id];
    for (let i = 0; i < offsets.length; i += 1) {
      const tuple = offsets[i];
      if (!tuple) continue;
      const [dx, dy, obstacle] = tuple;
      const id = `gp_${String(idx).padStart(2, '0')}`;
      list.push({
        id,
        index: idx,
        zoneId: zone.id,
        zoneName: zone.name,
        label: `${zone.name} Clearing ${i + 1}`,
        worldX: zone.centerX + dx,
        worldY: zone.centerY + dy,
        scale: Number((0.94 + ((idx * 7) % 13) * 0.01).toFixed(2)),
        obstacle,
      });
      idx += 1;
    }
  }
  return list;
}

const ECORISE_TREES: readonly EcoRiseTreeSpec[] = [
  {
    id: 'serviceberry',
    name: 'Serviceberry',
    scientificName: 'Amelanchier arborea',
    category: 'normal',
    guideGroup: 'pioneer',
    costTreelings: 20,
    maturityRewardTreelings: 35,
    growthDurationSec: 45,
    role: 'Pioneer Understory Berry Tree',
    description:
      'Early white spring blossoms and sweet berries that welcome songbirds and woodland turtles.',
    unlockNote: 'Buy directly in Marketplace (20 Treelings)',
    canopyColor: 0x3b8c57,
    highlightColor: 0x79cb8a,
    trunkColor: 0x6b4c35,
    accentColor: 0xe64d6d,
    cssSwatch: '#3b8c57',
    ecosystemRegion: 'Eastern Temperate Woodland',
    sourceCitation: 'USDA Forest Service — Silvics & Plant Database',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'paper_birch',
    name: 'Paper Birch',
    scientificName: 'Betula papyrifera',
    category: 'normal',
    guideGroup: 'pioneer',
    costTreelings: 25,
    maturityRewardTreelings: 40,
    growthDurationSec: 55,
    role: 'Pioneer Sunlit Mid-Story',
    description:
      'Bright white peeling bark and airy golden-green leaves that quickly restore open clearings.',
    unlockNote: 'Buy directly in Marketplace (25 Treelings)',
    canopyColor: 0x56a352,
    highlightColor: 0xa4d96c,
    trunkColor: 0xe8e2d5,
    accentColor: 0xd9e89a,
    cssSwatch: '#65b35d',
    ecosystemRegion: 'Northern Temperate Woodland',
    sourceCitation: 'USDA Forest Service — Silvics of North America',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'white_oak',
    name: 'White Oak',
    scientificName: 'Quercus alba',
    category: 'normal',
    guideGroup: 'canopy',
    costTreelings: 45,
    maturityRewardTreelings: 60,
    growthDurationSec: 80,
    role: 'Keystone Broad Canopy',
    description:
      'Sturdy wide-spreading crown that produces acorns and supports hundreds of native insect and bird species.',
    unlockNote: 'Buy directly in Marketplace (45 Treelings)',
    canopyColor: 0x266b46,
    highlightColor: 0x5eb37a,
    trunkColor: 0x5c3e2b,
    accentColor: 0xd9a13b,
    cssSwatch: '#266b46',
    ecosystemRegion: 'Eastern Temperate Woodland',
    sourceCitation: 'USDA Forest Service — Quercus alba Profile',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'sugar_maple',
    name: 'Sugar Maple',
    scientificName: 'Acer saccharum',
    category: 'normal',
    guideGroup: 'canopy',
    costTreelings: 40,
    maturityRewardTreelings: 55,
    growthDurationSec: 75,
    role: 'Sun-Dappled Shade Canopy',
    description:
      'Dense leafy canopy with warm golden-amber highlights that cools the woodland floor and retains moisture.',
    unlockNote: 'Buy directly in Marketplace (40 Treelings)',
    canopyColor: 0x397d49,
    highlightColor: 0xe9a825,
    trunkColor: 0x5a4334,
    accentColor: 0xf4a261,
    cssSwatch: '#d98a2b',
    ecosystemRegion: 'Eastern Temperate Woodland',
    sourceCitation: 'USDA Forest Service — Acer saccharum Silvics',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'black_cherry',
    name: 'Black Cherry',
    scientificName: 'Prunus serotina',
    category: 'normal',
    guideGroup: 'wildlife_shelter',
    costTreelings: 35,
    maturityRewardTreelings: 50,
    growthDurationSec: 65,
    role: 'Pollinator & Songbird Feast',
    description:
      'Fragrant spring flower clusters and late-summer cherries that feed dozens of native songbirds and butterflies.',
    unlockNote: 'Buy directly in Marketplace (35 Treelings)',
    canopyColor: 0x32734d,
    highlightColor: 0x7ac78c,
    trunkColor: 0x4b342b,
    accentColor: 0xb8336a,
    cssSwatch: '#9e3864',
    ecosystemRegion: 'Eastern Temperate Woodland',
    sourceCitation: 'USDA Forest Service — Prunus serotina Silvics',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'eastern_red_cedar',
    name: 'Eastern Red Cedar',
    scientificName: 'Juniperus virginiana',
    category: 'normal',
    guideGroup: 'wildlife_shelter',
    costTreelings: 38,
    maturityRewardTreelings: 52,
    growthDurationSec: 70,
    role: 'Year-Round Evergreen Shelter',
    description:
      'Thick aromatic evergreen boughs and blue berry-like cones offering safe winter nesting and roosting cover.',
    unlockNote: 'Buy directly in Marketplace (38 Treelings)',
    canopyColor: 0x205947,
    highlightColor: 0x4b937b,
    trunkColor: 0x6e4736,
    accentColor: 0x69a9d6,
    cssSwatch: '#205947',
    ecosystemRegion: 'Eastern Temperate Woodland',
    sourceCitation: 'USDA Forest Service — Juniperus virginiana Silvics',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'american_chestnut',
    name: 'American Chestnut',
    scientificName: 'Castanea dentata',
    category: 'special',
    guideGroup: 'conservation_special',
    costTreelings: 95,
    maturityRewardTreelings: 120,
    growthDurationSec: 110,
    role: 'Conservation Heritage Giant',
    description:
      'Once-mighty eastern woodland giant being carefully restored through blight-resistant conservation science.',
    unlockNote: 'Earn via Conservation Missions or buy directly (95 Treelings)',
    canopyColor: 0x1e6649,
    highlightColor: 0x7de0b5,
    trunkColor: 0x543825,
    accentColor: 0xffd166,
    cssSwatch: '#d99e26',
    ecosystemRegion: 'Appalachian & Eastern Woodland',
    sourceCitation: 'IUCN Red List / American Chestnut Foundation',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'eastern_hemlock',
    name: 'Eastern Hemlock',
    scientificName: 'Tsuga canadensis',
    category: 'special',
    guideGroup: 'conservation_special',
    costTreelings: 105,
    maturityRewardTreelings: 130,
    growthDurationSec: 120,
    role: 'Special Streamside Refuge',
    description:
      'Graceful deep-shade evergreen that keeps forest creeks cool and shelters sensitive protected wildlife.',
    unlockNote: 'Earn via Conservation Missions or buy directly (105 Treelings)',
    canopyColor: 0x185242,
    highlightColor: 0x65c9a8,
    trunkColor: 0x4b3326,
    accentColor: 0xffe066,
    cssSwatch: '#185242',
    ecosystemRegion: 'Appalachian Streamside Woodland',
    sourceCitation: 'IUCN Red List / USDA Forest Service',
    reviewedDate: '2026-12-18',
  },
];

const ECORISE_BUNDLES: readonly EcoRiseBundleSpec[] = [
  {
    id: 'woodland_starter_pack',
    name: 'Woodland Pioneer & Canopy Pack',
    costTreelings: 75,
    savingsText: 'Save 15 Treelings • 100% Transparent',
    description: 'Guaranteed Pioneer + Canopy trio—never randomized.',
    contents: [
      { speciesId: 'serviceberry', quantity: 1 },
      { speciesId: 'paper_birch', quantity: 1 },
      { speciesId: 'white_oak', quantity: 1 },
    ],
  },
  {
    id: 'wildlife_habitat_pack',
    name: 'Wildlife Food & Shelter Pack',
    costTreelings: 100,
    savingsText: 'Save 13 Treelings • 100% Transparent',
    description: 'Guaranteed Sugar Maple, Black Cherry, and Eastern Red Cedar.',
    contents: [
      { speciesId: 'sugar_maple', quantity: 1 },
      { speciesId: 'black_cherry', quantity: 1 },
      { speciesId: 'eastern_red_cedar', quantity: 1 },
    ],
  },
  {
    id: 'sanctuary_refuge_pack',
    name: 'Conservation Refuge Pack',
    costTreelings: 175,
    savingsText: 'Save 25 Treelings • 100% Transparent',
    description:
      'Guaranteed American Chestnut and Eastern Hemlock to create protected wildlife refuge.',
    contents: [
      { speciesId: 'american_chestnut', quantity: 1 },
      { speciesId: 'eastern_hemlock', quantity: 1 },
    ],
  },
];

const ECORISE_ANIMALS: readonly EcoRiseAnimalSpec[] = [
  {
    id: 'eastern_bluebird',
    name: 'Eastern Bluebird',
    scientificName: 'Sialia sialis',
    guideCategory: 'visitors',
    conservationBadge: 'Woodland Visitor',
    zoneId: 'wildflower_glade',
    role: 'Insect Catcher & Berry Eater',
    habitatFact:
      'Bluebirds perch along sunlit forest edges and nest in tree cavities near open wildflower clearings.',
    trustReason:
      'Arrives after 15 mature normal trees create safe edge perches and berries.',
    homeWorldX: 1290,
    homeWorldY: 425,
    sourceCitation: 'Cornell Lab of Ornithology — All About Birds',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'monarch_butterfly',
    name: 'Migratory Monarch',
    scientificName: 'Danaus plexippus plexippus',
    guideCategory: 'visitors',
    conservationBadge: 'Pollinator Visitor',
    zoneId: 'wildflower_glade',
    role: 'Long-Distance Pollinator',
    habitatFact:
      'Migratory monarchs rely on sunlit wildflower glades for nectar and sheltered branches to roost.',
    trustReason:
      'Arrives after 15 mature normal trees shelter blooming forest wildflowers.',
    homeWorldX: 1495,
    homeWorldY: 565,
    sourceCitation: 'IUCN Red List — Migratory Monarch Subspecies Assessment (2023)',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'gray_squirrel',
    name: 'Eastern Gray Squirrel',
    scientificName: 'Sciurus carolinensis',
    guideCategory: 'residents',
    conservationBadge: 'Forest Resident',
    zoneId: 'oak_ridge',
    role: 'Accidental Oak Planter',
    habitatFact:
      'Forgotten buried acorns and chestnuts sprout into the next generation of tall ridge oaks.',
    trustReason:
      'Moves into Oak Ridge after 15 mature normal trees form a connected canopy.',
    homeWorldX: 2150,
    homeWorldY: 470,
    sourceCitation: 'US Fish & Wildlife Service — Woodland Mammals Guide',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'cottontail_rabbit',
    name: 'Eastern Cottontail',
    scientificName: 'Sylvilagus floridanus',
    guideCategory: 'residents',
    conservationBadge: 'Forest Resident',
    zoneId: 'fern_hollow',
    role: 'Understory Browser',
    habitatFact:
      'Rabbits shelter beneath dense fern fronds, fallen logs, and Serviceberry thickets.',
    trustReason: 'Settles in Fern Hollow once 15 mature normal trees create quiet cover.',
    homeWorldX: 465,
    homeWorldY: 1220,
    sourceCitation: 'USDA Natural Resources Conservation Service',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'eastern_box_turtle',
    name: 'Eastern Box Turtle',
    scientificName: 'Terrapene carolina',
    guideCategory: 'protected',
    conservationBadge: 'IUCN Vulnerable (VU)',
    zoneId: 'creekside_refuge',
    role: 'Berry Seed Disperser',
    habitatFact:
      'Eastern Box Turtles eat woodland berries and mushrooms near cool shaded creeks, helping native seeds sprout.',
    trustReason:
      'Protected species returning once 10 mature Special trees and creekside cover form safe refuge.',
    homeWorldX: 1365,
    homeWorldY: 1290,
    sourceCitation: 'IUCN Red List — Terrapene carolina (Vulnerable, VU)',
    reviewedDate: '2026-12-18',
  },
  {
    id: 'red_wolf',
    name: 'Red Wolf',
    scientificName: 'Canis rufus',
    guideCategory: 'protected',
    conservationBadge: 'IUCN Critically Endangered (CR)',
    zoneId: 'deep_woodland_sanctuary',
    role: 'Apex Ecosystem Balancer',
    habitatFact:
      'One of the world’s rarest native woodland canids; relies on quiet, connected old-growth sanctuary habitat.',
    trustReason:
      'Protected sanctuary species welcomed by 10 mature Special trees in Deep Woodland Sanctuary.',
    homeWorldX: 2245,
    homeWorldY: 1210,
    sourceCitation:
      'IUCN Red List / US Fish & Wildlife Service Red Wolf Recovery Program',
    reviewedDate: '2026-12-18',
  },
];

const ECORISE_COLLECTIBLES: readonly DiscoveryCollectibleSpec[] = [
  {
    id: 'acorn_cap',
    name: 'White Oak Acorn Cap',
    zoneId: 'forest_edge',
    icon: '🌰',
    fact: 'A single mature White Oak can drop thousands of nutrient-rich acorns for woodland wildlife.',
    unlockTreesInZone: 2,
  },
  {
    id: 'fern_pressing',
    name: 'Cinnamon Fern Frond',
    zoneId: 'fern_hollow',
    icon: '🌿',
    fact: 'Forest ferns hold damp soil in place and shade tiny tree seedlings from harsh midday sun.',
    unlockTreesInZone: 2,
  },
  {
    id: 'river_pebble',
    name: 'Smooth Creek Quartz',
    zoneId: 'creekside_refuge',
    icon: '🪨',
    fact: 'Tree roots along creek banks filter runoff so woodland streams stay cold and crystal clear.',
    unlockTreesInZone: 2,
  },
  {
    id: 'monarch_sketch',
    name: 'Pollinator Field Sketch',
    zoneId: 'wildflower_glade',
    icon: '🦋',
    fact: 'Wildflower glades give migrating butterflies vital nectar stopovers across hundreds of miles.',
    unlockTreesInZone: 2,
  },
  {
    id: 'ridge_lichen',
    name: 'Golden Ridge Lichen',
    zoneId: 'oak_ridge',
    icon: '✨',
    fact: 'Healthy leafy lichens only thrive where forest air is clean and free from heavy pollution.',
    unlockTreesInZone: 2,
  },
  {
    id: 'chestnut_bur',
    name: 'Heritage Chestnut Bur',
    zoneId: 'deep_woodland_sanctuary',
    icon: '🏆',
    fact: 'Conservation scientists are restoring blight-tolerant American Chestnuts back into eastern forests.',
    unlockTreesInZone: 2,
  },
];

const ECORISE_MISSIONS: readonly ConservationMissionSpec[] = [
  {
    id: 'mission_clear_5',
    title: 'Clear 5 Natural Obstacles',
    description:
      'Use your free Shovel to clear 5 brush, stump, rock, or fallen-wood spaces.',
    rewardTreelings: 45,
    rewardSpecialSeed: 'american_chestnut',
  },
  {
    id: 'mission_plant_3_groups',
    title: 'Plant Diverse Forest Layers',
    description:
      'Plant at least 1 Pioneer, 1 Canopy, and 1 Wildlife Food & Shelter tree.',
    rewardTreelings: 60,
    rewardSpecialSeed: 'eastern_hemlock',
  },
  {
    id: 'mission_reach_15_normal',
    title: 'Welcome Woodland Wildlife',
    description: 'Grow 15 mature normal trees so woodland visitors and residents return.',
    rewardTreelings: 90,
    rewardSpecialSeed: 'american_chestnut',
  },
  {
    id: 'mission_protect_sanctuary',
    title: 'Defend the Sanctuary',
    description: 'Successfully complete a Rapid Ranger Challenge during a Ranger Alert.',
    rewardTreelings: 50,
    rewardSpecialSeed: 'eastern_hemlock',
  },
];

const RAPID_RANGER_QUESTIONS: readonly RangerQuizQuestion[] = [
  {
    id: 'rrc_1',
    prompt:
      'Why is removing a single wild Eastern Box Turtle from its forest home harmful?',
    choices: [
      'Box turtles have tiny home ranges and often spend decades searching to return.',
      'Box turtles prefer living in swimming pools.',
      'Box turtles fly south every winter.',
    ],
    correctIndex: 0,
    explanation:
      'Box turtles bond deeply with their home forest patch; keeping them wild protects the whole local population.',
  },
  {
    id: 'rrc_2',
    prompt:
      'How do mature Eastern Hemlocks and White Oaks protect nearby creeks from illegal logging damage?',
    choices: [
      'They stop all rain from touching the soil.',
      'Their roots anchor stream banks and shade the water so fish and turtles stay cool.',
      'They turn freshwater creeks into saltwater.',
    ],
    correctIndex: 1,
    explanation:
      'Intact streamside trees filter muddy runoff and keep woodland creeks cool and oxygen-rich.',
  },
  {
    id: 'rrc_3',
    prompt:
      'What is the safest, smartest action when an EcoRise Guardian spots illegal logging or poaching?',
    choices: [
      'Alert wildlife rangers immediately and guide animals toward sheltered cover.',
      'Chase strangers alone at night without telling anyone.',
      'Cut down neighboring trees first.',
    ],
    correctIndex: 0,
    explanation:
      'Real conservation relies on quick reporting, protected corridors, and community stewardship.',
  },
];

const ANIMAL_RECOVERY_QUESTIONS: readonly RangerQuizQuestion[] = [
  {
    id: 'rec_animal_1',
    prompt:
      'Step 1 — Following the Trail: Which clue helps rangers track where a protected forest animal was taken?',
    choices: [
      'Fresh tire ruts, disturbed moss, and broken twigs along the trail edge.',
      'Counting clouds in the afternoon sky.',
      'Listening for ocean waves.',
    ],
    correctIndex: 0,
    explanation:
      'Field rangers read disturbed soil, tracks, and broken branches to locate missing wildlife quickly.',
  },
  {
    id: 'rec_animal_2',
    prompt:
      'Step 2 — Safe Wildlife Care: What does a rescued woodland animal need right after recovery?',
    choices: [
      'Loud traffic and dry pavement.',
      'Quiet shaded cover, clean freshwater access, and a gentle health check by wildlife vets.',
      'Bright spotlights all night.',
    ],
    correctIndex: 1,
    explanation:
      'Calm shade, clean water, and veterinary assessment help rescued wildlife recover with minimal stress.',
  },
  {
    id: 'rec_animal_3',
    prompt:
      'Step 3 — Choosing the Release Site: Where should rangers release a recovered native animal?',
    choices: [
      'Back into its own restored home habitat with food, water, and sheltered cover.',
      'Far away in an unfamiliar parking lot.',
      'Inside a noisy indoor gym.',
    ],
    correctIndex: 0,
    explanation:
      'Returning animals to familiar native habitat lets them find food, burrows, and safe shelter immediately.',
  },
  {
    id: 'rec_animal_4',
    prompt:
      'Step 4 — Strengthening the Corridor: Why do diverse native trees make a wildlife sanctuary safer?',
    choices: [
      'Multiple canopy layers create hidden shelter, food webs, and connected travel paths.',
      'Diverse trees make the forest invisible.',
      'Only one species of tree can grow in a forest.',
    ],
    correctIndex: 0,
    explanation:
      'Biodiverse forests with Pioneer, Canopy, and Special trees support resilient wildlife populations.',
  },
  {
    id: 'rec_animal_5',
    prompt:
      'Step 5 — Welcoming Home: Once the protected animal is safely back, what keeps the sanctuary secure?',
    choices: [
      'Never checking the forest again.',
      'Ongoing ranger patrols, clear sanctuary signs, and community conservation care.',
      'Removing all wildflowers and streams.',
    ],
    correctIndex: 1,
    explanation:
      'Community stewardship and regular monitoring ensure protected wildlife thrives for generations.',
  },
];

const TREE_RECOVERY_QUESTIONS: readonly RangerQuizQuestion[] = [
  {
    id: 'rec_tree_1',
    prompt:
      'Step 1 — Tracing the Timber Trail: Which clue helps rangers locate an illegally dug heritage tree?',
    choices: [
      'Fresh spade marks, dragged branches, and scattered leaf litter near the clearing.',
      'Measuring the height of passing airplanes.',
      'Counting stars at midday.',
    ],
    correctIndex: 0,
    explanation:
      'Rangers inspect fresh soil cuts and fallen leaves to recover uprooted heritage trees rapidly.',
  },
  {
    id: 'rec_tree_2',
    prompt:
      'Step 2 — Protecting Exposed Roots: How should rangers keep a rescued tree healthy during transport?',
    choices: [
      'Wrap the root ball in damp burlap and shield it from hot sun and wind.',
      'Leave bare roots dry in direct noon sunlight.',
      'Rinse the roots in salty water.',
    ],
    correctIndex: 0,
    explanation:
      'Fine root hairs dry out within minutes in open air; cool moist wrapping keeps the tree alive.',
  },
  {
    id: 'rec_tree_3',
    prompt:
      'Step 3 — Replanting Properly: What helps a rescued conservation tree re-anchor into woodland soil?',
    choices: [
      'Planting at original root-collar depth with damp soil and a ring of natural leaf mulch.',
      'Burying the lower branches deep underground.',
      'Packing solid concrete around the trunk.',
    ],
    correctIndex: 0,
    explanation:
      'Natural leaf mulch insulates roots, retains moisture, and restores helpful woodland fungi.',
  },
  {
    id: 'rec_tree_4',
    prompt:
      'Step 4 — Protecting Future Growth: Why do heritage trees like American Chestnut and Eastern Hemlock matter so much?',
    choices: [
      'They anchor soil, cool streams, store carbon, and shelter specialized wildlife.',
      'They stop all birds from visiting the woods.',
      'They never drop leaves or cones.',
    ],
    correctIndex: 0,
    explanation:
      'Keystone heritage species shape entire microclimates and food webs across the forest.',
  },
  {
    id: 'rec_tree_5',
    prompt:
      'Step 5 — Guarding the Grove: What keeps restored conservation trees safe from future illegal logging?',
    choices: [
      'Leaving the grove completely unmarked and forgotten.',
      'Active ranger patrols, community stewardship, and clearly marked sanctuary boundaries.',
      'Clearing away all surrounding native understory plants.',
    ],
    correctIndex: 1,
    explanation:
      'Visible community protection and active forestry stewardship deter illegal logging long-term.',
  },
];

const GLOBAL_BIOME_TEASERS: readonly GlobalBiomeTeaser[] = [
  {
    id: 'whispering_woods',
    name: 'Whispering Woods',
    region: 'North American Temperate Forest',
    subtitle: 'Active Conservation Sanctuary • 6 Connected Zones',
    status: 'active',
    teaserFact:
      '60 organic restoration spaces spanning Forest Edge, Fern Hollow, Creekside Refuge, Wildflower Glade, Oak Ridge, and Deep Woodland Sanctuary.',
    unlockHint: 'Active Now in EcoRise',
    gradientCss: 'linear-gradient(135deg, #2d6a4f 0%, #52b788 100%)',
  },
  {
    id: 'emerald_rainforest',
    name: 'Emerald Canopy Rainforest',
    region: 'Neotropical Rainforest',
    subtitle: 'Future Global Sanctuary Biome',
    status: 'planned',
    teaserFact:
      'Towering kapok trees, misty waterfalls, and bright macaws planned for upcoming EcoRise global expansions.',
    unlockHint: 'Coming in Future Expansion',
    gradientCss: 'linear-gradient(135deg, #1b4332 0%, #2a9d8f 100%)',
  },
  {
    id: 'tidal_mangroves',
    name: 'Sunlit Mangrove Coast',
    region: 'Tropical Coastal Estuary',
    subtitle: 'Future Global Sanctuary Biome',
    status: 'planned',
    teaserFact:
      'Salt-tolerant mangrove roots that shelter sea turtles, juvenile fish, and storm-buffered coastlines.',
    unlockHint: 'Coming in Future Expansion',
    gradientCss: 'linear-gradient(135deg, #1d5b79 0%, #468b97 100%)',
  },
];

let cachedCatalog: ValidatedEcoRiseWorldCatalog | null = null;

/**
 * Loads and Zod-validates the EcoRise world catalog once, caching the immutable result.
 */
export function loadEcoRiseWorldCatalog(): ValidatedEcoRiseWorldCatalog {
  if (cachedCatalog) {
    return cachedCatalog;
  }

  const rawCatalog = {
    worldId: 'whispering_woods',
    worldName: 'Whispering Woods',
    worldWidth: ECORISE_WORLD_WIDTH,
    worldHeight: ECORISE_WORLD_HEIGHT,
    zones: [...ECORISE_ZONES],
    spaces: [...buildFreeformSpaces()],
    trees: [...ECORISE_TREES],
    bundles: [...ECORISE_BUNDLES],
    animals: [...ECORISE_ANIMALS],
    collectibles: [...ECORISE_COLLECTIBLES],
    missions: [...ECORISE_MISSIONS],
    rapidRangerQuestions: [...RAPID_RANGER_QUESTIONS],
    animalRecoveryQuestions: [...ANIMAL_RECOVERY_QUESTIONS],
    treeRecoveryQuestions: [...TREE_RECOVERY_QUESTIONS],
    globalBiomes: [...GLOBAL_BIOME_TEASERS],
  };

  const validation = validateEcoRiseWorldCatalog(rawCatalog);
  if (!validation.ok) {
    throw new Error(`Invalid EcoRise world catalog:\n${validation.errors.join('\n')}`);
  }

  cachedCatalog = validation.catalog;
  return cachedCatalog;
}

export function isPortraitPhoneViewport(width: number, height: number): boolean {
  return width < 768 && height > width;
}
