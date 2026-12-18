import Phaser from 'phaser';
import {
  ECORISE_WORLD_HEIGHT,
  ECORISE_WORLD_WIDTH,
  INITIAL_GUARDIAN_WORLD_X,
  INITIAL_GUARDIAN_WORLD_Y,
  loadEcoRiseWorldCatalog,
} from '../../content/data/ecoRiseWorld';
import type { EcoRiseSpeciesId } from '../../content/schemas/ecoRiseContentSchema';
import {
  deriveEcoRiseMetrics,
  evaluateEcoRiseTreeGrowth,
} from '../../simulation/ecorise';
import {
  useEcoRiseStore,
  type EcoRiseCameraCommand,
  type EcoRiseTapEffect,
  type GuardianReactionKind,
} from '../../store/ecoRiseStore';
import { ECORISE_ASSET_MANIFEST } from '../assets/guardianAssetManifest';
import {
  Guardian3DController,
  mapReactionToClip,
} from '../characters/Guardian3DController';
import {
  computeAnimalPositions,
  renderAnimals,
  type RenderedAnimalPosition,
} from '../rendering/guardian/AnimalRenderer';
import {
  drawForestGroundDetails,
  generateForestEcosystemLayout,
  type DecorativeFloraNode,
  type ForestEcosystemLayout,
} from '../rendering/guardian/ForestEcosystemDecor';
import { renderForestGuardian } from '../rendering/guardian/GuardianRenderer';
import {
  drawDynamicWaterShimmer,
  drawLandscapeRestorationSpaces,
  drawStaticWoodlandWorld,
  drawTreeCareOverlaysAndSunbeams,
} from '../rendering/guardian/IsometricWorldDecor';
import {
  renderAmbientForestParticles,
  spawnActionBurstParticles,
} from '../rendering/guardian/ParticleEffects';
import { renderThreatOverlay } from '../rendering/guardian/ThreatRenderer';
import { spawnTapFeedback } from '../rendering/guardian/TouchFeedback';
import {
  beginPointerGesture,
  createIdleGesture,
  isCleanTapGesture,
  movePointerGesture,
  type PointerGestureState,
} from '../systems/cameraGesture';
import { playPreviewSoundEffect } from '../systems/previewAudio';

function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const NURSERY_POS = { x: 195, y: 365 } as const;
const OUTPOST_POS = { x: 425, y: 315 } as const;
const WELL_POS = { x: 640, y: 355 } as const;
const MAX_CAMERA_ZOOM = 1.45;

/**
 * Unified 2.5D/Isometric EcoRise Sanctuary Scene (2800 × 1760, 6 Connected Zones, 60 Spaces).
 *
 * Architectural contract:
 * - Purely non-authoritative renderer: reads EcoRise store & pure simulation metrics,
 *   forwards tap intents to store actions, NEVER writes to localStorage.
 * - Static world terrain/trails/ponds/zone-decor are cached on `staticWorldGraphics`
 *   and redrawn ONLY when lushness bucket or outpost restoration changes (eliminating
 *   the legacy 55ms full-terrain redraw bottleneck).
 * - Drag-panning uses `cameraGesture.ts` so panning NEVER triggers accidental plot actions.
 */
export class EcoRiseWorldScene extends Phaser.Scene {
  private readonly catalog = loadEcoRiseWorldCatalog();

  private terrainRestoredTiles: Phaser.GameObjects.Image[] = [];
  private nurseryImg?: Phaser.GameObjects.Image;
  private outpostDamagedImg?: Phaser.GameObjects.Image;
  private outpostRestoredImg?: Phaser.GameObjects.Image;
  private wellImg?: Phaser.GameObjects.Image;
  private turtleImg?: Phaser.GameObjects.Image;
  private wolfImg?: Phaser.GameObjects.Image;

  private staticWorldGraphics?: Phaser.GameObjects.Graphics;
  private waterShimmerGraphics?: Phaser.GameObjects.Graphics;
  private shadowGraphics?: Phaser.GameObjects.Graphics;
  private plotGraphics?: Phaser.GameObjects.Graphics;
  private actorGraphics?: Phaser.GameObjects.Graphics;
  private overlayGraphics?: Phaser.GameObjects.Graphics;
  private fxGraphics?: Phaser.GameObjects.Graphics;

  private zonePlaques: Phaser.GameObjects.Text[] = [];
  private forestLayout: ForestEcosystemLayout | null = null;
  private decorativeSprites: Array<{
    readonly node: DecorativeFloraNode;
    readonly sprite: Phaser.GameObjects.Image;
  }> = [];
  private treeSprites: Map<string, Phaser.GameObjects.Image> = new Map();
  private countdownLabels: Map<string, Phaser.GameObjects.Text> = new Map();
  private careCountLabels: Map<string, Phaser.GameObjects.Text> = new Map();
  private treeBounceScales: Map<string, number> = new Map();

  // Live 3D Guardian GLB -> Phaser CanvasTexture bridge
  private guardian3dCanvas: HTMLCanvasElement | null = null;
  private guardian3dController: Guardian3DController | null = null;
  private guardian3dTexture: Phaser.Textures.CanvasTexture | null = null;
  private guardian3dImg?: Phaser.GameObjects.Image;
  private guardian3dReady = false;
  private lastAvatarRef:
    ReturnType<typeof useEcoRiseStore.getState>['gameState']['avatar'] | null = null;
  private last3dTickTimeSec = -1;
  private last3dClip = '';
  private last3dReducedMotion = false;
  private guardian3dDirty = true;

  private currentAnimalPositions: RenderedAnimalPosition[] = [];
  private gesture: PointerGestureState = createIdleGesture();
  private activePointerId: number | null = null;

  private guardianVisualX = INITIAL_GUARDIAN_WORLD_X;
  private guardianVisualY = INITIAL_GUARDIAN_WORLD_Y;
  private guardianFacingDir: 1 | -1 = 1;
  private activeReaction: GuardianReactionKind = 'idle';
  private reactionHoldSec = 0;
  private lastReactionNonce = 0;

  // Static terrain cache signature so we only redraw static world decor on meaningful changes
  private lastStaticWorldSignature = '';

  private animTimer: Phaser.Time.TimerEvent | null = null;
  private unsubscribers: Array<() => void> = [];
  private hoveredSpaceId: string | null = null;
  private lastTapEffectId = 0;
  private lastCameraCommandId = 0;
  private timeSec = 0;
  private reducedTickAccumMs = 0;
  private isCleanedUp = false;

  public constructor() {
    super({ key: 'EcoRiseWorldScene' });
  }

  public preload(): void {
    for (const asset of ECORISE_ASSET_MANIFEST) {
      if (!this.textures.exists(asset.key)) {
        this.load.image(asset.key, asset.path);
      }
    }
  }

  public create(): void {
    this.isCleanedUp = false;
    this.gesture = createIdleGesture();
    this.activePointerId = null;
    this.lastStaticWorldSignature = '';

    const initialState = useEcoRiseStore.getState();
    this.guardianVisualX = initialState.guardianWorldX;
    this.guardianVisualY = initialState.guardianWorldY;
    this.lastReactionNonce = initialState.guardianReactionNonce;

    const cam = this.cameras.main;
    cam.setBounds(0, 0, ECORISE_WORLD_WIDTH, ECORISE_WORLD_HEIGHT);
    const startZoom = Math.max(this.getMinZoom(), this.scale.width < 820 ? 0.78 : 0.94);
    cam.setZoom(startZoom);
    cam.centerOn(540, 480);
    this.clampCameraScroll();

    // 1. Seamless 2×2 Mirrored Hand-Painted Isometric Terrain across 2800 × 1760
    const tileW = ECORISE_WORLD_WIDTH / 2;
    const tileH = ECORISE_WORLD_HEIGHT / 2;
    const scaleX = (tileW + 8) / 1280;
    const scaleY = (tileH + 8) / 720;
    this.terrainRestoredTiles = [];

    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const cx = col * tileW + tileW / 2;
        const cy = row * tileH + tileH / 2;
        const flipX = col === 1;
        const flipY = row === 1;

        this.add
          .image(cx, cy, 'terrain_damaged')
          .setOrigin(0.5)
          .setScale(scaleX, scaleY)
          .setFlip(flipX, flipY)
          .setDepth(1);

        const restored = this.add
          .image(cx, cy, 'terrain_restored')
          .setOrigin(0.5)
          .setScale(scaleX, scaleY)
          .setFlip(flipX, flipY)
          .setDepth(2);
        this.terrainRestoredTiles.push(restored);
      }
    }

    // 2. Layered Woodland World Graphics (static cached layer + lightweight dynamic layers)
    this.staticWorldGraphics = this.add.graphics().setDepth(4);
    this.waterShimmerGraphics = this.add.graphics().setDepth(5);
    this.shadowGraphics = this.add.graphics().setDepth(6);
    this.plotGraphics = this.add.graphics().setDepth(9);

    // 2b. Dense Multi-Layer Progressive Forest Ecosystem (depth-sorted, viewport-culled)
    this.forestLayout = generateForestEcosystemLayout(this.catalog);
    this.decorativeSprites = [];
    for (const node of this.forestLayout.flora) {
      if (!this.textures.exists(node.textureKey)) continue;
      const originY = node.kind === 'tree' ? 0.9 : 0.82;
      const img = this.add
        .image(node.x, node.y, node.textureKey)
        .setOrigin(0.5, originY)
        .setScale(node.scaleX, node.scaleY)
        .setFlipX(node.flipX)
        .setTint(node.tint)
        .setDepth(Math.round(node.y))
        .setVisible(false);
      this.decorativeSprites.push({ node, sprite: img });
    }

    // 2c. Live 3D Rigged Guardian GLB Bridge (offscreen WebGL -> Phaser CanvasTexture)
    this.initGuardian3DBridge(initialState);

    // 3. Static Woodland Buildings & Props in Forest Edge
    this.nurseryImg = this.add
      .image(NURSERY_POS.x, NURSERY_POS.y, 'nursery_stand')
      .setOrigin(0.5, 0.85)
      .setScale(0.45)
      .setDepth(Math.round(NURSERY_POS.y));
    this.outpostDamagedImg = this.add
      .image(OUTPOST_POS.x, OUTPOST_POS.y, 'outpost_damaged')
      .setOrigin(0.5, 0.86)
      .setScale(0.55)
      .setDepth(Math.round(OUTPOST_POS.y));
    this.outpostRestoredImg = this.add
      .image(OUTPOST_POS.x, OUTPOST_POS.y, 'outpost_restored')
      .setOrigin(0.5, 0.86)
      .setScale(0.55)
      .setDepth(Math.round(OUTPOST_POS.y));
    this.wellImg = this.add
      .image(WELL_POS.x, WELL_POS.y, 'stone_well')
      .setOrigin(0.5, 0.86)
      .setScale(0.38)
      .setDepth(Math.round(WELL_POS.y));

    // Protected wildlife sprites
    this.turtleImg = this.add
      .image(0, 0, 'wildlife_turtle')
      .setOrigin(0.5, 0.8)
      .setScale(0.34)
      .setVisible(false);
    this.wolfImg = this.add
      .image(0, 0, 'wildlife_wolf')
      .setOrigin(0.5, 0.82)
      .setScale(0.4)
      .setVisible(false);

    // Subtle rustic wooden plaques naming all 6 connected woodland zones
    this.zonePlaques = this.catalog.zones.map((zone) =>
      this.add
        .text(zone.centerX, zone.centerY - 255, zone.name, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fef9ef',
          backgroundColor: '#254432cc',
          padding: { x: 12, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(2980),
    );

    // 4. Dynamic Actors, Care Overlays & Ambient FX
    this.actorGraphics = this.add.graphics().setDepth(2960);
    this.overlayGraphics = this.add.graphics().setDepth(3010);
    this.fxGraphics = this.add.graphics().setDepth(3050);

    // 5. Unified Touch-First Pointer Input (Drag-to-Pan vs Clean Tap)
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerCancel, this);
    this.input.on('wheel', this.handleWheelZoom, this);

    // 6. Selective Zustand Subscriptions
    this.unsubscribers = [
      useEcoRiseStore.subscribe(
        (s) => s.gameState,
        () => this.renderFrame(),
      ),
      useEcoRiseStore.subscribe(
        (s) => s.selectedTool,
        () => this.renderFrame(),
      ),
      useEcoRiseStore.subscribe(
        (s) => s.selectedSpaceId,
        () => this.renderFrame(),
      ),
      useEcoRiseStore.subscribe(
        (s) => s.reducedMotionOverride,
        () => this.renderFrame(),
      ),
      useEcoRiseStore.subscribe(
        (s) => s.threatPhase,
        () => this.renderFrame(),
      ),
      useEcoRiseStore.subscribe(
        (s) => s.activeAlert,
        () => this.renderFrame(),
      ),
      useEcoRiseStore.subscribe(
        (s) => s.guardianReactionNonce,
        (nonce) => {
          if (nonce !== this.lastReactionNonce) {
            this.lastReactionNonce = nonce;
            const st = useEcoRiseStore.getState();
            this.activeReaction = st.guardianReaction;
            this.reactionHoldSec = 1.6;
            if (this.isReducedMotion(st.reducedMotionOverride)) {
              this.guardianVisualX = st.guardianWorldX;
              this.guardianVisualY = st.guardianWorldY;
            }
            this.renderFrame();
          }
        },
      ),
      useEcoRiseStore.subscribe(
        (s) => s.activeModal,
        (modal) => {
          const locked = modal !== 'none';
          if (this.input) {
            this.input.enabled = !locked;
          }
          if (locked) {
            this.hoveredSpaceId = null;
            this.gesture = createIdleGesture();
            this.activePointerId = null;
          }
          this.renderFrame();
        },
      ),
      useEcoRiseStore.subscribe(
        (s) => s.lastTapEffect,
        (effect) => {
          if (effect && effect.id !== this.lastTapEffectId) {
            this.lastTapEffectId = effect.id;
            this.playTapEffect(effect);
          }
        },
      ),
      useEcoRiseStore.subscribe(
        (s) => s.lastCameraCommand,
        (cmd) => {
          if (cmd && cmd.id !== this.lastCameraCommandId) {
            this.lastCameraCommandId = cmd.id;
            this.executeCameraCommand(cmd);
          }
        },
      ),
    ];

    if (this.input) {
      this.input.enabled = initialState.activeModal === 'none';
    }

    // 7. Lightweight visual animation timer (~16fps; pauses while modal is open)
    this.animTimer = this.time.addEvent({
      delay: 62,
      loop: true,
      callback: () => {
        if (this.isCleanedUp) return;
        const state = useEcoRiseStore.getState();
        if (state.activeModal !== 'none') return;

        if (this.isReducedMotion(state.reducedMotionOverride)) {
          this.reducedTickAccumMs += 62;
          if (this.reducedTickAccumMs >= 500) {
            this.reducedTickAccumMs = 0;
            this.renderFrame();
          }
          return;
        }

        this.timeSec += 0.062;
        this.stepGuardianMovement(state, 0.062);
        this.renderFrame();
      },
    });

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    this.renderFrame();
  }

  private getMinZoom(): number {
    const minX = this.scale.width / ECORISE_WORLD_WIDTH;
    const minY = this.scale.height / ECORISE_WORLD_HEIGHT;
    return Math.max(0.58, minX, minY);
  }

  private isReducedMotion(override: boolean | null): boolean {
    if (override !== null) return override;
    return systemPrefersReducedMotion();
  }

  private handleResize(): void {
    if (this.isCleanedUp) return;
    const cam = this.cameras.main;
    const minZ = this.getMinZoom();
    if (cam.zoom < minZ) {
      cam.setZoom(minZ);
    }
    this.clampCameraScroll();
    this.renderFrame();
  }

  private stepGuardianMovement(
    state: ReturnType<typeof useEcoRiseStore.getState>,
    dtSec: number,
  ): void {
    const dx = state.guardianWorldX - this.guardianVisualX;
    const dy = state.guardianWorldY - this.guardianVisualY;
    const dist = Math.hypot(dx, dy);

    if (dist > 6) {
      const speed = Math.min(460, Math.max(210, dist * 2.4));
      const step = Math.min(dist, speed * dtSec);
      this.guardianVisualX += (dx / dist) * step;
      this.guardianVisualY += (dy / dist) * step;
      if (Math.abs(dx) > 4) {
        this.guardianFacingDir = dx >= 0 ? 1 : -1;
      }
      this.guardian3dController?.setFacingVector(dx, dy);
      this.guardian3dDirty = true;
      return;
    }

    this.guardianVisualX = state.guardianWorldX;
    this.guardianVisualY = state.guardianWorldY;
    if (this.reactionHoldSec > 0) {
      this.reactionHoldSec = Math.max(0, this.reactionHoldSec - dtSec);
      if (this.reactionHoldSec === 0 && state.threatPhase !== 'warning') {
        this.activeReaction = 'idle';
      }
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isCleanedUp) return;
    if (useEcoRiseStore.getState().activeModal !== 'none') return;
    if (this.activePointerId !== null) return;

    this.activePointerId = pointer.id;
    this.gesture = beginPointerGesture(pointer.x, pointer.y);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isCleanedUp) return;
    if (useEcoRiseStore.getState().activeModal !== 'none') return;

    if (this.activePointerId === pointer.id && this.gesture.isDown) {
      const moved = movePointerGesture(this.gesture, pointer.x, pointer.y);
      this.gesture = moved.next;

      if (this.gesture.isDragging) {
        const cam = this.cameras.main;
        cam.scrollX -= moved.deltaX / cam.zoom;
        cam.scrollY -= moved.deltaY / cam.zoom;
        this.clampCameraScroll();
        this.hoveredSpaceId = null;
        this.updateNearestCameraZone();
        this.renderFrame();
      }
      return;
    }

    const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const hovered = this.findSpaceAtWorldPoint(worldPt.x, worldPt.y);
    if (hovered !== this.hoveredSpaceId) {
      this.hoveredSpaceId = hovered;
      this.renderFrame();
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.isCleanedUp) return;
    if (this.activePointerId !== pointer.id) return;

    const cleanTap = isCleanTapGesture(this.gesture);
    this.gesture = createIdleGesture();
    this.activePointerId = null;

    // Drag panning must NEVER accidentally shovel, plant, or water!
    if (!cleanTap) return;
    if (useEcoRiseStore.getState().activeModal !== 'none') return;

    const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.handleWorldTap(worldPt.x, worldPt.y);
  }

  private handlePointerCancel(pointer: Phaser.Input.Pointer): void {
    if (this.activePointerId === pointer.id) {
      this.gesture = createIdleGesture();
      this.activePointerId = null;
    }
  }

  private handleWheelZoom(
    _pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
  ): void {
    if (this.isCleanedUp) return;
    if (useEcoRiseStore.getState().activeModal !== 'none') return;

    const cam = this.cameras.main;
    const zoomStep = deltaY > 0 ? -0.08 : 0.08;
    const nextZoom = Phaser.Math.Clamp(
      cam.zoom + zoomStep,
      this.getMinZoom(),
      MAX_CAMERA_ZOOM,
    );
    cam.setZoom(nextZoom);
    this.clampCameraScroll();
    this.renderFrame();
  }

  private clampCameraScroll(): void {
    const cam = this.cameras.main;
    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;
    const maxScrollX = Math.max(0, ECORISE_WORLD_WIDTH - viewW);
    const maxScrollY = Math.max(0, ECORISE_WORLD_HEIGHT - viewH);
    cam.scrollX = Phaser.Math.Clamp(cam.scrollX, 0, maxScrollX);
    cam.scrollY = Phaser.Math.Clamp(cam.scrollY, 0, maxScrollY);
  }

  private updateNearestCameraZone(): void {
    const view = this.cameras.main.worldView;
    const cx = view.centerX;
    const cy = view.centerY;
    let bestZone = this.catalog.zones[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const zone of this.catalog.zones) {
      const d = Math.hypot(cx - zone.centerX, cy - zone.centerY);
      if (d < bestDist) {
        bestDist = d;
        bestZone = zone;
      }
    }
    if (bestZone && useEcoRiseStore.getState().activeZoneId !== bestZone.id) {
      useEcoRiseStore.getState().setActiveZoneId(bestZone.id);
    }
  }

  private executeCameraCommand(cmd: EcoRiseCameraCommand): void {
    if (this.isCleanedUp) return;
    const cam = this.cameras.main;
    const state = useEcoRiseStore.getState();
    const reduced = this.isReducedMotion(state.reducedMotionOverride);

    switch (cmd.kind) {
      case 'zoom_in':
        cam.setZoom(
          Phaser.Math.Clamp(cam.zoom + 0.16, this.getMinZoom(), MAX_CAMERA_ZOOM),
        );
        this.clampCameraScroll();
        this.renderFrame();
        break;
      case 'zoom_out':
        cam.setZoom(
          Phaser.Math.Clamp(cam.zoom - 0.16, this.getMinZoom(), MAX_CAMERA_ZOOM),
        );
        this.clampCameraScroll();
        this.renderFrame();
        break;
      case 'return_to_guardian': {
        const gx = cmd.worldX ?? this.guardianVisualX;
        const gy = cmd.worldY ?? this.guardianVisualY;
        if (reduced) {
          cam.centerOn(gx + 40, gy + 20);
          this.clampCameraScroll();
          if (cmd.zoneId) useEcoRiseStore.getState().setActiveZoneId(cmd.zoneId);
          this.renderFrame();
        } else {
          cam.pan(gx + 40, gy + 20, 360, 'Cubic.easeOut', true, (_c, progress) => {
            if (this.isCleanedUp) return;
            if (progress >= 1 && cmd.zoneId) {
              useEcoRiseStore.getState().setActiveZoneId(cmd.zoneId);
            }
          });
        }
        break;
      }
      case 'focus_zone': {
        const zone = cmd.zoneId ? this.catalog.zonesById[cmd.zoneId] : undefined;
        const tx = zone ? zone.centerX : 540;
        const ty = zone ? zone.centerY : 480;
        if (reduced) {
          cam.centerOn(tx, ty);
          this.clampCameraScroll();
          if (zone) useEcoRiseStore.getState().setActiveZoneId(zone.id);
          this.renderFrame();
        } else {
          cam.pan(tx, ty, 400, 'Cubic.easeOut', true, (_c, progress) => {
            if (this.isCleanedUp) return;
            if (progress >= 1 && zone) {
              useEcoRiseStore.getState().setActiveZoneId(zone.id);
            }
          });
        }
        break;
      }
      case 'pan_to_point': {
        const tx = cmd.worldX ?? 540;
        const ty = cmd.worldY ?? 480;
        if (reduced) {
          cam.centerOn(tx, ty);
          this.clampCameraScroll();
          if (cmd.zoneId) useEcoRiseStore.getState().setActiveZoneId(cmd.zoneId);
          this.renderFrame();
        } else {
          cam.pan(tx, ty, 380, 'Cubic.easeOut', true, (_c, progress) => {
            if (this.isCleanedUp) return;
            if (progress >= 1 && cmd.zoneId) {
              useEcoRiseStore.getState().setActiveZoneId(cmd.zoneId);
            }
          });
        }
        break;
      }
    }
  }

  private handleWorldTap(wx: number, wy: number): void {
    const store = useEcoRiseStore.getState();

    // 1. Active Ranger Alert threat beacon
    if (store.threatPhase === 'warning' && store.activeAlert) {
      const zone = this.catalog.zonesById[store.activeAlert.zoneId];
      const targetSpace = store.activeAlert.targetSpaceId
        ? this.catalog.spacesById[store.activeAlert.targetSpaceId]
        : undefined;
      const ax = targetSpace?.worldX ?? zone?.centerX ?? 1390;
      const ay = targetSpace?.worldY ?? zone?.centerY ?? 1250;
      if (Math.hypot(wx - ax, wy - (ay - 14)) <= 66) {
        store.openThreatQuiz();
        return;
      }
    }

    // 2. Active animals -> inspect floating animal card
    for (const pos of this.currentAnimalPositions) {
      if (Math.hypot(wx - pos.x, wy - pos.y) <= 44) {
        store.inspectAnimal(pos.animal.id);
        return;
      }
    }

    // 3. Woodland Seed Nursery -> Marketplace
    if (Math.abs(wx - NURSERY_POS.x) <= 78 && Math.abs(wy - (NURSERY_POS.y - 40)) <= 65) {
      store.openModal('marketplace');
      return;
    }

    // 4. Ranger Outpost -> Restore or Field Guide
    if (Math.abs(wx - OUTPOST_POS.x) <= 95 && Math.abs(wy - (OUTPOST_POS.y - 48)) <= 76) {
      if (!store.gameState.outpostRestored) {
        store.restoreOutpost();
      } else {
        store.openModal('field_guide');
      }
      return;
    }

    // 5. All 60 organic woodland restoration spaces
    const hitSpaceId = this.findSpaceAtWorldPoint(wx, wy);
    if (hitSpaceId) {
      store.interactWithSpace(hitSpaceId);
    } else {
      store.selectSpace(null);
      store.inspectAnimal(null);
    }
  }

  private findSpaceAtWorldPoint(wx: number, wy: number): string | null {
    let bestId: string | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const space of this.catalog.spaces) {
      const dx = Math.abs(wx - space.worldX);
      const dy = wy - (space.worldY - 26);
      if (dx <= 56 && Math.abs(dy) <= 68) {
        const dist = Math.hypot(wx - space.worldX, wy - (space.worldY - 12));
        if (dist < bestDist) {
          bestDist = dist;
          bestId = space.id;
        }
      }
    }

    return bestId;
  }

  private playTapEffect(effect: EcoRiseTapEffect): void {
    if (this.isCleanedUp) return;
    const state = useEcoRiseStore.getState();
    const reduced = this.isReducedMotion(state.reducedMotionOverride);

    spawnTapFeedback(
      this,
      effect.worldX,
      effect.worldY,
      effect.label ?? '',
      effect.kind,
      reduced,
    );
    spawnActionBurstParticles(this, effect.worldX, effect.worldY, effect.kind, reduced);

    if (effect.kind === 'dig' || effect.kind === 'plant' || effect.kind === 'water') {
      playPreviewSoundEffect(effect.kind, state.soundEnabled);
    } else if (effect.kind === 'celebrate' || effect.kind === 'protect') {
      playPreviewSoundEffect('grow', state.soundEnabled);
    }

    // Soft tree bounce on watering / planting
    if (
      !reduced &&
      state.selectedSpaceId &&
      (effect.kind === 'water' || effect.kind === 'plant')
    ) {
      const spaceId = state.selectedSpaceId;
      const bounceState = { scale: 1.13 };
      this.treeBounceScales.set(spaceId, bounceState.scale);
      this.tweens.add({
        targets: bounceState,
        scale: 1,
        duration: 280,
        ease: 'Back.easeOut',
        onUpdate: () => {
          this.treeBounceScales.set(spaceId, bounceState.scale);
        },
        onComplete: () => {
          this.treeBounceScales.delete(spaceId);
        },
      });
    }
  }

  private initGuardian3DBridge(
    initialState: ReturnType<typeof useEcoRiseStore.getState>,
  ): void {
    this.guardian3dReady = false;
    this.lastAvatarRef = initialState.gameState.avatar;
    this.last3dTickTimeSec = -1;
    this.last3dClip = '';
    this.last3dReducedMotion = this.isReducedMotion(initialState.reducedMotionOverride);
    this.guardian3dDirty = true;
    if (typeof document === 'undefined') return;

    const texKey = 'guardian_3d_live';
    if (this.textures.exists(texKey)) {
      this.textures.remove(texKey);
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = 256;
    offscreen.height = 256;
    this.guardian3dCanvas = offscreen;

    const controller = new Guardian3DController({
      canvas: offscreen,
      width: 256,
      height: 256,
      mode: 'isometric',
      initialAvatar: initialState.gameState.avatar,
      reducedMotion: this.last3dReducedMotion,
      onReady: () => {
        if (this.isCleanedUp) return;
        this.guardian3dReady = true;
        this.guardian3dDirty = true;
        this.renderFrame();
      },
      onError: () => {
        this.guardian3dReady = false;
      },
    });

    if (!controller.webglAvailable) {
      controller.dispose();
      this.guardian3dCanvas = null;
      this.guardian3dController = null;
      return;
    }

    this.guardian3dController = controller;
    const canvasTex = this.textures.createCanvas(texKey, 256, 256);
    if (!canvasTex) {
      controller.dispose();
      this.guardian3dController = null;
      this.guardian3dCanvas = null;
      return;
    }
    this.guardian3dTexture = canvasTex;
    this.guardian3dImg = this.add
      .image(this.guardianVisualX, this.guardianVisualY + 4, texKey)
      .setOrigin(0.5, 0.88)
      .setDisplaySize(134, 134)
      .setDepth(Math.round(this.guardianVisualY) + 18)
      .setVisible(false);
  }

  private getTreeTextureAndTint(speciesId: EcoRiseSpeciesId): {
    key:
      | 'tree_serviceberry'
      | 'tree_white_oak'
      | 'tree_autumn_birch'
      | 'tree_evergreen_pine';
    tint: number;
    widthMult: number;
    heightMult: number;
  } {
    switch (speciesId) {
      case 'serviceberry':
        return {
          key: 'tree_serviceberry',
          tint: 0xffffff,
          widthMult: 0.94,
          heightMult: 0.92,
        };
      case 'paper_birch':
        return {
          key: 'tree_autumn_birch',
          tint: 0xffffff,
          widthMult: 0.96,
          heightMult: 1.04,
        };
      case 'white_oak':
        return {
          key: 'tree_white_oak',
          tint: 0xffffff,
          widthMult: 1.08,
          heightMult: 1.02,
        };
      case 'sugar_maple':
        return {
          key: 'tree_white_oak',
          tint: 0xffe29c,
          widthMult: 1.04,
          heightMult: 1.0,
        };
      case 'black_cherry':
        return {
          key: 'tree_serviceberry',
          tint: 0xffd6e0,
          widthMult: 0.98,
          heightMult: 0.98,
        };
      case 'eastern_red_cedar':
        return {
          key: 'tree_evergreen_pine',
          tint: 0xdff7ec,
          widthMult: 0.88,
          heightMult: 1.08,
        };
      case 'american_chestnut':
        return {
          key: 'tree_white_oak',
          tint: 0xfff3b8,
          widthMult: 1.24,
          heightMult: 1.18,
        };
      case 'eastern_hemlock':
        return {
          key: 'tree_evergreen_pine',
          tint: 0xe6fff3,
          widthMult: 1.06,
          heightMult: 1.18,
        };
    }
  }

  private renderFrame(): void {
    if (
      this.isCleanedUp ||
      !this.nurseryImg ||
      !this.outpostDamagedImg ||
      !this.outpostRestoredImg ||
      !this.wellImg ||
      !this.turtleImg ||
      !this.wolfImg ||
      !this.staticWorldGraphics ||
      !this.waterShimmerGraphics ||
      !this.shadowGraphics ||
      !this.plotGraphics ||
      !this.actorGraphics ||
      !this.overlayGraphics ||
      !this.fxGraphics
    ) {
      return;
    }

    const nowMs = Date.now();
    const state = useEcoRiseStore.getState();
    const { gameState, growthSpeedMultiplier } = state;

    // Trigger one-time maturity payout if any growing tree just crossed 100%
    const needsHydration = gameState.plantedTrees.some(
      (t) =>
        !t.maturityRewardClaimed &&
        !t.rescuePending &&
        evaluateEcoRiseTreeGrowth(t, nowMs, growthSpeedMultiplier).isMature,
    );
    if (needsHydration) {
      const prevGameState = gameState;
      state.hydrateNow(nowMs);
      // Avoid duplicate inner+outer renderFrame when gameState subscriber already re-rendered
      if (useEcoRiseStore.getState().gameState !== prevGameState) {
        return;
      }
    }

    const freshState = useEcoRiseStore.getState();
    const metrics = deriveEcoRiseMetrics(
      freshState.gameState,
      this.catalog,
      nowMs,
      freshState.growthSpeedMultiplier,
    );
    const reduced = this.isReducedMotion(freshState.reducedMotionOverride);
    const view = this.cameras.main.worldView;

    // 1. Cross-fade terrain tiles smoothly from damaged -> restored
    for (const tile of this.terrainRestoredTiles) {
      tile.setAlpha(metrics.lushness);
    }

    // 2. Outpost damaged vs restored
    const showRestoredOutpost =
      freshState.gameState.outpostRestored || metrics.lushness >= 0.28;
    this.outpostDamagedImg.setVisible(!showRestoredOutpost);
    this.outpostRestoredImg.setVisible(showRestoredOutpost);

    // 3. CACHED Static 6-Zone Woodland Environment (only redrawn when lushness bucket or outpost changes!)
    const lushBucket = Math.round(metrics.lushness * 10);
    const staticSig = `${lushBucket}_${showRestoredOutpost ? 1 : 0}`;
    if (staticSig !== this.lastStaticWorldSignature) {
      this.lastStaticWorldSignature = staticSig;
      this.staticWorldGraphics.clear();
      drawStaticWoodlandWorld(this.staticWorldGraphics, {
        lushness: metrics.lushness,
        outpostRestored: showRestoredOutpost,
        zones: this.catalog.zones,
      });
      if (this.forestLayout) {
        drawForestGroundDetails(
          this.staticWorldGraphics,
          this.forestLayout,
          metrics.lushness,
        );
      }
    }

    // Lightweight animated water shimmer only
    this.waterShimmerGraphics.clear();
    drawDynamicWaterShimmer(this.waterShimmerGraphics, {
      lushness: metrics.lushness,
      timeSec: this.timeSec,
      reducedMotion: reduced,
    });

    // Update zone plaque restoration counts
    for (let i = 0; i < this.zonePlaques.length; i += 1) {
      const plaque = this.zonePlaques[i];
      const zone = this.catalog.zones[i];
      if (!plaque || !zone) continue;
      const summary = metrics.zoneSummaries[zone.id];
      const nextText = `${zone.name} • ${summary.plantedSpaces}/${summary.totalSpaces} trees${summary.badgeEarned ? ' ★' : ''}`;
      if (plaque.text !== nextText) {
        plaque.setText(nextText);
      }
    }

    // 4. Contact shadows beneath buildings, props & viewport-culled dense forest flora
    this.shadowGraphics.clear();
    this.shadowGraphics.fillStyle(0x142416, 0.28);
    this.shadowGraphics.fillEllipse(NURSERY_POS.x + 5, NURSERY_POS.y - 4, 140, 48);
    this.shadowGraphics.fillEllipse(OUTPOST_POS.x + 6, OUTPOST_POS.y - 4, 194, 64);
    this.shadowGraphics.fillEllipse(WELL_POS.x + 3, WELL_POS.y - 2, 74, 28);

    const cullPadX = 240;
    const cullPadY = 300;
    const minVisX = view.x - cullPadX;
    const maxVisX = view.right + cullPadX;
    const minVisY = view.y - cullPadY;
    const maxVisY = view.bottom + cullPadY;

    for (const item of this.decorativeSprites) {
      const { node, sprite } = item;
      const unlockedByRestoration = metrics.lushness >= node.minLushness;
      const inView =
        unlockedByRestoration &&
        node.x >= minVisX &&
        node.x <= maxVisX &&
        node.y >= minVisY &&
        node.y <= maxVisY;

      if (!inView) {
        if (sprite.visible) sprite.setVisible(false);
        continue;
      }

      if (!sprite.visible) sprite.setVisible(true);

      // Gentle canopy fullness growth as forest heals!
      const lushGrow = node.kind === 'tree' ? 0.92 + metrics.lushness * 0.16 : 1;
      const sway =
        reduced || node.kind === 'fallen_log'
          ? 0
          : Math.sin(this.timeSec * 1.4 + node.x * 0.015 + node.y * 0.01) * 0.012;
      sprite.setScale(
        node.scaleX * lushGrow * (1 + sway),
        node.scaleY * lushGrow * (1 - sway * 0.5),
      );

      this.shadowGraphics.fillStyle(0x112014, node.kind === 'tree' ? 0.27 : 0.2);
      this.shadowGraphics.fillEllipse(
        node.x + 6,
        node.y + 4,
        node.shadowRadiusX * lushGrow,
        node.shadowRadiusY * lushGrow,
      );
    }

    // 5. All 60 organic woodland spaces
    this.plotGraphics.clear();
    drawLandscapeRestorationSpaces(this.plotGraphics, {
      plots: this.catalog.spaces,
      clearedPlotIds: freshState.gameState.clearedSpaceIds,
      plantedTrees: freshState.gameState.plantedTrees,
      selectedTool: freshState.selectedTool,
      selectedPlotId: freshState.selectedSpaceId,
      hoveredPlotId: this.hoveredSpaceId,
      nowMs,
      timeSec: this.timeSec,
      reducedMotion: reduced,
    });

    // 6. Object-pooled 5-Stage Tree Sprites + Cooldown & Growth Labels
    const activeSpaceIds = new Set(
      freshState.gameState.plantedTrees.map((t) => t.spaceId),
    );
    for (const [spaceId, sprite] of this.treeSprites.entries()) {
      if (!activeSpaceIds.has(spaceId)) {
        sprite.destroy();
        this.treeSprites.delete(spaceId);
      }
    }
    for (const [spaceId, txt] of this.countdownLabels.entries()) {
      if (!activeSpaceIds.has(spaceId)) {
        txt.destroy();
        this.countdownLabels.delete(spaceId);
      }
    }
    for (const [spaceId, txt] of this.careCountLabels.entries()) {
      if (!activeSpaceIds.has(spaceId)) {
        txt.destroy();
        this.careCountLabels.delete(spaceId);
      }
    }

    const stageScaleMultipliers: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 0.16,
      2: 0.24,
      3: 0.32,
      4: 0.4,
      5: 0.49,
    };

    for (const tree of freshState.gameState.plantedTrees) {
      const space = this.catalog.spacesById[tree.spaceId];
      const spec = this.catalog.treesById[tree.speciesId];
      const growth = metrics.treeGrowthBySpaceId[tree.spaceId];
      if (!space || !spec || !growth) continue;

      const px = space.worldX;
      const py = space.worldY;
      const stage = growth.stage;
      const { key, tint, widthMult, heightMult } = this.getTreeTextureAndTint(
        tree.speciesId,
      );

      const specialBoost = spec.category === 'special' && stage >= 4 ? 1.12 : 1;
      const shadowR = (20 + stage * 12) * space.scale * specialBoost;

      if (spec.category === 'special' && stage >= 4 && !tree.rescuePending) {
        this.shadowGraphics.fillStyle(0xffd166, 0.34);
        this.shadowGraphics.fillEllipse(px, py + 2, shadowR * 2.5, shadowR * 1.2);
      }
      this.shadowGraphics.fillStyle(0x132215, 0.3);
      this.shadowGraphics.fillEllipse(px + 4, py + 3, shadowR * 2, shadowR * 0.9);

      let sprite = this.treeSprites.get(tree.spaceId);
      if (!sprite) {
        sprite = this.add.image(px, py + 3, key).setOrigin(0.5, 0.9);
        this.treeSprites.set(tree.spaceId, sprite);
      } else if (sprite.texture.key !== key) {
        sprite.setTexture(key);
      }

      const baseScale = stageScaleMultipliers[stage] * space.scale * specialBoost;
      const bounce = this.treeBounceScales.get(tree.spaceId) ?? 1;
      const windSway = reduced
        ? 0
        : Math.sin(this.timeSec * 1.85 + space.index * 1.1) * 0.016;

      sprite
        .setPosition(px, py + 3)
        .setScale(
          baseScale * widthMult * (1 + windSway),
          baseScale * heightMult * (1 - windSway * 0.6) * bounce,
        )
        .setTint(tree.rescuePending ? 0xf5d0a9 : tint)
        .setDepth(Math.round(py) + 12);

      // Pooled cooldown countdown label when watering cooldown is active
      const showCountdown =
        !growth.isMature &&
        !tree.rescuePending &&
        !growth.isWaterReady &&
        growth.waterCooldownRemainingMs > 0;

      let cdText = this.countdownLabels.get(tree.spaceId);
      if (showCountdown) {
        const secs = Math.ceil(growth.waterCooldownRemainingMs / 1000);
        const bubbleY = py - (34 + stage * 14) * space.scale;
        if (!cdText) {
          cdText = this.add
            .text(px, bubbleY + 26, `${secs}s`, {
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: '12px',
              fontStyle: 'bold',
              color: '#0f2d3e',
              backgroundColor: '#faf6eef5',
              padding: { x: 6, y: 2 },
            })
            .setOrigin(0.5)
            .setDepth(3025);
          this.countdownLabels.set(tree.spaceId, cdText);
        } else {
          cdText
            .setPosition(px, bubbleY + 26)
            .setText(`${secs}s`)
            .setVisible(true);
        }
      } else if (cdText) {
        cdText.setVisible(false);
      }

      // Compact growth percentage pill when selected or freshly watered
      const showPill =
        freshState.selectedSpaceId === tree.spaceId ||
        (tree.lastWateredAtMs !== null && nowMs - tree.lastWateredAtMs < 4_500);
      let careText = this.careCountLabels.get(tree.spaceId);
      if (showPill) {
        const labelStr = growth.isMature
          ? '★ Mature'
          : `${growth.percent}% • ${Math.ceil(growth.remainingMs / 1000)}s`;
        if (!careText) {
          careText = this.add
            .text(px, py + 31 * space.scale, labelStr, {
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: '11px',
              fontStyle: 'bold',
              color: '#ffffff',
              backgroundColor: '#1f4e37e6',
              padding: { x: 6, y: 2 },
            })
            .setOrigin(0.5)
            .setDepth(3024);
          this.careCountLabels.set(tree.spaceId, careText);
        } else {
          careText
            .setPosition(px, py + 31 * space.scale)
            .setText(labelStr)
            .setVisible(true);
        }
      } else if (careText) {
        careText.setVisible(false);
      }
    }

    // 7. Living Wildlife Placement across Habitat Zones
    const animalPositions = computeAnimalPositions({
      timeSec: this.timeSec,
      reducedMotion: reduced,
      activeAnimalIds: metrics.activeWildlifeIds,
    });
    this.currentAnimalPositions = animalPositions;

    let turtleVisible = false;
    let wolfVisible = false;
    const vectorAnimals: RenderedAnimalPosition[] = [];

    for (const pos of animalPositions) {
      if (pos.animal.id === 'eastern_box_turtle') {
        turtleVisible = true;
        this.shadowGraphics.fillStyle(0x132215, 0.28);
        this.shadowGraphics.fillEllipse(pos.x, pos.y + 4, 44, 17);
        this.turtleImg
          .setPosition(pos.x, pos.y + 6)
          .setDepth(Math.round(pos.y) + 14)
          .setVisible(true);
      } else if (pos.animal.id === 'red_wolf') {
        wolfVisible = true;
        this.shadowGraphics.fillStyle(0x132215, 0.28);
        this.shadowGraphics.fillEllipse(pos.x, pos.y + 6, 58, 22);
        this.wolfImg
          .setPosition(pos.x, pos.y + 8)
          .setDepth(Math.round(pos.y) + 14)
          .setVisible(true);
      } else {
        vectorAnimals.push(pos);
      }
    }
    if (!turtleVisible) this.turtleImg.setVisible(false);
    if (!wolfVisible) this.wolfImg.setVisible(false);

    // 8. Small Wildlife, Expressive Forest Guardian & Active Ranger Alert Threat
    this.actorGraphics.clear();
    renderAnimals(this.actorGraphics, vectorAnimals, this.timeSec, reduced);

    const moveDist = Math.hypot(
      freshState.guardianWorldX - this.guardianVisualX,
      freshState.guardianWorldY - this.guardianVisualY,
    );
    const isMoving = moveDist > 8;
    const effectiveReaction: GuardianReactionKind =
      freshState.threatPhase === 'warning'
        ? 'alert'
        : isMoving
          ? moveDist > 165
            ? 'run'
            : 'walk'
          : this.activeReaction;

    // Live 3D Rigged Guardian (Three.js GLB -> Phaser CanvasTexture) with automatic 2.5D fallback
    if (
      this.guardian3dController &&
      this.guardian3dCanvas &&
      this.guardian3dTexture &&
      this.guardian3dImg &&
      this.guardian3dReady
    ) {
      let needsBlit = this.guardian3dDirty;
      if (freshState.gameState.avatar !== this.lastAvatarRef) {
        this.lastAvatarRef = freshState.gameState.avatar;
        this.guardian3dController.updateAvatar(freshState.gameState.avatar);
        needsBlit = true;
      }
      if (reduced !== this.last3dReducedMotion) {
        this.last3dReducedMotion = reduced;
        this.guardian3dController.setReducedMotion(reduced);
        needsBlit = true;
      }
      const nextClip = mapReactionToClip(effectiveReaction);
      if (nextClip !== this.last3dClip) {
        this.last3dClip = nextClip;
        this.guardian3dController.playClip(nextClip);
        needsBlit = true;
      }

      // Advance & blit ONLY on real animTimer ticks (dt > 0) or dirty state changes —
      // NEVER re-read WebGL or accelerate skeletal playback during pointermove/panning!
      const rawDt =
        this.last3dTickTimeSec < 0 ? 0.016 : this.timeSec - this.last3dTickTimeSec;
      if (rawDt > 0 && !reduced) {
        this.last3dTickTimeSec = this.timeSec;
        this.guardian3dController.renderFrame(rawDt);
        needsBlit = true;
      } else if (needsBlit) {
        this.last3dTickTimeSec = this.timeSec;
        this.guardian3dController.renderFrame(0);
      }

      if (needsBlit) {
        this.guardian3dDirty = false;
        const ctx = this.guardian3dTexture.context;
        ctx.clearRect(0, 0, 256, 256);
        ctx.drawImage(this.guardian3dCanvas, 0, 0, 256, 256);
        this.guardian3dTexture.refresh();
      }

      this.shadowGraphics.fillStyle(0x132215, 0.34);
      this.shadowGraphics.fillEllipse(
        this.guardianVisualX + 2,
        this.guardianVisualY + 5,
        44,
        18,
      );

      this.guardian3dImg
        .setPosition(this.guardianVisualX, this.guardianVisualY + 8)
        .setDepth(Math.round(this.guardianVisualY) + 18)
        .setVisible(true);
    } else {
      this.guardian3dImg?.setVisible(false);
      renderForestGuardian(this.actorGraphics, {
        x: this.guardianVisualX,
        y: this.guardianVisualY,
        avatar: freshState.gameState.avatar,
        reaction: effectiveReaction,
        facingDir: this.guardianFacingDir,
        timeSec: this.timeSec,
        reducedMotion: reduced,
      });
    }

    if (freshState.activeAlert) {
      const alertZone = this.catalog.zonesById[freshState.activeAlert.zoneId];
      const alertSpace = freshState.activeAlert.targetSpaceId
        ? this.catalog.spacesById[freshState.activeAlert.targetSpaceId]
        : undefined;
      renderThreatOverlay(this.actorGraphics, {
        worldX: alertSpace?.worldX ?? alertZone?.centerX ?? 1390,
        worldY: alertSpace?.worldY ?? alertZone?.centerY ?? 1250,
        threatKind: freshState.activeAlert.threatKind,
        timeSec: this.timeSec,
        reducedMotion: reduced,
        threatPhase: freshState.threatPhase,
      });
    }

    // 9. Floating Water-Ready Prompts, Circular Cooldowns & Sunbeams
    this.overlayGraphics.clear();
    drawTreeCareOverlaysAndSunbeams(this.overlayGraphics, {
      viewLeft: view.x,
      viewTop: view.y,
      viewWidth: view.width,
      viewHeight: view.height,
      lushness: metrics.lushness,
      nowMs,
      speedMultiplier: freshState.growthSpeedMultiplier,
      timeSec: this.timeSec,
      reducedMotion: reduced,
      plotsById: this.catalog.spacesById,
      treesById: this.catalog.treesById,
      plantedTrees: freshState.gameState.plantedTrees,
    });

    // 10. Ambient Leaves, Fireflies & Sanctuary Sparkles inside active viewport
    this.fxGraphics.clear();
    renderAmbientForestParticles(this.fxGraphics, {
      viewLeft: view.x,
      viewTop: view.y,
      viewWidth: view.width,
      viewHeight: view.height,
      lushness: metrics.lushness,
      timeSec: this.timeSec,
      reducedMotion: reduced,
    });
  }

  private cleanup(): void {
    if (this.isCleanedUp) return;
    this.isCleanedUp = true;

    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];

    if (this.animTimer) {
      this.animTimer.remove(false);
      this.animTimer = null;
    }

    this.input.off('pointerdown', this.handlePointerDown, this);
    this.input.off('pointermove', this.handlePointerMove, this);
    this.input.off('pointerup', this.handlePointerUp, this);
    this.input.off('pointerupoutside', this.handlePointerCancel, this);
    this.input.off('wheel', this.handleWheelZoom, this);

    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.tweens.killAll();

    for (const item of this.decorativeSprites) item.sprite.destroy();
    this.decorativeSprites = [];

    if (this.guardian3dController) {
      this.guardian3dController.dispose();
      this.guardian3dController = null;
    }
    this.guardian3dCanvas = null;
    this.guardian3dReady = false;
    if (this.guardian3dImg) {
      this.guardian3dImg.destroy();
      this.guardian3dImg = undefined;
    }
    if (this.guardian3dTexture) {
      if (this.textures.exists('guardian_3d_live')) {
        this.textures.remove('guardian_3d_live');
      }
      this.guardian3dTexture = null;
    }

    for (const sprite of this.treeSprites.values()) sprite.destroy();
    this.treeSprites.clear();

    for (const txt of this.countdownLabels.values()) txt.destroy();
    this.countdownLabels.clear();

    for (const txt of this.careCountLabels.values()) txt.destroy();
    this.careCountLabels.clear();

    for (const plaque of this.zonePlaques) plaque.destroy();
    this.zonePlaques = [];

    this.treeBounceScales.clear();
  }
}
