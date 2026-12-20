/**
 * Zero-dependency Node.js procedural PBR PNG texture synthesizer for EcoRise 3D Guardians.
 *
 * Generates standard RGBA PNG buffers using Node's built-in `node:zlib` and exposes a
 * minimal Canvas-like image wrapper compatible with Three.js `GLTFExporter` in Node.js,
 * embedding real `image/png` textures directly into the binary `.glb` files.
 */

import zlib from 'node:zlib';
import * as THREE from 'three';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

export function encodeRgbaToPng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * (stride + 1);
    raw[rowOff] = 0; // Filter type 0 (None)
    rgba.copy
      ? rgba.copy(raw, rowOff + 1, y * stride, (y + 1) * stride)
      : raw.set(rgba.subarray(y * stride, (y + 1) * stride), rowOff + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Installs minimal DOM shims needed by Three.js GLTFExporter to export embedded PNG textures in Node.js.
 */
export function installNodeGltfShims() {
  if (typeof globalThis.ImageData === 'undefined') {
    globalThis.ImageData = class NodeImageData {
      constructor(dataOrWidth, widthOrHeight, maybeHeight) {
        if (dataOrWidth instanceof Uint8ClampedArray) {
          this.data = dataOrWidth;
          this.width = widthOrHeight;
          this.height = maybeHeight ?? dataOrWidth.length / (4 * widthOrHeight);
        } else {
          this.width = dataOrWidth;
          this.height = widthOrHeight;
          this.data = new Uint8ClampedArray(this.width * this.height * 4);
        }
      }
    };
  }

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

  if (typeof globalThis.document === 'undefined') {
    globalThis.document = {
      createElementNS(_ns, tag) {
        if (tag !== 'canvas') return {};
        return createVirtualCanvas();
      },
      createElement(tag) {
        if (tag !== 'canvas') return {};
        return createVirtualCanvas();
      },
    };
  }
}

function createVirtualCanvas() {
  const canvas = {
    width: 1,
    height: 1,
    _rgba: null,
    getContext(type) {
      if (type !== '2d') return null;
      return {
        canvas,
        translate() {},
        scale() {},
        putImageData(imgData) {
          canvas._rgba = Buffer.from(
            imgData.data.buffer,
            imgData.data.byteOffset,
            imgData.data.byteLength,
          );
        },
        drawImage(source) {
          if (source && source._rgba) {
            canvas.width = source.width;
            canvas.height = source.height;
            canvas._rgba = Buffer.from(source._rgba);
          } else if (source && source.data) {
            canvas.width = source.width;
            canvas.height = source.height;
            canvas._rgba = Buffer.from(
              source.data.buffer,
              source.data.byteOffset,
              source.data.byteLength,
            );
          }
        },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        },
      };
    },
    toBlob(callback, mimeType = 'image/png') {
      const rgba = canvas._rgba || Buffer.alloc(canvas.width * canvas.height * 4, 255);
      const png = encodeRgbaToPng(canvas.width, canvas.height, rgba);
      callback(new Blob([png], { type: mimeType }));
    },
    toDataURL(mimeType = 'image/png') {
      const rgba = canvas._rgba || Buffer.alloc(canvas.width * canvas.height * 4, 255);
      const png = encodeRgbaToPng(canvas.width, canvas.height, rgba);
      return `data:${mimeType};base64,${png.toString('base64')}`;
    },
  };
  return canvas;
}

function hash2d(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, y, seed = 1) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2d(xi, yi, seed);
  const b = hash2d(xi + 1, yi, seed);
  const c = hash2d(xi, yi + 1, seed);
  const d = hash2d(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, seed = 1, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += smoothNoise(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function makeTexture(name, width, height, painter, isColor = true) {
  const data = new Uint8ClampedArray(width * height * 4);
  painter(data, width, height);
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.name = name;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates all embedded PBR textures for stylized 3D Forest Guardians.
 * Textures meant for recolorable materials (skin, hair, cloak, linen) are balanced
 * around luminous neutral values so `mat.color` customization multiplies cleanly!
 */
export function createGuardianTextureSet(variant = 'boy') {
  // 1. Face & Skin PBR Map (white-balanced base so skinTone tints cleanly, with warm cheek blush + delicate freckles!)
  const skinMap = makeTexture(`tex_skin_${variant}`, 256, 256, (data, w, h) => {
    const freckles = [
      [0.44, 0.52, 0.009],
      [0.46, 0.54, 0.008],
      [0.42, 0.535, 0.007],
      [0.485, 0.515, 0.007],
      [0.515, 0.515, 0.007],
      [0.54, 0.54, 0.008],
      [0.56, 0.52, 0.009],
      [0.58, 0.535, 0.007],
      [0.45, 0.555, 0.006],
      [0.55, 0.555, 0.006],
    ];
    for (let y = 0; y < h; y += 1) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x += 1) {
        const u = x / (w - 1);
        const micro = (fbm(u * 18, v * 18, 11, 3) - 0.5) * 10;
        let r = 250 + micro;
        let g = 246 + micro;
        let b = 242 + micro;

        // Subtle warm blush on cheeks (mapped on front UV zone around u=0.5, v=0.55)
        const dCheekL = Math.hypot((u - 0.41) * 1.15, (v - 0.55) * 1.4);
        const dCheekR = Math.hypot((u - 0.59) * 1.15, (v - 0.55) * 1.4);
        const blush = Math.max(0, 1 - Math.min(dCheekL, dCheekR) / 0.11);
        r += blush * 5;
        g -= blush * 18;
        b -= blush * 20;

        // Subtle nose warmth
        const dNose = Math.hypot((u - 0.5) * 2.2, (v - 0.51) * 1.8);
        const noseWarm = Math.max(0, 1 - dNose / 0.09);
        g -= noseWarm * 8;
        b -= noseWarm * 10;

        // Delicate freckles across nose & upper cheeks
        for (const [fx, fy, fr] of freckles) {
          const df = Math.hypot(u - fx, v - fy);
          if (df < fr) {
            const k = (1 - df / fr) * 0.44;
            r -= k * 34;
            g -= k * 58;
            b -= k * 68;
          }
        }

        // Soft natural smiling mouth shading & subtle lip warmth (front UV around u=0.5, v=0.695)
        const mx = (u - 0.5) / 0.088;
        if (Math.abs(mx) <= 1.05) {
          const smileCurveY = 0.695 - (1 - mx * mx) * -0.012; // upward corners = friendly smile!
          const distMouthLine = Math.abs(v - smileCurveY);
          if (distMouthLine < 0.0085 && Math.abs(mx) <= 0.96) {
            const k = (1 - distMouthLine / 0.0085) * (1 - mx * mx * 0.35);
            r -= k * 82;
            g -= k * 110;
            b -= k * 108;
          }
          // Soft lower lip cushion warmth & chin shadow
          const distLowerLip = Math.hypot((u - 0.5) / 0.072, (v - 0.715) / 0.018);
          if (distLowerLip < 1) {
            const k = (1 - distLowerLip) * 0.55;
            r += k * 4;
            g -= k * 28;
            b -= k * 30;
          }
        }

        // Subtle soft shadow directly beneath nose tip (helps nose read clearly!)
        const dNoseShadow = Math.hypot((u - 0.5) / 0.042, (v - 0.618) / 0.016);
        if (dNoseShadow < 1) {
          const k = (1 - dNoseShadow) * 0.34;
          r -= k * 34;
          g -= k * 46;
          b -= k * 48;
        }

        const idx = (y * w + x) * 4;
        data[idx] = clampByte(r);
        data[idx + 1] = clampByte(g);
        data[idx + 2] = clampByte(b);
        data[idx + 3] = 255;
      }
    }
  });

  // 2. Expressive Hazel-Brown (Boy) or Forest-Green (Girl) Detailed Iris Texture
  const irisMap = makeTexture(`tex_iris_${variant}`, 128, 128, (data, w, h) => {
    const isBoy = variant === 'boy';
    for (let y = 0; y < h; y += 1) {
      const ny = (y / (h - 1)) * 2 - 1;
      for (let x = 0; x < w; x += 1) {
        const nx = (x / (w - 1)) * 2 - 1;
        const rDist = Math.hypot(nx, ny);
        const angle = Math.atan2(ny, nx);
        const fiber = 0.5 + 0.5 * Math.sin(angle * 22 + fbm(nx * 6, ny * 6, 77, 2) * 5);

        let r = 248;
        let g = 246;
        let b = 244;

        if (rDist < 0.94) {
          if (rDist > 0.78) {
            // Crisp dark limbal ring
            r = isBoy ? 42 : 34;
            g = isBoy ? 28 : 48;
            b = isBoy ? 18 : 26;
          } else if (rDist > 0.36) {
            // Rich hazel-brown radial fibers with warm golden inner ring
            const innerGlow = Math.max(0, 1 - (rDist - 0.36) / 0.24);
            if (isBoy) {
              r = 104 + fiber * 42 + innerGlow * 48;
              g = 68 + fiber * 30 + innerGlow * 34;
              b = 32 + fiber * 16 + innerGlow * 8;
            } else {
              r = 62 + fiber * 28 + innerGlow * 42;
              g = 116 + fiber * 38 + innerGlow * 32;
              b = 54 + fiber * 20;
            }
            // Subtle top-lid shadow for realistic depth
            if (ny < -0.1) {
              const shade = Math.min(0.42, (-ny - 0.1) * 0.55);
              r *= 1 - shade;
              g *= 1 - shade;
              b *= 1 - shade;
            }
          } else {
            // Deep dark pupil
            r = 22;
            g = 15;
            b = 12;
          }

          // Bright expressive dual specular catchlights
          const catch1 = Math.hypot(nx - 0.28, ny + 0.28);
          const catch2 = Math.hypot(nx + 0.26, ny - 0.26);
          if (catch1 < 0.16) {
            const k = 1 - catch1 / 0.16;
            r += (255 - r) * k;
            g += (255 - g) * k;
            b += (255 - b) * k;
          } else if (catch2 < 0.085) {
            const k = (1 - catch2 / 0.085) * 0.8;
            r += (255 - r) * k;
            g += (255 - g) * k;
            b += (255 - b) * k;
          }
        }

        const idx = (y * w + x) * 4;
        data[idx] = clampByte(r);
        data[idx + 1] = clampByte(g);
        data[idx + 2] = clampByte(b);
        data[idx + 3] = 255;
      }
    }
  });

  // 3. Weathered Forest-Moss Cloak Woven Fabric Texture (neutral high-key so cloakColor tints smoothly!)
  const cloakMap = makeTexture(`tex_cloak_${variant}`, 256, 256, (data, w, h) => {
    for (let y = 0; y < h; y += 1) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x += 1) {
        const u = x / (w - 1);
        const weave =
          ((Math.sin(x * 1.45) * 0.5 + 0.5) * 0.5 +
            (Math.sin(y * 1.45) * 0.5 + 0.5) * 0.5) *
          14;
        const mottle = (fbm(u * 9, v * 9, 42, 4) - 0.5) * 44;
        const hemWear = v > 0.78 ? (v - 0.78) * 95 * fbm(u * 16, v * 12, 91, 3) : 0;
        const base = 228 + weave + mottle - hemWear;
        const idx = (y * w + x) * 4;
        data[idx] = clampByte(base);
        data[idx + 1] = clampByte(base + 4);
        data[idx + 2] = clampByte(base - 4);
        data[idx + 3] = 255;
      }
    }
  });

  // 4. Woven Cream Linen Shirt Texture
  const linenMap = makeTexture(`tex_linen_${variant}`, 128, 128, (data, w, h) => {
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const weave =
          Math.sin(x * 1.8) * Math.cos(y * 1.8) * 7 +
          (fbm(x / 18, y / 18, 21, 3) - 0.5) * 16;
        const v = 240 + weave;
        const idx = (y * w + x) * 4;
        data[idx] = clampByte(v);
        data[idx + 1] = clampByte(v - 2);
        data[idx + 2] = clampByte(v - 6);
        data[idx + 3] = 255;
      }
    }
  });

  // 5. Rugged Grained Brown Leather Texture with subtle worn highlights
  const leatherMap = makeTexture(`tex_leather_${variant}`, 256, 256, (data, w, h) => {
    for (let y = 0; y < h; y += 1) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x += 1) {
        const u = x / (w - 1);
        const grain = (fbm(u * 26, v * 26, 63, 4) - 0.5) * 34;
        const crease = Math.sin(u * 14 + fbm(u * 5, v * 5, 19, 2) * 3) * 8;
        const base = 226 + grain + crease;
        const idx = (y * w + x) * 4;
        data[idx] = clampByte(base + 6);
        data[idx + 1] = clampByte(base - 2);
        data[idx + 2] = clampByte(base - 10);
        data[idx + 3] = 255;
      }
    }
  });

  // 6. Sculpted Longitudinal Hair Strand Texture (gives sculpted wavy clumps rich depth & highlights!)
  const hairMap = makeTexture(`tex_hair_${variant}`, 128, 256, (data, w, h) => {
    for (let y = 0; y < h; y += 1) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x += 1) {
        const u = x / (w - 1);
        const strand = Math.sin(u * Math.PI * 16 + Math.sin(v * Math.PI * 4) * 1.4) * 24;
        const fine = (fbm(u * 28, v * 6, 88, 3) - 0.5) * 28;
        // Subtle root darkening + mid-strand sheen (kept bright so dark chocolate tint stays rich, never black)
        const sheen = Math.exp(-Math.pow((v - 0.42) / 0.25, 2)) * 28;
        const base = 226 + strand * 0.85 + fine * 0.8 + sheen - (1 - v) * 10;
        const idx = (y * w + x) * 4;
        data[idx] = clampByte(base + 6);
        data[idx + 1] = clampByte(base);
        data[idx + 2] = clampByte(base - 8);
        data[idx + 3] = 255;
      }
    }
  });

  // 7. Natural Gnarled Wood Bark Texture for Ranger Staff
  const woodMap = makeTexture(`tex_wood_${variant}`, 128, 256, (data, w, h) => {
    for (let y = 0; y < h; y += 1) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x += 1) {
        const u = x / (w - 1);
        const bark =
          Math.sin(u * Math.PI * 12 + fbm(u * 6, v * 12, 105, 3) * 4.5) * 22 +
          (fbm(u * 14, v * 28, 109, 3) - 0.5) * 30;
        const idx = (y * w + x) * 4;
        data[idx] = clampByte(126 + bark);
        data[idx + 1] = clampByte(86 + bark * 0.72);
        data[idx + 2] = clampByte(52 + bark * 0.45);
        data[idx + 3] = 255;
      }
    }
  });

  return {
    skinMap,
    irisMap,
    cloakMap,
    linenMap,
    leatherMap,
    hairMap,
    woodMap,
  };
}
