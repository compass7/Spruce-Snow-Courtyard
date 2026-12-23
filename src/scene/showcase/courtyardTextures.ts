import * as THREE from 'three';

interface WoodMapPair {
  map: THREE.Texture;
  normalMap: THREE.Texture;
}

let cachedWoodVertical: WoodMapPair | null = null;
let cachedWoodHorizontal: WoodMapPair | null = null;
let cachedWoodSlat: WoodMapPair | null = null;
let cachedSnowBundle: WoodMapPair | null = null;
let cachedDarkLogBundle: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedBarkTex: THREE.CanvasTexture | null = null;
let cachedDarkSpruceTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedForestSpruceTex: THREE.CanvasTexture | null = null;

const texLoader = new THREE.TextureLoader();

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function loadRawCedar(): WoodMapPair {
  const map = texLoader.load(`${import.meta.env.BASE_URL}textures/courtyard-cedar-wood.jpg`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = texLoader.load(`${import.meta.env.BASE_URL}textures/courtyard-cedar-normal.jpg`);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = 8;

  return { map, normalMap };
}

/**
 * Directional-grain 1024x1024 photorealistic warm honey-amber cedar wood PBR maps:
 * - 'vertical': for posts & columns (grain runs vertically)
 * - 'horizontal': rotated 90° so grain runs smoothly ALONG horizontal rails, beams & table planks (never cross-striped!)
 * - 'slat': zoomed single-board grain for diagonal fence slats & rafters
 */
export function getDirectionalWoodTextures(
  orientation: 'vertical' | 'horizontal' | 'slat' = 'vertical',
): WoodMapPair {
  if (orientation === 'vertical') {
    if (!cachedWoodVertical) {
      const base = loadRawCedar();
      base.map.repeat.set(0.35, 1.0);
      base.normalMap.repeat.set(0.35, 1.0);
      cachedWoodVertical = base;
    }
    return cachedWoodVertical;
  }

  if (orientation === 'horizontal') {
    if (!cachedWoodHorizontal) {
      const base = loadRawCedar();
      base.map.center.set(0.5, 0.5);
      base.map.rotation = Math.PI / 2;
      base.map.repeat.set(0.28, 1.4);
      base.normalMap.center.set(0.5, 0.5);
      base.normalMap.rotation = Math.PI / 2;
      base.normalMap.repeat.set(0.28, 1.4);
      cachedWoodHorizontal = base;
    }
    return cachedWoodHorizontal;
  }

  if (!cachedWoodSlat) {
    const base = loadRawCedar();
    base.map.repeat.set(0.18, 0.85);
    base.map.offset.set(0.22, 0.0);
    base.normalMap.repeat.set(0.18, 0.85);
    base.normalMap.offset.set(0.22, 0.0);
    cachedWoodSlat = base;
  }
  return cachedWoodSlat;
}

/** Backwards-compatible alias */
export function getWarmWoodTextures(): WoodMapPair {
  return getDirectionalWoodTextures('vertical');
}

let powder: THREE.DataTexture | undefined;
let wool: THREE.DataTexture | undefined;

// Tile eight rows of interlocking stitches. Mipmaps soften the yarn at village scale.
export function getWoolTexture() {
  if (wool) return wool;
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const random = seeded(1225);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x % 16) / 16 - 0.5, v = (y % 16) / 16;
      const loop = Math.sin(2 * Math.PI * (v - 0.83 * Math.abs(u)));
      const strand = Math.sin(2 * Math.PI * Math.abs(u));
      const value = 161 + 55 * strand + 26 * loop + 13 * random();
      pixels.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  wool = new THREE.DataTexture(pixels, size, size);
  wool.wrapS = wool.wrapT = THREE.RepeatWrapping;
  wool.generateMipmaps = true;
  wool.magFilter = THREE.LinearFilter;
  wool.minFilter = THREE.LinearMipmapLinearFilter;
  wool.needsUpdate = true;
  return wool;
}

// A seamless bed of overlapping clumps. Bake the gradients and the light
// trapped between grains so the powder stays visible in diffuse skylight.
export function getLoosePowder() {
  if (powder) return powder;
  const size = 256;
  const rng = seeded(75219);
  const index = (x: number, y: number) => (x & (size - 1)) + (y & (size - 1)) * size;
  const bed = new Float32Array(size * size);
  for (const [count, radius, strength] of [[850, 11, 0.34], [6500, 4, 0.31], [27000, 1.75, 0.27]]) {
    for (let i = 0; i < count; i++) {
      const cx = rng() * size, cy = rng() * size;
      const r = radius * (0.55 + 0.62 * rng());
      const a = strength * (0.56 + 0.64 * rng());
      for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
        for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
          const b = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
          if (b > 0) bed[index(x, y)] += a * b * b;
        }
      }
    }
  }
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = index(x, y);
      pixels[k * 4] = 128 + 183 * (bed[index(x - 1, y)] - bed[index(x + 1, y)]);
      pixels[k * 4 + 1] = 128 + 183 * (bed[index(x, y - 1)] - bed[index(x, y + 1)]);
      pixels[k * 4 + 2] = 34 + 99 * bed[k];
      pixels[k * 4 + 3] = rng() * 255;
    }
  }
  powder = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
  powder.generateMipmaps = true;
  powder.minFilter = THREE.LinearMipmapLinearFilter;
  powder.magFilter = THREE.LinearFilter;
  powder.wrapS = powder.wrapT = THREE.RepeatWrapping;
  powder.anisotropy = 4;
  powder.needsUpdate = true;
  return powder;
}

/**
 * Loads the generated 1024x1024 photorealistic powdery winter snow PBR map + normal map.
 */
export function getSnowPBRTextures(): WoodMapPair {
  if (cachedSnowBundle) return cachedSnowBundle;

  const map = texLoader.load(`${import.meta.env.BASE_URL}textures/courtyard-snow-pbr.jpg`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  // Only the bough material uses UV transforms. Powder on the ground and
  // structures samples by position, so it can share the same texture source.
  map.repeat.set(1.4, 1.4);
  map.anisotropy = 8;

  const normalMap = texLoader.load(`${import.meta.env.BASE_URL}textures/courtyard-snow-normal.jpg`);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(1.4, 1.4);
  normalMap.anisotropy = 8;

  cachedSnowBundle = { map, normalMap };
  return cachedSnowBundle;
}

/**
 * LAYER 1 FOLIAGE TEXTURE (1024x1024):
 * Pure, rich, DEEP DARK VELVETY NORWAY SPRUCE evergreen needles (ZERO grey-white paint wash!).
 * Designed to pair with our sculpted 3D Snow-Mantle Blanket layer so the Hero Christmas Spruce
 * and Left Companion Spruce exhibit the dramatic dark-emerald vs. bright-white snow contrast
 * seen in Concept 01 & Concept 02!
 */
export function getDarkEvergreenBoughTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (cachedDarkSpruceTex) return cachedDarkSpruceTex;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rng = seeded(20261229);
  ctx.clearRect(0, 0, size, size);
  bCtx.fillStyle = '#000000';
  bCtx.fillRect(0, 0, size, size);

  const drawDarkTwig = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    density: number,
    shadeBias: number,
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    // Rich dark woody central twig
    ctx.strokeStyle = '#1e140d';
    ctx.lineWidth = Math.max(3, width * 0.085);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    const steps = Math.max(28, Math.floor(len * density));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bx = x0 + dx * t;
      const by = y0 + dy * t;
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const nLen = width * (0.28 + 0.78 * env) * (0.74 + rng() * 0.52);

      for (let side = -1; side <= 1; side += 2) {
        for (let sub = 0; sub < 2; sub++) {
          const spread = side * (0.34 + rng() * 0.7);
          const nAng = ang + spread;
          const nx = bx + Math.cos(nAng) * nLen * (sub === 0 ? 1.0 : 0.7);
          const ny = by + Math.sin(nAng) * nLen * (sub === 0 ? 1.0 : 0.7);

          // Deep velvety dark Nordic spruce emerald palette (rich contrast against white snow mantles!)
          const shade = 0.42 + t * 0.34 + shadeBias * 0.24 + (rng() - 0.5) * 0.22;
          const r = Math.round(Math.min(255, Math.max(4, 11 * shade + 4)));
          const g = Math.round(Math.min(255, Math.max(12, 42 * shade + 8)));
          const b = Math.round(Math.min(255, Math.max(8, 22 * shade + 5)));

          ctx.strokeStyle = `rgb(${r},${g},${b})`;
          ctx.lineWidth = 2.8 + rng() * 2.8;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          bCtx.strokeStyle = `rgba(${Math.round(115 + t * 70)},${Math.round(115 + t * 70)},${Math.round(115 + t * 70)},0.85)`;
          bCtx.lineWidth = 2.6;
          bCtx.beginPath();
          bCtx.moveTo(bx, by);
          bCtx.lineTo(nx, ny);
          bCtx.stroke();
        }
      }
    }

    // Ultra-delicate crisp ice-frost ONLY on the very outermost 15% needle tips
    const frostCount = Math.floor(len * 0.08);
    for (let f = 0; f < frostCount; f++) {
      const t = 0.25 + rng() * 0.72;
      const bx = x0 + dx * t;
      const by = y0 + dy * t;
      const side = rng() > 0.5 ? 1 : -1;
      const spread = side * (0.36 + rng() * 0.65);
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const fLen = width * (0.65 + rng() * 0.32) * env;
      ctx.strokeStyle = `rgba(220, 234, 248, ${0.28 + rng() * 0.32})`;
      ctx.lineWidth = 1.8 + rng() * 1.6;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(ang + spread) * fLen * 0.68, by + Math.sin(ang + spread) * fLen * 0.68);
      ctx.lineTo(bx + Math.cos(ang + spread) * fLen, by + Math.sin(ang + spread) * fLen);
      ctx.stroke();
    }
  };

  const cx = size * 0.5;
  const baseY = size * 0.95;
  const tipY = size * 0.06;

  // Deep shadow under-frond for solid lush core
  drawDarkTwig(cx, baseY, cx, tipY, 168, 0.36, -0.38);

  const shoots = [
    { t: 0.12, len: 390, ang: -0.84, w: 124 },
    { t: 0.14, len: 382, ang: 0.82, w: 124 },
    { t: 0.26, len: 374, ang: -0.78, w: 118 },
    { t: 0.28, len: 368, ang: 0.76, w: 118 },
    { t: 0.41, len: 342, ang: -0.70, w: 110 },
    { t: 0.43, len: 334, ang: 0.69, w: 110 },
    { t: 0.56, len: 286, ang: -0.62, w: 96 },
    { t: 0.58, len: 278, ang: 0.60, w: 96 },
    { t: 0.71, len: 212, ang: -0.52, w: 80 },
    { t: 0.73, len: 204, ang: 0.52, w: 80 },
    { t: 0.84, len: 132, ang: -0.40, w: 62 },
    { t: 0.85, len: 128, ang: 0.40, w: 62 },
  ];

  for (const sh of shoots) {
    const sy = baseY + (tipY - baseY) * sh.t;
    const dirAng = -Math.PI / 2 + sh.ang;
    const ex = cx + Math.cos(dirAng) * sh.len;
    const ey = sy + Math.sin(dirAng) * sh.len;
    drawDarkTwig(cx, sy, ex, ey, sh.w, 0.32, 0.08);
  }

  drawDarkTwig(cx, baseY - 16, cx, tipY, 142, 0.38, 0.24);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  cachedDarkSpruceTex = { map, bumpMap };
  return cachedDarkSpruceTex;
}

/**
 * Balanced snow-dusted dark-evergreen frond texture for the encircling distant forest treeline
 * (keeps background forest lush and crisp in a single draw call).
 */
export function getForestSpruceBoughTexture(): THREE.CanvasTexture {
  if (cachedForestSpruceTex) return cachedForestSpruceTex;

  const base = getDarkEvergreenBoughTextures().map.image as HTMLCanvasElement;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(base, 0, 0, size, size);

  // Add subtle natural snow dusting across upper-outer branch tips for distant forest realism
  // Read the pixel buffer ONCE instead of 65 synchronous GPU->CPU getImageData() stalls.
  const imgData = ctx.getImageData(0, 0, size, size).data;
  const rng = seeded(66199);
  const cx = size * 0.5;
  for (let i = 0; i < 65; i++) {
    const t = 0.08 + rng() * 0.72;
    const spread = (1 - Math.abs(t - 0.48)) * 165;
    const x = cx + (rng() - 0.5) * spread * 1.5;
    const y = size * (0.1 + t * 0.78);
    const px = Math.floor(Math.max(0, Math.min(size - 1, x)));
    const py = Math.floor(Math.max(0, Math.min(size - 1, y)));
    if (imgData[(py * size + px) * 4 + 3] > 140) {
      const r = 8 + rng() * 18;
      ctx.fillStyle = `rgba(222, 235, 252, ${0.42 + rng() * 0.38})`;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.15, r * 0.65, (rng() - 0.5) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedForestSpruceTex = tex;
  return tex;
}

/**
 * Darker weathered alpine log-cabin timber texture for background snow chalets.
 */
export function getDarkLogTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedDarkLogBundle) return cachedDarkLogBundle;

  const w = 512;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rng = seeded(41109);
  cCtx.fillStyle = '#261b14';
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const logCount = 11;
  const logH = h / logCount;
  for (let i = 0; i < logCount; i++) {
    const y = i * logH;
    const g = cCtx.createLinearGradient(0, y, 0, y + logH);
    const tint = (rng() - 0.5) * 10;
    g.addColorStop(0, `rgb(${24 + tint}, ${17 + tint * 0.7}, ${13 + tint * 0.5})`);
    g.addColorStop(0.45, `rgb(${54 + tint}, ${39 + tint * 0.7}, ${28 + tint * 0.5})`);
    g.addColorStop(0.88, `rgb(${32 + tint}, ${22 + tint * 0.7}, ${16 + tint * 0.5})`);
    g.addColorStop(1, '#120a07');
    cCtx.fillStyle = g;
    cCtx.fillRect(0, y, w, logH);

    const bg = bCtx.createLinearGradient(0, y, 0, y + logH);
    bg.addColorStop(0, '#252525');
    bg.addColorStop(0.5, '#ededed');
    bg.addColorStop(1, '#181818');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, y, w, logH);
  }

  for (let i = 0; i < 240; i++) {
    const y = rng() * h;
    cCtx.strokeStyle = `rgba(14, 9, 6, ${0.22 + rng() * 0.22})`;
    cCtx.lineWidth = 1 + rng() * 2;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(w, y + (rng() - 0.5) * 5);
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  cachedDarkLogBundle = { map, bumpMap };
  return cachedDarkLogBundle;
}

/**
 * Rough spruce bark texture for visible lower tree trunks.
 */
export function getBarkTexture(): THREE.CanvasTexture {
  if (cachedBarkTex) return cachedBarkTex;

  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = seeded(99103);

  ctx.fillStyle = '#241912';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 360; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const rw = 2 + rng() * 6;
    const rh = 12 + rng() * 36;
    ctx.fillStyle = rng() > 0.45 ? 'rgba(12, 8, 5, 0.65)' : 'rgba(66, 48, 34, 0.36)';
    ctx.fillRect(x, y, rw, rh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedBarkTex = tex;
  return tex;
}
