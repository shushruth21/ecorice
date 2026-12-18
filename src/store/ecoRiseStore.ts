import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import {
  DEFAULT_GUARDIAN_AVATAR,
  INITIAL_GUARDIAN_WORLD_X,
  INITIAL_GUARDIAN_WORLD_Y,
  loadEcoRiseWorldCatalog,
} from '../content/data/ecoRiseWorld';
import type {
  EcoRiseSpeciesId,
  GuardianAvatarConfig,
  ValidatedEcoRiseWorldCatalog,
  WoodlandZoneId,
} from '../content/schemas/ecoRiseContentSchema';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  type SaveMode,
  type SaveRepository,
} from '../persistence/interfaces/SaveRepository';
import {
  detectLegacySaves,
  EcoRiseInMemoryDemoRepository,
  EcoRiseLocalStorageRepository,
  exportEcoRiseSaveJson,
  getBrowserLocalStorage,
  markLegacyMigrationHandled,
  migrateSelectedLegacySave,
  parseImportedEcoRiseSaveJson,
  startFreshWithLegacyBackup,
  type EcoRiseStorageLike,
  type LegacyMigrationDetection,
  type LegacySaveSource,
} from '../persistence/ecorise';
import {
  awardEcoRiseTriviaReward,
  claimEcoRiseMission,
  clearEcoRiseObstacle,
  createInitialEcoRiseState,
  deriveEcoRiseMetrics,
  ECORISE_RANGER_WARNING_SEC,
  evaluateEcoRiseTreeGrowth,
  hydrateEcoRiseState,
  plantEcoRiseSeed,
  purchaseEcoRiseBundle,
  purchaseEcoRiseSeed,
  resolveEcoRiseRangerChallenge,
  resolveEcoRiseRecoveryChallenge,
  restoreEcoRiseOutpost,
  selectRangerAlertTarget,
  tickEcoRiseAlertTimer,
  updateEcoRiseAvatar,
  waterEcoRiseTree,
  type EcoRiseGameState,
  type EcoRisePlantedTree,
  type EcoRiseThreatKind,
} from '../simulation/ecorise';
import { createTreelingsBalance } from '../simulation/economy/treelings';
import {
  calculateTriviaRoundReward,
  type TriviaAnswerSummary,
  type TriviaRewardBreakdown,
} from '../simulation/trivia/natureTrivia';

export type EcoRiseScreen = 'entry' | 'onboarding' | 'world';

export type EcoRiseModalId =
  | 'none'
  | 'avatar'
  | 'marketplace'
  | 'field_guide'
  | 'missions'
  | 'trivia'
  | 'threat_quiz'
  | 'recovery_quiz'
  | 'settings'
  | 'demo_confirm'
  | 'demo_tools'
  | 'world_map'
  | 'victory';

export type EcoRiseTool =
  | { readonly kind: 'water' }
  | { readonly kind: 'shovel' }
  | { readonly kind: 'plant'; readonly speciesId: EcoRiseSpeciesId };

export type GuardianReactionKind =
  'idle' | 'walk' | 'run' | 'water' | 'dig' | 'plant' | 'celebrate' | 'alert';

export interface ActiveRangerAlert {
  readonly threatKind: EcoRiseThreatKind;
  readonly targetKind: 'animal' | 'special_tree';
  readonly targetName: string;
  readonly targetSpaceId?: string;
  readonly zoneId: WoodlandZoneId;
  readonly countdownSec: number;
}

export interface EcoRiseTapEffect {
  readonly id: number;
  readonly kind: 'water' | 'plant' | 'dig' | 'protect' | 'celebrate';
  readonly worldX: number;
  readonly worldY: number;
  readonly label?: string;
}

export interface EcoRiseCameraCommand {
  readonly id: number;
  readonly kind:
    'zoom_in' | 'zoom_out' | 'return_to_guardian' | 'focus_zone' | 'pan_to_point';
  readonly zoneId?: WoodlandZoneId;
  readonly worldX?: number;
  readonly worldY?: number;
}

export interface EcoRiseStatusToast {
  readonly id: number;
  readonly tone: 'info' | 'success' | 'warning';
  readonly text: string;
}

export type ClaimTriviaRoundResult =
  | { readonly ok: true; readonly breakdown: TriviaRewardBreakdown }
  | { readonly ok: false; readonly message: string };

export interface EcoRiseStoreState {
  // Authoritative domain state
  readonly gameState: EcoRiseGameState;
  readonly mode: SaveMode;
  readonly growthSpeedMultiplier: number;
  readonly hasNormalSave: boolean;
  readonly legacyMigration: LegacyMigrationDetection;
  readonly lastPersistenceNotice: string | null;

  // Navigation & UI state (session-only, never persisted)
  readonly screen: EcoRiseScreen;
  readonly activeModal: EcoRiseModalId;
  readonly selectedTool: EcoRiseTool;
  readonly selectedSpaceId: string | null;
  readonly inspectedAnimalId: string | null;
  readonly activeZoneId: WoodlandZoneId;
  readonly isAccessibleDrawerOpen: boolean;

  // Ranger alert & recovery session state
  readonly threatPhase: 'idle' | 'warning' | 'quiz';
  readonly activeAlert: ActiveRangerAlert | null;
  readonly activeRecoveryCaseId: string | null;

  // Playable Nature Trivia session state (session-only reward cap)
  readonly completedTriviaRoundsInSession: number;
  readonly claimedTriviaRoundIds: readonly string[];

  // Victory modal once-per-session flag
  readonly hasAnnouncedVictoryInSession: boolean;

  // Non-persisted Phaser visual cues
  readonly guardianWorldX: number;
  readonly guardianWorldY: number;
  readonly guardianReaction: GuardianReactionKind;
  readonly guardianReactionNonce: number;
  readonly lastTapEffect: EcoRiseTapEffect | null;
  readonly lastCameraCommand: EcoRiseCameraCommand | null;
  readonly statusToast: EcoRiseStatusToast | null;

  // Accessibility & audio toggles
  readonly reducedMotionOverride: boolean | null;
  readonly soundEnabled: boolean;

  // Lifecycle & persistence actions
  readonly bootstrap: (nowMs?: number) => void;
  readonly startOnboarding: () => void;
  readonly completeGuardianOnboarding: (
    avatar: GuardianAvatarConfig,
    nowMs?: number,
  ) => void;
  readonly startOrContinueGame: (nowMs?: number) => void;
  readonly chooseLegacyMigration: (source: LegacySaveSource, nowMs?: number) => boolean;
  readonly chooseFreshStart: (nowMs?: number) => boolean;
  readonly hydrateNow: (nowMs?: number) => void;
  readonly exportSave: (nowMs?: number) => {
    readonly ok: boolean;
    readonly json?: string;
    readonly message: string;
  };
  readonly importSave: (
    rawJson: string,
    nowMs?: number,
  ) => { readonly ok: boolean; readonly message: string };
  readonly resetNormalSave: (nowMs?: number) => void;

  // Isolated Judge Demo Mode actions
  readonly enterDemoMode: (nowMs?: number) => void;
  readonly resetDemoMode: (nowMs?: number) => void;
  readonly exitDemoMode: (nowMs?: number) => void;

  // Core forest & economy actions
  readonly selectTool: (tool: EcoRiseTool) => void;
  readonly selectSpace: (spaceId: string | null) => void;
  readonly interactWithSpace: (spaceId: string, nowMs?: number) => boolean;
  readonly clearSpace: (spaceId: string, nowMs?: number) => boolean;
  readonly plantInSpace: (
    spaceId: string,
    speciesId: EcoRiseSpeciesId,
    nowMs?: number,
  ) => boolean;
  readonly waterSpace: (spaceId: string, nowMs?: number) => boolean;
  readonly buySeed: (speciesId: EcoRiseSpeciesId, nowMs?: number) => boolean;
  readonly buyBundle: (bundleId: string, nowMs?: number) => boolean;
  readonly claimMission: (missionId: string, nowMs?: number) => boolean;
  readonly claimTriviaRoundReward: (
    roundId: string,
    answers: readonly TriviaAnswerSummary[],
    nowMs?: number,
  ) => ClaimTriviaRoundResult;
  readonly restoreOutpost: (nowMs?: number) => void;
  readonly saveAvatar: (avatar: GuardianAvatarConfig, nowMs?: number) => void;

  // Wildlife, Ranger Alerts & Recovery
  readonly inspectAnimal: (animalId: string | null) => void;
  readonly tickActivePlayAlert: (deltaMs: number, nowMs?: number) => void;
  readonly tickAlertCountdown: (nowMs?: number) => void;
  readonly openThreatQuiz: () => void;
  readonly completeThreatQuiz: (
    correctCount: number,
    totalQuestions: number,
    nowMs?: number,
  ) => boolean;
  readonly openRecoveryQuiz: (caseId: string) => void;
  readonly completeRecoveryQuiz: (
    correctCount: number,
    totalQuestions: number,
    nowMs?: number,
  ) => boolean;

  // UI, camera & accessibility controls
  readonly openModal: (modal: EcoRiseModalId) => void;
  readonly closeModal: () => void;
  readonly returnToEntry: () => void;
  readonly toggleAccessibleDrawer: (open?: boolean) => void;
  readonly setActiveZoneId: (zoneId: WoodlandZoneId) => void;
  readonly focusZone: (zoneId: WoodlandZoneId) => void;
  readonly panToSpace: (spaceId: string) => void;
  readonly requestZoomIn: () => void;
  readonly requestZoomOut: () => void;
  readonly returnToGuardian: () => void;
  readonly toggleReducedMotion: () => void;
  readonly toggleSound: () => void;
  readonly markVictoryAnnounced: () => void;
  readonly dismissToast: () => void;

  // Strictly Demo-Mode-only Judge Showcase shortcuts (refused in normal mode!)
  readonly demoReadyWaterTimers: (nowMs?: number) => boolean;
  readonly demoAdvanceGrowthStage: (nowMs?: number) => boolean;
  readonly demoUnlock15NormalTrees: (nowMs?: number) => boolean;
  readonly demoUnlock10SpecialTrees: (nowMs?: number) => boolean;
  readonly demoTriggerRangerAlert: (nowMs?: number) => boolean;
  readonly demoWinRangerDefense: (nowMs?: number) => boolean;
  readonly demoCreateRecoveryCase: (nowMs?: number) => boolean;
  readonly demoShowcaseRestoredSanctuary: (nowMs?: number) => boolean;
}

const catalog: ValidatedEcoRiseWorldCatalog = loadEcoRiseWorldCatalog();

let storageAdapter: EcoRiseStorageLike | null = getBrowserLocalStorage();
let normalRepository: SaveRepository<EcoRiseGameState> =
  new EcoRiseLocalStorageRepository(catalog, storageAdapter);
let demoRepository: SaveRepository<EcoRiseGameState> = new EcoRiseInMemoryDemoRepository(
  catalog,
);

let effectCounter = 1;
let cameraCounter = 1;
let toastCounter = 1;
let savedNormalTriviaRounds = 0;
let savedNormalClaimedTriviaIds: readonly string[] = [];

function nextToast(tone: EcoRiseStatusToast['tone'], text: string): EcoRiseStatusToast {
  toastCounter += 1;
  return { id: toastCounter, tone, text };
}

function getZoneForPoint(worldX: number, worldY: number): WoodlandZoneId {
  let nearest: WoodlandZoneId = 'forest_edge';
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const zone of catalog.zones) {
    const dx = zone.centerX - worldX;
    const dy = zone.centerY - worldY;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      nearest = zone.id;
    }
  }
  return nearest;
}

function persistForMode(
  mode: SaveMode,
  state: EcoRiseGameState,
  nowMs: number,
): string | null {
  const repo = mode === 'demo' ? demoRepository : normalRepository;
  const result = repo.save({
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    savedAtMs: Math.trunc(nowMs),
    mode,
    payload: state,
  });
  return result.ok ? null : result.message;
}

function buildDemoPlantedTree(
  spaceId: string,
  speciesId: EcoRiseSpeciesId,
  nowMs: number,
  mature: boolean,
  index: number,
): EcoRisePlantedTree {
  const spec = catalog.treesById[speciesId];
  const durationMs = (spec?.growthDurationSec ?? 60) * 1000;
  return {
    instanceId: `demo_tree_${spaceId}_${index}`,
    spaceId,
    speciesId,
    plantedAtMs: mature ? Math.max(0, nowMs - durationMs - 1000) : nowMs,
    growthDurationMs: durationMs,
    growthBoostMs: mature ? durationMs : 0,
    wateredCount: mature ? 3 : 0,
    lastWateredAtMs: mature ? Math.max(0, nowMs - 20_000) : null,
    waterReadyAtMs: nowMs,
    maturityRewardClaimed: mature,
    rescuePending: false,
  };
}

/**
 * Allows automated tests to inject an isolated StorageLike without touching browser localStorage.
 */
export function configureEcoRisePersistenceForTests(
  storage: EcoRiseStorageLike | null,
  nowMs = 1_700_000_000_000,
): void {
  storageAdapter = storage;
  normalRepository = new EcoRiseLocalStorageRepository(catalog, storageAdapter);
  demoRepository = new EcoRiseInMemoryDemoRepository(catalog);
  savedNormalTriviaRounds = 0;
  savedNormalClaimedTriviaIds = [];
  useEcoRiseStore.setState({
    gameState: createInitialEcoRiseState(catalog, nowMs),
    mode: 'normal',
    growthSpeedMultiplier: 1,
    hasNormalSave: false,
    legacyMigration: detectLegacySaves(catalog, storageAdapter),
    lastPersistenceNotice: null,
    screen: 'entry',
    activeModal: 'none',
    selectedTool: { kind: 'plant', speciesId: 'serviceberry' },
    selectedSpaceId: null,
    inspectedAnimalId: null,
    activeZoneId: 'forest_edge',
    isAccessibleDrawerOpen: false,
    threatPhase: 'idle',
    activeAlert: null,
    activeRecoveryCaseId: null,
    completedTriviaRoundsInSession: 0,
    claimedTriviaRoundIds: [],
    hasAnnouncedVictoryInSession: false,
    guardianWorldX: INITIAL_GUARDIAN_WORLD_X,
    guardianWorldY: INITIAL_GUARDIAN_WORLD_Y,
    guardianReaction: 'idle',
    guardianReactionNonce: 0,
    lastTapEffect: null,
    lastCameraCommand: null,
    statusToast: null,
    reducedMotionOverride: null,
    soundEnabled: true,
  });
}

export const useEcoRiseStore = create<EcoRiseStoreState>()(
  subscribeWithSelector((set, get) => ({
    gameState: createInitialEcoRiseState(catalog, Date.now()),
    mode: 'normal',
    growthSpeedMultiplier: 1,
    hasNormalSave: false,
    legacyMigration: detectLegacySaves(catalog, storageAdapter),
    lastPersistenceNotice: null,

    screen: 'entry',
    activeModal: 'none',
    selectedTool: { kind: 'plant', speciesId: 'serviceberry' },
    selectedSpaceId: null,
    inspectedAnimalId: null,
    activeZoneId: 'forest_edge',
    isAccessibleDrawerOpen: false,

    threatPhase: 'idle',
    activeAlert: null,
    activeRecoveryCaseId: null,

    completedTriviaRoundsInSession: 0,
    claimedTriviaRoundIds: [],
    hasAnnouncedVictoryInSession: false,

    guardianWorldX: INITIAL_GUARDIAN_WORLD_X,
    guardianWorldY: INITIAL_GUARDIAN_WORLD_Y,
    guardianReaction: 'idle',
    guardianReactionNonce: 0,
    lastTapEffect: null,
    lastCameraCommand: null,
    statusToast: null,

    reducedMotionOverride: null,
    soundEnabled: true,

    bootstrap: (nowMs = Date.now()) => {
      const migration = detectLegacySaves(catalog, storageAdapter);
      const loaded = normalRepository.load();

      if (loaded.ok) {
        const hydrated = hydrateEcoRiseState(loaded.value.payload, catalog, nowMs, 1);
        const notice = persistForMode('normal', hydrated.state, nowMs);
        set({
          gameState: hydrated.state,
          mode: 'normal',
          growthSpeedMultiplier: 1,
          hasNormalSave: true,
          legacyMigration: migration,
          lastPersistenceNotice: notice,
        });
        return;
      }

      const fresh = createInitialEcoRiseState(catalog, nowMs);
      const corruptNotice =
        loaded.error === 'CORRUPTED_DATA' || loaded.error === 'UNSUPPORTED_VERSION'
          ? `Previous EcoRise save could not be loaded (${loaded.error}). Started fresh safely.`
          : null;

      set({
        gameState: fresh,
        mode: 'normal',
        growthSpeedMultiplier: 1,
        hasNormalSave: false,
        legacyMigration: migration,
        lastPersistenceNotice: corruptNotice,
      });
    },

    startOnboarding: () => {
      set({
        screen: 'onboarding',
        activeModal: 'none',
      });
    },

    completeGuardianOnboarding: (avatar, nowMs = Date.now()) => {
      const state = get();
      const updated = updateEcoRiseAvatar(state.gameState, avatar, nowMs);
      const baseState = updated.ok ? updated.state : state.gameState;
      const hydrated = hydrateEcoRiseState(
        baseState,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      const nextState: EcoRiseGameState = {
        ...hydrated.state,
        hasCompletedIntro: true,
      };
      const notice = persistForMode(state.mode, nextState, nowMs);
      set({
        gameState: nextState,
        hasNormalSave: state.mode === 'normal' ? true : state.hasNormalSave,
        screen: 'world',
        activeModal: 'none',
        guardianReaction: 'celebrate',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastPersistenceNotice: notice,
        statusToast: nextToast(
          'success',
          `Welcome to Whispering Woods, ${nextState.avatar.name}! Tap any clearing to plant, water, or shovel.`,
        ),
      });
    },

    startOrContinueGame: (nowMs = Date.now()) => {
      const state = get();
      const hydrated = hydrateEcoRiseState(
        state.gameState,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      const nextState: EcoRiseGameState = {
        ...hydrated.state,
        hasCompletedIntro: true,
      };
      const notice = persistForMode(state.mode, nextState, nowMs);
      set({
        gameState: nextState,
        hasNormalSave: state.mode === 'normal' ? true : state.hasNormalSave,
        screen: 'world',
        lastPersistenceNotice: notice,
        statusToast: nextToast(
          'success',
          'Welcome to EcoRise! Tap any clearing to plant, water, or shovel.',
        ),
      });
    },

    chooseLegacyMigration: (source, nowMs = Date.now()) => {
      // 1-2. Backup original legacy saves, convert, and strictly validate.
      const result = migrateSelectedLegacySave(source, catalog, nowMs, storageAdapter);
      if (!result.ok) {
        set({
          lastPersistenceNotice: result.message,
          statusToast: nextToast('warning', result.message),
        });
        return false;
      }

      // 3-4. Hydrate and persist the new EcoRise save BEFORE marking migration handled.
      const hydrated = hydrateEcoRiseState(result.state, catalog, nowMs, 1);
      const persistError = persistForMode('normal', hydrated.state, nowMs);
      if (persistError !== null) {
        const failureMsg = `Could not save migrated EcoRise forest (${persistError}). Your original save and backup are intact—please free browser storage and retry.`;
        set({
          legacyMigration: detectLegacySaves(catalog, storageAdapter),
          lastPersistenceNotice: failureMsg,
          statusToast: nextToast('warning', failureMsg),
        });
        return false;
      }

      // 5. Persistence succeeded: now mark legacy migration handled.
      markLegacyMigrationHandled(storageAdapter);
      const updatedMigration = detectLegacySaves(catalog, storageAdapter);

      set({
        gameState: hydrated.state,
        mode: 'normal',
        growthSpeedMultiplier: 1,
        hasNormalSave: true,
        legacyMigration: updatedMigration,
        screen: 'world',
        lastPersistenceNotice: null,
        statusToast: nextToast('success', result.message),
      });
      return true;
    },

    chooseFreshStart: (nowMs = Date.now()) => {
      // 1. Back up legacy saves before creating fresh state.
      const fresh = startFreshWithLegacyBackup(catalog, nowMs, storageAdapter);
      const nextState: EcoRiseGameState = { ...fresh, hasCompletedIntro: true };

      // 2-3. Persist new EcoRise save first; do NOT dismiss migration if write fails.
      const persistError = persistForMode('normal', nextState, nowMs);
      if (persistError !== null) {
        const failureMsg = `Could not initialize new EcoRise save (${persistError}). Your original legacy saves remain safely backed up—please retry.`;
        set({
          legacyMigration: detectLegacySaves(catalog, storageAdapter),
          lastPersistenceNotice: failureMsg,
          statusToast: nextToast('warning', failureMsg),
        });
        return false;
      }

      // 4. Persistence succeeded: mark migration handled.
      markLegacyMigrationHandled(storageAdapter);
      const updatedMigration = detectLegacySaves(catalog, storageAdapter);

      set({
        gameState: nextState,
        mode: 'normal',
        growthSpeedMultiplier: 1,
        hasNormalSave: true,
        legacyMigration: updatedMigration,
        screen: 'world',
        lastPersistenceNotice: null,
        statusToast: nextToast(
          'info',
          'Started a fresh EcoRise forest! Your previous save remains safely backed up.',
        ),
      });
      return true;
    },

    hydrateNow: (nowMs = Date.now()) => {
      const state = get();
      const hydrated = hydrateEcoRiseState(
        state.gameState,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      if (!hydrated.ok) return;

      const matured = hydrated.extra?.newlyMaturedSpaceIds.length ?? 0;
      const milestones = hydrated.extra?.newlyClaimedMilestones.length ?? 0;
      if (matured > 0 || milestones > 0) {
        const notice = persistForMode(state.mode, hydrated.state, nowMs);
        set({
          gameState: hydrated.state,
          lastPersistenceNotice: notice,
          statusToast: nextToast('success', hydrated.message),
        });
      }
    },

    exportSave: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode === 'demo') {
        return {
          ok: false,
          message: 'Exit Judge Demo Mode first to export your normal player save.',
        };
      }
      const exported = exportEcoRiseSaveJson(state.gameState, catalog, nowMs);
      if (!exported.ok) {
        return { ok: false, message: exported.message };
      }
      return {
        ok: true,
        json: exported.value,
        message: 'Validated EcoRise save JSON ready to download or copy.',
      };
    },

    importSave: (rawJson, nowMs = Date.now()) => {
      const state = get();
      if (state.mode === 'demo') {
        return {
          ok: false,
          message: 'Exit Judge Demo Mode before importing a normal save.',
        };
      }
      const parsed = parseImportedEcoRiseSaveJson(rawJson, catalog);
      if (!parsed.ok) {
        set({ statusToast: nextToast('warning', parsed.message) });
        return { ok: false, message: parsed.message };
      }

      const hydrated = hydrateEcoRiseState(parsed.value.payload, catalog, nowMs, 1);
      const notice = persistForMode('normal', hydrated.state, nowMs);
      set({
        gameState: hydrated.state,
        hasNormalSave: true,
        selectedSpaceId: null,
        inspectedAnimalId: null,
        activeAlert: null,
        threatPhase: 'idle',
        activeRecoveryCaseId: null,
        hasAnnouncedVictoryInSession: false,
        lastPersistenceNotice: notice,
        statusToast: nextToast(
          'success',
          `Imported EcoRise save (${hydrated.state.plantedTrees.length} trees, ${hydrated.state.treelings} Treelings).`,
        ),
      });
      return { ok: true, message: 'Save imported and validated successfully.' };
    },

    resetNormalSave: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode === 'demo') {
        get().resetDemoMode(nowMs);
        return;
      }
      normalRepository.clear();
      const fresh = createInitialEcoRiseState(catalog, nowMs, DEFAULT_GUARDIAN_AVATAR);
      set({
        gameState: fresh,
        hasNormalSave: false,
        screen: 'entry',
        selectedSpaceId: null,
        inspectedAnimalId: null,
        activeModal: 'none',
        activeAlert: null,
        threatPhase: 'idle',
        activeRecoveryCaseId: null,
        hasAnnouncedVictoryInSession: false,
        guardianWorldX: INITIAL_GUARDIAN_WORLD_X,
        guardianWorldY: INITIAL_GUARDIAN_WORLD_Y,
        activeZoneId: 'forest_edge',
        lastPersistenceNotice: null,
        statusToast: nextToast(
          'info',
          'Your EcoRise forest has been reset cleanly. Choose your Forest Guardian to begin anew!',
        ),
      });
    },

    enterDemoMode: (nowMs = Date.now()) => {
      const current = get();
      if (current.mode === 'normal') {
        savedNormalTriviaRounds = current.completedTriviaRoundsInSession;
        savedNormalClaimedTriviaIds = current.claimedTriviaRoundIds;
      }
      demoRepository = new EcoRiseInMemoryDemoRepository(catalog);
      const freshDemo = createInitialEcoRiseState(
        catalog,
        nowMs,
        DEFAULT_GUARDIAN_AVATAR,
      );
      const readyDemo: EcoRiseGameState = {
        ...freshDemo,
        hasCompletedIntro: true,
      };
      persistForMode('demo', readyDemo, nowMs);

      cameraCounter += 1;
      set({
        gameState: readyDemo,
        mode: 'demo',
        growthSpeedMultiplier: 2,
        screen: 'world',
        activeModal: 'none',
        selectedTool: { kind: 'plant', speciesId: 'serviceberry' },
        selectedSpaceId: null,
        inspectedAnimalId: null,
        activeZoneId: 'forest_edge',
        threatPhase: 'idle',
        activeAlert: null,
        activeRecoveryCaseId: null,
        completedTriviaRoundsInSession: 0,
        claimedTriviaRoundIds: [],
        hasAnnouncedVictoryInSession: false,
        guardianWorldX: INITIAL_GUARDIAN_WORLD_X,
        guardianWorldY: INITIAL_GUARDIAN_WORLD_Y,
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'focus_zone',
          zoneId: 'forest_edge',
        },
        statusToast: nextToast(
          'info',
          'Judge Demo Mode active (2× growth, isolated in memory—your normal save is untouched).',
        ),
      });
    },

    resetDemoMode: (nowMs = Date.now()) => {
      if (get().mode !== 'demo') return;
      demoRepository.clear();
      const freshDemo = createInitialEcoRiseState(
        catalog,
        nowMs,
        DEFAULT_GUARDIAN_AVATAR,
      );
      const readyDemo: EcoRiseGameState = { ...freshDemo, hasCompletedIntro: true };
      persistForMode('demo', readyDemo, nowMs);

      cameraCounter += 1;
      set({
        gameState: readyDemo,
        selectedSpaceId: null,
        inspectedAnimalId: null,
        threatPhase: 'idle',
        activeAlert: null,
        activeRecoveryCaseId: null,
        completedTriviaRoundsInSession: 0,
        claimedTriviaRoundIds: [],
        hasAnnouncedVictoryInSession: false,
        guardianWorldX: INITIAL_GUARDIAN_WORLD_X,
        guardianWorldY: INITIAL_GUARDIAN_WORLD_Y,
        activeZoneId: 'forest_edge',
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'focus_zone',
          zoneId: 'forest_edge',
        },
        statusToast: nextToast('info', 'Judge Demo Mode reset cleanly.'),
      });
    },

    exitDemoMode: (nowMs = Date.now()) => {
      demoRepository.clear();
      const loaded = normalRepository.load();
      const restoredState = loaded.ok
        ? hydrateEcoRiseState(loaded.value.payload, catalog, nowMs, 1).state
        : createInitialEcoRiseState(catalog, nowMs);

      cameraCounter += 1;
      set({
        gameState: restoredState,
        mode: 'normal',
        growthSpeedMultiplier: 1,
        hasNormalSave: loaded.ok,
        activeModal: 'none',
        selectedSpaceId: null,
        inspectedAnimalId: null,
        threatPhase: 'idle',
        activeAlert: null,
        activeRecoveryCaseId: null,
        completedTriviaRoundsInSession: savedNormalTriviaRounds,
        claimedTriviaRoundIds: savedNormalClaimedTriviaIds,
        hasAnnouncedVictoryInSession: false,
        guardianWorldX: INITIAL_GUARDIAN_WORLD_X,
        guardianWorldY: INITIAL_GUARDIAN_WORLD_Y,
        activeZoneId: 'forest_edge',
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'focus_zone',
          zoneId: 'forest_edge',
        },
        statusToast: nextToast(
          'success',
          'Exited Judge Demo Mode — your real EcoRise forest is intact.',
        ),
      });
    },

    selectTool: (tool) => {
      set({ selectedTool: tool });
    },

    selectSpace: (spaceId) => {
      if (!spaceId) {
        set({ selectedSpaceId: null });
        return;
      }
      const space = catalog.spacesById[spaceId];
      set({
        selectedSpaceId: spaceId,
        inspectedAnimalId: null,
        ...(space ? { activeZoneId: space.zoneId } : {}),
      });
    },

    interactWithSpace: (spaceId, nowMs = Date.now()) => {
      const state = get();
      const space = catalog.spacesById[spaceId];
      if (!space) return false;

      const isCleared = state.gameState.clearedSpaceIds.includes(spaceId);
      const planted = state.gameState.plantedTrees.find((t) => t.spaceId === spaceId);

      set({
        selectedSpaceId: spaceId,
        inspectedAnimalId: null,
        activeZoneId: space.zoneId,
      });

      // Smart touch-first routing:
      // 1. If space has a planted tree:
      //    - If recovery pending -> open Missions / notify
      //    - If water-ready -> water it immediately (great mobile ergonomics!)
      //    - Otherwise select it to display its live contextual growth card
      if (planted) {
        if (planted.rescuePending) {
          set({
            statusToast: nextToast(
              'warning',
              'This protected tree has an open Recovery Case in Missions.',
            ),
          });
          return false;
        }
        const growth = evaluateEcoRiseTreeGrowth(
          planted,
          nowMs,
          state.growthSpeedMultiplier,
        );
        if (state.selectedTool.kind === 'water' || growth.isWaterReady) {
          return get().waterSpace(spaceId, nowMs);
        }
        return false;
      }

      // 2. If space is obstructed -> clear immediately with free Shovel if shovel is active,
      //    or notify clearly if player has another tool selected.
      if (!isCleared) {
        if (state.selectedTool.kind === 'shovel') {
          return get().clearSpace(spaceId, nowMs);
        }
        set({
          statusToast: nextToast(
            'info',
            `Tap "Clear with Free Shovel" in the card below (or select Shovel) to clear ${space.label}.`,
          ),
        });
        return false;
      }

      // 3. Space is cleared & empty -> plant if plant tool active
      if (state.selectedTool.kind === 'plant') {
        return get().plantInSpace(spaceId, state.selectedTool.speciesId, nowMs);
      }

      set({
        statusToast: nextToast(
          'info',
          `${space.label} is cleared! Open Plant in the bottom bar to choose a seed.`,
        ),
      });
      return false;
    },

    clearSpace: (spaceId, nowMs = Date.now()) => {
      const state = get();
      const space = catalog.spacesById[spaceId];
      const res = clearEcoRiseObstacle(
        state.gameState,
        spaceId,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      if (!res.ok) {
        set({ statusToast: nextToast('warning', res.message) });
        return false;
      }
      const notice = persistForMode(state.mode, res.state, nowMs);
      effectCounter += 1;
      set({
        gameState: res.state,
        selectedSpaceId: spaceId,
        activeZoneId: space?.zoneId ?? state.activeZoneId,
        guardianWorldX: space ? space.worldX - 38 : state.guardianWorldX,
        guardianWorldY: space ? space.worldY + 14 : state.guardianWorldY,
        guardianReaction: 'dig',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastTapEffect: space
          ? {
              id: effectCounter,
              kind: 'dig',
              worldX: space.worldX,
              worldY: space.worldY,
              label: 'Space Restored!',
            }
          : state.lastTapEffect,
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
      return true;
    },

    plantInSpace: (spaceId, speciesId, nowMs = Date.now()) => {
      const state = get();
      const space = catalog.spacesById[spaceId];
      const res = plantEcoRiseSeed(
        state.gameState,
        spaceId,
        speciesId,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      if (!res.ok) {
        set({ statusToast: nextToast('warning', res.message) });
        return false;
      }
      const notice = persistForMode(state.mode, res.state, nowMs);
      effectCounter += 1;
      set({
        gameState: res.state,
        selectedSpaceId: spaceId,
        activeZoneId: space?.zoneId ?? state.activeZoneId,
        guardianWorldX: space ? space.worldX - 38 : state.guardianWorldX,
        guardianWorldY: space ? space.worldY + 14 : state.guardianWorldY,
        guardianReaction: 'plant',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastTapEffect: space
          ? {
              id: effectCounter,
              kind: 'plant',
              worldX: space.worldX,
              worldY: space.worldY,
              label: catalog.treesById[speciesId]?.name ?? 'Planted!',
            }
          : state.lastTapEffect,
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
      return true;
    },

    waterSpace: (spaceId, nowMs = Date.now()) => {
      const state = get();
      const space = catalog.spacesById[spaceId];
      const res = waterEcoRiseTree(
        state.gameState,
        spaceId,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      if (!res.ok) {
        set({ statusToast: nextToast('info', res.message) });
        return false;
      }
      const notice = persistForMode(state.mode, res.state, nowMs);
      effectCounter += 1;
      set({
        gameState: res.state,
        selectedSpaceId: spaceId,
        activeZoneId: space?.zoneId ?? state.activeZoneId,
        guardianWorldX: space ? space.worldX - 38 : state.guardianWorldX,
        guardianWorldY: space ? space.worldY + 14 : state.guardianWorldY,
        guardianReaction: res.extra?.maturedNow ? 'celebrate' : 'water',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastTapEffect: space
          ? {
              id: effectCounter,
              kind: res.extra?.maturedNow ? 'celebrate' : 'water',
              worldX: space.worldX,
              worldY: space.worldY,
              label: res.extra?.maturedNow ? 'Mature Tree!' : 'Water Boost!',
            }
          : state.lastTapEffect,
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
      return true;
    },

    buySeed: (speciesId, nowMs = Date.now()) => {
      const state = get();
      const res = purchaseEcoRiseSeed(state.gameState, speciesId, catalog, nowMs);
      if (!res.ok) {
        set({ statusToast: nextToast('warning', res.message) });
        return false;
      }
      const notice = persistForMode(state.mode, res.state, nowMs);
      set({
        gameState: res.state,
        selectedTool: { kind: 'plant', speciesId },
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
      return true;
    },

    buyBundle: (bundleId, nowMs = Date.now()) => {
      const state = get();
      const res = purchaseEcoRiseBundle(state.gameState, bundleId, catalog, nowMs);
      if (!res.ok) {
        set({ statusToast: nextToast('warning', res.message) });
        return false;
      }
      const notice = persistForMode(state.mode, res.state, nowMs);
      set({
        gameState: res.state,
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
      return true;
    },

    claimMission: (missionId, nowMs = Date.now()) => {
      const state = get();
      const res = claimEcoRiseMission(
        state.gameState,
        missionId,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      if (!res.ok) {
        set({ statusToast: nextToast('warning', res.message) });
        return false;
      }
      const notice = persistForMode(state.mode, res.state, nowMs);
      set({
        gameState: res.state,
        guardianReaction: 'celebrate',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
      return true;
    },

    claimTriviaRoundReward: (roundId, answers, nowMs = Date.now()) => {
      const state = get();
      if (!roundId || state.claimedTriviaRoundIds.includes(roundId)) {
        return {
          ok: false,
          message: 'Reward for this Nature Trivia round has already been claimed.',
        };
      }

      let breakdown: TriviaRewardBreakdown;
      try {
        breakdown = calculateTriviaRoundReward(
          answers,
          state.completedTriviaRoundsInSession,
        );
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Invalid trivia round answers.',
        };
      }

      const award = awardEcoRiseTriviaReward(
        state.gameState,
        breakdown.finalReward,
        nowMs,
      );
      if (!award.ok) {
        return { ok: false, message: award.message };
      }

      const notice = persistForMode(state.mode, award.state, nowMs);
      set({
        gameState: award.state,
        completedTriviaRoundsInSession: state.completedTriviaRoundsInSession + 1,
        claimedTriviaRoundIds: [...state.claimedTriviaRoundIds, roundId],
        lastPersistenceNotice: notice,
        statusToast: nextToast(
          'success',
          `Nature Trivia complete! +${breakdown.finalReward} Treelings earned.`,
        ),
      });

      return { ok: true, breakdown };
    },

    restoreOutpost: (nowMs = Date.now()) => {
      const state = get();
      const res = restoreEcoRiseOutpost(
        state.gameState,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      const notice = persistForMode(state.mode, res.state, nowMs);
      effectCounter += 1;
      set({
        gameState: res.state,
        guardianReaction: 'celebrate',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastTapEffect: {
          id: effectCounter,
          kind: 'celebrate',
          worldX: 425,
          worldY: 315,
          label: 'Outpost Restored!',
        },
        lastPersistenceNotice: notice,
        statusToast: nextToast('success', res.message),
      });
    },

    saveAvatar: (avatar, nowMs = Date.now()) => {
      const state = get();
      const res = updateEcoRiseAvatar(state.gameState, avatar, nowMs);
      if (!res.ok) return;
      const notice = persistForMode(state.mode, res.state, nowMs);
      set({
        gameState: res.state,
        activeModal: 'none',
        lastPersistenceNotice: notice,
        statusToast: nextToast(
          'success',
          `Saved Guardian look for ${res.state.avatar.name}!`,
        ),
      });
    },

    inspectAnimal: (animalId) => {
      set({
        inspectedAnimalId: animalId,
        selectedSpaceId: animalId ? null : get().selectedSpaceId,
      });
    },

    tickActivePlayAlert: (deltaMs, nowMs = Date.now()) => {
      const state = get();
      if (
        state.screen !== 'world' ||
        state.activeModal !== 'none' ||
        state.threatPhase !== 'idle'
      ) {
        return;
      }
      const res = tickEcoRiseAlertTimer(
        state.gameState,
        deltaMs,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      if (!res.ok) return;

      if (res.extra?.shouldTriggerAlert) {
        const target = selectRangerAlertTarget(
          res.state,
          catalog,
          nowMs,
          state.growthSpeedMultiplier,
        );
        if (target) {
          cameraCounter += 1;
          set({
            gameState: res.state,
            threatPhase: 'warning',
            activeAlert: {
              ...target,
              countdownSec: ECORISE_RANGER_WARNING_SEC,
            },
            activeZoneId: target.zoneId,
            guardianReaction: 'alert',
            guardianReactionNonce: state.guardianReactionNonce + 1,
            lastCameraCommand: {
              id: cameraCounter,
              kind: 'focus_zone',
              zoneId: target.zoneId,
            },
            statusToast: nextToast(
              'warning',
              `Ranger Alert! Protect ${target.targetName} in ${catalog.zonesById[target.zoneId]?.name ?? 'the forest'}!`,
            ),
          });
          return;
        }
      }

      if (res.state.activePlayAlertMs !== state.gameState.activePlayAlertMs) {
        set({ gameState: res.state });
      }
    },

    tickAlertCountdown: (nowMs = Date.now()) => {
      const state = get();
      if (state.threatPhase !== 'warning' || !state.activeAlert) return;

      const nextSec = state.activeAlert.countdownSec - 1;
      if (nextSec > 0) {
        set({
          activeAlert: {
            ...state.activeAlert,
            countdownSec: nextSec,
          },
        });
        return;
      }

      // Countdown expired -> create recoverable case, never delete player progress!
      const resolved = resolveEcoRiseRangerChallenge(
        state.gameState,
        state.activeAlert,
        0,
        3,
        nowMs,
      );
      const notice = persistForMode(state.mode, resolved.state, nowMs);
      set({
        gameState: resolved.state,
        threatPhase: 'idle',
        activeAlert: null,
        lastPersistenceNotice: notice,
        statusToast: nextToast('warning', resolved.message),
      });
    },

    openThreatQuiz: () => {
      if (!get().activeAlert) return;
      set({
        threatPhase: 'quiz',
        activeModal: 'threat_quiz',
      });
    },

    completeThreatQuiz: (correctCount, totalQuestions, nowMs = Date.now()) => {
      const state = get();
      if (!state.activeAlert) return false;
      const alertTarget = state.activeAlert;
      const res = resolveEcoRiseRangerChallenge(
        state.gameState,
        alertTarget,
        correctCount,
        totalQuestions,
        nowMs,
      );
      const notice = persistForMode(state.mode, res.state, nowMs);
      const zone = catalog.zonesById[alertTarget.zoneId];
      effectCounter += 1;
      const defended = Boolean(res.extra?.defended);

      set({
        gameState: res.state,
        threatPhase: 'idle',
        activeAlert: null,
        activeModal: 'none',
        guardianReaction: defended ? 'celebrate' : 'alert',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastTapEffect:
          defended && zone
            ? {
                id: effectCounter,
                kind: 'protect',
                worldX: zone.centerX,
                worldY: zone.centerY,
                label: 'Protected! +50T',
              }
            : state.lastTapEffect,
        lastPersistenceNotice: notice,
        statusToast: nextToast(defended ? 'success' : 'warning', res.message),
      });
      return defended;
    },

    openRecoveryQuiz: (caseId) => {
      const exists = get().gameState.stolenCases.some((c) => c.id === caseId);
      if (!exists) return;
      set({
        activeRecoveryCaseId: caseId,
        activeModal: 'recovery_quiz',
      });
    },

    completeRecoveryQuiz: (correctCount, totalQuestions, nowMs = Date.now()) => {
      const state = get();
      const caseId = state.activeRecoveryCaseId;
      if (!caseId) return false;

      const res = resolveEcoRiseRecoveryChallenge(
        state.gameState,
        caseId,
        correctCount,
        totalQuestions,
        nowMs,
      );
      if (!res.ok) return false;

      const recovered = Boolean(res.extra?.recovered);
      const notice = persistForMode(state.mode, res.state, nowMs);
      set({
        gameState: res.state,
        activeRecoveryCaseId: recovered ? null : caseId,
        activeModal: 'none',
        guardianReaction: recovered ? 'celebrate' : 'idle',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastPersistenceNotice: notice,
        statusToast: nextToast(recovered ? 'success' : 'warning', res.message),
      });
      return recovered;
    },

    openModal: (modal) => {
      set({ activeModal: modal, isAccessibleDrawerOpen: false });
    },

    closeModal: () => {
      const state = get();
      set({
        activeModal: 'none',
        activeRecoveryCaseId:
          state.activeModal === 'recovery_quiz' ? null : state.activeRecoveryCaseId,
        threatPhase:
          state.activeModal === 'threat_quiz' && state.activeAlert
            ? 'warning'
            : state.threatPhase,
      });
    },

    returnToEntry: () => {
      set({ screen: 'entry', activeModal: 'none', isAccessibleDrawerOpen: false });
    },

    toggleAccessibleDrawer: (open) => {
      set((s) => ({
        isAccessibleDrawerOpen:
          typeof open === 'boolean' ? open : !s.isAccessibleDrawerOpen,
      }));
    },

    setActiveZoneId: (zoneId) => {
      if (get().activeZoneId !== zoneId) {
        set({ activeZoneId: zoneId });
      }
    },

    focusZone: (zoneId) => {
      cameraCounter += 1;
      set({
        activeZoneId: zoneId,
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'focus_zone',
          zoneId,
        },
      });
    },

    panToSpace: (spaceId) => {
      const space = catalog.spacesById[spaceId];
      if (!space) return;
      cameraCounter += 1;
      set({
        selectedSpaceId: spaceId,
        inspectedAnimalId: null,
        activeZoneId: space.zoneId,
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'pan_to_point',
          zoneId: space.zoneId,
          worldX: space.worldX,
          worldY: space.worldY,
        },
      });
    },

    requestZoomIn: () => {
      cameraCounter += 1;
      set({ lastCameraCommand: { id: cameraCounter, kind: 'zoom_in' } });
    },

    requestZoomOut: () => {
      cameraCounter += 1;
      set({ lastCameraCommand: { id: cameraCounter, kind: 'zoom_out' } });
    },

    returnToGuardian: () => {
      const state = get();
      const guardianZone = getZoneForPoint(state.guardianWorldX, state.guardianWorldY);
      cameraCounter += 1;
      set({
        activeZoneId: guardianZone,
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'return_to_guardian',
          zoneId: guardianZone,
          worldX: state.guardianWorldX,
          worldY: state.guardianWorldY,
        },
      });
    },

    toggleReducedMotion: () => {
      set((s) => ({
        reducedMotionOverride: s.reducedMotionOverride === true ? false : true,
      }));
    },

    toggleSound: () => {
      set((s) => ({ soundEnabled: !s.soundEnabled }));
    },

    markVictoryAnnounced: () => {
      set({ hasAnnouncedVictoryInSession: true });
    },

    dismissToast: () => {
      set({ statusToast: null });
    },

    // =========================================================================
    // JUDGE DEMO MODE ONLY SHORTCUTS — STRICTLY REFUSED IN NORMAL PLAYER MODE
    // =========================================================================

    demoReadyWaterTimers: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') {
        set({
          statusToast: nextToast(
            'warning',
            'Demo shortcuts are only available inside isolated Judge Demo Mode.',
          ),
        });
        return false;
      }
      const nextState: EcoRiseGameState = {
        ...state.gameState,
        plantedTrees: state.gameState.plantedTrees.map((t) => ({
          ...t,
          waterReadyAtMs: Math.trunc(nowMs),
        })),
      };
      persistForMode('demo', nextState, nowMs);
      set({
        gameState: nextState,
        statusToast: nextToast('info', 'Demo Only: All watering timers are ready now.'),
      });
      return true;
    },

    demoAdvanceGrowthStage: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      const nextTrees = state.gameState.plantedTrees.map((t) => {
        const boostStep = Math.round(t.growthDurationMs * 0.28);
        return {
          ...t,
          growthBoostMs: Math.min(t.growthDurationMs, t.growthBoostMs + boostStep),
          waterReadyAtMs: Math.trunc(nowMs),
        };
      });
      const hydrated = hydrateEcoRiseState(
        { ...state.gameState, plantedTrees: nextTrees },
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      persistForMode('demo', hydrated.state, nowMs);
      set({
        gameState: hydrated.state,
        statusToast: nextToast(
          'info',
          'Demo Only: Advanced all planted trees by one stage.',
        ),
      });
      return true;
    },

    demoUnlock15NormalTrees: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      const normalIds: readonly EcoRiseSpeciesId[] = [
        'serviceberry',
        'paper_birch',
        'white_oak',
        'sugar_maple',
        'black_cherry',
        'eastern_red_cedar',
      ];
      const cleared = new Set<string>(state.gameState.clearedSpaceIds);
      const existingBySpace = new Map(
        state.gameState.plantedTrees.map((t) => [t.spaceId, t]),
      );

      for (let i = 0; i < 15; i += 1) {
        const space = catalog.spaces[i];
        const speciesId = normalIds[i % normalIds.length] ?? 'serviceberry';
        if (!space) continue;
        cleared.add(space.id);
        existingBySpace.set(
          space.id,
          buildDemoPlantedTree(space.id, speciesId, nowMs, true, i + 1),
        );
      }

      const nextState: EcoRiseGameState = {
        ...state.gameState,
        outpostRestored: true,
        clearedSpaceIds: Array.from(cleared),
        plantedTrees: Array.from(existingBySpace.values()),
        treelings: createTreelingsBalance(Math.max(state.gameState.treelings, 350)),
        lastHydratedAtMs: Math.trunc(nowMs),
      };
      persistForMode('demo', nextState, nowMs);
      set({
        gameState: nextState,
        activeModal: 'none',
        statusToast: nextToast(
          'success',
          'Demo Only: 15 mature normal trees planted — Woodland Visitors & Residents arrived!',
        ),
      });
      return true;
    },

    demoUnlock10SpecialTrees: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      const cleared = new Set<string>(state.gameState.clearedSpaceIds);
      const existingBySpace = new Map(
        state.gameState.plantedTrees.map((t) => [t.spaceId, t]),
      );

      for (let i = 0; i < 10; i += 1) {
        const space = catalog.spaces[20 + i];
        const speciesId: EcoRiseSpeciesId =
          i % 2 === 0 ? 'american_chestnut' : 'eastern_hemlock';
        if (!space) continue;
        cleared.add(space.id);
        existingBySpace.set(
          space.id,
          buildDemoPlantedTree(space.id, speciesId, nowMs, true, 100 + i),
        );
      }

      const nextState: EcoRiseGameState = {
        ...state.gameState,
        outpostRestored: true,
        clearedSpaceIds: Array.from(cleared),
        plantedTrees: Array.from(existingBySpace.values()),
        treelings: createTreelingsBalance(Math.max(state.gameState.treelings, 500)),
        lastHydratedAtMs: Math.trunc(nowMs),
      };
      persistForMode('demo', nextState, nowMs);
      set({
        gameState: nextState,
        activeModal: 'none',
        statusToast: nextToast(
          'success',
          'Demo Only: 10 mature Special trees planted — Eastern Box Turtle & Red Wolf unlocked!',
        ),
      });
      return true;
    },

    demoTriggerRangerAlert: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      let target = selectRangerAlertTarget(
        state.gameState,
        catalog,
        nowMs,
        state.growthSpeedMultiplier,
      );
      let workingState = state.gameState;

      // Ensure at least one protected special tree exists in Demo Mode for the alert.
      if (!target) {
        const demoSpace = catalog.spaces[20];
        if (demoSpace) {
          const cleared = workingState.clearedSpaceIds.includes(demoSpace.id)
            ? workingState.clearedSpaceIds
            : [...workingState.clearedSpaceIds, demoSpace.id];
          const trees = [
            ...workingState.plantedTrees.filter((t) => t.spaceId !== demoSpace.id),
            buildDemoPlantedTree(demoSpace.id, 'american_chestnut', nowMs, true, 501),
          ];
          workingState = {
            ...workingState,
            clearedSpaceIds: cleared,
            plantedTrees: trees,
          };
          target = selectRangerAlertTarget(
            workingState,
            catalog,
            nowMs,
            state.growthSpeedMultiplier,
          );
        }
      }
      if (!target) return false;

      persistForMode('demo', workingState, nowMs);
      cameraCounter += 1;
      set({
        gameState: workingState,
        threatPhase: 'warning',
        activeAlert: { ...target, countdownSec: ECORISE_RANGER_WARNING_SEC },
        activeModal: 'none',
        activeZoneId: target.zoneId,
        guardianReaction: 'alert',
        guardianReactionNonce: state.guardianReactionNonce + 1,
        lastCameraCommand: {
          id: cameraCounter,
          kind: 'focus_zone',
          zoneId: target.zoneId,
        },
        statusToast: nextToast(
          'warning',
          `Demo Only: Ranger Alert! Respond to protect ${target.targetName}.`,
        ),
      });
      return true;
    },

    demoWinRangerDefense: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      const target = state.activeAlert ??
        selectRangerAlertTarget(
          state.gameState,
          catalog,
          nowMs,
          state.growthSpeedMultiplier,
        ) ?? {
          threatKind: 'poacher' as const,
          targetKind: 'animal' as const,
          targetName: 'Eastern Box Turtle',
          zoneId: 'creekside_refuge' as const,
        };
      const res = resolveEcoRiseRangerChallenge(state.gameState, target, 3, 3, nowMs);
      persistForMode('demo', res.state, nowMs);
      set({
        gameState: res.state,
        threatPhase: 'idle',
        activeAlert: null,
        activeModal: 'none',
        statusToast: nextToast('success', `Demo Only: ${res.message}`),
      });
      return true;
    },

    demoCreateRecoveryCase: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      const target = state.activeAlert ??
        selectRangerAlertTarget(
          state.gameState,
          catalog,
          nowMs,
          state.growthSpeedMultiplier,
        ) ?? {
          threatKind: 'illegal_logger' as const,
          targetKind: 'special_tree' as const,
          targetName: 'American Chestnut',
          zoneId: 'creekside_refuge' as const,
        };
      const res = resolveEcoRiseRangerChallenge(state.gameState, target, 0, 3, nowMs);
      persistForMode('demo', res.state, nowMs);
      set({
        gameState: res.state,
        threatPhase: 'idle',
        activeAlert: null,
        activeModal: 'none',
        statusToast: nextToast('warning', `Demo Only: ${res.message}`),
      });
      return true;
    },

    demoShowcaseRestoredSanctuary: (nowMs = Date.now()) => {
      const state = get();
      if (state.mode !== 'demo') return false;
      get().demoUnlock15NormalTrees(nowMs);
      get().demoUnlock10SpecialTrees(nowMs);
      const current = get().gameState;
      const hydrated = hydrateEcoRiseState(current, catalog, nowMs, 2);
      const metrics = deriveEcoRiseMetrics(hydrated.state, catalog, nowMs, 2);
      persistForMode('demo', hydrated.state, nowMs);
      set({
        gameState: hydrated.state,
        activeModal: 'none',
        statusToast: nextToast(
          'success',
          `Demo Only: Restored Sanctuary ready (${metrics.ecosystemHealth}% Ecosystem Health)!`,
        ),
      });
      return true;
    },
  })),
);
