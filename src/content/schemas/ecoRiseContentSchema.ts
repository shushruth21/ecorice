import { z } from 'zod';

/**
 * Strict Zod schemas for EcoRise static world content.
 * Designed for Global Conservation Sanctuary extensibility while validating
 * all Batch 1 zones, restoration spaces, tree species, bundles, wildlife,
 * missions, collectibles, avatar customization, and ranger challenges.
 */

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'reviewedDate must follow YYYY-MM-DD format.');

export const guardianCharacterModelSchema = z.enum(['girl', 'boy']);
export type GuardianCharacterModel = z.infer<typeof guardianCharacterModelSchema>;

export const guardianSkinToneIdSchema = z.enum([
  'porcelain',
  'warm_peach',
  'golden_tan',
  'warm_caramel',
  'rich_chestnut',
  'deep_espresso',
]);
export type GuardianSkinToneId = z.infer<typeof guardianSkinToneIdSchema>;

export const guardianHairstyleIdSchema = z.enum([
  'wavy_bob',
  'curly_puff',
  'ranger_braid',
  'spiky_crop',
  'long_flowing',
]);
export type GuardianHairstyleId = z.infer<typeof guardianHairstyleIdSchema>;

export const guardianHairColorIdSchema = z.enum([
  'espresso',
  'chestnut',
  'auburn',
  'golden',
  'midnight',
]);
export type GuardianHairColorId = z.infer<typeof guardianHairColorIdSchema>;

export const guardianCloakColorIdSchema = z.enum([
  'forest_moss',
  'emerald_pine',
  'autumn_fern',
  'twilight_sage',
]);
export type GuardianCloakColorId = z.infer<typeof guardianCloakColorIdSchema>;

export const guardianOutfitIdSchema = z.enum([
  'moss_vest',
  'sunleaf_parka',
  'brook_tunic',
  'berry_windbreaker',
]);
export type GuardianOutfitId = z.infer<typeof guardianOutfitIdSchema>;

export const guardianHatIdSchema = z.enum([
  'ranger_brim',
  'sprout_beanie',
  'acorn_beret',
  'none',
]);
export type GuardianHatId = z.infer<typeof guardianHatIdSchema>;

export const guardianEquipmentIdSchema = z.enum([
  'signature',
  'water_flask',
  'lantern_kit',
  'none',
]);
export type GuardianEquipmentId = z.infer<typeof guardianEquipmentIdSchema>;

export const guardianBackpackIdSchema = z.enum([
  'field_pack',
  'seed_satchel',
  'solar_kit',
  'binoculars_pack',
]);
export type GuardianBackpackId = z.infer<typeof guardianBackpackIdSchema>;

export const guardianAvatarConfigSchema = z
  .object({
    characterModel: guardianCharacterModelSchema.default('girl'),
    name: z.string().trim().min(1).max(24),
    skinTone: guardianSkinToneIdSchema,
    hairstyle: guardianHairstyleIdSchema,
    hairColor: guardianHairColorIdSchema,
    cloakColor: guardianCloakColorIdSchema.default('forest_moss'),
    outfit: guardianOutfitIdSchema,
    hat: guardianHatIdSchema,
    equipment: guardianEquipmentIdSchema.default('signature'),
    backpack: guardianBackpackIdSchema,
  })
  .strict();
export type GuardianAvatarConfig = z.infer<typeof guardianAvatarConfigSchema>;

export const ecoRiseSpeciesIdSchema = z.enum([
  'serviceberry',
  'paper_birch',
  'white_oak',
  'sugar_maple',
  'black_cherry',
  'eastern_red_cedar',
  'american_chestnut',
  'eastern_hemlock',
]);
export type EcoRiseSpeciesId = z.infer<typeof ecoRiseSpeciesIdSchema>;

export const ecoRiseTreeCategorySchema = z.enum(['normal', 'special']);
export type EcoRiseTreeCategory = z.infer<typeof ecoRiseTreeCategorySchema>;

export const fieldGuideTreeGroupSchema = z.enum([
  'pioneer',
  'canopy',
  'wildlife_shelter',
  'conservation_special',
]);
export type FieldGuideTreeGroup = z.infer<typeof fieldGuideTreeGroupSchema>;

export const woodlandZoneIdSchema = z.enum([
  'forest_edge',
  'fern_hollow',
  'creekside_refuge',
  'wildflower_glade',
  'oak_ridge',
  'deep_woodland_sanctuary',
]);
export type WoodlandZoneId = z.infer<typeof woodlandZoneIdSchema>;

export const ecoRiseObstacleKindSchema = z.enum([
  'brush',
  'stump',
  'rocks',
  'fallen_wood',
]);
export type EcoRiseObstacleKind = z.infer<typeof ecoRiseObstacleKindSchema>;

export const wildlifeGuideCategorySchema = z.enum(['visitors', 'residents', 'protected']);
export type WildlifeGuideCategory = z.infer<typeof wildlifeGuideCategorySchema>;

export const ecoRiseTreeSpecSchema = z
  .object({
    id: ecoRiseSpeciesIdSchema,
    name: z.string().min(2),
    scientificName: z.string().min(3),
    category: ecoRiseTreeCategorySchema,
    guideGroup: fieldGuideTreeGroupSchema,
    costTreelings: z.number().int().positive(),
    maturityRewardTreelings: z.number().int().positive(),
    /** Supports fast demo-friendly Batch 1 durations and future Batch 2 multi-hour rarity growth. */
    growthDurationSec: z.number().int().min(10).max(86400),
    role: z.string().min(4),
    description: z.string().min(12),
    unlockNote: z.string().min(6),
    canopyColor: z.number().int().min(0).max(0xffffff),
    highlightColor: z.number().int().min(0).max(0xffffff),
    trunkColor: z.number().int().min(0).max(0xffffff),
    accentColor: z.number().int().min(0).max(0xffffff),
    cssSwatch: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    ecosystemRegion: z.string().min(2),
    sourceCitation: z.string().min(4),
    reviewedDate: isoDateSchema,
  })
  .strict();
export type EcoRiseTreeSpec = z.infer<typeof ecoRiseTreeSpecSchema>;

export const ecoRiseBundleSpecSchema = z
  .object({
    id: z.string().min(3),
    name: z.string().min(3),
    costTreelings: z.number().int().positive(),
    savingsText: z.string().min(4),
    description: z.string().min(8),
    contents: z
      .array(
        z
          .object({
            speciesId: ecoRiseSpeciesIdSchema,
            quantity: z.number().int().positive(),
          })
          .strict(),
      )
      .min(2),
  })
  .strict();
export type EcoRiseBundleSpec = z.infer<typeof ecoRiseBundleSpecSchema>;

export const woodlandZoneSpecSchema = z
  .object({
    id: woodlandZoneIdSchema,
    order: z.number().int().positive(),
    name: z.string().min(2),
    subtitle: z.string().min(6),
    badgeTitle: z.string().min(2),
    centerX: z.number().finite().positive(),
    centerY: z.number().finite().positive(),
    terrainTint: z.number().int().min(0).max(0xffffff),
    accentCss: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  })
  .strict();
export type WoodlandZoneSpec = z.infer<typeof woodlandZoneSpecSchema>;

export const restorationSpaceSpecSchema = z
  .object({
    id: z.string().regex(/^gp_\d{2}$/),
    index: z.number().int().positive(),
    zoneId: woodlandZoneIdSchema,
    zoneName: z.string().min(2),
    label: z.string().min(3),
    worldX: z.number().finite().nonnegative(),
    worldY: z.number().finite().nonnegative(),
    scale: z.number().finite().min(0.5).max(2),
    obstacle: ecoRiseObstacleKindSchema,
  })
  .strict();
export type RestorationSpaceSpec = z.infer<typeof restorationSpaceSpecSchema>;

export const ecoRiseAnimalSpecSchema = z
  .object({
    id: z.string().min(3),
    name: z.string().min(2),
    scientificName: z.string().min(3),
    guideCategory: wildlifeGuideCategorySchema,
    conservationBadge: z.string().min(3),
    zoneId: woodlandZoneIdSchema,
    role: z.string().min(4),
    habitatFact: z.string().min(12),
    trustReason: z.string().min(10),
    homeWorldX: z.number().finite().nonnegative(),
    homeWorldY: z.number().finite().nonnegative(),
    sourceCitation: z.string().min(4),
    reviewedDate: isoDateSchema,
  })
  .strict();
export type EcoRiseAnimalSpec = z.infer<typeof ecoRiseAnimalSpecSchema>;

export const discoveryCollectibleSpecSchema = z
  .object({
    id: z.string().min(3),
    name: z.string().min(3),
    zoneId: woodlandZoneIdSchema,
    icon: z.string().min(1),
    fact: z.string().min(12),
    unlockTreesInZone: z.number().int().positive(),
  })
  .strict();
export type DiscoveryCollectibleSpec = z.infer<typeof discoveryCollectibleSpecSchema>;

export const conservationMissionSpecSchema = z
  .object({
    id: z.string().min(3),
    title: z.string().min(3),
    description: z.string().min(10),
    rewardTreelings: z.number().int().positive(),
    rewardSpecialSeed: ecoRiseSpeciesIdSchema.optional(),
  })
  .strict();
export type ConservationMissionSpec = z.infer<typeof conservationMissionSpecSchema>;

export const rangerQuizQuestionSchema = z
  .object({
    id: z.string().min(3),
    prompt: z.string().min(10),
    choices: z.tuple([z.string().min(2), z.string().min(2), z.string().min(2)]),
    correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    explanation: z.string().min(10),
  })
  .strict();
export type RangerQuizQuestion = z.infer<typeof rangerQuizQuestionSchema>;

export const globalBiomeTeaserSchema = z
  .object({
    id: z.string().min(3),
    name: z.string().min(3),
    region: z.string().min(3),
    subtitle: z.string().min(6),
    status: z.enum(['active', 'planned']),
    teaserFact: z.string().min(12),
    unlockHint: z.string().min(4),
    gradientCss: z.string().min(8),
  })
  .strict();
export type GlobalBiomeTeaser = z.infer<typeof globalBiomeTeaserSchema>;

export const ecoRiseWorldCatalogSchema = z
  .object({
    worldId: z.string().min(3),
    worldName: z.string().min(3),
    worldWidth: z.number().int().positive(),
    worldHeight: z.number().int().positive(),
    zones: z.array(woodlandZoneSpecSchema).min(1),
    spaces: z.array(restorationSpaceSpecSchema).min(1),
    trees: z.array(ecoRiseTreeSpecSchema).min(1),
    bundles: z.array(ecoRiseBundleSpecSchema).min(1),
    animals: z.array(ecoRiseAnimalSpecSchema).min(1),
    collectibles: z.array(discoveryCollectibleSpecSchema).min(1),
    missions: z.array(conservationMissionSpecSchema).min(1),
    rapidRangerQuestions: z.array(rangerQuizQuestionSchema).length(3),
    animalRecoveryQuestions: z.array(rangerQuizQuestionSchema).length(5),
    treeRecoveryQuestions: z.array(rangerQuizQuestionSchema).length(5),
    globalBiomes: z.array(globalBiomeTeaserSchema).min(1),
  })
  .strict();

export type RawEcoRiseWorldCatalog = z.infer<typeof ecoRiseWorldCatalogSchema>;

export interface ValidatedEcoRiseWorldCatalog extends RawEcoRiseWorldCatalog {
  readonly zonesById: Readonly<Record<WoodlandZoneId, WoodlandZoneSpec>>;
  readonly spacesById: Readonly<Record<string, RestorationSpaceSpec>>;
  readonly treesById: Readonly<Record<EcoRiseSpeciesId, EcoRiseTreeSpec>>;
  readonly bundlesById: Readonly<Record<string, EcoRiseBundleSpec>>;
  readonly animalsById: Readonly<Record<string, EcoRiseAnimalSpec>>;
  readonly missionsById: Readonly<Record<string, ConservationMissionSpec>>;
}

export type WorldCatalogValidationResult =
  | { readonly ok: true; readonly catalog: ValidatedEcoRiseWorldCatalog }
  | { readonly ok: false; readonly errors: readonly string[] };

/**
 * Validates the complete EcoRise static world catalog, checking uniqueness,
 * cross-references (zone IDs, species IDs, transparent bundle pricing), and bounds.
 */
export function validateEcoRiseWorldCatalog(
  input: unknown,
): WorldCatalogValidationResult {
  const parsed = ecoRiseWorldCatalogSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
        return `${path}: ${issue.message}`;
      }),
    };
  }

  const data = parsed.data;
  const errors: string[] = [];

  const zoneIds = new Set<string>();
  for (const zone of data.zones) {
    if (zoneIds.has(zone.id)) {
      errors.push(`zones: Duplicate zone id "${zone.id}".`);
    }
    zoneIds.add(zone.id);
  }

  const spaceIds = new Set<string>();
  for (const space of data.spaces) {
    if (spaceIds.has(space.id)) {
      errors.push(`spaces: Duplicate space id "${space.id}".`);
    }
    spaceIds.add(space.id);
    if (!zoneIds.has(space.zoneId)) {
      errors.push(`spaces.${space.id}: Unknown zoneId "${space.zoneId}".`);
    }
    if (space.worldX > data.worldWidth || space.worldY > data.worldHeight) {
      errors.push(`spaces.${space.id}: Coordinates exceed world bounds.`);
    }
  }

  const treeIds = new Set<string>();
  const treesByIdMap: Partial<Record<EcoRiseSpeciesId, EcoRiseTreeSpec>> = {};
  for (const tree of data.trees) {
    if (treeIds.has(tree.id)) {
      errors.push(`trees: Duplicate species id "${tree.id}".`);
    }
    treeIds.add(tree.id);
    treesByIdMap[tree.id] = tree;
  }

  const bundleIds = new Set<string>();
  for (const bundle of data.bundles) {
    if (bundleIds.has(bundle.id)) {
      errors.push(`bundles: Duplicate bundle id "${bundle.id}".`);
    }
    bundleIds.add(bundle.id);
    let individualSum = 0;
    for (const item of bundle.contents) {
      const spec = treesByIdMap[item.speciesId];
      if (!spec) {
        errors.push(`bundles.${bundle.id}: Unknown speciesId "${item.speciesId}".`);
      } else {
        individualSum += spec.costTreelings * item.quantity;
      }
    }
    if (individualSum > 0 && bundle.costTreelings > individualSum) {
      errors.push(
        `bundles.${bundle.id}: Bundle cost (${bundle.costTreelings}) exceeds individual total (${individualSum}).`,
      );
    }
  }

  const animalIds = new Set<string>();
  for (const animal of data.animals) {
    if (animalIds.has(animal.id)) {
      errors.push(`animals: Duplicate animal id "${animal.id}".`);
    }
    animalIds.add(animal.id);
    if (!zoneIds.has(animal.zoneId)) {
      errors.push(`animals.${animal.id}: Unknown zoneId "${animal.zoneId}".`);
    }
  }

  const missionIds = new Set<string>();
  for (const mission of data.missions) {
    if (missionIds.has(mission.id)) {
      errors.push(`missions: Duplicate mission id "${mission.id}".`);
    }
    missionIds.add(mission.id);
    if (mission.rewardSpecialSeed && !treeIds.has(mission.rewardSpecialSeed)) {
      errors.push(
        `missions.${mission.id}: Unknown rewardSpecialSeed "${mission.rewardSpecialSeed}".`,
      );
    }
  }

  const quizIds = new Set<string>();
  for (const q of [
    ...data.rapidRangerQuestions,
    ...data.animalRecoveryQuestions,
    ...data.treeRecoveryQuestions,
  ]) {
    if (quizIds.has(q.id)) {
      errors.push(`quiz: Duplicate question id "${q.id}".`);
    }
    quizIds.add(q.id);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const zonesById = Object.fromEntries(data.zones.map((z) => [z.id, z])) as Record<
    WoodlandZoneId,
    WoodlandZoneSpec
  >;
  const spacesById = Object.fromEntries(data.spaces.map((s) => [s.id, s]));
  const treesById = Object.fromEntries(data.trees.map((t) => [t.id, t])) as Record<
    EcoRiseSpeciesId,
    EcoRiseTreeSpec
  >;
  const bundlesById = Object.fromEntries(data.bundles.map((b) => [b.id, b]));
  const animalsById = Object.fromEntries(data.animals.map((a) => [a.id, a]));
  const missionsById = Object.fromEntries(data.missions.map((m) => [m.id, m]));

  return {
    ok: true,
    catalog: {
      ...data,
      zonesById,
      spacesById,
      treesById,
      bundlesById,
      animalsById,
      missionsById,
    },
  };
}
