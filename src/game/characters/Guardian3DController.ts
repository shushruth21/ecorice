import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  GUARDIAN_CLOAK_COLORS,
  GUARDIAN_HAIR_COLORS,
  GUARDIAN_OUTFITS,
  GUARDIAN_SKIN_TONES,
} from '../../content/data/ecoRiseWorld';
import type {
  GuardianAvatarConfig,
  GuardianCharacterModel,
} from '../../content/schemas/ecoRiseContentSchema';
import type { GuardianReactionKind } from '../../store/ecoRiseStore';

export type GuardianAnimationClipName =
  'idle' | 'walk' | 'run' | 'plant' | 'water' | 'interact';

export type GuardianCameraPreset =
  'default' | 'front' | 'side' | 'back' | 'three_quarter' | 'closeup_face' | 'equipment';

export interface Guardian3DControllerOptions {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly mode: 'preview' | 'isometric';
  readonly cameraPreset?: GuardianCameraPreset;
  readonly initialAvatar: GuardianAvatarConfig;
  readonly reducedMotion?: boolean;
  readonly onReady?: (info: Guardian3DRigInfo) => void;
  readonly onError?: (reason: string) => void;
}

export interface Guardian3DRigInfo {
  readonly model: GuardianCharacterModel;
  readonly boneCount: number;
  readonly skinnedMeshCount: number;
  readonly clipNames: readonly string[];
}

const MODEL_PATHS: Readonly<Record<GuardianCharacterModel, string>> = {
  girl: '/assets/guardian/models/guardian_girl.glb',
  boy: '/assets/guardian/models/guardian_boy.glb',
};

export function mapReactionToClip(
  reaction: GuardianReactionKind,
): GuardianAnimationClipName {
  switch (reaction) {
    case 'walk':
      return 'walk';
    case 'run':
      return 'run';
    case 'plant':
    case 'dig':
      return 'plant';
    case 'water':
      return 'water';
    case 'celebrate':
    case 'alert':
      return 'interact';
    case 'idle':
    default:
      return 'idle';
  }
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) {
      obj.skeleton.dispose();
    }
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat instanceof THREE.Material) {
          mat.dispose();
        }
      }
    }
  });
}

/**
 * Real-time Three.js controller for EcoRise's skeletal-rigged 3D Boy & Girl Guardian GLB models.
 *
 * Powers both:
 *  - Interactive rotatable 3D previews in Onboarding & Customization modals (`mode: 'preview'`)
 *  - The live animated isometric character blitted onto Phaser's `CanvasTexture` (`mode: 'isometric'`)
 *
 * Designed for drop-in artist replacement: any future rigged `.glb` following the same
 * bone, material (`mat_skin`, `mat_hair`, `mat_cloak`, `mat_vest`, `mat_outfit`, `mat_accent`),
 * and clip (`idle`, `walk`, `run`, `plant`, `water`, `interact`) names works without code changes.
 */
export class Guardian3DController {
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly loader: GLTFLoader;
  private readonly rigContainer: THREE.Group;
  private readonly shadowDisc: THREE.Mesh;

  private activeModelRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentClip: GuardianAnimationClipName = 'idle';
  private loadedModelKind: GuardianCharacterModel | null = null;
  private loadingModelKind: GuardianCharacterModel | null = null;
  private loadGeneration = 0;

  private avatar: GuardianAvatarConfig;
  private reducedMotion: boolean;
  private yawRad: number;
  private targetYawRad: number;
  private disposed = false;

  private readonly onReady?: (info: Guardian3DRigInfo) => void;
  private readonly onError?: (reason: string) => void;

  public readonly webglAvailable: boolean;

  public constructor(options: Guardian3DControllerOptions) {
    this.avatar = { ...options.initialAvatar };
    this.reducedMotion = options.reducedMotion ?? false;
    this.onReady = options.onReady;
    this.onError = options.onError;
    this.yawRad = options.mode === 'preview' ? 0.24 : 0.34;
    this.targetYawRad = this.yawRad;

    this.scene = new THREE.Scene();
    this.rigContainer = new THREE.Group();
    this.scene.add(this.rigContainer);

    const aspect = Math.max(0.25, options.width / Math.max(1, options.height));
    this.camera = new THREE.PerspectiveCamera(
      options.mode === 'preview' ? 32 : 28,
      aspect,
      0.1,
      20,
    );
    if (options.mode === 'preview') {
      this.applyCameraPreset(options.cameraPreset ?? 'default');
    } else {
      // 3/4 isometric elevation matching Whispering Woods with generous headroom for hats & waves
      this.camera.position.set(0, 2.05, 3.25);
      this.camera.lookAt(0, 0.92, 0);
    }

    // Warm golden-hour 3-point woodland lighting
    const hemi = new THREE.HemisphereLight(0xfff6dc, 0x3b593c, 1.35);
    this.scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xfff1cc, 1.65);
    sunKey.position.set(-2.6, 4.2, 2.8);
    this.scene.add(sunKey);

    const forestRim = new THREE.DirectionalLight(0xffeed4, 0.58);
    forestRim.position.set(2.8, 2.0, -2.6);
    this.scene.add(forestRim);

    const fill = new THREE.DirectionalLight(0xffe7c2, 0.42);
    fill.position.set(1.2, 1.1, 2.6);
    this.scene.add(fill);

    // Subtle grounded shadow ellipse directly beneath boots
    const shadowGeo = new THREE.CircleGeometry(0.42, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x162418,
      transparent: true,
      opacity: options.mode === 'preview' ? 0.28 : 0.22,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowDisc.position.set(0, 0.01, 0);
    this.scene.add(this.shadowDisc);

    this.loader = new GLTFLoader();

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: options.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'default',
        preserveDrawingBuffer: options.mode === 'isometric',
      });
      renderer.setPixelRatio(
        options.mode === 'preview' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
      );
      renderer.setSize(options.width, options.height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
    } catch (err) {
      renderer = null;
      this.onError?.(
        err instanceof Error ? err.message : 'WebGL context unavailable for 3D Guardian',
      );
    }

    this.renderer = renderer;
    this.webglAvailable = renderer !== null;

    if (this.webglAvailable) {
      this.loadModel(this.avatar.characterModel);
    }
  }

  public applyCameraPreset(preset: GuardianCameraPreset): void {
    switch (preset) {
      case 'front':
        this.camera.position.set(0, 0.98, 4.15);
        this.camera.lookAt(0, 0.94, 0);
        this.yawRad = 0;
        this.targetYawRad = 0;
        break;
      case 'side':
        this.camera.position.set(0, 0.98, 4.15);
        this.camera.lookAt(0, 0.94, 0);
        this.yawRad = Math.PI * 0.5;
        this.targetYawRad = Math.PI * 0.5;
        break;
      case 'back':
        this.camera.position.set(0, 0.98, 4.15);
        this.camera.lookAt(0, 0.94, 0);
        this.yawRad = Math.PI;
        this.targetYawRad = Math.PI;
        break;
      case 'three_quarter':
        this.camera.position.set(0, 0.99, 4.1);
        this.camera.lookAt(0, 0.94, 0);
        this.yawRad = 0.52;
        this.targetYawRad = 0.52;
        break;
      case 'closeup_face':
        this.camera.position.set(0, 1.53, 1.05);
        this.camera.lookAt(0, 1.49, 0);
        this.yawRad = 0.14;
        this.targetYawRad = 0.14;
        break;
      case 'equipment':
        this.camera.position.set(-0.22, 1.12, 1.85);
        this.camera.lookAt(-0.14, 1.04, 0.05);
        this.yawRad = -0.35;
        this.targetYawRad = -0.35;
        break;
      case 'default':
      default:
        this.camera.position.set(0, 1.0, 3.85);
        this.camera.lookAt(0, 0.93, 0);
        this.yawRad = 0.24;
        this.targetYawRad = 0.24;
        break;
    }
    this.rigContainer.rotation.y = this.yawRad;
    this.renderFrame(0);
  }

  public resize(width: number, height: number): void {
    if (this.disposed || !this.renderer) return;
    const safeW = Math.max(32, Math.floor(width));
    const safeH = Math.max(32, Math.floor(height));
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(safeW, safeH, false);
    this.renderFrame(0);
  }

  public setReducedMotion(enabled: boolean): void {
    const changed = this.reducedMotion !== enabled;
    this.reducedMotion = enabled;
    if (changed && enabled) {
      this.snapToCurrentClipReducedMotion();
      this.renderFrame(0);
    }
  }

  public setOrbitYaw(yawRad: number): void {
    this.targetYawRad = yawRad;
    if (this.reducedMotion) {
      this.yawRad = yawRad;
      this.renderFrame(0);
    }
  }

  public nudgeOrbitYaw(deltaRad: number): void {
    this.targetYawRad += deltaRad;
    this.yawRad += deltaRad;
    if (this.reducedMotion) {
      this.renderFrame(0);
    }
  }

  public setFacingVector(dx: number, dy: number): void {
    if (Math.hypot(dx, dy) < 2) return;
    // Character front faces +Z (South/camera), so atan2(dx, dy) yields exact 360° world heading
    this.targetYawRad = Math.atan2(dx, dy);
  }

  public updateAvatar(nextAvatar: GuardianAvatarConfig): void {
    const modelChanged = nextAvatar.characterModel !== this.avatar.characterModel;
    this.avatar = { ...nextAvatar };

    if (
      modelChanged &&
      this.webglAvailable &&
      this.loadingModelKind !== nextAvatar.characterModel
    ) {
      this.loadModel(nextAvatar.characterModel);
    } else if (this.activeModelRoot) {
      this.applyCustomization(this.activeModelRoot, this.avatar);
      this.renderFrame(0);
    }
  }

  public playClip(clipName: GuardianAnimationClipName): void {
    if (this.currentClip === clipName && this.actions.has(clipName)) return;
    const prevAction = this.actions.get(this.currentClip);
    const nextAction = this.actions.get(clipName) ?? this.actions.get('idle');
    this.currentClip = clipName;

    if (!nextAction) return;
    if (this.reducedMotion) {
      this.snapToCurrentClipReducedMotion();
      this.renderFrame(0);
      return;
    }

    if (prevAction && prevAction !== nextAction) {
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      prevAction.crossFadeTo(nextAction, 0.18, false);
    } else {
      nextAction.reset();
      nextAction.enabled = true;
      nextAction.setEffectiveWeight(1);
      nextAction.play();
    }
  }

  private snapToCurrentClipReducedMotion(): void {
    const nextAction = this.actions.get(this.currentClip) ?? this.actions.get('idle');
    if (!nextAction || !this.mixer) return;
    for (const action of this.actions.values()) {
      if (action !== nextAction) {
        action.stop();
        action.setEffectiveWeight(0);
      }
    }
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.play();
    this.mixer.setTime(this.currentClip === 'idle' ? 0 : 0.32);
  }

  public getCurrentClip(): GuardianAnimationClipName {
    return this.currentClip;
  }

  public renderFrame(deltaSec: number): boolean {
    if (this.disposed || !this.renderer) return false;

    const clampedDt = Math.min(0.08, Math.max(0, deltaSec));

    // Smooth yaw interpolation (instant when reduced motion)
    if (this.reducedMotion) {
      this.yawRad = this.targetYawRad;
    } else {
      let diff = this.targetYawRad - this.yawRad;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yawRad += diff * Math.min(1, clampedDt * 9);
    }
    this.rigContainer.rotation.y = this.yawRad;

    if (this.mixer) {
      if (this.reducedMotion) {
        // Hold crisp iconic keyframe pose without continuous loop
        this.mixer.setTime(this.currentClip === 'idle' ? 0 : 0.32);
      } else {
        this.mixer.update(clampedDt);
      }
    }

    this.renderer.render(this.scene, this.camera);
    return this.activeModelRoot !== null;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loadGeneration += 1;

    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.activeModelRoot) {
        this.mixer.uncacheRoot(this.activeModelRoot);
      }
      this.mixer = null;
    }
    this.actions.clear();

    if (this.activeModelRoot) {
      this.rigContainer.remove(this.activeModelRoot);
      disposeObject3D(this.activeModelRoot);
      this.activeModelRoot = null;
    }

    this.shadowDisc.geometry.dispose();
    if (this.shadowDisc.material instanceof THREE.Material) {
      this.shadowDisc.material.dispose();
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
  }

  private loadModel(modelKind: GuardianCharacterModel): void {
    if (this.disposed || !this.renderer) return;
    if (this.loadedModelKind === modelKind && this.activeModelRoot) {
      this.applyCustomization(this.activeModelRoot, this.avatar);
      return;
    }

    const generation = ++this.loadGeneration;
    this.loadingModelKind = modelKind;
    const url = MODEL_PATHS[modelKind];

    this.loader.load(
      url,
      (gltf: GLTF) => {
        if (this.disposed || generation !== this.loadGeneration) {
          disposeObject3D(gltf.scene);
          return;
        }
        this.installLoadedGltf(modelKind, gltf);
      },
      undefined,
      (err) => {
        if (this.disposed || generation !== this.loadGeneration) return;
        this.loadingModelKind = null;
        this.onError?.(
          err instanceof Error
            ? err.message
            : `Failed to load 3D Guardian model (${url})`,
        );
      },
    );
  }

  private installLoadedGltf(modelKind: GuardianCharacterModel, gltf: GLTF): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.activeModelRoot) {
        this.mixer.uncacheRoot(this.activeModelRoot);
      }
      this.mixer = null;
    }
    if (this.activeModelRoot) {
      this.rigContainer.remove(this.activeModelRoot);
      disposeObject3D(this.activeModelRoot);
      this.activeModelRoot = null;
    }
    this.actions.clear();

    const root = gltf.scene;
    let boneCount = 0;
    let skinnedMeshCount = 0;

    root.traverse((obj) => {
      if (obj instanceof THREE.Bone) boneCount += 1;
      if (obj instanceof THREE.SkinnedMesh) {
        skinnedMeshCount += 1;
        obj.frustumCulled = false;
      }
    });

    this.activeModelRoot = root;
    this.loadedModelKind = modelKind;
    this.loadingModelKind = null;
    this.rigContainer.add(root);

    this.applyCustomization(root, this.avatar);

    const mixer = new THREE.AnimationMixer(root);
    this.mixer = mixer;
    const clipNames: string[] = [];
    for (const clip of gltf.animations) {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      this.actions.set(clip.name, action);
      clipNames.push(clip.name);
    }

    const targetAction = this.actions.get(this.currentClip) ?? this.actions.get('idle');
    if (targetAction) {
      targetAction.reset();
      targetAction.play();
    }

    this.renderFrame(0.016);

    this.onReady?.({
      model: modelKind,
      boneCount,
      skinnedMeshCount,
      clipNames,
    });
  }

  private applyCustomization(root: THREE.Object3D, avatar: GuardianAvatarConfig): void {
    const skinHex =
      GUARDIAN_SKIN_TONES.find((t) => t.id === avatar.skinTone)?.fillHex ?? 0xd99b6c;
    const hairHex =
      GUARDIAN_HAIR_COLORS.find((h) => h.id === avatar.hairColor)?.fillHex ?? 0x5c3a25;
    const cloakHex =
      GUARDIAN_CLOAK_COLORS.find((c) => c.id === avatar.cloakColor)?.fillHex ?? 0x4c7140;
    const outfit = GUARDIAN_OUTFITS.find((o) => o.id === avatar.outfit);
    const jacketHex = outfit?.jacketHex ?? 0x2d6a4f;
    const shirtHex = outfit?.shirtHex ?? 0xf4ebd9;
    const accentHex = outfit?.accentHex ?? 0xe9a825;

    root.traverse((obj) => {
      // Modular bone-parented group visibility
      if (obj.name.startsWith('hair_')) {
        obj.visible = obj.name === `hair_${avatar.hairstyle}`;
      } else if (obj.name.startsWith('hat_')) {
        obj.visible = avatar.hat !== 'none' && obj.name === `hat_${avatar.hat}`;
      } else if (obj.name.startsWith('pack_')) {
        obj.visible = obj.name === `pack_${avatar.backpack}`;
      } else if (obj.name.startsWith('equip_')) {
        obj.visible =
          avatar.equipment !== 'none' && obj.name === `equip_${avatar.equipment}`;
      } else if (obj.name === 'girl_quiver') {
        obj.visible = avatar.equipment === 'signature';
      }

      // Named PBR material recoloring
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
          switch (mat.name) {
            case 'mat_skin':
              mat.color.setHex(skinHex);
              break;
            case 'mat_hair':
              mat.color.setHex(hairHex);
              break;
            case 'mat_cloak':
              mat.color.setHex(cloakHex);
              break;
            case 'mat_vest':
              mat.color.setHex(jacketHex);
              break;
            case 'mat_outfit':
              mat.color.setHex(shirtHex);
              break;
            case 'mat_accent':
              mat.color.setHex(accentHex);
              break;
            default:
              break;
          }
        }
      }
    });
  }
}
