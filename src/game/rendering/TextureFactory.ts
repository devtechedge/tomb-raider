import * as THREE from 'three';

export interface PBRMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface ProceduralTextureSet {
  basalt: PBRMaterialMaps;
  sandstone: PBRMaterialMaps;
  travertine: PBRMaterialMaps;
  verdigrisBronze: PBRMaterialMaps;
  polishedBrass: PBRMaterialMaps;
  timber: PBRMaterialMaps;
  mossyStone: PBRMaterialMaps;
  fabric: PBRMaterialMaps;
  inscriptions: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const i0 = ((ix % freq) + freq) % freq;
  const i1 = (i0 + 1) % freq;
  const j0 = ((iy % freq) + freq) % freq;
  const j1 = (j0 + 1) % freq;

  const a = hash2d(i0, j0, seed);
  const b = hash2d(i1, j0, seed);
  const c = hash2d(i0, j1, seed);
  const d = hash2d(i1, j1, seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += tileableNoise(u, v, freq, seed + i * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

function createNormalFromHeight(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[ym * size + x];
      const hU = height[yp * size + x];

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildRockSet(
  size: number,
  seed: number,
  baseRgb: [number, number, number],
  veinRgb: [number, number, number],
  creviceRgb: [number, number, number],
  strataFactor: number,
  baseRoughness: number,
  normalStrength: number,
  repeat: number,
  maxAniso: number,
  masonryBlocks = false
): PBRMaterialMaps {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * 4);
    const mortarY = masonryBlocks ? Math.abs(((v * 4) % 1) - 0.5) > 0.465 : false;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const offsetU = masonryBlocks ? (u + (row % 2) * 0.5) % 1 : u;
      const mortarX = masonryBlocks ? Math.abs(((offsetU * 2) % 1) - 0.5) > 0.478 : false;
      const isMortar = mortarX || mortarY;

      // Multi-scale granular noise (zero wavy zebra sine patterns)
      const nMacro = fbmTileable(u, v, 3, 3, seed);
      const nMid = fbmTileable(u, v, 8, 3, seed + 23);
      const nGrain = hash2d(x, y, seed + 97);

      // Subtle natural horizontal sedimentary bedding
      const strata = fbmTileable(u * 0.25, v, 4, 2, seed + 53);
      const blockTint = masonryBlocks ? (hash2d(Math.floor(offsetU * 2), row, seed + 131) - 0.5) * 0.14 : 0;

      const rawH =
        nMacro * 0.38 +
        nMid * 0.32 +
        strata * strataFactor * 0.3 +
        nGrain * 0.1 +
        blockTint;
      const h = isMortar ? rawH * 0.25 - 0.25 : rawH;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const t = Math.max(0, Math.min(1, rawH));
      const ao = isMortar ? 0.46 : 0.8 + t * 0.26 - (1 - nMid) * 0.14;
      const r = (baseRgb[0] * (1 - t * 0.28) + veinRgb[0] * t * 0.28) * ao + (isMortar ? creviceRgb[0] * 0.35 : 0);
      const g = (baseRgb[1] * (1 - t * 0.28) + veinRgb[1] * t * 0.28) * ao + (isMortar ? creviceRgb[1] * 0.35 : 0);
      const b = (baseRgb[2] * (1 - t * 0.28) + veinRgb[2] * t * 0.28) * ao + (isMortar ? creviceRgb[2] * 0.35 : 0);

      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      cImg.data[idx + 3] = 255;

      const roughVal = Math.max(
        0.32,
        Math.min(0.98, baseRoughness + (0.5 - nMid) * 0.18 + (isMortar ? 0.14 : 0) + (nGrain - 0.5) * 0.08)
      );
      const rg = Math.round(roughVal * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = createNormalFromHeight(heights, size, normalStrength);

  return {
    map: configureTexture(colorCanvas, true, repeat, repeat, maxAniso),
    normalMap: configureTexture(normalCanvas, false, repeat, repeat, maxAniso),
    roughnessMap: configureTexture(roughCanvas, false, repeat, repeat, maxAniso),
  };
}

function buildBronzeSet(
  size: number,
  seed: number,
  verdigrisAmount: number,
  maxAniso: number
): PBRMaterialMaps {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const brush = tileableNoise(u * 0.5, v * 12, 8, seed + 7);
      const patinaNoise = fbmTileable(u, v, 5, 4, seed + 99);
      const patina = Math.max(0, Math.min(1, (patinaNoise - (0.58 - verdigrisAmount * 0.35)) * 3.2));
      const bevelGrid = Math.abs(Math.sin(u * Math.PI * 4)) < 0.04 || Math.abs(Math.sin(v * Math.PI * 4)) < 0.04 ? 0.25 : 0;

      const h = 0.5 + brush * 0.14 - patina * 0.18 - bevelGrid * 0.5;
      heights[y * size + x] = h;

      // Brushed warm bronze vs oxidized verdigris teal-green
      const bronzeR = 192 + (brush - 0.5) * 32;
      const bronzeG = 148 + (brush - 0.5) * 26;
      const bronzeB = 78 + (brush - 0.5) * 18;

      const verdR = 72;
      const verdG = 132;
      const verdB = 114;

      const idx = (y * size + x) * 4;
      const seamAO = 1 - bevelGrid * 0.65;
      cImg.data[idx] = Math.round((bronzeR * (1 - patina) + verdR * patina) * seamAO);
      cImg.data[idx + 1] = Math.round((bronzeG * (1 - patina) + verdG * patina) * seamAO);
      cImg.data[idx + 2] = Math.round((bronzeB * (1 - patina) + verdB * patina) * seamAO);
      cImg.data[idx + 3] = 255;

      const rough = 0.24 + (1 - verdigrisAmount) * -0.05 + patina * 0.58 + brush * 0.08;
      const rg = Math.max(0, Math.min(255, Math.round(rough * 255)));
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = createNormalFromHeight(heights, size, 3.0);

  return {
    map: configureTexture(colorCanvas, true, 1, 1, maxAniso),
    normalMap: configureTexture(normalCanvas, false, 1, 1, maxAniso),
    roughnessMap: configureTexture(roughCanvas, false, 1, 1, maxAniso),
  };
}

function buildTimberSet(size: number, seed: number, maxAniso: number): PBRMaterialMaps {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plank = Math.floor(v * 6);
    const seam = Math.abs((v * 6) % 1) < 0.04 ? 1 : 0;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = fbmTileable(u + plank * 0.37, v * 5, 4, 4, seed + plank * 7);
      const ring = Math.sin((v * 34 + grain * 5.2) * Math.PI) * 0.5 + 0.5;
      const h = (ring * 0.45 + grain * 0.55) * (1 - seam * 0.7);
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const tone = 0.65 + grain * 0.35 - seam * 0.45;
      cImg.data[idx] = Math.round((108 + ring * 26) * tone);
      cImg.data[idx + 1] = Math.round((78 + ring * 20) * tone);
      cImg.data[idx + 2] = Math.round((52 + ring * 14) * tone);
      cImg.data[idx + 3] = 255;

      const rg = Math.round(Math.max(0.55, Math.min(0.95, 0.78 + (1 - ring) * 0.14)) * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalCanvas = createNormalFromHeight(heights, size, 3.2);
  return {
    map: configureTexture(colorCanvas, true, 1, 1, maxAniso),
    normalMap: configureTexture(normalCanvas, false, 1, 1, maxAniso),
    roughnessMap: configureTexture(roughCanvas, false, 1, 1, maxAniso),
  };
}

function buildWaterNormal(size: number, maxAniso: number): THREE.CanvasTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = fbmTileable(u, v, 6, 3, 211);
      const w2 = Math.sin((u * 8 + v * 5) * Math.PI * 2 + w1 * 3.0) * 0.5 + 0.5;
      heights[y * size + x] = w1 * 0.6 + w2 * 0.4;
    }
  }
  const normalCanvas = createNormalFromHeight(heights, size, 2.2);
  return configureTexture(normalCanvas, false, 4, 4, maxAniso);
}

function buildInscriptionTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c4a678';
  ctx.fillRect(0, 0, size, size);

  // Subtle stone grain
  for (let i = 0; i < 600; i++) {
    const x = hash2d(i, 1, 12) * size;
    const y = hash2d(i, 2, 12) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65,50,36,0.14)' : 'rgba(240,224,190,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Carved astrolabe geometry
  ctx.strokeStyle = '#533f28';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, size - 28, size - 28);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(size / 2 + Math.cos(a) * 46, size / 2 + Math.sin(a) * 46);
    ctx.lineTo(size / 2 + Math.cos(a) * 74, size / 2 + Math.sin(a) * 74);
    ctx.stroke();
  }
  // Golden center sun glyph
  ctx.fillStyle = '#9a7335';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 14, 0, Math.PI * 2);
  ctx.fill();

  return configureTexture(canvas, true, 1, 1, maxAniso);
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 7, 10, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 7, 10, 0.30)');
  grad.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSparkSprite(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
  grad.addColorStop(0.35, 'rgba(245, 198, 120, 0.78)');
  grad.addColorStop(1, 'rgba(245, 198, 120, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextureSet(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): ProceduralTextureSet {
  const size = isSoftwareGl ? 128 : 256;
  const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const basalt = buildRockSet(
    size,
    11,
    [54, 52, 54],
    [78, 72, 68],
    [18, 16, 17],
    0.3,
    0.88,
    3.4,
    2,
    maxAniso,
    false
  );

  const sandstone = buildRockSet(
    size,
    29,
    [128, 92, 60],
    [164, 122, 82],
    [56, 36, 22],
    0.45,
    0.9,
    3.0,
    3,
    maxAniso,
    false
  );

  const travertine = buildRockSet(
    size,
    53,
    [152, 134, 108],
    [184, 166, 138],
    [68, 56, 42],
    0.22,
    0.78,
    2.8,
    2,
    maxAniso,
    true
  );

  const mossyStone = buildRockSet(
    size,
    77,
    [48, 62, 56],
    [70, 96, 76],
    [16, 22, 20],
    0.25,
    0.72,
    3.6,
    2,
    maxAniso,
    false
  );

  const verdigrisBronze = buildBronzeSet(size, 101, 0.72, maxAniso);
  const polishedBrass = buildBronzeSet(size, 131, 0.14, maxAniso);
  const timber = buildTimberSet(size, 149, maxAniso);
  const fabric = buildRockSet(
    size,
    181,
    [110, 104, 86],
    [138, 130, 108],
    [54, 50, 42],
    0.15,
    0.94,
    1.8,
    2,
    maxAniso
  );

  const inscriptions = buildInscriptionTexture(maxAniso);
  const waterNormal = buildWaterNormal(size, maxAniso);
  const contactShadow = buildContactShadowTexture();
  const sparkSprite = buildSparkSprite();

  const dispose = () => {
    const sets = [basalt, sandstone, travertine, mossyStone, verdigrisBronze, polishedBrass, timber, fabric];
    for (const s of sets) {
      s.map.dispose();
      s.normalMap.dispose();
      s.roughnessMap.dispose();
    }
    inscriptions.dispose();
    waterNormal.dispose();
    contactShadow.dispose();
    sparkSprite.dispose();
  };

  return {
    basalt,
    sandstone,
    travertine,
    verdigrisBronze,
    polishedBrass,
    timber,
    mossyStone,
    fabric,
    inscriptions,
    waterNormal,
    contactShadow,
    sparkSprite,
    dispose,
  };
}
