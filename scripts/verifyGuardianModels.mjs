import fs from 'node:fs';
import path from 'node:path';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Node.js shims so GLTFLoader can parse embedded PNG images without a browser DOM
if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async (blob) => {
    const ab = await blob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    // Verify valid PNG magic header (89 50 4E 47)
    if (
      bytes.length < 24 ||
      bytes[0] !== 0x89 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x4e ||
      bytes[3] !== 0x47
    ) {
      throw new Error('Embedded GLB image is not a valid PNG binary!');
    }
    const view = new DataView(ab);
    return {
      width: view.getUint32(16, false),
      height: view.getUint32(20, false),
    };
  };
}

const EXPECTED_CLIPS = ['idle', 'walk', 'run', 'plant', 'water', 'interact'];
const EXPECTED_MATERIALS = [
  'mat_skin',
  'mat_hair',
  'mat_cloak',
  'mat_vest',
  'mat_outfit',
  'mat_leather',
  'mat_trousers',
  'mat_accent',
];
const EXPECTED_MODULAR_GROUPS = [
  'hair_ranger_braid',
  'hair_wavy_bob',
  'hair_curly_puff',
  'hair_spiky_crop',
  'hair_long_flowing',
  'hat_ranger_brim',
  'hat_sprout_beanie',
  'hat_acorn_beret',
  'pack_field_pack',
  'pack_seed_satchel',
  'pack_solar_kit',
  'pack_binoculars_pack',
  'equip_signature',
  'equip_water_flask',
  'equip_lantern_kit',
];

async function verifyModel(filename, requireQuiver) {
  const fullPath = path.resolve(process.cwd(), 'public/assets/guardian/models', filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing model file: ${fullPath}`);
  }
  const buf = fs.readFileSync(fullPath);
  const magic = buf.toString('utf8', 0, 4);
  const version = buf.readUInt32LE(4);
  if (magic !== 'glTF' || version !== 2) {
    throw new Error(`Invalid binary glTF header in ${filename}: ${magic} v${version}`);
  }

  // Parse embedded glTF JSON chunk directly to verify embedded PBR PNG textures
  const jsonChunkLength = buf.readUInt32LE(12);
  const gltfJson = JSON.parse(buf.toString('utf8', 20, 20 + jsonChunkLength));
  const embeddedImages = Array.isArray(gltfJson.images) ? gltfJson.images.length : 0;
  if (embeddedImages < 5) {
    throw new Error(
      `${filename}: expected >=5 embedded PBR PNG images, got ${embeddedImages}`,
    );
  }

  const loader = new GLTFLoader();
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

  const info = await new Promise((resolve, reject) => {
    loader.parse(
      ab,
      '',
      (gltf) => {
        let bones = 0;
        let skinned = 0;
        let headInverseY = 0;
        const materials = new Set();
        const nodeNames = new Set();
        gltf.scene.traverse((obj) => {
          if (obj.name) nodeNames.add(obj.name);
          if (obj.isBone) bones += 1;
          if (obj.isSkinnedMesh) {
            skinned += 1;
            const headIdx = obj.skeleton.bones.findIndex((b) => b.name === 'Head');
            if (headIdx >= 0 && obj.skeleton.boneInverses[headIdx]) {
              headInverseY = obj.skeleton.boneInverses[headIdx].elements[13];
            }
          }
          if (obj.material?.name) materials.add(obj.material.name);
        });
        resolve({
          bones,
          skinned,
          headInverseY,
          clips: gltf.animations.map((c) => c.name),
          materials,
          nodeNames,
        });
      },
      reject,
    );
  });

  if (info.bones !== 18) {
    throw new Error(`${filename}: expected 18 bones, got ${info.bones}`);
  }
  if (info.skinned < 8) {
    throw new Error(`${filename}: expected >=8 SkinnedMeshes, got ${info.skinned}`);
  }
  if (Math.abs(info.headInverseY + 1.5) > 0.05) {
    throw new Error(
      `${filename}: Head inverse bind matrix Y is ${info.headInverseY.toFixed(3)}, expected ~-1.500 (missing pre-bind updateMatrixWorld!)`,
    );
  }
  for (const clip of EXPECTED_CLIPS) {
    if (!info.clips.includes(clip)) {
      throw new Error(`${filename}: missing required skeletal clip "${clip}"`);
    }
  }
  for (const mat of EXPECTED_MATERIALS) {
    if (!info.materials.has(mat)) {
      throw new Error(`${filename}: missing required customizable material "${mat}"`);
    }
  }
  for (const grp of EXPECTED_MODULAR_GROUPS) {
    if (!info.nodeNames.has(grp)) {
      throw new Error(`${filename}: missing required modular group "${grp}"`);
    }
  }
  if (requireQuiver && !info.nodeNames.has('girl_quiver')) {
    throw new Error(`${filename}: missing required modular group "girl_quiver"`);
  }

  console.log(
    `OK ${filename}: ${buf.length} bytes, ${info.bones} bones, ${info.skinned} SkinnedMeshes, headInvY=${info.headInverseY.toFixed(2)}, embeddedTextures=${embeddedImages}, modularGroups=${EXPECTED_MODULAR_GROUPS.length}${requireQuiver ? '+quiver' : ''}, clips=[${info.clips.join(', ')}]`,
  );
}

async function main() {
  await verifyModel('guardian_girl.glb', true);
  await verifyModel('guardian_boy.glb', false);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
