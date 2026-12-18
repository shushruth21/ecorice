/**
 * Original Local Asset Pipeline Manifest for EcoRise — Global Conservation Sanctuary.
 *
 * All textures are bundled locally under `public/assets/guardian/` with zero runtime CDN calls.
 * High-resolution artist replacements or packed Texture Atlases can swap directly into these
 * stable texture keys without changing any gameplay or scene logic.
 */

export type EcoRiseTextureKey =
  | 'terrain_damaged'
  | 'terrain_restored'
  | 'outpost_damaged'
  | 'outpost_restored'
  | 'nursery_stand'
  | 'stone_well'
  | 'tree_white_oak'
  | 'tree_serviceberry'
  | 'tree_evergreen_pine'
  | 'tree_autumn_birch'
  | 'forest_bush_fern'
  | 'forest_fallen_log'
  | 'wildlife_turtle'
  | 'wildlife_wolf';

export interface EcoRiseAssetEntry {
  readonly key: EcoRiseTextureKey;
  readonly path: string;
  readonly category: 'terrain' | 'building' | 'tree' | 'wildlife' | 'prop';
  readonly description: string;
}

export const ECORISE_ASSET_MANIFEST: readonly EcoRiseAssetEntry[] = [
  {
    key: 'terrain_damaged',
    path: '/assets/guardian/terrain_damaged.jpg',
    category: 'terrain',
    description:
      '3/4 isometric damaged woodland clearing (dry soil, murky stream, worn path)',
  },
  {
    key: 'terrain_restored',
    path: '/assets/guardian/terrain_restored.jpg',
    category: 'terrain',
    description:
      '3/4 isometric lush sunlit woodland sanctuary (dense grass, wildflowers, clear brook)',
  },
  {
    key: 'outpost_damaged',
    path: '/assets/guardian/sprites/outpost_damaged.png',
    category: 'building',
    description: 'Weathered cedar timber Ranger Outpost before restoration',
  },
  {
    key: 'outpost_restored',
    path: '/assets/guardian/sprites/outpost_restored.png',
    category: 'building',
    description: 'Restored sunlit cedar Ranger Outpost with glowing porch lantern',
  },
  {
    key: 'nursery_stand',
    path: '/assets/guardian/sprites/nursery_stand.png',
    category: 'building',
    description: 'EcoRise Seed Nursery market stall with forest-green striped awning',
  },
  {
    key: 'stone_well',
    path: '/assets/guardian/sprites/stone_well.png',
    category: 'prop',
    description: 'Mossy stone woodland spring well',
  },
  {
    key: 'tree_white_oak',
    path: '/assets/guardian/sprites/tree_white_oak.png',
    category: 'tree',
    description:
      'Mature 3/4 isometric volumetric White Oak tree (also drives Birch, Maple, Cedar & Chestnut variants)',
  },
  {
    key: 'tree_serviceberry',
    path: '/assets/guardian/sprites/tree_serviceberry.png',
    category: 'tree',
    description: 'Mature 3/4 isometric berry-laden Serviceberry understory tree',
  },
  {
    key: 'tree_evergreen_pine',
    path: '/assets/guardian/sprites/tree_evergreen_pine.png',
    category: 'tree',
    description:
      'Tall 3/4 isometric Eastern White Pine evergreen conifer for woodland depth',
  },
  {
    key: 'tree_autumn_birch',
    path: '/assets/guardian/sprites/tree_autumn_birch.png',
    category: 'tree',
    description: 'Airy 3/4 isometric Paper Birch deciduous woodland tree with white bark',
  },
  {
    key: 'forest_bush_fern',
    path: '/assets/guardian/sprites/forest_bush_fern.png',
    category: 'prop',
    description: 'Dense woodland fern, shrub, and wildflower undergrowth cluster',
  },
  {
    key: 'forest_fallen_log',
    path: '/assets/guardian/sprites/forest_fallen_log.png',
    category: 'prop',
    description: 'Mossy fallen nurse log with shelf mushrooms and woodland stones',
  },
  {
    key: 'wildlife_turtle',
    path: '/assets/guardian/sprites/wildlife_turtle.png',
    category: 'wildlife',
    description: 'Eastern Box Turtle (Terrapene carolina, IUCN VU) isometric sprite',
  },
  {
    key: 'wildlife_wolf',
    path: '/assets/guardian/sprites/wildlife_wolf.png',
    category: 'wildlife',
    description: 'Red Wolf (Canis rufus, IUCN CR) isometric sprite',
  },
];
