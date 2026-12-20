/**
 * Production-oriented Stylized 3D Character Generator for EcoRise:
 *   - Rowan (Boy Forest Guardian)  -> public/assets/guardian/models/guardian_boy.glb
 *   - Elara (Girl Forest Guardian) -> public/assets/guardian/models/guardian_girl.glb
 *
 * Each exported binary glTF 2.0 (.glb) contains:
 *   - Real 18-bone THREE.Skeleton hierarchy with accurate pre-bind world inverse matrices
 *   - Sculpted stylized anatomy (contoured head/jaw/nose/lips, slightly pointed ears,
 *     expressive layered eyes, sculpted tapered wavy hair clumps, draped pleated cloth
 *     cloak with frayed asymmetrical hem, layered linen shirt & vest, cross-body leather
 *     straps, detailed utility belt with brass buckle/pouches/feathers, cargo trousers,
 *     cloth leg wraps, laced rugged boots, and organic gnarled wooden ranger staff / bow)
 *   - Real embedded PBR PNG textures (skin + freckles, hazel/emerald iris, hair strands,
 *     weathered forest-moss cloth, cream woven linen, grained leather, and wood bark)
 *   - 6 real skeletal AnimationClips: idle, walk, run, plant, water, interact
 *   - All 15 modular customization groups (hair_*, hat_*, pack_*, equip_*, + girl_quiver)
 *     exported cleanly with `onlyVisible: false`.
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createGuardianTextureSet, installNodeGltfShims } from './guardianTextures.mjs';

installNodeGltfShims();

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

function mat4(px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

/**
 * Ensures clean non-indexed geometry with position, normal, uv, skinIndex, and skinWeight
 * for seamless merging into PBR-textured SkinnedMeshes.
 */
function makeWeightedPart(geometry, matrix, boneA, weightA = 1, boneB = 0, weightB = 0) {
  const src = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  src.applyMatrix4(matrix);
  const pos = src.getAttribute('position');
  const count = pos.count;

  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', pos);
  if (src.getAttribute('normal')) {
    clean.setAttribute('normal', src.getAttribute('normal'));
  } else {
    clean.computeVertexNormals();
  }
  if (src.getAttribute('uv')) {
    clean.setAttribute('uv', src.getAttribute('uv'));
  } else {
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      uvs[i * 2] = pos.getX(i) * 2 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 2;
    }
    clean.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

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

function makeGradientWeightedPart(geometry, matrix, boneLow, boneHigh, yMin, yMax) {
  const src = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  src.applyMatrix4(matrix);
  const pos = src.getAttribute('position');
  const count = pos.count;

  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', pos);
  if (src.getAttribute('normal')) {
    clean.setAttribute('normal', src.getAttribute('normal'));
  } else {
    clean.computeVertexNormals();
  }
  if (src.getAttribute('uv')) {
    clean.setAttribute('uv', src.getAttribute('uv'));
  } else {
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      uvs[i * 2] = pos.getX(i) * 2 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 2;
    }
    clean.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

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

/**
 * Sculpts an appealing Zelda/Pixar-inspired stylized adolescent face mesh with:
 * - Youthful defined jaw & chin (more masculine angular taper on Rowan, softer on Elara)
 * - Gentle brow arch & eye socket hollows so large eyes sit naturally recessed
 * - Integrated small natural nose bridge & tip
 * - Subtle cheek fullness & gentle lips
 * - Front-projected UVs so freckle & cheek warmth texture aligns accurately
 */
function createSculptedHeadGeometry(variant) {
  const isBoy = variant === 'boy';
  const geo = new THREE.SphereGeometry(0.155, 28, 22);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Overall head egg proportions (youthful 13-14yo head)
    x *= isBoy ? 0.93 : 0.91;
    y *= 1.07;
    z *= 0.97;

    // Slight forehead broadening & gentle temple flattening
    if (y > 0.03) {
      x *= 1 + Math.min(0.06, (y - 0.03) * 0.4);
    }

    // Taper lower jaw & sculpt defined chin
    if (y < -0.02) {
      const t = Math.min(1, (-y - 0.02) / 0.14);
      const jawTaper = isBoy ? 1 - t * 0.28 : 1 - t * 0.34;
      x *= jawTaper;
      if (z > 0) {
        // Gentle forward youthful chin prominence
        const chinSpot =
          Math.exp(-Math.pow(x / 0.055, 2)) * Math.exp(-Math.pow((y + 0.13) / 0.045, 2));
        z += chinSpot * (isBoy ? 0.022 : 0.014);
        y -= chinSpot * 0.008;
      }
      // Clean jawline cut under the back of the jaw
      if (z < -0.01) {
        z *= 1 - t * 0.25;
      }
    }

    // Front facial feature sculpting (z > 0.04)
    if (z > 0.04) {
      const frontMask = Math.min(1, (z - 0.04) / 0.09);

      // Subtle brow ridge above eyes
      const brow =
        Math.exp(-Math.pow((y - 0.052) / 0.022, 2)) * Math.exp(-Math.pow(x / 0.09, 2));
      z += brow * (isBoy ? 0.01 : 0.006) * frontMask;

      // Gentle recessed eye sockets so large eyes nest naturally
      const sockL = Math.hypot((x + 0.054) * 1.1, (y - 0.01) * 1.35);
      const sockR = Math.hypot((x - 0.054) * 1.1, (y - 0.01) * 1.35);
      const sock = Math.max(0, 1 - Math.min(sockL, sockR) / 0.048);
      z -= sock * 0.015 * frontMask;

      // Soft youthful cheekbones
      const cheekL = Math.hypot((x + 0.072) * 1.1, (y + 0.032) * 1.3);
      const cheekR = Math.hypot((x - 0.072) * 1.1, (y + 0.032) * 1.3);
      const cheek = Math.max(0, 1 - Math.min(cheekL, cheekR) / 0.052);
      z += cheek * 0.011 * frontMask;

      // Sculpted small straight natural nose bridge & crisp nose tip
      const noseBridge =
        Math.exp(-Math.pow(x / 0.015, 2)) * Math.exp(-Math.pow((y + 0.008) / 0.032, 2));
      const noseTip =
        Math.exp(-Math.pow(x / 0.017, 2)) * Math.exp(-Math.pow((y + 0.034) / 0.016, 2));
      z += (noseBridge * 0.018 + noseTip * 0.034) * frontMask;

      // Soft upper & lower lip fullness
      const upperLip =
        Math.exp(-Math.pow(x / 0.034, 2)) * Math.exp(-Math.pow((y + 0.068) / 0.011, 2));
      const lowerLip =
        Math.exp(-Math.pow(x / 0.03, 2)) * Math.exp(-Math.pow((y + 0.086) / 0.012, 2));
      const lipGroove =
        Math.exp(-Math.pow(x / 0.036, 2)) * Math.exp(-Math.pow((y + 0.077) / 0.005, 2));
      z += (upperLip * 0.013 + lowerLip * 0.012 - lipGroove * 0.009) * frontMask;
    }

    pos.setXYZ(i, x, y, z);

    // Front-projected face UV so freckles & blush map smoothly across cheeks & nose
    if (z >= 0) {
      const fu = 0.5 + x / 0.34;
      const fv = 0.5 - y / 0.36;
      uv.setXY(i, Math.max(0.02, Math.min(0.98, fu)), Math.max(0.02, Math.min(0.98, fv)));
    } else {
      // Back of head maps to clean neutral top-corner skin texel (no freckles on neck/back)
      uv.setXY(i, 0.08, 0.08);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sculpted tapered curved stylized hair clump along a 3D Catmull-Rom spline.
 * Gives crisp Zelda/adventure-game hair silhouettes instead of primitive spheres.
 */
function createSculptedHairLock(
  controlPoints,
  baseWidth = 0.042,
  midWidth = 0.048,
  tipWidth = 0.004,
  thicknessRatio = 0.62,
  lengthSegs = 12,
  radialSegs = 8,
) {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
  );
  const frames = curve.computeFrenetFrames(lengthSegs, false);

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= lengthSegs; i += 1) {
    const t = i / lengthSegs;
    const center = curve.getPointAt(t);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    // Smooth organic profile: full near root/mid, tapering sharply to stylized tip
    let width;
    if (t < 0.38) {
      const k = t / 0.38;
      width = baseWidth + (midWidth - baseWidth) * Math.sin(k * Math.PI * 0.5);
    } else {
      const k = (t - 0.38) / 0.62;
      width = midWidth * Math.pow(1 - k, 1.35) + tipWidth * k;
    }
    const thick = width * thicknessRatio;

    for (let j = 0; j <= radialSegs; j += 1) {
      const theta = (j / radialSegs) * Math.PI * 2;
      // Subtle diamond-oval ridge so hair clumps catch crisp stylized specular highlights
      const ridge = 1 + 0.12 * Math.cos(theta * 2);
      const cx = Math.cos(theta) * width * ridge;
      const cy = Math.sin(theta) * thick * ridge;
      const vx = center.x + normal.x * cx + binormal.x * cy;
      const vy = center.y + normal.y * cx + binormal.y * cy;
      const vz = center.z + normal.z * cx + binormal.z * cy;
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegs, t);
    }
  }

  const ringStride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i += 1) {
    for (let j = 0; j < radialSegs; j += 1) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a real sculpted weathered forest cloak with organic vertical fabric folds
 * and an irregular frayed asymmetrical lower hem (matching the reference sheet).
 */
function createPleatedCloakGeometry(variant) {
  const segU = 26;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV; // 0 = shoulder collar, 1 = frayed bottom hem
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU; // 0..1 left-to-right across back arc
      // Wrap around back from +0.60*PI to +1.40*PI (front is +Z, back is -Z)
      const angle = Math.PI * (0.58 + u * 0.84);

      // Asymmetrical weathered jagged hem length
      const asymBias = variant === 'boy' ? Math.sin((u - 0.35) * Math.PI) * 0.08 : 0.03;
      const fray =
        Math.sin(u * Math.PI * 11) * 0.032 +
        Math.cos(u * Math.PI * 19 + 0.8) * 0.022 +
        Math.sin(u * Math.PI * 7) * 0.025;
      const totalDrop = 0.72 + asymBias + fray * Math.pow(v, 1.4);

      const y = 1.28 - v * totalDrop;
      // Natural vertical cloth drape hugging back/shoulders cleanly with soft hem flare & full back-pouch clearance
      const baseRadius = 0.174 + v * 0.095 + Math.pow(v, 2.2) * 0.045;
      const pleatAmp = 0.008 + v * 0.022;
      const pleat = Math.sin(u * Math.PI * 7 + v * 0.9) * pleatAmp;
      const r = baseRadius + pleat;

      const x = Math.sin(angle) * r * 1.12;
      const z = Math.cos(angle) * r * 0.74 - 0.045 - Math.pow(v, 1.8) * 0.04;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds Rowan's iconic asymmetrical pleated moss-green waist cloth drape (Front/Side view).
 */
function createAsymmetricHipDrapeGeometry() {
  const segU = 14;
  const segV = 10;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU; // wraps from front-center toward left thigh
      const angle = -0.18 + u * 1.48; // 0 = +Z front, +PI/2 = +X left hip
      // Diagonal pointed asymmetric drape (longer over left front thigh)
      const diagDrop = 0.16 + Math.sin(u * Math.PI * 0.9) * 0.34;
      const fray = Math.sin(u * Math.PI * 13) * 0.018 * Math.pow(v, 1.5);
      const y = 0.855 - v * (diagDrop + fray);
      const pleat = Math.sin(u * Math.PI * 5) * (0.006 + v * 0.012);
      const rX = 0.165 + v * 0.055 + pleat;
      const rZ = 0.132 + v * 0.048 + pleat;
      const x = Math.sin(angle) * rX;
      const z = Math.cos(angle) * rZ;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a tapered organic wood branch along a 3D spline (for Rowan's gnarled ranger staff).
 */
function createGnarledBranchGeometry(
  points,
  radiusStart,
  radiusEnd,
  segs = 28,
  radial = 9,
) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
  );
  const frames = curve.computeFrenetFrames(segs, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const c = curve.getPointAt(t);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const baseR = radiusStart + (radiusEnd - radiusStart) * t;
    const knot = 1 + 0.1 * Math.sin(t * Math.PI * 9) + 0.06 * Math.cos(t * Math.PI * 17);

    for (let j = 0; j <= radial; j += 1) {
      const th = (j / radial) * Math.PI * 2;
      const barkBump = 1 + 0.08 * Math.sin(th * 3 + t * 14);
      const rad = baseR * knot * barkBump;
      const vx = c.x + (n.x * Math.cos(th) + b.x * Math.sin(th)) * rad;
      const vy = c.y + (n.y * Math.cos(th) + b.y * Math.sin(th)) * rad;
      const vz = c.z + (n.z * Math.cos(th) + b.z * Math.sin(th)) * rad;
      positions.push(vx, vy, vz);
      uvs.push(j / radial, t * 4);
    }
  }

  const stride = radial + 1;
  for (let i = 0; i < segs; i += 1) {
    for (let j = 0; j < radial; j += 1) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSkeleton() {
  const root = new THREE.Bone();
  root.name = 'Root';
  root.position.set(0, 0, 0);

  const pelvis = new THREE.Bone();
  pelvis.name = 'Pelvis';
  pelvis.position.set(0, 0.86, 0);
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
  neck.position.set(0, 0.13, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.13, 0);
  neck.add(head); // World Y = 1.50 (matches verifyGuardianModels invariant!)

  const cloak = new THREE.Bone();
  cloak.name = 'Cloak';
  cloak.position.set(0, 0.06, -0.09);
  chest.add(cloak);

  const cloakTail = new THREE.Bone();
  cloakTail.name = 'CloakTail';
  cloakTail.position.set(0, -0.38, -0.06);
  cloak.add(cloakTail);

  // Arms (athletic adolescent shoulder span)
  const lShoulder = new THREE.Bone();
  lShoulder.name = 'LeftShoulder';
  lShoulder.position.set(0.165, 0.07, 0);
  chest.add(lShoulder);

  const lUpperArm = new THREE.Bone();
  lUpperArm.name = 'LeftUpperArm';
  lUpperArm.position.set(0.045, -0.02, 0);
  lShoulder.add(lUpperArm);

  const lForearm = new THREE.Bone();
  lForearm.name = 'LeftForearm';
  lForearm.position.set(0.055, -0.22, 0);
  lUpperArm.add(lForearm);

  const rShoulder = new THREE.Bone();
  rShoulder.name = 'RightShoulder';
  rShoulder.position.set(-0.165, 0.07, 0);
  chest.add(rShoulder);

  const rUpperArm = new THREE.Bone();
  rUpperArm.name = 'RightUpperArm';
  rUpperArm.position.set(-0.045, -0.02, 0);
  rShoulder.add(rUpperArm);

  const rForearm = new THREE.Bone();
  rForearm.name = 'RightForearm';
  rForearm.position.set(-0.055, -0.22, 0);
  rUpperArm.add(rForearm);

  // Legs (natural stance width)
  const lThigh = new THREE.Bone();
  lThigh.name = 'LeftThigh';
  lThigh.position.set(0.095, -0.04, 0);
  pelvis.add(lThigh);

  const lShin = new THREE.Bone();
  lShin.name = 'LeftShin';
  lShin.position.set(0, -0.39, 0);
  lThigh.add(lShin);

  const rThigh = new THREE.Bone();
  rThigh.name = 'RightThigh';
  rThigh.position.set(-0.095, -0.04, 0);
  pelvis.add(rThigh);

  const rShin = new THREE.Bone();
  rShin.name = 'RightShin';
  rShin.position.set(0, -0.39, 0);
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
  return new THREE.MeshStandardMaterial({
    name,
    color,
    roughness,
    metalness,
    ...extra,
  });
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
  // 1. IDLE (2.6s calm adventure breathing + gentle head look + cloak breeze)
  const idleTimes = [0, 0.65, 1.3, 1.95, 2.6];
  const idle = new THREE.AnimationClip('idle', 2.6, [
    posTrack('Pelvis', idleTimes, [
      [0, 0.86, 0],
      [0, 0.874, 0],
      [0, 0.86, 0],
      [0, 0.872, 0],
      [0, 0.86, 0],
    ]),
    quatTrack('Spine', idleTimes, [
      [0.015, 0, 0],
      [-0.018, 0.02, 0],
      [0.015, 0, 0],
      [-0.018, -0.02, 0],
      [0.015, 0, 0],
    ]),
    quatTrack('Head', idleTimes, [
      [0, 0.03, 0.01],
      [-0.025, -0.05, -0.015],
      [0.015, -0.02, 0],
      [-0.02, 0.055, 0.015],
      [0, 0.03, 0.01],
    ]),
    quatTrack('LeftUpperArm', idleTimes, [
      [0.03, 0, 0.12],
      [-0.02, 0, 0.16],
      [0.03, 0, 0.12],
      [0.01, 0, 0.15],
      [0.03, 0, 0.12],
    ]),
    quatTrack('RightUpperArm', idleTimes, [
      [0.03, 0, -0.12],
      [0.01, 0, -0.15],
      [0.03, 0, -0.12],
      [-0.02, 0, -0.16],
      [0.03, 0, -0.12],
    ]),
    quatTrack('Cloak', idleTimes, [
      [0.02, 0, 0],
      [0.055, 0.015, 0.012],
      [0.02, 0, 0],
      [0.05, -0.015, -0.012],
      [0.02, 0, 0],
    ]),
    quatTrack('CloakTail', idleTimes, [
      [0.04, 0, 0],
      [0.14, 0, 0.035],
      [0.03, 0, -0.02],
      [0.12, 0, -0.035],
      [0.04, 0, 0],
    ]),
  ]);

  // 2. WALK (0.8s smooth athletic stride)
  const walkTimes = [0, 0.2, 0.4, 0.6, 0.8];
  const walk = new THREE.AnimationClip('walk', 0.8, [
    posTrack('Pelvis', walkTimes, [
      [0, 0.85, 0],
      [0, 0.895, 0],
      [0, 0.85, 0],
      [0, 0.895, 0],
      [0, 0.85, 0],
    ]),
    quatTrack('Spine', walkTimes, [
      [0.07, 0.08, 0],
      [0.05, 0, 0.02],
      [0.07, -0.08, 0],
      [0.05, 0, -0.02],
      [0.07, 0.08, 0],
    ]),
    quatTrack('LeftThigh', walkTimes, [
      [-0.46, 0, 0],
      [0.05, 0, 0],
      [0.42, 0, 0],
      [-0.12, 0, 0],
      [-0.46, 0, 0],
    ]),
    quatTrack('LeftShin', walkTimes, [
      [0.16, 0, 0],
      [0.5, 0, 0],
      [0.1, 0, 0],
      [0.3, 0, 0],
      [0.16, 0, 0],
    ]),
    quatTrack('RightThigh', walkTimes, [
      [0.42, 0, 0],
      [-0.12, 0, 0],
      [-0.46, 0, 0],
      [0.05, 0, 0],
      [0.42, 0, 0],
    ]),
    quatTrack('RightShin', walkTimes, [
      [0.1, 0, 0],
      [0.3, 0, 0],
      [0.16, 0, 0],
      [0.5, 0, 0],
      [0.1, 0, 0],
    ]),
    quatTrack('LeftUpperArm', walkTimes, [
      [0.38, 0, 0.12],
      [0.02, 0, 0.14],
      [-0.38, 0, 0.12],
      [0.02, 0, 0.14],
      [0.38, 0, 0.12],
    ]),
    quatTrack('RightUpperArm', walkTimes, [
      [-0.36, 0, -0.12],
      [0.02, 0, -0.14],
      [0.36, 0, -0.12],
      [0.02, 0, -0.14],
      [-0.36, 0, -0.12],
    ]),
    quatTrack('Cloak', walkTimes, [
      [0.24, 0, 0.04],
      [0.18, 0, 0],
      [0.24, 0, -0.04],
      [0.18, 0, 0],
      [0.24, 0, 0.04],
    ]),
  ]);

  // 3. RUN (0.56s energetic ranger sprint + billowing cloak)
  const runTimes = [0, 0.14, 0.28, 0.42, 0.56];
  const run = new THREE.AnimationClip('run', 0.56, [
    posTrack('Pelvis', runTimes, [
      [0, 0.81, 0],
      [0, 0.91, 0],
      [0, 0.81, 0],
      [0, 0.91, 0],
      [0, 0.81, 0],
    ]),
    quatTrack('Spine', runTimes, [
      [0.19, 0.12, 0],
      [0.16, 0, 0.035],
      [0.19, -0.12, 0],
      [0.16, 0, -0.035],
      [0.19, 0.12, 0],
    ]),
    quatTrack('LeftThigh', runTimes, [
      [-0.76, 0, 0],
      [0.14, 0, 0],
      [0.7, 0, 0],
      [-0.22, 0, 0],
      [-0.76, 0, 0],
    ]),
    quatTrack('LeftShin', runTimes, [
      [0.34, 0, 0],
      [0.9, 0, 0],
      [0.22, 0, 0],
      [0.62, 0, 0],
      [0.34, 0, 0],
    ]),
    quatTrack('RightThigh', runTimes, [
      [0.7, 0, 0],
      [-0.22, 0, 0],
      [-0.76, 0, 0],
      [0.14, 0, 0],
      [0.7, 0, 0],
    ]),
    quatTrack('RightShin', runTimes, [
      [0.22, 0, 0],
      [0.62, 0, 0],
      [0.34, 0, 0],
      [0.9, 0, 0],
      [0.22, 0, 0],
    ]),
    quatTrack('LeftUpperArm', runTimes, [
      [0.68, 0, 0.16],
      [-0.08, 0, 0.2],
      [-0.66, 0, 0.16],
      [-0.08, 0, 0.2],
      [0.68, 0, 0.16],
    ]),
    quatTrack('LeftForearm', runTimes, [
      [-0.82, 0, 0],
      [-0.72, 0, 0],
      [-0.82, 0, 0],
      [-0.72, 0, 0],
      [-0.82, 0, 0],
    ]),
    quatTrack('RightUpperArm', runTimes, [
      [-0.64, 0, -0.16],
      [-0.08, 0, -0.2],
      [0.66, 0, -0.16],
      [-0.08, 0, -0.2],
      [-0.64, 0, -0.16],
    ]),
    quatTrack('RightForearm', runTimes, [
      [-0.82, 0, 0],
      [-0.72, 0, 0],
      [-0.82, 0, 0],
      [-0.72, 0, 0],
      [-0.82, 0, 0],
    ]),
    quatTrack('Cloak', runTimes, [
      [0.46, 0, 0.06],
      [0.4, 0, -0.02],
      [0.48, 0, -0.06],
      [0.4, 0, 0.02],
      [0.46, 0, 0.06],
    ]),
    quatTrack('CloakTail', runTimes, [
      [0.32, 0, 0.08],
      [0.25, 0, -0.05],
      [0.34, 0, -0.08],
      [0.25, 0, 0.05],
      [0.32, 0, 0.08],
    ]),
  ]);

  // 4. PLANT (1.2s kneel/crouch, press sapling into earth, stand up proudly)
  const plantTimes = [0, 0.3, 0.65, 0.9, 1.2];
  const plant = new THREE.AnimationClip('plant', 1.2, [
    posTrack('Pelvis', plantTimes, [
      [0, 0.86, 0],
      [0, 0.58, 0.06],
      [0, 0.56, 0.08],
      [0, 0.74, 0.02],
      [0, 0.86, 0],
    ]),
    quatTrack('Spine', plantTimes, [
      [0.02, 0, 0],
      [0.52, 0, 0],
      [0.58, 0, 0],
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
      [0.04, 0, 0.12],
      [-0.88, -0.18, 0.1],
      [-1.02, -0.22, 0.06],
      [-0.36, 0, 0.14],
      [0.04, 0, 0.12],
    ]),
    quatTrack('RightUpperArm', plantTimes, [
      [0.04, 0, -0.12],
      [-0.88, 0.18, -0.1],
      [-1.02, 0.22, -0.06],
      [-0.36, 0, -0.14],
      [0.04, 0, -0.12],
    ]),
  ]);

  // 5. WATER (1.2s balanced forward pouring motion)
  const waterTimes = [0, 0.3, 0.65, 0.95, 1.2];
  const water = new THREE.AnimationClip('water', 1.2, [
    posTrack('Pelvis', waterTimes, [
      [0, 0.86, 0],
      [0, 0.84, 0.03],
      [0, 0.83, 0.04],
      [0, 0.85, 0.02],
      [0, 0.86, 0],
    ]),
    quatTrack('Spine', waterTimes, [
      [0.02, 0, 0],
      [0.18, -0.12, 0],
      [0.24, -0.16, 0.04],
      [0.14, -0.08, 0],
      [0.02, 0, 0],
    ]),
    quatTrack('RightUpperArm', waterTimes, [
      [0.04, 0, -0.12],
      [-0.94, 0.18, -0.2],
      [-1.14, 0.24, -0.28],
      [-0.82, 0.14, -0.16],
      [0.04, 0, -0.12],
    ]),
    quatTrack('RightForearm', waterTimes, [
      [-0.1, 0, 0],
      [-0.45, 0, 0.24],
      [-0.68, 0, 0.42],
      [-0.38, 0, 0.18],
      [-0.1, 0, 0],
    ]),
    quatTrack('LeftUpperArm', waterTimes, [
      [0.04, 0, 0.12],
      [0.18, 0, 0.24],
      [0.22, 0, 0.28],
      [0.12, 0, 0.18],
      [0.04, 0, 0.12],
    ]),
    quatTrack('Head', waterTimes, [
      [0, 0, 0],
      [0.14, -0.08, 0],
      [0.18, -0.1, 0.03],
      [0.09, -0.05, 0],
      [0, 0, 0],
    ]),
  ]);

  // 6. INTERACT (1.0s warm ranger greeting wave & buoyant hop)
  const interactTimes = [0, 0.25, 0.5, 0.75, 1.0];
  const interact = new THREE.AnimationClip('interact', 1.0, [
    posTrack('Pelvis', interactTimes, [
      [0, 0.86, 0],
      [0, 0.92, 0],
      [0, 0.87, 0],
      [0, 0.91, 0],
      [0, 0.86, 0],
    ]),
    quatTrack('Spine', interactTimes, [
      [0, 0, 0],
      [-0.07, 0.09, 0],
      [-0.04, -0.05, 0],
      [-0.07, 0.07, 0],
      [0, 0, 0],
    ]),
    quatTrack('LeftUpperArm', interactTimes, [
      [0.04, 0, 0.12],
      [-2.1, 0, 0.42],
      [-2.32, 0, 0.22],
      [-2.1, 0, 0.46],
      [0.04, 0, 0.12],
    ]),
    quatTrack('LeftForearm', interactTimes, [
      [-0.1, 0, 0],
      [-0.45, 0, 0.22],
      [-0.22, 0, -0.18],
      [-0.45, 0, 0.2],
      [-0.1, 0, 0],
    ]),
    quatTrack('RightUpperArm', interactTimes, [
      [0.04, 0, -0.12],
      [-0.38, 0, -0.28],
      [-0.28, 0, -0.22],
      [-0.38, 0, -0.28],
      [0.04, 0, -0.12],
    ]),
    quatTrack('Head', interactTimes, [
      [0, 0, 0],
      [-0.06, 0.11, 0.05],
      [0.02, -0.07, -0.04],
      [-0.05, 0.09, 0.04],
      [0, 0, 0],
    ]),
  ]);

  return [idle, walk, run, plant, water, interact];
}

/**
 * Builds Rowan's iconic thick, wavy, slightly messy dark-chocolate adventure-boy hair
 * from ~34 individually sculpted tapered wavy hair clumps matching Front, Side, and Back views!
 */
function populateRowanWavyHair(group, hairMat) {
  // Cohesive dark-chocolate base crown cap positioned cleanly BEHIND eyes/brows so Rowan's full face is unobstructed
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.156, 22, 16), hairMat);
  cap.position.set(0, 0.056, -0.036);
  cap.scale.set(1.01, 0.96, 0.95);
  group.add(cap);

  // Upper crown volume cushion so tousled waves blend seamlessly across the top without dipping over the forehead
  const crownFill = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 12), hairMat);
  crownFill.position.set(0, 0.128, -0.024);
  crownFill.scale.set(1.04, 0.64, 0.96);
  group.add(crownFill);

  const lockSpecs = [
    // --- FOREHEAD TOUSLED WAVY BANGS (parted slightly right-of-center, framing brows clearly!) ---
    [
      [
        [0.02, 0.165, 0.06],
        [-0.035, 0.145, 0.145],
        [-0.085, 0.095, 0.165],
        [-0.115, 0.055, 0.142],
      ],
      0.034,
      0.038,
      0.005,
    ],
    [
      [
        [0.03, 0.172, 0.07],
        [0.005, 0.148, 0.152],
        [-0.028, 0.098, 0.168],
        [-0.045, 0.064, 0.156],
      ],
      0.032,
      0.036,
      0.004,
    ],
    [
      [
        [0.04, 0.168, 0.07],
        [0.055, 0.145, 0.152],
        [0.042, 0.102, 0.166],
        [0.018, 0.072, 0.158],
      ],
      0.03,
      0.034,
      0.004,
    ],
    [
      [
        [0.05, 0.162, 0.06],
        [0.095, 0.135, 0.145],
        [0.125, 0.085, 0.145],
        [0.135, 0.038, 0.118],
      ],
      0.032,
      0.036,
      0.005,
    ],
    // Subtle feathery mid-brow wisp
    [
      [
        [-0.01, 0.168, 0.08],
        [-0.06, 0.138, 0.156],
        [-0.085, 0.092, 0.165],
        [-0.072, 0.062, 0.158],
      ],
      0.024,
      0.028,
      0.004,
    ],
    // --- VOLUMINOUS CROWN & TOP RUFFLED WAVES ---
    [
      [
        [0.0, 0.16, -0.02],
        [-0.025, 0.21, 0.055],
        [-0.075, 0.205, 0.125],
        [-0.125, 0.165, 0.125],
      ],
      0.042,
      0.048,
      0.006,
    ],
    [
      [
        [0.02, 0.162, -0.01],
        [0.055, 0.215, 0.05],
        [0.105, 0.202, 0.115],
        [0.148, 0.152, 0.105],
      ],
      0.04,
      0.046,
      0.006,
    ],
    [
      [
        [-0.02, 0.165, -0.04],
        [-0.015, 0.228, -0.01],
        [-0.055, 0.224, 0.065],
        [-0.095, 0.195, 0.095],
      ],
      0.042,
      0.05,
      0.006,
    ],
    [
      [
        [0.02, 0.165, -0.05],
        [0.035, 0.225, -0.02],
        [0.085, 0.212, 0.04],
        [0.13, 0.175, 0.065],
      ],
      0.04,
      0.048,
      0.006,
    ],
    [
      [
        [0.0, 0.165, -0.07],
        [0.0, 0.222, -0.085],
        [-0.035, 0.205, -0.145],
        [-0.06, 0.155, -0.178],
      ],
      0.044,
      0.05,
      0.006,
    ],
    [
      [
        [0.03, 0.162, -0.07],
        [0.055, 0.212, -0.085],
        [0.095, 0.185, -0.142],
        [0.112, 0.132, -0.168],
      ],
      0.042,
      0.048,
      0.006,
    ],
    // --- SIDE TEMPLE & EAR-FRAMING TOUSLED LOCKS (Left & Right) ---
    [
      [
        [-0.09, 0.14, 0.02],
        [-0.155, 0.115, 0.065],
        [-0.178, 0.055, 0.072],
        [-0.155, 0.002, 0.068],
      ],
      0.035,
      0.04,
      0.005,
    ],
    [
      [
        [-0.1, 0.13, -0.02],
        [-0.172, 0.095, -0.015],
        [-0.188, 0.035, -0.045],
        [-0.162, -0.028, -0.055],
      ],
      0.036,
      0.042,
      0.005,
    ],
    [
      [
        [-0.08, 0.145, 0.04],
        [-0.162, 0.135, 0.03],
        [-0.202, 0.085, 0.015],
        [-0.195, 0.042, -0.005],
      ],
      0.034,
      0.038,
      0.005,
    ],
    [
      [
        [0.09, 0.14, 0.02],
        [0.155, 0.115, 0.065],
        [0.178, 0.055, 0.072],
        [0.155, 0.002, 0.068],
      ],
      0.035,
      0.04,
      0.005,
    ],
    [
      [
        [0.1, 0.13, -0.02],
        [0.172, 0.095, -0.015],
        [0.188, 0.035, -0.045],
        [0.162, -0.028, -0.055],
      ],
      0.036,
      0.042,
      0.005,
    ],
    [
      [
        [0.08, 0.145, 0.04],
        [0.162, 0.135, 0.03],
        [0.202, 0.085, 0.015],
        [0.195, 0.042, -0.005],
      ],
      0.034,
      0.038,
      0.005,
    ],
    // --- LAYERED BACK & NAPE WAVY ADVENTURE LOCKS (rich Back & Profile silhouette!) ---
    [
      [
        [-0.09, 0.12, -0.08],
        [-0.145, 0.065, -0.14],
        [-0.142, -0.008, -0.158],
        [-0.108, -0.072, -0.138],
      ],
      0.042,
      0.046,
      0.006,
    ],
    [
      [
        [0.09, 0.12, -0.08],
        [0.145, 0.065, -0.14],
        [0.142, -0.008, -0.158],
        [0.108, -0.072, -0.138],
      ],
      0.042,
      0.046,
      0.006,
    ],
    [
      [
        [-0.045, 0.13, -0.1],
        [-0.075, 0.06, -0.168],
        [-0.072, -0.018, -0.175],
        [-0.048, -0.085, -0.148],
      ],
      0.044,
      0.048,
      0.006,
    ],
    [
      [
        [0.045, 0.13, -0.1],
        [0.075, 0.06, -0.168],
        [0.072, -0.018, -0.175],
        [0.048, -0.085, -0.148],
      ],
      0.044,
      0.048,
      0.006,
    ],
    [
      [
        [0.0, 0.135, -0.11],
        [0.005, 0.065, -0.182],
        [-0.012, -0.015, -0.186],
        [0.01, -0.092, -0.152],
      ],
      0.046,
      0.052,
      0.006,
    ],
    // Outer flicked lower nape tips (matching Back & Side views of reference sheet)
    [
      [
        [-0.11, 0.04, -0.11],
        [-0.145, -0.01, -0.13],
        [-0.155, -0.055, -0.125],
        [-0.128, -0.085, -0.102],
      ],
      0.032,
      0.036,
      0.005,
    ],
    [
      [
        [0.11, 0.04, -0.11],
        [0.145, -0.01, -0.13],
        [0.155, -0.055, -0.125],
        [0.128, -0.085, -0.102],
      ],
      0.032,
      0.036,
      0.005,
    ],
    [
      [
        [-0.04, 0.02, -0.13],
        [-0.055, -0.035, -0.165],
        [-0.045, -0.08, -0.162],
        [-0.018, -0.112, -0.136],
      ],
      0.036,
      0.04,
      0.005,
    ],
    [
      [
        [0.04, 0.02, -0.13],
        [0.055, -0.035, -0.165],
        [0.045, -0.08, -0.162],
        [0.018, -0.112, -0.136],
      ],
      0.036,
      0.04,
      0.005,
    ],
  ];

  const lockGeos = lockSpecs.map(([pts, w0, w1, w2]) =>
    createSculptedHairLock(pts, w0, w1, w2, 0.62, 10, 7),
  );
  const merged = mergeGeometries(lockGeos, false);
  if (merged) {
    const mesh = new THREE.Mesh(merged, hairMat);
    mesh.name = 'rowan_wavy_locks';
    group.add(mesh);
  }
}

function buildModularAttachments(variant, bones, materials) {
  const headBone = bones[BONE.HEAD];
  const chestBone = bones[BONE.CHEST];
  const rForearmBone = bones[BONE.R_FOREARM];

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

  // 1. Wavy Bob — Rowan's Authoritative Sculpted Tousled Wavy Boy Hair
  populateRowanWavyHair(hairStyles.wavy_bob, materials.hair);

  // 2. Ranger Braid — Elara's Signature Braided Woodland Hair with Leaf Clips
  {
    const g = hairStyles.ranger_braid;
    addMesh(
      g,
      new THREE.SphereGeometry(0.158, 18, 14),
      materials.hair,
      [0, 0.032, -0.015],
      [0, 0, 0],
      [1.0, 0.96, 1.05],
    );
    const bangs = [
      createSculptedHairLock(
        [
          [0, 0.16, 0.07],
          [-0.07, 0.13, 0.145],
          [-0.125, 0.065, 0.138],
          [-0.135, 0.01, 0.095],
        ],
        0.036,
        0.04,
        0.006,
      ),
      createSculptedHairLock(
        [
          [0, 0.16, 0.07],
          [0.07, 0.13, 0.145],
          [0.125, 0.065, 0.138],
          [0.135, 0.01, 0.095],
        ],
        0.036,
        0.04,
        0.006,
      ),
    ];
    const mergedBangs = mergeGeometries(bangs, false);
    if (mergedBangs) g.add(new THREE.Mesh(mergedBangs, materials.hair));
    addMesh(
      g,
      new THREE.TorusGeometry(0.15, 0.026, 8, 20),
      materials.hair,
      [0, 0.1, -0.01],
      [1.32, 0, 0],
    );
    for (let i = 0; i < 6; i += 1) {
      addMesh(
        g,
        new THREE.SphereGeometry(0.036 - i * 0.003, 9, 7),
        materials.hair,
        [0.115 + Math.sin(i * 0.7) * 0.012, -0.04 - i * 0.052, 0.085 - i * 0.004],
        [0, 0, 0],
        [1, 1.15, 0.88],
      );
    }
    addMesh(
      g,
      new THREE.SphereGeometry(0.135, 12, 10),
      materials.hair,
      [0, -0.025, -0.105],
      [0, 0, 0],
      [1.05, 1.05, 0.8],
    );
    // Emerald leaf hair clips
    addMesh(
      g,
      new THREE.ConeGeometry(0.026, 0.068, 5),
      materials.leaf,
      [-0.145, 0.11, 0.06],
      [0.2, 0, 0.85],
    );
    addMesh(
      g,
      new THREE.ConeGeometry(0.026, 0.068, 5),
      materials.leaf,
      [0.145, 0.11, 0.06],
      [0.2, 0, -0.85],
    );
  }

  // 3. Curly Puff
  {
    const g = hairStyles.curly_puff;
    addMesh(
      g,
      new THREE.SphereGeometry(0.16, 14, 10),
      materials.hair,
      [0, 0.035, -0.015],
    );
    const puffs = [
      [0, 0.165, 0.02, 0.095],
      [-0.11, 0.145, 0.03, 0.088],
      [0.11, 0.145, 0.03, 0.088],
      [-0.145, 0.06, -0.03, 0.082],
      [0.145, 0.06, -0.03, 0.082],
      [0, 0.12, -0.115, 0.095],
      [-0.085, 0.03, -0.13, 0.082],
      [0.085, 0.03, -0.13, 0.082],
    ];
    for (const [x, y, z, r] of puffs) {
      addMesh(g, new THREE.SphereGeometry(r, 10, 8), materials.hair, [x, y, z]);
    }
  }

  // 4. Spiky Crop
  {
    const g = hairStyles.spiky_crop;
    addMesh(
      g,
      new THREE.SphereGeometry(0.154, 14, 10),
      materials.hair,
      [0, 0.032, -0.015],
      [0, 0, 0],
      [1.0, 0.94, 1.02],
    );
    const spikes = [
      [0, 0.2, 0.07, 0.35, 0, 0],
      [-0.07, 0.185, 0.06, 0.32, 0, 0.42],
      [0.07, 0.185, 0.06, 0.32, 0, -0.42],
      [0, 0.205, -0.03, -0.15, 0, 0],
      [-0.1, 0.15, -0.05, -0.2, 0, 0.65],
      [0.1, 0.15, -0.05, -0.2, 0, -0.65],
    ];
    for (const [x, y, z, rx, ry, rz] of spikes) {
      addMesh(
        g,
        new THREE.ConeGeometry(0.048, 0.13, 7),
        materials.hair,
        [x, y, z],
        [rx, ry, rz],
      );
    }
  }

  // 5. Long Flowing
  {
    const g = hairStyles.long_flowing;
    addMesh(
      g,
      new THREE.SphereGeometry(0.158, 14, 10),
      materials.hair,
      [0, 0.035, -0.015],
      [0, 0, 0],
      [1.02, 0.98, 1.05],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.05, 0.22, 6, 8),
      materials.hair,
      [-0.125, -0.09, 0.02],
      [0.05, 0, 0.12],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.05, 0.22, 6, 8),
      materials.hair,
      [0.125, -0.09, 0.02],
      [0.05, 0, -0.12],
    );
    addMesh(
      g,
      new THREE.CapsuleGeometry(0.11, 0.28, 6, 10),
      materials.hair,
      [0, -0.14, -0.115],
      [0.14, 0, 0],
      [1.2, 1, 0.65],
    );
  }

  // --- HATS (hidden by default; available in optional EcoRise customization) ---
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

  addMesh(
    hats.ranger_brim,
    new THREE.CylinderGeometry(0.28, 0.31, 0.028, 18),
    materials.leather,
    [0, 0.16, 0],
    [0.05, 0, 0],
  );
  addMesh(
    hats.ranger_brim,
    new THREE.CylinderGeometry(0.135, 0.175, 0.14, 14),
    materials.leather,
    [0, 0.23, -0.01],
    [0.05, 0, 0],
  );
  addMesh(
    hats.ranger_brim,
    new THREE.CylinderGeometry(0.178, 0.18, 0.035, 14),
    materials.accent,
    [0, 0.18, -0.01],
    [0.05, 0, 0],
  );

  addMesh(
    hats.sprout_beanie,
    new THREE.SphereGeometry(0.185, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    materials.cloak,
    [0, 0.08, -0.01],
  );
  addMesh(
    hats.sprout_beanie,
    new THREE.CylinderGeometry(0.014, 0.018, 0.09, 6),
    materials.leaf,
    [0, 0.29, 0],
  );
  addMesh(
    hats.sprout_beanie,
    new THREE.SphereGeometry(0.042, 8, 6),
    materials.leaf,
    [0.04, 0.33, 0],
    [0, 0, -0.45],
    [1.3, 0.55, 0.8],
  );
  addMesh(
    hats.sprout_beanie,
    new THREE.SphereGeometry(0.042, 8, 6),
    materials.leaf,
    [-0.04, 0.33, 0],
    [0, 0, 0.45],
    [1.3, 0.55, 0.8],
  );

  addMesh(
    hats.acorn_beret,
    new THREE.SphereGeometry(0.195, 14, 9),
    materials.leather,
    [0, 0.18, -0.02],
    [0.1, 0, 0.08],
    [1.08, 0.5, 1.08],
  );
  addMesh(
    hats.acorn_beret,
    new THREE.CylinderGeometry(0.016, 0.022, 0.07, 6),
    materials.trousers,
    [0, 0.28, -0.02],
    [0, 0, 0.2],
  );

  // --- BACKPACKS (parented to Chest bone; compact so folded hood & cloak drape cleanly!) ---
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

  // Compact ranger belt pack tucked cleanly inside the cloak silhouette (no poke-through in Back View)
  addMesh(
    packs.field_pack,
    new THREE.BoxGeometry(0.12, 0.1, 0.06),
    materials.leather,
    [-0.062, -0.34, -0.132],
  );
  addMesh(
    packs.field_pack,
    new THREE.BoxGeometry(0.1, 0.095, 0.058),
    materials.leather,
    [0.07, -0.34, -0.13],
  );
  addMesh(
    packs.field_pack,
    new THREE.BoxGeometry(0.028, 0.028, 0.016),
    materials.metal,
    [-0.062, -0.35, -0.164],
  );
  addMesh(
    packs.field_pack,
    new THREE.BoxGeometry(0.026, 0.026, 0.016),
    materials.metal,
    [0.07, -0.35, -0.161],
  );

  addMesh(
    packs.seed_satchel,
    new THREE.BoxGeometry(0.22, 0.24, 0.11),
    materials.cloak,
    [0, -0.08, -0.2],
  );
  addMesh(
    packs.seed_satchel,
    new THREE.SphereGeometry(0.05, 8, 6),
    materials.leaf,
    [-0.05, 0.05, -0.2],
  );
  addMesh(
    packs.seed_satchel,
    new THREE.SphereGeometry(0.042, 8, 6),
    materials.gem,
    [0.05, 0.05, -0.2],
  );

  addMesh(
    packs.solar_kit,
    new THREE.BoxGeometry(0.24, 0.28, 0.11),
    materials.trousers,
    [0, -0.06, -0.2],
  );
  addMesh(
    packs.solar_kit,
    new THREE.BoxGeometry(0.18, 0.18, 0.02),
    makeMaterial('mat_solar', 0x1d4ed8, 0.25, 0.45),
    [0, -0.05, -0.26],
  );

  addMesh(
    packs.binoculars_pack,
    new THREE.BoxGeometry(0.2, 0.22, 0.1),
    materials.leather,
    [0, -0.07, -0.19],
  );
  addMesh(
    packs.binoculars_pack,
    new THREE.CylinderGeometry(0.032, 0.038, 0.1, 10),
    materials.trousers,
    [-0.042, 0.01, 0.16],
    [Math.PI / 2, 0, 0],
  );
  addMesh(
    packs.binoculars_pack,
    new THREE.CylinderGeometry(0.032, 0.038, 0.1, 10),
    materials.trousers,
    [0.042, 0.01, 0.16],
    [Math.PI / 2, 0, 0],
  );

  // --- SIGNATURE & ALTERNATE EQUIPMENT ---
  const equipSignature = new THREE.Group();
  equipSignature.name = 'equip_signature';

  if (variant === 'girl') {
    const quiver = new THREE.Group();
    quiver.name = 'girl_quiver';
    addMesh(
      quiver,
      new THREE.CylinderGeometry(0.052, 0.04, 0.44, 12),
      materials.leather,
      [-0.12, 0.02, -0.2],
      [0.1, 0, -0.42],
    );
    for (let i = -1; i <= 1; i += 1) {
      addMesh(
        quiver,
        new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6),
        materials.outfit,
        [-0.2 + i * 0.028, 0.23 + i * 0.02, -0.21],
        [0.1, 0, -0.42],
      );
      addMesh(
        quiver,
        new THREE.ConeGeometry(0.02, 0.062, 5),
        materials.feather,
        [-0.23 + i * 0.028, 0.31 + i * 0.02, -0.22],
        [0.1, 0, -0.42],
      );
    }
    chestBone.add(quiver);

    addMesh(
      equipSignature,
      new THREE.TorusGeometry(0.3, 0.019, 8, 22, Math.PI * 1.08),
      materials.wood,
      [0.02, -0.16, 0.08],
      [0, Math.PI / 2, -Math.PI * 0.54],
    );
    addMesh(
      equipSignature,
      new THREE.CylinderGeometry(0.0035, 0.0035, 0.58, 5),
      materials.outfit,
      [0.02, -0.16, -0.02],
    );
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.022, 0.072, 5),
      materials.leaf,
      [0.02, 0.05, 0.22],
      [0.6, 0, 0],
    );
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.022, 0.072, 5),
      materials.leaf,
      [0.02, -0.35, 0.2],
      [2.4, 0, 0],
    );
    rForearmBone.add(equipSignature);
  } else {
    // ROWAN'S SIGNATURE WOODEN RANGER STAFF — Gnarled organic branch, leather grip wrap, vines, small leaves & subtle hanging emerald charm!
    const staffShaft = createGnarledBranchGeometry(
      [
        [0.01, -0.82, 0.02],
        [-0.015, -0.42, 0.045],
        [-0.02, -0.05, 0.065],
        [-0.01, 0.32, 0.08],
        [-0.025, 0.62, 0.115],
        [-0.035, 0.78, 0.175],
        [-0.018, 0.85, 0.255],
        [-0.015, 0.79, 0.295],
      ],
      0.021,
      0.015,
      26,
      9,
    );
    equipSignature.add(new THREE.Mesh(staffShaft, materials.wood));

    // Forking gnarled side twig near crook
    const sideTwig = createGnarledBranchGeometry(
      [
        [-0.025, 0.58, 0.11],
        [-0.07, 0.66, 0.125],
        [-0.095, 0.72, 0.155],
      ],
      0.012,
      0.005,
      10,
      6,
    );
    equipSignature.add(new THREE.Mesh(sideTwig, materials.wood));

    // Leather handgrip wrap in center of staff
    for (let w = 0; w < 6; w += 1) {
      addMesh(
        equipSignature,
        new THREE.TorusGeometry(0.023, 0.006, 6, 12),
        materials.leather,
        [-0.018, -0.22 + w * 0.024, 0.058],
        [Math.PI / 2 + 0.16, 0, 0.12],
      );
    }

    // Small sprouting woodland vine leaves along crook
    const leafCoords = [
      [-0.035, 0.82, 0.2, 0.4, 0.3, 0.5],
      [-0.005, 0.86, 0.24, 0.2, -0.4, -0.6],
      [-0.095, 0.73, 0.155, 0.5, 0.2, 0.8],
      [0.01, 0.52, 0.11, -0.3, 0.5, -0.7],
    ];
    for (const [lx, ly, lz, rx, ry, rz] of leafCoords) {
      addMesh(
        equipSignature,
        new THREE.SphereGeometry(0.022, 7, 5),
        materials.leaf,
        [lx, ly, lz],
        [rx, ry, rz],
        [1.55, 0.42, 0.75],
      );
    }

    // Subtle leather cord + restrained emerald forest charm pendant hanging from crook
    addMesh(
      equipSignature,
      new THREE.CylinderGeometry(0.003, 0.003, 0.095, 5),
      materials.leather,
      [-0.018, 0.74, 0.275],
    );
    addMesh(
      equipSignature,
      new THREE.OctahedronGeometry(0.044, 0),
      materials.gem,
      [-0.018, 0.675, 0.275],
      [0, 0.4, 0],
      [0.72, 1.28, 0.72],
    );
    // Subtle carved bronze charm cap
    addMesh(
      equipSignature,
      new THREE.ConeGeometry(0.024, 0.024, 6),
      materials.metal,
      [-0.018, 0.715, 0.275],
    );

    rForearmBone.add(equipSignature);
  }

  // Alternate Equipment 1: Watering Flask
  const equipWater = new THREE.Group();
  equipWater.name = 'equip_water_flask';
  equipWater.visible = false;
  addMesh(
    equipWater,
    new THREE.CylinderGeometry(0.075, 0.09, 0.15, 12),
    makeMaterial('mat_watercan', 0x38bdf8, 0.35, 0.25),
    [-0.02, -0.2, 0.09],
    [0.25, 0, 0],
  );
  addMesh(
    equipWater,
    new THREE.CylinderGeometry(0.016, 0.024, 0.14, 8),
    makeMaterial('mat_watercan_spout', 0x0284c7, 0.35, 0.25),
    [-0.02, -0.15, 0.19],
    [1.05, 0, 0],
  );
  rForearmBone.add(equipWater);

  // Alternate Equipment 2: Forest Lantern Kit
  const equipLantern = new THREE.Group();
  equipLantern.name = 'equip_lantern_kit';
  equipLantern.visible = false;
  addMesh(
    equipLantern,
    new THREE.CylinderGeometry(0.055, 0.065, 0.13, 8),
    materials.leather,
    [-0.02, -0.24, 0.08],
  );
  addMesh(
    equipLantern,
    new THREE.SphereGeometry(0.045, 8, 6),
    makeMaterial('mat_lantern_glow', 0xfef08a, 0.2, 0.1, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.6,
    }),
    [-0.02, -0.24, 0.08],
  );
  rForearmBone.add(equipLantern);

  // Default visibility matching each character's authoritative reference sheet
  Object.entries(hairStyles).forEach(([key, group]) => {
    group.visible = variant === 'girl' ? key === 'ranger_braid' : key === 'wavy_bob';
  });
  Object.entries(packs).forEach(([key, group]) => {
    group.visible = key === 'field_pack';
  });
}

function buildGuardianScene(variant) {
  const isBoy = variant === 'boy';
  const scene = new THREE.Scene();
  scene.name = isBoy ? 'Rowan_Boy_Forest_Guardian' : 'Elara_Girl_Forest_Guardian';

  const { root, bones, skeleton } = createSkeleton();
  const textures = createGuardianTextureSet(variant);

  const materials = {
    skin: makeMaterial('mat_skin', isBoy ? 0xf3c9ab : 0xf6cfb2, 0.64, 0.02, {
      map: textures.skinMap,
    }),
    hair: makeMaterial('mat_hair', isBoy ? 0x54321e : 0xe4bf6a, 0.58, 0.04, {
      map: textures.hairMap,
    }),
    cloak: makeMaterial('mat_cloak', 0x456637, 0.86, 0.02, {
      map: textures.cloakMap,
      side: THREE.DoubleSide,
    }),
    outfit: makeMaterial('mat_outfit', 0xefe5d1, 0.84, 0.02, {
      map: textures.linenMap,
    }),
    vest: makeMaterial('mat_vest', 0x3a5c32, 0.8, 0.03, {
      map: textures.cloakMap,
    }),
    leather: makeMaterial('mat_leather', 0x673e23, 0.54, 0.09, {
      map: textures.leatherMap,
    }),
    trousers: makeMaterial('mat_trousers', 0x4b3728, 0.85, 0.02, {
      map: textures.linenMap,
    }),
    accent: makeMaterial('mat_accent', 0xb38a45, 0.36, 0.58),
    metal: makeMaterial('mat_metal', 0xb89652, 0.34, 0.68),
    wood: makeMaterial('mat_wood', 0xffffff, 0.78, 0.04, {
      map: textures.woodMap,
    }),
    leaf: makeMaterial('mat_leaf', 0x5c9640, 0.58, 0.04),
    feather: makeMaterial('mat_feather', 0xe5d7be, 0.75, 0.02),
    sole: makeMaterial('mat_sole', 0x2f1e14, 0.82, 0.04),
    gem: makeMaterial('mat_gem', 0x34d399, 0.2, 0.1, {
      emissive: 0x0f766e,
      emissiveIntensity: 0.28,
    }),
    eyeWhite: makeMaterial('mat_eye_white', 0xfbfaf7, 0.22, 0.0),
    eyeIris: makeMaterial('mat_eye_iris', 0xffffff, 0.14, 0.05, {
      map: textures.irisMap,
    }),
    eyeDark: makeMaterial('mat_eye_dark', 0x2b1b12, 0.52, 0.02),
    lip: makeMaterial('mat_lip', 0xd68c79, 0.65, 0.0),
  };

  const buckets = {
    skin: [],
    outfit: [],
    vest: [],
    cloak: [],
    leather: [],
    trousers: [],
    accent: [],
    metal: [],
    feather: [],
    sole: [],
    eyeWhite: [],
    eyeIris: [],
    eyeDark: [],
    lip: [],
  };

  const push = (bucket, geo, matrix, boneA, wA = 1, boneB = 0, wB = 0) => {
    buckets[bucket].push(makeWeightedPart(geo, matrix, boneA, wA, boneB, wB));
  };

  const pushGrad = (bucket, geo, matrix, boneLow, boneHigh, yMin, yMax) => {
    buckets[bucket].push(
      makeGradientWeightedPart(geo, matrix, boneLow, boneHigh, yMin, yMax),
    );
  };

  // =========================================================================
  // 1. SCULPTED HEAD, EXPRESSIVE HAZEL EYES, SLIGHTLY POINTED EARS & NECK
  // =========================================================================
  // Head world center at y = 1.50
  push('skin', createSculptedHeadGeometry(variant), mat4(0, 1.505, 0), BONE.HEAD);

  // Slender athletic neck
  push(
    'skin',
    new THREE.CylinderGeometry(0.058, 0.072, 0.145, 14),
    mat4(0, 1.345, -0.005),
    BONE.NECK,
    0.72,
    BONE.CHEST,
    0.28,
  );

  // Slightly pointed fantasy ears (consistent with Rowan & Elara reference sheets!)
  const earLength = isBoy ? 0.088 : 0.125;
  const earRad = isBoy ? 0.028 : 0.036;
  const earRoll = isBoy ? 1.15 : 1.26;
  push(
    'skin',
    new THREE.ConeGeometry(earRad, earLength, 8),
    mat4(-0.155, 1.495, -0.012, 0, 0.24, earRoll),
    BONE.HEAD,
  );
  push(
    'skin',
    new THREE.ConeGeometry(earRad, earLength, 8),
    mat4(0.155, 1.495, -0.012, 0, -0.24, -earRoll),
    BONE.HEAD,
  );
  // Soft inner ear base rounding
  push(
    'skin',
    new THREE.SphereGeometry(0.028, 8, 6),
    mat4(-0.142, 1.492, -0.008, 0, 0, 0, 0.65, 1.15, 0.8),
    BONE.HEAD,
  );
  push(
    'skin',
    new THREE.SphereGeometry(0.028, 8, 6),
    mat4(0.142, 1.492, -0.008, 0, 0, 0, 0.65, 1.15, 0.8),
    BONE.HEAD,
  );

  // Expressive slightly large hazel-brown eyes with sculpted lids & confident natural dark-brown brows
  for (const side of [-1, 1]) {
    const ex = side * 0.054;
    const ey = 1.514;
    // Recessed eyeball sclera
    push(
      'eyeWhite',
      new THREE.SphereGeometry(0.03, 14, 10),
      mat4(ex, ey, 0.118, 0, side * 0.14, 0, 1.1, 0.94, 0.56),
      BONE.HEAD,
    );
    // Textured detailed hazel-brown iris disc (nested cleanly on sclera with glossy catchlights)
    push(
      'eyeIris',
      new THREE.CircleGeometry(0.022, 18),
      mat4(ex * 1.005, ey, 0.136, 0, side * 0.14, 0, 0.98, 1.04, 1),
      BONE.HEAD,
    );
    // Upper lash & eyelid contour arc
    push(
      'eyeDark',
      new THREE.TorusGeometry(0.029, 0.0052, 6, 12, Math.PI * 0.88),
      mat4(ex, ey + 0.005, 0.129, 0.1, side * 0.12, 0.18),
      BONE.HEAD,
    );
    // Confident, warm, natural boy eyebrow sitting flush on brow ridge (angled slightly down-inward for brave adventurous look!)
    push(
      'eyeDark',
      new THREE.CapsuleGeometry(isBoy ? 0.008 : 0.0062, 0.042, 4, 8),
      mat4(ex, ey + 0.04, 0.132, 0, side * 0.16, Math.PI / 2 + side * 0.08),
      BONE.HEAD,
    );
  }
  // Sculpted lip contour on createSculptedHeadGeometry + warm painted smile on skinMap (no protruding torus seam)

  // =========================================================================
  // 2. ATHLETIC YOUTH TORSO, CREAM LINEN SHIRT & FOREST-GREEN LAYERED VEST
  // =========================================================================
  // Contoured youthful chest & waist (LatheGeometry so torso has real anatomical taper!)
  const torsoProfile = [
    new THREE.Vector2(0.118, 0.85),
    new THREE.Vector2(0.128, 0.92),
    new THREE.Vector2(0.122, 1.02),
    new THREE.Vector2(0.145, 1.16),
    new THREE.Vector2(0.152, 1.25),
    new THREE.Vector2(0.115, 1.3),
    new THREE.Vector2(0.068, 1.32),
  ];
  pushGrad(
    'outfit',
    new THREE.LatheGeometry(torsoProfile, 18),
    mat4(0, 0, 0, 0, 0, 0, 1.06, 1, 0.76),
    BONE.PELVIS,
    BONE.CHEST,
    0.85,
    1.3,
  );

  // Shirt front placket & tiny wooden buttons
  push(
    'outfit',
    new THREE.BoxGeometry(0.028, 0.24, 0.014),
    mat4(0, 1.08, 0.114),
    BONE.CHEST,
    0.65,
    BONE.SPINE,
    0.35,
  );
  for (let b = 0; b < 3; b += 1) {
    push(
      'leather',
      new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8),
      mat4(0, 1.14 - b * 0.065, 0.122, Math.PI / 2, 0, 0),
      BONE.CHEST,
      0.65,
      BONE.SPINE,
      0.35,
    );
  }

  // Forest-green open layered ranger vest panels over cream linen shirt
  for (const side of [-1, 1]) {
    pushGrad(
      'vest',
      new THREE.CylinderGeometry(
        0.155,
        0.132,
        0.36,
        14,
        4,
        true,
        side > 0 ? 0.32 : Math.PI * 1.15,
        Math.PI * 0.56,
      ),
      mat4(0, 1.06, -0.004, 0, 0, 0, 1.1, 1, 0.84),
      BONE.PELVIS,
      BONE.CHEST,
      0.88,
      1.25,
    );
    // Leather lapel trim framing open shirt front
    push(
      'leather',
      new THREE.BoxGeometry(0.016, 0.33, 0.016),
      mat4(side * 0.068, 1.07, 0.112, 0, side * 0.18, side * 0.06),
      BONE.CHEST,
      0.6,
      BONE.SPINE,
      0.4,
    );
  }
  // Back vest panel
  pushGrad(
    'vest',
    new THREE.CylinderGeometry(
      0.155,
      0.132,
      0.36,
      14,
      4,
      true,
      Math.PI * 0.7,
      Math.PI * 0.6,
    ),
    mat4(0, 1.06, -0.008, 0, 0, 0, 1.1, 1, 0.84),
    BONE.PELVIS,
    BONE.CHEST,
    0.88,
    1.25,
  );

  // Rowan's tooth/wood-bead nature cord necklace
  if (isBoy) {
    push(
      'leather',
      new THREE.TorusGeometry(0.088, 0.007, 6, 16),
      mat4(0, 1.295, 0.018, 1.38, 0, 0),
      BONE.CHEST,
    );
    for (let k = -3; k <= 3; k += 1) {
      const a = k * 0.24;
      push(
        'feather',
        new THREE.ConeGeometry(0.008, 0.028 - Math.abs(k) * 0.002, 5),
        mat4(
          Math.sin(a) * 0.088,
          1.272 - Math.cos(a) * 0.012,
          0.018 + Math.cos(a) * 0.085,
          Math.PI + 0.15,
          0,
          -a * 0.5,
        ),
        BONE.CHEST,
      );
    }
  } else {
    // Elara's woodland tunic skirt
    pushGrad(
      'vest',
      new THREE.CylinderGeometry(0.155, 0.22, 0.28, 16, 3),
      mat4(0, 0.75, 0, 0, 0, 0, 1.1, 1, 0.84),
      BONE.PELVIS,
      BONE.SPINE,
      0.62,
      0.88,
    );
  }

  // =========================================================================
  // 3. WEATHERED FOREST-MOSS CLOAK, FOLDED HOOD & ASYMMETRICAL HIP DRAPE
  // =========================================================================
  // Layered shoulder cowl wraps
  push(
    'cloak',
    new THREE.TorusGeometry(0.162, 0.05, 10, 22),
    mat4(0, 1.265, -0.01, 1.48, 0, 0, 1.14, 1, 0.94),
    BONE.CHEST,
  );
  push(
    'cloak',
    new THREE.TorusGeometry(0.185, 0.036, 8, 20),
    mat4(0, 1.235, -0.015, 1.52, 0, 0, 1.12, 1, 0.92),
    BONE.CHEST,
  );

  // Resting folded hood draped behind shoulders (clear silhouette in Side & Back views!)
  push(
    'cloak',
    new THREE.SphereGeometry(0.145, 14, 10),
    mat4(0, 1.23, -0.145, 0.22, 0, 0, 1.16, 0.78, 0.76),
    BONE.CLOAK,
    0.72,
    BONE.CHEST,
    0.28,
  );
  push(
    'cloak',
    new THREE.ConeGeometry(0.115, 0.19, 10),
    mat4(0, 1.155, -0.195, Math.PI * 0.88, 0, 0.14),
    BONE.CLOAK,
    0.82,
    BONE.CHEST,
    0.18,
  );

  // Flowing sculpted pleated back cape with frayed asymmetrical hem
  pushGrad(
    'cloak',
    createPleatedCloakGeometry(variant),
    mat4(0, 0, 0),
    BONE.CLOAK_TAIL,
    BONE.CLOAK,
    0.52,
    1.25,
  );

  // Rowan's signature asymmetrical pleated front/left-hip moss-green cloth drape
  if (isBoy) {
    pushGrad(
      'cloak',
      createAsymmetricHipDrapeGeometry(),
      mat4(0, 0, 0),
      BONE.PELVIS,
      BONE.SPINE,
      0.42,
      0.86,
    );
  }

  // =========================================================================
  // 4. RANGER LEATHER CROSS-BODY STRAP, DETAILED BELT, POUCHES & FEATHERS
  // =========================================================================
  // Layered leather utility belt around waist
  push(
    'leather',
    new THREE.CylinderGeometry(0.152, 0.158, 0.068, 20),
    mat4(0, 0.885, 0, 0, 0, 0, 1.12, 1, 0.86),
    BONE.PELVIS,
    0.65,
    BONE.SPINE,
    0.35,
  );
  push(
    'leather',
    new THREE.TorusGeometry(0.158, 0.012, 6, 20),
    mat4(0, 0.85, 0, Math.PI / 2, 0.08, 0, 1.12, 0.86, 1),
    BONE.PELVIS,
  );
  // Sculpted round aged-brass medallion buckle in front
  push(
    'metal',
    new THREE.CylinderGeometry(0.036, 0.036, 0.018, 16),
    mat4(0, 0.885, 0.136, Math.PI / 2, 0, 0),
    BONE.PELVIS,
    0.65,
    BONE.SPINE,
    0.35,
  );
  push(
    'accent',
    new THREE.TorusGeometry(0.032, 0.007, 6, 16),
    mat4(0, 0.885, 0.144),
    BONE.PELVIS,
    0.65,
    BONE.SPINE,
    0.35,
  );

  // Diagonal brown leather cross-body strap (front + back) with brass chest buckle
  push(
    'leather',
    new THREE.BoxGeometry(0.042, 0.44, 0.024),
    mat4(0.005, 1.08, 0.126, 0, 0, -0.62),
    BONE.CHEST,
    0.65,
    BONE.SPINE,
    0.35,
  );
  push(
    'metal',
    new THREE.BoxGeometry(0.05, 0.044, 0.03),
    mat4(-0.04, 1.135, 0.132, 0, 0, -0.62),
    BONE.CHEST,
    0.7,
    BONE.SPINE,
    0.3,
  );
  if (!isBoy) {
    // Elara's crossed double chest strap
    push(
      'leather',
      new THREE.BoxGeometry(0.04, 0.44, 0.024),
      mat4(-0.005, 1.08, 0.128, 0, 0, 0.62),
      BONE.CHEST,
      0.65,
      BONE.SPINE,
      0.35,
    );
  }

  // Side utility pouches with sculpted flaps & brass studs
  for (const side of [-1, 1]) {
    push(
      'leather',
      new THREE.BoxGeometry(0.075, 0.095, 0.062),
      mat4(side * 0.185, 0.845, 0.025, 0, 0, side * -0.1),
      BONE.PELVIS,
    );
    push(
      'leather',
      new THREE.BoxGeometry(0.08, 0.035, 0.068),
      mat4(side * 0.188, 0.875, 0.025, 0, 0, side * -0.1),
      BONE.PELVIS,
    );
    push(
      'metal',
      new THREE.SphereGeometry(0.009, 6, 6),
      mat4(side * 0.226, 0.858, 0.025),
      BONE.PELVIS,
    );
  }

  // Nature-inspired belt ornaments: sculpted woodland feathers & brass charm hanging cleanly in front of hip cloth!
  // Right-hip hanging cream & brown woodland feathers on leather cord
  push(
    'leather',
    new THREE.CylinderGeometry(0.003, 0.003, 0.11, 5),
    mat4(-0.122, 0.79, 0.166, 0, 0, 0.12),
    BONE.PELVIS,
  );
  push(
    'feather',
    new THREE.ConeGeometry(0.017, 0.095, 6),
    mat4(-0.115, 0.73, 0.178, Math.PI, 0.15, 0.12, 1.0, 1.0, 0.35),
    BONE.PELVIS,
  );
  push(
    'leather',
    new THREE.ConeGeometry(0.015, 0.075, 6),
    mat4(-0.142, 0.75, 0.164, Math.PI, 0.28, 0.28, 1.0, 1.0, 0.35),
    BONE.PELVIS,
  );
  push(
    'metal',
    new THREE.TorusGeometry(0.022, 0.0045, 6, 12),
    mat4(-0.15, 0.805, 0.152, 0, 0.38, 0),
    BONE.PELVIS,
  );
  // Left-hip hanging feather & wooden bead tassel cleanly clearing the asymmetrical moss hip drape
  push(
    'leather',
    new THREE.CylinderGeometry(0.003, 0.003, 0.09, 5),
    mat4(0.118, 0.8, 0.184, 0, 0, -0.15),
    BONE.PELVIS,
  );
  push(
    'feather',
    new THREE.ConeGeometry(0.015, 0.08, 6),
    mat4(0.128, 0.745, 0.192, Math.PI, -0.2, -0.16, 1.0, 1.0, 0.35),
    BONE.PELVIS,
  );

  // =========================================================================
  // 5. ARMS: ROLLED CREAM LINEN SLEEVES, FOREARMS, WRIST WRAPS & HANDS
  // =========================================================================
  for (const side of [-1, 1]) {
    const isLeft = side > 0;
    const upperBone = isLeft ? BONE.L_UPPER_ARM : BONE.R_UPPER_ARM;
    const foreBone = isLeft ? BONE.L_FOREARM : BONE.R_FOREARM;
    const sx = side * 0.225;
    const fx = side * 0.27;

    // Rolled cream linen upper sleeve (gently puffed)
    push(
      'outfit',
      new THREE.CapsuleGeometry(0.056, 0.14, 8, 12),
      mat4(sx, 1.18, 0, 0, 0, side * 0.22),
      upperBone,
    );
    // Double folded rolled sleeve cuff above elbow
    push(
      'outfit',
      new THREE.TorusGeometry(0.056, 0.016, 6, 14),
      mat4(side * 0.248, 1.09, 0, Math.PI / 2, side * 0.22, 0),
      upperBone,
    );
    push(
      'outfit',
      new THREE.TorusGeometry(0.052, 0.013, 6, 14),
      mat4(side * 0.252, 1.072, 0, Math.PI / 2, side * 0.22, 0),
      upperBone,
    );

    // Youthful forearm
    push(
      'skin',
      new THREE.CapsuleGeometry(0.038, 0.145, 8, 10),
      mat4(fx, 0.96, 0, 0, 0, side * 0.13),
      foreBone,
    );

    // Layered coiled brown leather wrist wraps
    for (let w = 0; w < 3; w += 1) {
      push(
        'leather',
        new THREE.TorusGeometry(0.043 - w * 0.001, 0.011, 6, 12),
        mat4(
          side * (0.278 + w * 0.003),
          0.915 - w * 0.022,
          0,
          Math.PI / 2,
          side * 0.13,
          0,
        ),
        foreBone,
      );
    }

    // Sculpted palm + thumb
    push(
      'skin',
      new THREE.SphereGeometry(0.042, 10, 8),
      mat4(side * 0.292, 0.835, 0.008, 0, 0, 0, 0.78, 1.08, 0.92),
      foreBone,
    );
    push(
      'skin',
      new THREE.CapsuleGeometry(0.012, 0.026, 4, 6),
      mat4(side * 0.268, 0.838, 0.032, 0.4, 0, side * -0.4),
      foreBone,
    );
  }

  // =========================================================================
  // 6. RUGGED CARGO TROUSERS, CLOTH LEG WRAPS & LACED ADVENTURE BOOTS
  // =========================================================================
  for (const side of [-1, 1]) {
    const isLeft = side > 0;
    const thighBone = isLeft ? BONE.L_THIGH : BONE.R_THIGH;
    const shinBone = isLeft ? BONE.L_SHIN : BONE.R_SHIN;
    const lx = side * 0.098;

    // Rugged dark-brown ranger trousers (contoured thigh with soft fabric fold)
    const thighRad = isBoy ? 0.082 : 0.072;
    push(
      'trousers',
      new THREE.CapsuleGeometry(thighRad, 0.27, 8, 14),
      mat4(lx, 0.64, 0),
      thighBone,
    );
    if (isBoy) {
      // Practical side cargo pocket with flap
      push(
        'trousers',
        new THREE.BoxGeometry(0.034, 0.11, 0.088),
        mat4(lx + side * 0.075, 0.59, 0.008),
        thighBone,
      );
      push(
        'leather',
        new THREE.BoxGeometry(0.038, 0.024, 0.092),
        mat4(lx + side * 0.076, 0.64, 0.008),
        thighBone,
      );
    }
    // Lower knee fold / trouser blousing over cloth wraps
    push(
      'trousers',
      new THREE.CylinderGeometry(0.072, 0.06, 0.12, 12),
      mat4(lx, 0.44, 0),
      shinBone,
    );

    // Off-white/tan cloth shin wraps above boots (matches reference!)
    for (let w = 0; w < 3; w += 1) {
      push(
        'outfit',
        new THREE.TorusGeometry(0.056, 0.011, 6, 14),
        mat4(lx, 0.375 - w * 0.02, 0, Math.PI / 2, 0, 0),
        shinBone,
      );
    }

    // Brown leather adventure boots
    // Folded boot collar cuff
    push(
      'leather',
      new THREE.CylinderGeometry(0.068, 0.062, 0.048, 14),
      mat4(lx, 0.315, 0),
      shinBone,
    );
    // Boot shaft
    push(
      'leather',
      new THREE.CylinderGeometry(0.058, 0.055, 0.22, 14),
      mat4(lx, 0.195, 0),
      shinBone,
    );
    // Criss-cross front boot laces + tiny brass eyelets
    for (let l = 0; l < 4; l += 1) {
      const ly = 0.27 - l * 0.042;
      push(
        'outfit',
        new THREE.BoxGeometry(0.046, 0.007, 0.01),
        mat4(lx, ly, 0.057, 0, 0, 0.24),
        shinBone,
      );
      push(
        'outfit',
        new THREE.BoxGeometry(0.046, 0.007, 0.01),
        mat4(lx, ly, 0.057, 0, 0, -0.24),
        shinBone,
      );
      push(
        'metal',
        new THREE.SphereGeometry(0.006, 5, 5),
        mat4(lx - 0.022, ly, 0.056),
        shinBone,
      );
      push(
        'metal',
        new THREE.SphereGeometry(0.006, 5, 5),
        mat4(lx + 0.022, ly, 0.056),
        shinBone,
      );
    }
    // Boot foot + rounded reinforced toe box
    push(
      'leather',
      new THREE.BoxGeometry(0.105, 0.075, 0.215),
      mat4(lx, 0.058, 0.042),
      shinBone,
    );
    push(
      'leather',
      new THREE.SphereGeometry(0.054, 10, 8),
      mat4(lx, 0.056, 0.135, 0, 0, 0, 0.96, 0.72, 1.05),
      shinBone,
    );
    // Thick rugged dark-brown lugged sole grounded at y = 0.00
    push(
      'sole',
      new THREE.BoxGeometry(0.114, 0.026, 0.245),
      mat4(lx, 0.013, 0.05),
      shinBone,
    );
  }

  // =========================================================================
  // 7. ASSEMBLE SKELETAL RIG + SKINNED MESHES (PRE-BIND WORLD MATRIX UPDATE!)
  // =========================================================================
  const characterGroup = new THREE.Group();
  characterGroup.name = 'GuardianRigRoot';
  characterGroup.add(root);
  scene.add(characterGroup);

  // CRITICAL: update bone world transforms BEFORE binding SkinnedMeshes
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
    metal: materials.metal,
    feather: materials.feather,
    sole: materials.sole,
    eyeWhite: materials.eyeWhite,
    eyeIris: materials.eyeIris,
    eyeDark: materials.eyeDark,
    lip: materials.lip,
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

  // Add customizable bone-parented hairstyles, hats, packs, and signature equipment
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

  const magic = buffer.toString('utf8', 0, 4);
  const version = buffer.readUInt32LE(4);
  if (magic !== 'glTF' || version !== 2) {
    throw new Error(
      `Invalid GLB header for ${outPath}: magic=${magic} version=${version}`,
    );
  }
  console.log(
    `Exported ${outPath}: ${buffer.length} bytes (glTF v${version}, ${animations.length} skeletal clips, embedded PBR textures)`,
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
