/**
 * Generates original skeletal-rigged binary glTF 2.0 (.glb) 3D character models
 * for EcoRise's Girl Guardian (Elara) and Boy Guardian (Rowan).
 *
 * Output:
 *   - public/assets/guardian/models/guardian_girl.glb
 *   - public/assets/guardian/models/guardian_boy.glb
 *
 * Each GLB contains:
 *   - An 18-bone THREE.Skeleton hierarchy (Root -> Pelvis -> Spine -> Chest -> Neck -> Head,
 *     Cloak, Left/Right Shoulder/UpperArm/Forearm, Left/Right Thigh/Shin)
 *   - Genuine THREE.SkinnedMesh body geometry with bone skin indices & weights
 *   - Named PBR materials (mat_skin, mat_hair, mat_cloak, mat_outfit, mat_vest,
 *     mat_leather, mat_trousers, mat_accent, mat_gem) for live customization
 *   - Named modular bone-parented meshes for hairstyles, hats, backpacks, and equipment
 *   - 6 skeletal AnimationClips: idle, walk, run, plant, water, interact
 *
 * Future artist-sculpted Blender/ZBrush .glb models using the same bone/clip/material
 * naming contract can drop directly into public/assets/guardian/models/ without changing
 * any runtime code.
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Minimal FileReader polyfill for Three.js GLTFExporter in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    constructor() {
      this.result = null;
      this.onloadend = null;
      this.onload = null;
      this.onerror = null;
    }
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          if (this.onload) this.onload({ target: this });
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          if (this.onload) this.onload({ target: this });
          if (this.onloadend) this.onloadend({ target: this });
        })
        .catch((err) => {
          if (this.onerror) this.onerror(err);
        });
    }
  };
}

/**
 * Bone index map for the 18-bone Guardian rig.
 */
const BONE = {
  ROOT: 0,
  PELVIS: 1,
  SPINE: 2,
  CHEST: 3,
  NECK: 4,
  HEAD: 5,
  CLOAK: 6,
  L_SHOULDER: 7,
  L_UPPER_ARM: 8,
  L_FOREARM: 9,
  R_SHOULDER: 10,
  R_UPPER_ARM: 11,
  R_FOREARM: 12,
  L_THIGH: 13,
  L_SHIN: 14,
  R_THIGH: 15,
  R_SHIN: 16,
  CLOAK_TAIL: 17,
};

/**
 * Helper: transforms a BufferGeometry and stamps uniform or blended skin indices/weights.
 */
function makeWeightedPart(geometry, matrix, boneA, weightA = 1, boneB = 0, weightB = 0) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  nonIndexed.applyMatrix4(matrix);
  // Keep only position + normal for clean merge compatibility
  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', nonIndexed.getAttribute('position'));
  if (nonIndexed.getAttribute('normal')) {
    clean.setAttribute('normal', nonIndexed.getAttribute('normal'));
  } else {
    clean.computeVertexNormals();
  }

  const count = clean.getAttribute('position').count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const sum = weightA + weightB || 1;
  const wA = weightA / sum;
  const wB = weightB / sum;

  for (let i = 0; i < count; i += 1) {
    skinIndices[i * 4] = boneA;
    skinIndices[i * 4 + 1] = boneB;
    skinWeights[i * 4] = wA;
    skinWeights[i * 4 + 1] = wB;
  }

  clean.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  clean.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return clean;
}

/**
 * Helper: stamps smooth Y-gradient skinning between two bones (e.g., cloak or torso).
 */
function makeGradientWeightedPart(geometry, matrix, boneLow, boneHigh, yMin, yMax) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  nonIndexed.applyMatrix4(matrix);
  const clean = new THREE.BufferGeometry();
  const pos = nonIndexed.getAttribute('position');
  clean.setAttribute('position', pos);
  if (nonIndexed.getAttribute('normal')) {
    clean.setAttribute('normal', nonIndexed.getAttribute('normal'));
  } else {
    clean.computeVertexNormals();
  }

  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const span = Math.max(0.001, yMax - yMin);

  for (let i = 0; i < count; i += 1) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y - yMin) / span));
    skinIndices[i * 4] = boneHigh;
    skinIndices[i * 4 + 1] = boneLow;
    skinWeights[i * 4] = t;
    skinWeights[i * 4 + 1] = 1 - t;
  }

  clean.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  clean.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return clean;
}

function mat4(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function createSkeleton() {
  const root = new THREE.Bone();
  root.name = 'Root';
  root.position.set(0, 0, 0);

  const pelvis = new THREE.Bone();
  pelvis.name = 'Pelvis';
  pelvis.position.set(0, 0.84, 0);
  root.add(pelvis);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.16, 0);
  pelvis.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.set(0, 0.22, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.set(0, 0.14, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.14, 0);
  neck.add(head);

  const cloak = new THREE.Bone();
  cloak.name = 'Cloak';
  cloak.position.set(0, 0.08, -0.1);
  chest.add(cloak);

  const cloakTail = new THREE.Bone();
  cloakTail.name = 'CloakTail';
  cloakTail.position.set(0, -0.36, -0.05);
  cloak.add(cloakTail);

  // Arms
  const lShoulder = new THREE.Bone();
  lShoulder.name = 'LeftShoulder';
  lShoulder.position.set(0.18, 0.08, 0);
  chest.add(lShoulder);

  const lUpperArm = new THREE.Bone();
  lUpperArm.name = 'LeftUpperArm';
  lUpperArm.position.set(0.05, -0.02, 0);
  lShoulder.add(lUpperArm);

  const lForearm = new THREE.Bone();
  lForearm.name = 'LeftForearm';
  lForearm.position.set(0.06, -0.22, 0);
  lUpperArm.add(lForearm);

  const rShoulder = new THREE.Bone();
  rShoulder.name = 'RightShoulder';
  rShoulder.position.set(-0.18, 0.08, 0);
  chest.add(rShoulder);

  const rUpperArm = new THREE.Bone();
  rUpperArm.name = 'RightUpperArm';
  rUpperArm.position.set(-0.05, -0.02, 0);
  rShoulder.add(rUpperArm);

  const rForearm = new THREE.Bone();
  rForearm.name = 'RightForearm';
  rForearm.position.set(-0.06, -0.22, 0);
  rUpperArm.add(rForearm);

  // Legs
  const lThigh = new THREE.Bone();
  lThigh.name = 'LeftThigh';
  lThigh.position.set(0.11, -0.04, 0);
  pelvis.add(lThigh);

  const lShin = new THREE.Bone();
  lShin.name = 'LeftShin';
  lShin.position.set(0, -0.38, 0);
  lThigh.add(lShin);

  const rThigh = new THREE.Bone();
  rThigh.name = 'RightThigh';
  rThigh.position.set(-0.11, -0.04, 0);
  pelvis.add(rThigh);

  const rShin = new THREE.Bone();
  rShin.name = 'RightShin';
  rShin.position.set(0, -0.38, 0);
  rThigh.add(rShin);

  const bones = [
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    cloak,
    lShoulder,
    lUpperArm,
    lForearm,
    rShoulder,
    rUpperArm,
    rForearm,
    lThigh,
    lShin,
    rThigh,
    rShin,
    cloakTail,
  ];

  return { root, bones, skeleton: new THREE.Skeleton(bones) };
}

function makeMaterial(name, color, roughness = 0.72, metalness = 0.05, extra = {}) {
  const mat = new THREE.MeshStandardMaterial({
    name,
    color,
    roughness,
    metalness,
    ...extra,
  });
  return mat;
}

function quatTrack(boneName, times, eulerTriples) {
  const values = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulerTriples) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function posTrack(boneName, times, positions) {
  const values = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

function createAnimationClips() {
  // 1. IDLE (2.4s calm breathing + soft cloak flutter + natural head look)
  const idleTimes = [0, 0.6, 1.2, 1.8, 2.4];
  const idle = new THREE.AnimationClip('idle', 2.4, [
    posTrack('Pelvis', idleTimes, [
      [0, 0.84, 0],
      [0, 0.855, 0],
      [0, 0.84, 0],
      [0, 0.852, 0],
      [0, 0.84, 0],
    ]),
    quatTrack('Spine', idleTimes, [
      [0.02, 0, 0],
      [-0.02, 0.02, 0],
      [0.02, 0, 0],
      [-0.02, -0.02, 0],
      [0.02, 0, 0],
    ]),
    quatTrack('Head', idleTimes, [
      [0, 0.04, 0.01],
      [-0.03, -0.05, -0.02],
      [0.02, -0.02, 0],
      [-0.02, 0.06, 0.02],
      [0, 0.04, 0.01],
    ]),
    quatTrack('LeftUpperArm', idleTimes, [
      [0.04, 0, 0.14],
      [-0.02, 0, 0.19],
      [0.04, 0, 0.14],
      [0.01, 0, 0.18],
      [0.04, 0, 0.14],
    ]),
    quatTrack('RightUpperArm', idleTimes, [
      [0.04, 0, -0.14],
      [0.01, 0, -0.18],
      [0.04, 0, -0.14],
      [-0.02, 0, -0.19],
      [0.04, 0, -0.14],
    ]),
    quatTrack('Cloak', idleTimes, [
      [0.08, 0, 0],
      [0.14, 0.02, 0.02],
      [0.08, 0, 0],
      [0.13, -0.02, -0.02],
      [0.08, 0, 0],
    ]),
    quatTrack('CloakTail', idleTimes, [
      [0.05, 0, 0],
      [0.14, 0, 0.04],
      [0.04, 0, -0.02],
      [0.12, 0, -0.04],
      [0.05, 0, 0],
    ]),
  ]);

  // 2. WALK (0.8s smooth stride)
  const walkTimes = [0, 0.2, 0.4, 0.6, 0.8];
  const walk = new THREE.AnimationClip('walk', 0.8, [
    posTrack('Pelvis', walkTimes, [
      [0, 0.83, 0],
      [0, 0.875, 0],
      [0, 0.83, 0],
      [0, 0.875, 0],
      [0, 0.83, 0],
    ]),
    quatTrack('Spine', walkTimes, [
      [0.07, 0.08, 0],
      [0.05, 0, 0.02],
      [0.07, -0.08, 0],
      [0.05, 0, -0.02],
      [0.07, 0.08, 0],
    ]),
    quatTrack('LeftThigh', walkTimes, [
      [-0.48, 0, 0],
      [0.05, 0, 0],
      [0.44, 0, 0],
      [-0.12, 0, 0],
      [-0.48, 0, 0],
    ]),
    quatTrack('LeftShin', walkTimes, [
      [0.18, 0, 0],
      [0.52, 0, 0],
      [0.12, 0, 0],
      [0.32, 0, 0],
      [0.18, 0, 0],
    ]),
    quatTrack('RightThigh', walkTimes, [
      [0.44, 0, 0],
      [-0.12, 0, 0],
      [-0.48, 0, 0],
      [0.05, 0, 0],
      [0.44, 0, 0],
    ]),
    quatTrack('RightShin', walkTimes, [
      [0.12, 0, 0],
      [0.32, 0, 0],
      [0.18, 0, 0],
      [0.52, 0, 0],
      [0.12, 0, 0],
    ]),
    quatTrack('LeftUpperArm', walkTimes, [
      [0.38, 0, 0.14],
      [0.02, 0, 0.16],
      [-0.38, 0, 0.14],
      [0.02, 0, 0.16],
      [0.38, 0, 0.14],
    ]),
    quatTrack('RightUpperArm', walkTimes, [
      [-0.38, 0, -0.14],
      [0.02, 0, -0.16],
      [0.38, 0, -0.14],
      [0.02, 0, -0.16],
      [-0.38, 0, -0.14],
    ]),
    quatTrack('Cloak', walkTimes, [
      [0.24, 0, 0.04],
      [0.18, 0, 0],
      [0.24, 0, -0.04],
      [0.18, 0, 0],
      [0.24, 0, 0.04],
    ]),
  ]);

  // 3. RUN (0.56s athletic sprint + billowing cloak)
  const runTimes = [0, 0.14, 0.28, 0.42, 0.56];
  const run = new THREE.AnimationClip('run', 0.56, [
    posTrack('Pelvis', runTimes, [
      [0, 0.79, 0],
      [0, 0.89, 0],
      [0, 0.79, 0],
      [0, 0.89, 0],
      [0, 0.79, 0],
    ]),
    quatTrack('Spine', runTimes, [
      [0.2, 0.12, 0],
      [0.18, 0, 0.04],
      [0.2, -0.12, 0],
      [0.18, 0, -0.04],
      [0.2, 0.12, 0],
    ]),
    quatTrack('LeftThigh', runTimes, [
      [-0.78, 0, 0],
      [0.14, 0, 0],
      [0.72, 0, 0],
      [-0.22, 0, 0],
      [-0.78, 0, 0],
    ]),
    quatTrack('LeftShin', runTimes, [
      [0.36, 0, 0],
      [0.92, 0, 0],
      [0.24, 0, 0],
      [0.64, 0, 0],
      [0.36, 0, 0],
    ]),
    quatTrack('RightThigh', runTimes, [
      [0.72, 0, 0],
      [-0.22, 0, 0],
      [-0.78, 0, 0],
      [0.14, 0, 0],
      [0.72, 0, 0],
    ]),
    quatTrack('RightShin', runTimes, [
      [0.24, 0, 0],
      [0.64, 0, 0],
      [0.36, 0, 0],
      [0.92, 0, 0],
      [0.24, 0, 0],
    ]),
    quatTrack('LeftUpperArm', runTimes, [
      [0.72, 0, 0.18],
      [-0.08, 0, 0.22],
      [-0.68, 0, 0.18],
      [-0.08, 0, 0.22],
      [0.72, 0, 0.18],
    ]),
    quatTrack('LeftForearm', runTimes, [
      [-0.85, 0, 0],
      [-0.75, 0, 0],
      [-0.85, 0, 0],
      [-0.75, 0, 0],
      [-0.85, 0, 0],
    ]),
    quatTrack('RightUpperArm', runTimes, [
      [-0.68, 0, -0.18],
      [-0.08, 0, -0.22],
      [0.72, 0, -0.18],
      [-0.08, 0, -0.22],
      [-0.68, 0, -0.18],
    ]),
    quatTrack('RightForearm', runTimes, [
      [-0.85, 0, 0],
      [-0.75, 0, 0],
      [-0.85, 0, 0],
      [-0.75, 0, 0],
      [-0.85, 0, 0],
    ]),
    quatTrack('Cloak', runTimes, [
      [0.48, 0, 0.06],
      [0.42, 0, -0.02],
      [0.5, 0, -0.06],
      [0.42, 0, 0.02],
      [0.48, 0, 0.06],
    ]),
    quatTrack('CloakTail', runTimes, [
      [0.34, 0, 0.08],
      [0.26, 0, -0.06],
      [0.36, 0, -0.08],
      [0.26, 0, 0.06],
      [0.34, 0, 0.08],
    ]),
  ]);

  // 4. PLANT (1.2s crouch, press sapling into soil, stand up proudly)
  const plantTimes = [0, 0.3, 0.65, 0.9, 1.2];
  const plant = new THREE.AnimationClip('plant', 1.2, [
    posTrack('Pelvis', plantTimes, [
      [0, 0.84, 0],
      [0, 0.56, 0.06],
      [0, 0.54, 0.08],
      [0, 0.72, 0.02],
      [0, 0.84, 0],
    ]),
    quatTrack('Spine', plantTimes, [
      [0.02, 0, 0],
      [0.54, 0, 0],
      [0.6, 0, 0],
      [0.16, 0, 0],
      [0.02, 0, 0],
    ]),
    quatTrack('LeftThigh', plantTimes, [
      [0, 0, 0],
      [-0.82, 0, 0.08],
      [-0.88, 0, 0.08],
      [-0.3, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('LeftShin', plantTimes, [
      [0, 0, 0],
      [1.1, 0, 0],
      [1.15, 0, 0],
      [0.4, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('RightThigh', plantTimes, [
      [0, 0, 0],
      [-0.62, 0, -0.08],
      [-0.68, 0, -0.08],
      [-0.25, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('RightShin', plantTimes, [
      [0, 0, 0],
      [0.95, 0, 0],
      [1.02, 0, 0],
      [0.32, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('LeftUpperArm', plantTimes, [
      [0.04, 0, 0.14],
      [-0.88, -0.18, 0.12],
      [-1.02, -0.22, 0.08],
      [-0.36, 0, 0.16],
      [0.04, 0, 0.14],
    ]),
    quatTrack('RightUpperArm', plantTimes, [
      [0.04, 0, -0.14],
      [-0.88, 0.18, -0.12],
      [-1.02, 0.22, -0.08],
      [-0.36, 0, -0.16],
      [0.04, 0, -0.14],
    ]),
  ]);

  // 5. WATER (1.2s forward pouring arc with gentle sway)
  const waterTimes = [0, 0.3, 0.65, 0.95, 1.2];
  const water = new THREE.AnimationClip('water', 1.2, [
    posTrack('Pelvis', waterTimes, [
      [0, 0.84, 0],
      [0, 0.82, 0.03],
      [0, 0.81, 0.04],
      [0, 0.83, 0.02],
      [0, 0.84, 0],
    ]),
    quatTrack('Spine', waterTimes, [
      [0.02, 0, 0],
      [0.18, -0.12, 0],
      [0.24, -0.16, 0.04],
      [0.14, -0.08, 0],
      [0.02, 0, 0],
    ]),
    quatTrack('RightUpperArm', waterTimes, [
      [0.04, 0, -0.14],
      [-0.96, 0.18, -0.22],
      [-1.18, 0.24, -0.3],
      [-0.84, 0.14, -0.18],
      [0.04, 0, -0.14],
    ]),
    quatTrack('RightForearm', waterTimes, [
      [-0.1, 0, 0],
      [-0.45, 0, 0.24],
      [-0.68, 0, 0.42],
      [-0.38, 0, 0.18],
      [-0.1, 0, 0],
    ]),
    quatTrack('LeftUpperArm', waterTimes, [
      [0.04, 0, 0.14],
      [0.18, 0, 0.26],
      [0.22, 0, 0.3],
      [0.12, 0, 0.2],
      [0.04, 0, 0.14],
    ]),
    quatTrack('Head', waterTimes, [
      [0, 0, 0],
      [0.16, -0.08, 0],
      [0.2, -0.1, 0.03],
      [0.1, -0.05, 0],
      [0, 0, 0],
    ]),
  ]);

  // 6. INTERACT (1.0s cheerful ranger wave & bounce)
  const interactTimes = [0, 0.25, 0.5, 0.75, 1.0];
  const interact = new THREE.AnimationClip('interact', 1.0, [
    posTrack('Pelvis', interactTimes, [
      [0, 0.84, 0],
      [0, 0.91, 0],
      [0, 0.85, 0],
      [0, 0.89, 0],
      [0, 0.84, 0],
    ]),
    quatTrack('Spine', interactTimes, [
      [0, 0, 0],
      [-0.08, 0.1, 0],
      [-0.05, -0.06, 0],
      [-0.08, 0.08, 0],
      [0, 0, 0],
    ]),
    quatTrack('RightUpperArm', interactTimes, [
      [0.04, 0, -0.14],
      [-2.15, 0, -0.45],
      [-2.35, 0, -0.25],
      [-2.15, 0, -0.5],
      [0.04, 0, -0.14],
    ]),
    quatTrack('RightForearm', interactTimes, [
      [-0.1, 0, 0],
      [-0.45, 0, -0.22],
      [-0.25, 0, 0.18],
      [-0.45, 0, -0.2],
      [-0.1, 0, 0],
    ]),
    quatTrack('LeftUpperArm', interactTimes, [
      [0.04, 0, 0.14],
      [-0.55, 0, 0.42],
      [-0.38, 0, 0.34],
      [-0.55, 0, 0.4],
      [0.04, 0, 0.14],
    ]),
    quatTrack('Head', interactTimes, [
      [0, 0, 0],
      [-0.08, 0.12, 0.06],
      [0.02, -0.08, -0.04],
      [-0.06, 0.1, 0.05],
      [0, 0, 0],
    ]),
  ]);

  return [idle, walk, run, plant, water, interact];
}

function buildModularAttachments(variant, bones, materials) {
  const headBone = bones[BONE.HEAD];
  const chestBone = bones[BONE.CHEST];
  const rForearmBone = bones[BONE.R_FOREARM];

  // --- HAIRSTYLES (parented to Head bone) ---
  const hairStyles = {
    ranger_braid: new THREE.Group(),
    wavy_bob: new THREE.Group(),
    curly_puff: new THREE.Group(),
    spiky_crop: new THREE.Group(),
    long_flowing: new THREE.Group(),
  };

  Object.entries(hairStyles).forEach(([key, group]) => {
    group.name = `hair_${key}`;
    headBone.add(group);
  });

  const addMesh = (
    parent,
    geo,
    mat,
    pos = [0, 0, 0],
    rot = [0, 0, 0],
    scale = [1, 1, 1],
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    parent.add(m);
    return m;
  };

  // Hair 1: Ranger Braid (Girl Guardian signature — swept blonde crown + side braid + emerald leaf clips)
  {
    const g = hairStyles.ranger_braid;
    addMesh(
      g,
      new THREE.SphereGeometry(0.245, 18, 14),
      materials.hair,
      [0, 0.06, -0.02],
      [0, 0, 0],
      [1.02, 0.96, 1.06],
    );
    // Swept parted bangs
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.06, 0.14, 6, 10),
      materials.hair,
      [-0.11, 0.13, 0.16],
      [0.22, -0.25, 0.55],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.06, 0.14, 6, 10),
      materials.hair,
      [0.11, 0.13, 0.16],
      [0.22, 0.25, -0.55],
    );
    // Crown braided headband
    addMesh(
      g,
      new THREE.TorusGeometry(0.21, 0.036, 8, 20),
      materials.hair,
      [0, 0.14, -0.01],
      [1.32, 0, 0],
    );
    // Front shoulder braid (5 bead-like braided segments draping over left shoulder)
    for (let i = 0; i < 6; i += 1) {
      addMesh(
        g,
        new THREE.SphereGeometry(0.052 - i * 0.005, 10, 8),
        materials.hair,
        [0.14 + Math.sin(i * 0.7) * 0.015, -0.06 - i * 0.068, 0.11 - i * 0.004],
        [0, 0, 0],
        [1, 1.15, 0.9],
      );
    }
    // Back fullness
    addMesh(
      g,
      new THREE.SphereGeometry(0.18, 12, 10),
      materials.hair,
      [0, -0.04, -0.14],
      [0, 0, 0],
      [1.05, 1.12, 0.8],
    );
    // Leaf hair clips
    addMesh(
      g,
      new THREE.ConeGeometry(0.035, 0.09, 5),
      materials.accent,
      [-0.18, 0.16, 0.09],
      [0.2, 0, 0.85],
    );
    addMesh(
      g,
      new THREE.ConeGeometry(0.035, 0.09, 5),
      materials.accent,
      [0.18, 0.16, 0.09],
      [0.2, 0, -0.85],
    );
  }

  // Hair 2: Wavy Bob (Boy Guardian signature — tousled multi-layered dark brown waves)
  {
    const g = hairStyles.wavy_bob;
    addMesh(
      g,
      new THREE.SphereGeometry(0.245, 18, 14),
      materials.hair,
      [0, 0.07, -0.02],
      [0, 0, 0],
      [1.05, 0.98, 1.08],
    );
    const tufts = [
      [-0.12, 0.19, 0.15, 0.35, -0.2, 0.45, 0.065, 0.14],
      [0.02, 0.22, 0.17, 0.42, 0.1, -0.15, 0.07, 0.15],
      [0.14, 0.17, 0.14, 0.32, 0.2, -0.52, 0.062, 0.13],
      [-0.18, 0.1, 0.05, 0.1, -0.2, 0.7, 0.06, 0.14],
      [0.18, 0.1, 0.05, 0.1, 0.2, -0.7, 0.06, 0.14],
      [0, 0.25, -0.04, -0.25, 0, 0.2, 0.075, 0.16],
      [-0.11, 0.21, -0.12, -0.4, -0.2, 0.35, 0.065, 0.14],
      [0.11, 0.21, -0.12, -0.4, 0.2, -0.35, 0.065, 0.14],
      [0, 0.02, -0.2, -0.55, 0, 0, 0.075, 0.14],
    ];
    for (const [x, y, z, rx, ry, rz, r, l] of tufts) {
      addMesh(
        g,
        new THREE.CapsuleGeometry(r, l, 6, 8),
        materials.hair,
        [x, y, z],
        [rx, ry, rz],
      );
    }
  }

  // Hair 3: Curly Puff
  {
    const g = hairStyles.curly_puff;
    addMesh(g, new THREE.SphereGeometry(0.245, 16, 12), materials.hair, [0, 0.06, -0.02]);
    const puffs = [
      [0, 0.24, 0.02, 0.13],
      [-0.16, 0.21, 0.04, 0.12],
      [0.16, 0.21, 0.04, 0.12],
      [-0.2, 0.09, -0.04, 0.11],
      [0.2, 0.09, -0.04, 0.11],
      [0, 0.18, -0.15, 0.13],
      [-0.12, 0.05, -0.18, 0.11],
      [0.12, 0.05, -0.18, 0.11],
    ];
    for (const [x, y, z, r] of puffs) {
      addMesh(g, new THREE.SphereGeometry(r, 12, 10), materials.hair, [x, y, z]);
    }
  }

  // Hair 4: Spiky Crop
  {
    const g = hairStyles.spiky_crop;
    addMesh(
      g,
      new THREE.SphereGeometry(0.235, 16, 12),
      materials.hair,
      [0, 0.06, -0.02],
      [0, 0, 0],
      [1.02, 0.94, 1.02],
    );
    const spikes = [
      [0, 0.28, 0.1, 0.4, 0, 0],
      [-0.1, 0.26, 0.08, 0.35, 0, 0.45],
      [0.1, 0.26, 0.08, 0.35, 0, -0.45],
      [0, 0.29, -0.04, -0.15, 0, 0],
      [-0.14, 0.21, -0.06, -0.2, 0, 0.65],
      [0.14, 0.21, -0.06, -0.2, 0, -0.65],
    ];
    for (const [x, y, z, rx, ry, rz] of spikes) {
      addMesh(
        g,
        new THREE.ConeGeometry(0.065, 0.17, 7),
        materials.hair,
        [x, y, z],
        [rx, ry, rz],
      );
    }
  }

  // Hair 5: Long Flowing
  {
    const g = hairStyles.long_flowing;
    addMesh(
      g,
      new THREE.SphereGeometry(0.245, 16, 12),
      materials.hair,
      [0, 0.06, -0.02],
      [0, 0, 0],
      [1.04, 0.98, 1.06],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.07, 0.28, 6, 10),
      materials.hair,
      [-0.16, -0.12, 0.02],
      [0.05, 0, 0.14],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.07, 0.28, 6, 10),
      materials.hair,
      [0.16, -0.12, 0.02],
      [0.05, 0, -0.14],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.14, 0.36, 8, 12),
      materials.hair,
      [0, -0.18, -0.14],
      [0.14, 0, 0],
      [1.25, 1, 0.65],
    );
  }

  // --- HATS (parented to Head bone) ---
  const hats = {
    ranger_brim: new THREE.Group(),
    sprout_beanie: new THREE.Group(),
    acorn_beret: new THREE.Group(),
  };
  Object.entries(hats).forEach(([key, group]) => {
    group.name = `hat_${key}`;
    group.visible = false;
    headBone.add(group);
  });

  // Ranger Brim Hat
  addMesh(
    hats.ranger_brim,
    new THREE.CylinderGeometry(0.36, 0.4, 0.035, 20),
    materials.leather,
    [0, 0.21, 0],
    [0.05, 0, 0],
  );
  addMesh(
    hats.ranger_brim,
    new THREE.CylinderGeometry(0.18, 0.23, 0.18, 16),
    materials.leather,
    [0, 0.3, -0.01],
    [0.05, 0, 0],
  );
  addMesh(
    hats.ranger_brim,
    new THREE.CylinderGeometry(0.232, 0.236, 0.045, 16),
    materials.accent,
    [0, 0.235, -0.01],
    [0.05, 0, 0],
  );

  // Sprout Beanie
  addMesh(
    hats.sprout_beanie,
    new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    materials.cloak,
    [0, 0.11, -0.01],
  );
  addMesh(
    hats.sprout_beanie,
    new THREE.CylinderGeometry(0.018, 0.022, 0.11, 6),
    materials.accent,
    [0, 0.39, 0],
  );
  addMesh(
    hats.sprout_beanie,
    new THREE.SphereGeometry(0.055, 8, 6),
    materials.accent,
    [0.05, 0.44, 0],
    [0, 0, -0.45],
    [1.3, 0.55, 0.8],
  );
  addMesh(
    hats.sprout_beanie,
    new THREE.SphereGeometry(0.055, 8, 6),
    materials.accent,
    [-0.05, 0.44, 0],
    [0, 0, 0.45],
    [1.3, 0.55, 0.8],
  );

  // Acorn Beret
  addMesh(
    hats.acorn_beret,
    new THREE.SphereGeometry(0.27, 16, 10),
    materials.leather,
    [0, 0.24, -0.02],
    [0.1, 0, 0.08],
    [1.08, 0.5, 1.08],
  );
  addMesh(
    hats.acorn_beret,
    new THREE.CylinderGeometry(0.02, 0.026, 0.09, 6),
    materials.trousers,
    [0, 0.38, -0.02],
    [0, 0, 0.2],
  );

  // --- BACKPACKS (parented to Chest bone) ---
  const packs = {
    field_pack: new THREE.Group(),
    seed_satchel: new THREE.Group(),
    solar_kit: new THREE.Group(),
    binoculars_pack: new THREE.Group(),
  };
  Object.entries(packs).forEach(([key, group]) => {
    group.name = `pack_${key}`;
    chestBone.add(group);
  });

  // Field Pack
  addMesh(
    packs.field_pack,
    new THREE.BoxGeometry(0.28, 0.34, 0.16),
    materials.leather,
    [0, -0.06, -0.22],
  );
  addMesh(
    packs.field_pack,
    new THREE.BoxGeometry(0.24, 0.12, 0.05),
    materials.cloak,
    [0, 0.04, -0.3],
  );
  addMesh(
    packs.field_pack,
    new THREE.CylinderGeometry(0.055, 0.055, 0.3, 10),
    materials.outfit,
    [0, 0.14, -0.22],
    [0, 0, Math.PI / 2],
  );

  // Seed Satchel
  addMesh(
    packs.seed_satchel,
    new THREE.BoxGeometry(0.24, 0.26, 0.12),
    materials.cloak,
    [0, -0.08, -0.21],
  );
  addMesh(
    packs.seed_satchel,
    new THREE.SphereGeometry(0.06, 10, 8),
    materials.accent,
    [-0.06, 0.06, -0.21],
  );
  addMesh(
    packs.seed_satchel,
    new THREE.SphereGeometry(0.05, 10, 8),
    materials.gem,
    [0.06, 0.06, -0.21],
  );

  // Solar Kit
  addMesh(
    packs.solar_kit,
    new THREE.BoxGeometry(0.28, 0.32, 0.13),
    materials.trousers,
    [0, -0.05, -0.22],
  );
  addMesh(
    packs.solar_kit,
    new THREE.BoxGeometry(0.22, 0.22, 0.025),
    makeMaterial('mat_solar', 0x1d4ed8, 0.25, 0.45),
    [0, -0.04, -0.29],
  );

  // Binoculars Pack
  addMesh(
    packs.binoculars_pack,
    new THREE.BoxGeometry(0.24, 0.26, 0.12),
    materials.leather,
    [0, -0.06, -0.21],
  );
  addMesh(
    packs.binoculars_pack,
    new THREE.CylinderGeometry(0.036, 0.044, 0.12, 10),
    materials.trousers,
    [-0.05, 0.01, 0.17],
    [Math.PI / 2, 0, 0],
  );
  addMesh(
    packs.binoculars_pack,
    new THREE.CylinderGeometry(0.036, 0.044, 0.12, 10),
    materials.trousers,
    [0.05, 0.01, 0.17],
    [Math.PI / 2, 0, 0],
  );

  // --- SIGNATURE & ALTERNATE EQUIPMENT ---
  const equipSignature = new THREE.Group();
  equipSignature.name = 'equip_signature';

  if (variant === 'girl') {
    // Girl Guardian: Back Leather Quiver + Feathered Arrows (on Chest) + Curved Woodland Bow (in Right Hand)
    const quiver = new THREE.Group();
    quiver.name = 'girl_quiver';
    addMesh(
      quiver,
      new THREE.CylinderGeometry(0.058, 0.044, 0.48, 12),
      materials.leather,
      [-0.14, 0.02, -0.22],
      [0.1, 0, -0.42],
    );
    for (let i = -1; i <= 1; i += 1) {
      addMesh(
        quiver,
        new THREE.CylinderGeometry(0.009, 0.009, 0.22, 6),
        materials.outfit,
        [-0.23 + i * 0.03, 0.25 + i * 0.02, -0.23],
        [0.1, 0, -0.42],
      );
      addMesh(
        quiver,
        new THREE.ConeGeometry(0.024, 0.07, 5),
        materials.accent,
        [-0.27 + i * 0.03, 0.34 + i * 0.02, -0.24],
        [0.1, 0, -0.42],
      );
    }
    chestBone.add(quiver);

    // Curved woodland bow held in right hand
    addMesh(
      equipSignature,
      new THREE.TorusGeometry(0.32, 0.022, 8, 24, Math.PI * 1.08),
      materials.leather,
      [0.02, -0.16, 0.08],
      [0, Math.PI / 2, -Math.PI * 0.54],
    );
    addMesh(
      equipSignature,
      new THREE.CylinderGeometry(0.004, 0.004, 0.62, 5),
      materials.outfit,
      [0.02, -0.16, -0.02],
    );
    // Leaf accents on bow limbs
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.026, 0.08, 5),
      materials.accent,
      [0.02, 0.06, 0.24],
      [0.6, 0, 0],
    );
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.026, 0.08, 5),
      materials.accent,
      [0.02, -0.36, 0.22],
      [2.4, 0, 0],
    );
    rForearmBone.add(equipSignature);
  } else {
    // Boy Guardian: Gnarled Wooden Forest Staff with Glowing Emerald Gem Pendant (in Right Hand)
    addMesh(
      equipSignature,
      new THREE.CylinderGeometry(0.022, 0.028, 1.48, 10),
      materials.leather,
      [-0.02, -0.02, 0.08],
      [0.16, 0, -0.06],
    );
    // Curved top branch crook
    addMesh(
      equipSignature,
      new THREE.TorusGeometry(0.11, 0.02, 8, 16, Math.PI * 1.25),
      materials.leather,
      [-0.03, 0.72, 0.16],
      [0.16, Math.PI / 2, -0.4],
    );
    // Small sprouting twigs & leaves
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.028, 0.08, 5),
      materials.accent,
      [-0.03, 0.8, 0.24],
      [0.5, 0, 0.3],
    );
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.026, 0.075, 5),
      materials.accent,
      [0.04, 0.62, 0.16],
      [-0.4, 0, -0.7],
    );
    // Hanging emerald forest gem
    addMesh(
      equipSignature,
      new THREE.OctahedronGeometry(0.065, 0),
      materials.gem,
      [-0.03, 0.64, 0.26],
      [0, 0.4, 0],
      [0.75, 1.25, 0.75],
    );
    rForearmBone.add(equipSignature);
  }

  // Alternate Equipment 1: Watering Flask
  const equipWater = new THREE.Group();
  equipWater.name = 'equip_water_flask';
  equipWater.visible = false;
  addMesh(
    equipWater,
    new THREE.CylinderGeometry(0.085, 0.1, 0.17, 14),
    makeMaterial('mat_watercan', 0x38bdf8, 0.35, 0.25),
    [-0.02, -0.2, 0.09],
    [0.25, 0, 0],
  );
  addMesh(
    equipWater,
    new THREE.CylinderGeometry(0.018, 0.028, 0.16, 8),
    makeMaterial('mat_watercan_spout', 0x0284c7, 0.35, 0.25),
    [-0.02, -0.15, 0.21],
    [1.05, 0, 0],
  );
  rForearmBone.add(equipWater);

  // Alternate Equipment 2: Forest Lantern Kit
  const equipLantern = new THREE.Group();
  equipLantern.name = 'equip_lantern_kit';
  equipLantern.visible = false;
  addMesh(
    equipLantern,
    new THREE.CylinderGeometry(0.06, 0.07, 0.15, 8),
    materials.leather,
    [-0.02, -0.24, 0.08],
  );
  addMesh(
    equipLantern,
    new THREE.SphereGeometry(0.052, 10, 8),
    makeMaterial('mat_lantern_glow', 0xfef08a, 0.2, 0.1, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
    }),
    [-0.02, -0.24, 0.08],
  );
  rForearmBone.add(equipLantern);

  // Default hairstyle visibility
  Object.entries(hairStyles).forEach(([key, group]) => {
    group.visible = variant === 'girl' ? key === 'ranger_braid' : key === 'wavy_bob';
  });
  Object.entries(packs).forEach(([key, group]) => {
    group.visible = key === 'field_pack';
  });
}

function buildGuardianScene(variant) {
  const scene = new THREE.Scene();
  scene.name = variant === 'girl' ? 'EcoRise_Girl_Guardian' : 'EcoRise_Boy_Guardian';

  const { root, bones, skeleton } = createSkeleton();

  const materials = {
    skin: makeMaterial('mat_skin', variant === 'girl' ? 0xf6cfb2 : 0xeebfa0, 0.68, 0.02),
    hair: makeMaterial('mat_hair', variant === 'girl' ? 0xe4bf6a : 0x4b2f1d, 0.62, 0.04),
    cloak: makeMaterial('mat_cloak', 0x4c7140, 0.82, 0.03, { side: THREE.DoubleSide }),
    outfit: makeMaterial('mat_outfit', 0xede2cb, 0.85, 0.02),
    vest: makeMaterial('mat_vest', 0x3b6335, 0.78, 0.04),
    leather: makeMaterial('mat_leather', 0x6e4427, 0.56, 0.1),
    trousers: makeMaterial('mat_trousers', 0x574130, 0.84, 0.02),
    accent: makeMaterial('mat_accent', 0x7cb342, 0.6, 0.04),
    gem: makeMaterial('mat_gem', 0x34d399, 0.18, 0.12, {
      emissive: 0x10b981,
      emissiveIntensity: 0.55,
    }),
    eyeDark: makeMaterial('mat_eye_dark', 0x241712, 0.15, 0.1),
    eyeWhite: makeMaterial('mat_eye_white', 0xfefefe, 0.25, 0.0),
    eyeIris: makeMaterial(
      'mat_eye_iris',
      variant === 'girl' ? 0x4f7d3a : 0x5c3c24,
      0.2,
      0.05,
    ),
    blush: makeMaterial('mat_blush', 0xea8c7d, 0.8, 0.0),
  };

  // Bucketed geometries per material -> merged into genuine SkinnedMeshes
  const buckets = {
    skin: [],
    outfit: [],
    vest: [],
    cloak: [],
    leather: [],
    trousers: [],
    accent: [],
    eyeWhite: [],
    eyeIris: [],
    eyeDark: [],
    blush: [],
  };

  const push = (bucket, geo, matrix, boneA, wA = 1, boneB = 0, wB = 0) => {
    buckets[bucket].push(makeWeightedPart(geo, matrix, boneA, wA, boneB, wB));
  };

  const pushGrad = (bucket, geo, matrix, boneLow, boneHigh, yMin, yMax) => {
    buckets[bucket].push(
      makeGradientWeightedPart(geo, matrix, boneLow, boneHigh, yMin, yMax),
    );
  };

  // --- HEAD & FACE (Head bone world center ~ y=1.50) ---
  push(
    'skin',
    new THREE.SphereGeometry(0.225, 22, 18),
    mat4(0, 1.5, 0, 0, 0, 0, 0.96, 1.04, 0.96),
    BONE.HEAD,
  );
  // Soft jawline / chin
  push(
    'skin',
    new THREE.SphereGeometry(0.14, 14, 10),
    mat4(0, 1.38, 0.04, 0, 0, 0, 0.92, 0.85, 0.9),
    BONE.HEAD,
  );
  // Neck
  push(
    'skin',
    new THREE.CylinderGeometry(0.072, 0.085, 0.15, 12),
    mat4(0, 1.32, 0),
    BONE.NECK,
    0.7,
    BONE.CHEST,
    0.3,
  );
  // Nose
  push(
    'skin',
    new THREE.SphereGeometry(0.028, 10, 8),
    mat4(0, 1.465, 0.215, 0, 0, 0, 0.85, 1.05, 1.15),
    BONE.HEAD,
  );
  // Ears (Girl has pointed fantasy ears; Boy has natural rounded ears)
  if (variant === 'girl') {
    push(
      'skin',
      new THREE.ConeGeometry(0.044, 0.14, 8),
      mat4(-0.24, 1.49, -0.01, 0, 0.12, 1.25),
      BONE.HEAD,
    );
    push(
      'skin',
      new THREE.ConeGeometry(0.044, 0.14, 8),
      mat4(0.24, 1.49, -0.01, 0, -0.12, -1.25),
      BONE.HEAD,
    );
  } else {
    push(
      'skin',
      new THREE.SphereGeometry(0.046, 10, 8),
      mat4(-0.215, 1.48, -0.01, 0, 0, 0, 0.65, 1.1, 0.8),
      BONE.HEAD,
    );
    push(
      'skin',
      new THREE.SphereGeometry(0.046, 10, 8),
      mat4(0.215, 1.48, -0.01, 0, 0, 0, 0.65, 1.1, 0.8),
      BONE.HEAD,
    );
  }

  // Expressive Eyes (sclera + iris + pupil + highlight) & brows + rosy cheeks
  for (const side of [-1, 1]) {
    const ex = side * 0.082;
    push(
      'eyeWhite',
      new THREE.SphereGeometry(0.044, 12, 10),
      mat4(ex, 1.5, 0.185, 0, 0, 0, 1.05, 1.12, 0.62),
      BONE.HEAD,
    );
    push(
      'eyeIris',
      new THREE.SphereGeometry(0.031, 12, 10),
      mat4(ex, 1.5, 0.205, 0, 0, 0, 1, 1.08, 0.48),
      BONE.HEAD,
    );
    push(
      'eyeDark',
      new THREE.SphereGeometry(0.017, 10, 8),
      mat4(ex, 1.503, 0.217, 0, 0, 0, 1, 1.05, 0.4),
      BONE.HEAD,
    );
    push(
      'eyeWhite',
      new THREE.SphereGeometry(0.008, 6, 6),
      mat4(ex + 0.011, 1.515, 0.224),
      BONE.HEAD,
    );
    // Eyebrow
    push(
      'eyeDark',
      new THREE.CapsuleGeometry(0.011, 0.056, 4, 6),
      mat4(ex, 1.565, 0.195, 0, 0, side * -0.12),
      BONE.HEAD,
    );
    // Rosy cheek
    push(
      'blush',
      new THREE.SphereGeometry(0.034, 8, 6),
      mat4(side * 0.118, 1.445, 0.178, 0, 0, 0, 1.15, 0.72, 0.42),
      BONE.HEAD,
    );
  }
  // Gentle smile
  push(
    'blush',
    new THREE.CapsuleGeometry(0.009, 0.042, 4, 6),
    mat4(0, 1.405, 0.2, 0, 0, Math.PI / 2),
    BONE.HEAD,
  );

  // --- TORSO, SHIRT & RANGER VEST (Pelvis y=0.84 -> Chest y=1.22) ---
  // Cream under-shirt core
  pushGrad(
    'outfit',
    new THREE.CylinderGeometry(0.165, 0.15, 0.42, 16, 4),
    mat4(0, 1.06, 0, 0, 0, 0, 1.12, 1, 0.78),
    BONE.PELVIS,
    BONE.CHEST,
    0.84,
    1.26,
  );
  // Green Forest Ranger Vest / Tunic
  pushGrad(
    'vest',
    new THREE.CylinderGeometry(0.175, 0.185, 0.36, 16, 4),
    mat4(0, 1.05, -0.005, 0, 0, 0, 1.16, 1, 0.84),
    BONE.PELVIS,
    BONE.CHEST,
    0.86,
    1.22,
  );
  // Tunic skirt / Asymmetric Boy hip wrap
  if (variant === 'girl') {
    pushGrad(
      'vest',
      new THREE.CylinderGeometry(0.185, 0.25, 0.28, 18, 3),
      mat4(0, 0.75, 0, 0, 0, 0, 1.12, 1, 0.86),
      BONE.PELVIS,
      BONE.SPINE,
      0.62,
      0.88,
    );
  } else {
    // Boy asymmetric forest hip drape + bead necklace
    pushGrad(
      'cloak',
      new THREE.ConeGeometry(0.24, 0.38, 12, 3, true),
      mat4(0.05, 0.68, 0.04, 0.06, 0.35, -0.18, 1.0, 1.0, 0.8),
      BONE.PELVIS,
      BONE.SPINE,
      0.48,
      0.86,
    );
    push(
      'outfit',
      new THREE.TorusGeometry(0.105, 0.016, 6, 14),
      mat4(0, 1.27, 0.02, 1.32, 0, 0),
      BONE.CHEST,
    );
  }

  // --- HOODED FOREST CLOAK & CAPE (Cloak -> CloakTail) ---
  // Draped shoulder cowl / hood collar
  push(
    'cloak',
    new THREE.TorusGeometry(0.19, 0.065, 10, 20),
    mat4(0, 1.24, -0.02, 1.48, 0, 0, 1.15, 1.0, 1.0),
    BONE.CHEST,
  );
  push(
    'cloak',
    new THREE.SphereGeometry(0.17, 14, 10),
    mat4(0, 1.24, -0.15, 0, 0, 0, 1.1, 0.85, 0.72),
    BONE.CLOAK,
    0.7,
    BONE.CHEST,
    0.3,
  );
  // Flowing tattered back cape (layered overlapping panels for organic ragged hem)
  pushGrad(
    'cloak',
    new THREE.CylinderGeometry(
      0.21,
      0.36,
      0.76,
      16,
      6,
      true,
      Math.PI * 0.62,
      Math.PI * 0.76,
    ),
    mat4(0, 0.86, -0.07, 0.1, 0, 0),
    BONE.CLOAK_TAIL,
    BONE.CLOAK,
    0.46,
    1.22,
  );
  // Extra ragged cloak tips along lower hem
  for (const [cx, cy, cz, rz] of [
    [-0.19, 0.46, -0.19, 0.14],
    [-0.06, 0.42, -0.23, 0.04],
    [0.08, 0.43, -0.23, -0.05],
    [0.2, 0.47, -0.19, -0.14],
  ]) {
    push(
      'cloak',
      new THREE.ConeGeometry(0.075, 0.18, 5),
      mat4(cx, cy, cz, Math.PI, 0, rz),
      BONE.CLOAK_TAIL,
      0.85,
      BONE.CLOAK,
      0.15,
    );
  }

  // --- LEATHER STRAPS, UTILITY BELT & POUCHES ---
  // Utility belt
  push(
    'leather',
    new THREE.CylinderGeometry(0.19, 0.195, 0.08, 18),
    mat4(0, 0.87, 0, 0, 0, 0, 1.14, 1, 0.88),
    BONE.PELVIS,
    0.6,
    BONE.SPINE,
    0.4,
  );
  // Belt buckle
  push(
    'accent',
    new THREE.BoxGeometry(0.08, 0.072, 0.04),
    mat4(0, 0.87, 0.175),
    BONE.PELVIS,
    0.6,
    BONE.SPINE,
    0.4,
  );
  // Diagonal chest leather straps
  push(
    'leather',
    new THREE.BoxGeometry(0.05, 0.42, 0.04),
    mat4(0, 1.07, 0.135, 0, 0, 0.62),
    BONE.CHEST,
    0.7,
    BONE.SPINE,
    0.3,
  );
  if (variant === 'girl') {
    push(
      'leather',
      new THREE.BoxGeometry(0.048, 0.42, 0.04),
      mat4(0, 1.07, 0.138, 0, 0, -0.62),
      BONE.CHEST,
      0.7,
      BONE.SPINE,
      0.3,
    );
  }
  // Belt pouches
  push(
    'leather',
    new THREE.BoxGeometry(0.095, 0.11, 0.07),
    mat4(-0.22, 0.82, 0.04, 0, 0, 0.12),
    BONE.PELVIS,
  );
  push(
    'leather',
    new THREE.BoxGeometry(0.095, 0.11, 0.07),
    mat4(0.22, 0.82, 0.04, 0, 0, -0.12),
    BONE.PELVIS,
  );
  push(
    'leather',
    new THREE.BoxGeometry(0.1, 0.095, 0.065),
    mat4(0.08, 0.82, -0.17),
    BONE.PELVIS,
  );
  // Feather / leaf belt charm
  push(
    'outfit',
    new THREE.ConeGeometry(0.028, 0.13, 5),
    mat4(-0.14, 0.72, 0.16, Math.PI, 0, 0.18),
    BONE.PELVIS,
  );

  // --- ARMS (Rolled cream sleeves + leather bracers + hands) ---
  for (const side of [-1, 1]) {
    const isLeft = side > 0;
    const upperBone = isLeft ? BONE.L_UPPER_ARM : BONE.R_UPPER_ARM;
    const foreBone = isLeft ? BONE.L_FOREARM : BONE.R_FOREARM;
    const sx = side * 0.255;
    const fx = side * 0.3;

    // Cream rolled-up sleeve
    push(
      'outfit',
      new THREE.CapsuleGeometry(0.064, 0.16, 8, 10),
      mat4(sx, 1.15, 0, 0, 0, side * 0.22),
      upperBone,
    );
    // Sleeve cuff
    push(
      'outfit',
      new THREE.TorusGeometry(0.066, 0.018, 6, 12),
      mat4(side * 0.28, 1.05, 0, Math.PI / 2, side * 0.22, 0),
      upperBone,
    );
    // Forearm skin
    push(
      'skin',
      new THREE.CapsuleGeometry(0.046, 0.15, 8, 10),
      mat4(fx, 0.94, 0, 0, 0, side * 0.14),
      foreBone,
    );
    // Leather bracer
    push(
      'leather',
      new THREE.CylinderGeometry(0.052, 0.048, 0.11, 12),
      mat4(side * 0.31, 0.9, 0, 0, 0, side * 0.14),
      foreBone,
    );
    // Hand
    push(
      'skin',
      new THREE.SphereGeometry(0.052, 10, 8),
      mat4(side * 0.325, 0.81, 0.01, 0, 0, 0, 0.88, 1.05, 0.95),
      foreBone,
    );
  }

  // --- LEGS (Brown cargo trousers + cuffed laced leather boots) ---
  for (const side of [-1, 1]) {
    const isLeft = side > 0;
    const thighBone = isLeft ? BONE.L_THIGH : BONE.R_THIGH;
    const shinBone = isLeft ? BONE.L_SHIN : BONE.R_SHIN;
    const lx = side * 0.11;

    // Upper trousers (slightly fuller cargo fit on Boy, sleeker on Girl)
    const thighRad = variant === 'boy' ? 0.095 : 0.082;
    push(
      'trousers',
      new THREE.CapsuleGeometry(thighRad, 0.26, 8, 12),
      mat4(lx, 0.62, 0),
      thighBone,
    );
    if (variant === 'boy') {
      // Side cargo pocket
      push(
        'trousers',
        new THREE.BoxGeometry(0.04, 0.11, 0.085),
        mat4(lx + side * 0.085, 0.56, 0.01),
        thighBone,
      );
    }
    // Lower shin
    push(
      'trousers',
      new THREE.CylinderGeometry(0.072, 0.062, 0.16, 12),
      mat4(lx, 0.4, 0),
      shinBone,
    );
    // Leather boot shaft & folded cuff
    push(
      'leather',
      new THREE.CylinderGeometry(0.078, 0.072, 0.055, 14),
      mat4(lx, 0.33, 0),
      shinBone,
    );
    push(
      'leather',
      new THREE.CylinderGeometry(0.068, 0.064, 0.24, 14),
      mat4(lx, 0.19, 0),
      shinBone,
    );
    // Boot foot & toe cap (grounded cleanly at y=0)
    push(
      'leather',
      new THREE.BoxGeometry(0.12, 0.09, 0.23),
      mat4(lx, 0.045, 0.045),
      shinBone,
    );
    push(
      'leather',
      new THREE.SphereGeometry(0.062, 10, 8),
      mat4(lx, 0.05, 0.145, 0, 0, 0, 0.98, 0.72, 1.05),
      shinBone,
    );
  }

  // Assemble merged SkinnedMeshes sharing the 18-bone skeleton
  const characterGroup = new THREE.Group();
  characterGroup.name = 'GuardianRigRoot';
  characterGroup.add(root);
  scene.add(characterGroup);

  // CRITICAL: compute world transforms of the entire 18-bone hierarchy BEFORE binding
  // SkinnedMeshes so skeleton.calculateInverses() captures true world rest offsets
  // (e.g. Head inverse Y = -1.50 instead of Identity 0).
  scene.updateMatrixWorld(true);
  skeleton.calculateInverses();

  const bucketMaterialMap = {
    skin: materials.skin,
    outfit: materials.outfit,
    vest: materials.vest,
    cloak: materials.cloak,
    leather: materials.leather,
    trousers: materials.trousers,
    accent: materials.accent,
    eyeWhite: materials.eyeWhite,
    eyeIris: materials.eyeIris,
    eyeDark: materials.eyeDark,
    blush: materials.blush,
  };

  for (const [key, parts] of Object.entries(buckets)) {
    if (parts.length === 0) continue;
    const merged = mergeGeometries(parts, false);
    if (!merged) {
      throw new Error(`Failed to merge skinned geometry bucket "${key}" for ${variant}`);
    }
    const skinned = new THREE.SkinnedMesh(merged, bucketMaterialMap[key]);
    skinned.name = `body_${key}`;
    characterGroup.add(skinned);
    skinned.bind(skeleton, new THREE.Matrix4());
  }

  // Add customizable bone-parented hairstyles, hats, backpacks, and signature equipment
  buildModularAttachments(variant, bones, materials);

  scene.updateMatrixWorld(true);

  const animations = createAnimationClips();
  return { scene, animations };
}

async function exportGlb(variant, outPath) {
  const { scene, animations } = buildGuardianScene(variant);
  const exporter = new GLTFExporter();
  const buffer = await new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(Buffer.from(result));
        } else {
          reject(new Error('Expected binary ArrayBuffer from GLTFExporter'));
        }
      },
      (err) => reject(err),
      { binary: true, animations, onlyVisible: false },
    );
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buffer);

  // Verify binary glTF 2.0 header magic ("glTF", version 2)
  const magic = buffer.toString('utf8', 0, 4);
  const version = buffer.readUInt32LE(4);
  if (magic !== 'glTF' || version !== 2) {
    throw new Error(
      `Invalid GLB header for ${outPath}: magic=${magic} version=${version}`,
    );
  }
  console.log(
    `Exported ${outPath}: ${buffer.length} bytes (glTF v${version}, ${animations.length} skeletal clips)`,
  );
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public/assets/guardian/models');
  await exportGlb('girl', path.join(outDir, 'guardian_girl.glb'));
  await exportGlb('boy', path.join(outDir, 'guardian_boy.glb'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
