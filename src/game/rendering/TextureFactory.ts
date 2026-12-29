import * as THREE from 'three';

export interface PBRMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
}

export interface ProceduralTextureSet {
  basalt: PBRMaterialMaps;
  sandstone: PBRMaterialMaps;
  travertine: PBRMaterialMaps;
  flutedStone: PBRMaterialMaps;
  verdigrisBronze: PBRMaterialMaps;
  polishedBrass: PBRMaterialMaps;
  timber: PBRMaterialMaps;
  mossyStone: PBRMaterialMaps;
  fabric: PBRMaterialMaps;
  ripstop: PBRMaterialMaps;
  twill: PBRMaterialMaps;
  ribbedCotton: PBRMaterialMaps;
  linen: PBRMaterialMaps;
  leather: PBRMaterialMaps;
  inscriptions: THREE.CanvasTexture;
  astrolabeDial: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Scales box UVs to real-world meters so masonry blocks, stone grain,
 * and basalt strata never stretch on tall pillars or wide cliff walls.
 */
export function scaleBoxUVs(
  geometry: THREE.BoxGeometry,
  width: number,
  height: number,
  depth: number,
  tileMeters = 3.2
): THREE.BoxGeometry {
  const uv = geometry.attributes.uv;
  const scales: [number, number][] = [
    [depth / tileMeters, height / tileMeters], // +X
    [depth / tileMeters, height / tileMeters], // -X
    [width / tileMeters, depth / tileMeters],  // +Y
    [width / tileMeters, depth / tileMeters],  // -Y
    [width / tileMeters, height / tileMeters], // +Z
    [width / tileMeters, height / tileMeters], // -Z
  ];
  for (let face = 0; face < 6; face++) {
    const [su, sv] = scales[face];
    for (let i = 0; i < 4; i++) {
      const idx = face * 4 + i;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geometry;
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

function ridgedFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let value = 0;
  let amp = 0.55;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(tileableNoise(u, v, freq, seed + i * 31) * 2 - 1);
    value += n * n * amp;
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

/**
 * Generates a tileable cavity Ambient Occlusion map from the height field by comparing
 * each texel against a small neighborhood mean so crevices, mortar joints, and flutes darken.
 */
function createAoFromHeight(height: Float32Array, size: number, strength = 1.65): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const step = Math.max(1, Math.floor(size / 128));

  for (let y = 0; y < size; y++) {
    const ym = (y - step + size) % size;
    const yp = (y + step) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - step + size) % size;
      const xp = (x + step) % size;
      const h = height[y * size + x];
      const avg =
        (height[y * size + xm] +
          height[y * size + xp] +
          height[ym * size + x] +
          height[yp * size + x]) *
        0.25;
      const cavity = Math.max(0, avg - h);
      const ao = Math.max(0.28, Math.min(1.0, 1.0 - cavity * strength));
      const v = Math.round(ao * 255);
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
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

function buildBasaltSet(size: number, maxAniso: number): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Angular volcanic fracture ridges + columnar vertical cleavage + desert dust pockets
      const fractures = ridgedFbm(u, v, 4, 4, 17);
      const fine = fbmTileable(u, v, 12, 3, 61);
      const verticalJoint = Math.pow(1 - Math.abs(Math.sin(u * Math.PI * 6 + fine * 0.45)), 14);
      const dustMask = Math.max(0, Math.min(1, (fbmTileable(u, v, 5, 3, 143) - 0.56) * 3.0)) * (1 - fractures * 0.55);
      const pit = hash2d(x, y, 211) < 0.08 ? -0.18 : 0;
      const grain = (hash2d(x, y, 97) - 0.5) * 0.08;

      const h = fractures * 0.48 + fine * 0.32 - verticalJoint * 0.38 + pit + grain;
      heights[y * size + x] = h;

      const ao = Math.max(0.28, 0.72 + fractures * 0.25 - verticalJoint * 0.52 + pit * 0.7);
      const warmDustR = 132;
      const warmDustG = 104;
      const warmDustB = 76;
      const baseR = (44 + fine * 26 + fractures * 18) * ao;
      const baseG = (42 + fine * 24 + fractures * 16) * ao;
      const baseB = (44 + fine * 22 + fractures * 15) * ao;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, Math.round(baseR * (1 - dustMask * 0.48) + warmDustR * dustMask * 0.48)));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, Math.round(baseG * (1 - dustMask * 0.48) + warmDustG * dustMask * 0.48)));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, Math.round(baseB * (1 - dustMask * 0.48) + warmDustB * dustMask * 0.48)));
      cImg.data[idx + 3] = 255;

      const rough = Math.max(0.45, Math.min(0.98, 0.78 + dustMask * 0.18 - fractures * 0.14 + verticalJoint * 0.16));
      const rg = Math.round(rough * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const nCan = createNormalFromHeight(heights, size, 4.4);
  const aoCan = createAoFromHeight(heights, size, 1.8);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(nCan, false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
    aoMap: configureTexture(aoCan, false, 1, 1, maxAniso),
  };
}

function buildSandstoneSet(size: number, maxAniso: number): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Subtle desert wind ripples + fine silica grain + pebble flecks
      const macro = fbmTileable(u, v, 3, 3, 31);
      const mid = fbmTileable(u, v, 8, 3, 83);
      const ripple = Math.sin((v * 14 + macro * 1.4 + u * 1.0) * Math.PI * 2) * 0.5 + 0.5;
      const sandGrain = (hash2d(x, y, 47) - 0.5) * 0.14;
      const pebble = hash2d(Math.floor(x / 3), Math.floor(y / 3), 173) > 0.965 ? 0.28 : 0;

      const h = macro * 0.3 + mid * 0.26 + ripple * 0.22 + sandGrain + pebble;
      heights[y * size + x] = h;

      const t = Math.max(0, Math.min(1, macro * 0.5 + ripple * 0.32 + mid * 0.18));
      const idx = (y * size + x) * 4;
      const r = (122 + t * 56 + sandGrain * 45) * (pebble > 0 ? 0.72 : 1);
      const g = (86 + t * 44 + sandGrain * 34) * (pebble > 0 ? 0.72 : 1);
      const b = (56 + t * 30 + sandGrain * 22) * (pebble > 0 ? 0.72 : 1);
      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      cImg.data[idx + 3] = 255;

      const rough = Math.max(0.65, Math.min(0.98, 0.88 - pebble * 0.35 + (0.5 - ripple) * 0.08));
      const rg = Math.round(rough * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const nCan = createNormalFromHeight(heights, size, 3.2);
  const aoCan = createAoFromHeight(heights, size, 1.25);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(nCan, false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
    aoMap: configureTexture(aoCan, false, 1, 1, maxAniso),
  };
}

function buildAshlarTravertineSet(size: number, maxAniso: number, fluted = false): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  const rows = 4;
  const cols = 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const rv = (v * rows) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const offsetU = fluted ? u : (u + (row % 2) * 0.5) % 1;
      const col = Math.floor(offsetU * cols);
      const ru = (offsetU * cols) % 1;

      const bevelDist = fluted
        ? Math.min(rv, 1 - rv)
        : Math.min(Math.min(ru, 1 - ru), Math.min(rv, 1 - rv));
      const isMortar = bevelDist < 0.028;
      const isEdgeBevel = bevelDist < 0.075 && !isMortar;

      const n1 = fbmTileable(u, v, 4, 4, fluted ? 109 : 53);
      const n2 = fbmTileable(u, v, 10, 3, fluted ? 163 : 91);
      const fluteGroove = fluted ? Math.pow(Math.abs(Math.sin(u * Math.PI * 10)), 0.7) * 0.34 : 0;
      const blockVar = (hash2d(col, row, 137) - 0.5) * 0.16;
      const chipNoise = fbmTileable(u, v, 16, 2, 223);
      const edgeWear = isEdgeBevel ? (0.5 - chipNoise) * 0.28 : 0;
      const sandSeam = isMortar ? 1 : isEdgeBevel ? 0.35 : 0;
      const grain = (hash2d(x, y, 71) - 0.5) * 0.06;

      const h = (isMortar ? -0.35 : 0.45 + n1 * 0.22 + n2 * 0.16 + blockVar + edgeWear + grain) - fluteGroove;
      heights[y * size + x] = h;

      const blockAO = isMortar ? 0.38 : isEdgeBevel ? 0.78 + bevelDist * 2.2 : 0.94;
      const pitDark = n2 < 0.32 ? 0.88 : 1;
      const fluteShade = fluted ? 0.76 + (1 - fluteGroove) * 0.26 : 1;
      const wearTint = blockAO * pitDark * fluteShade;

      const idx = (y * size + x) * 4;
      const baseR = (158 + n1 * 34 + blockVar * 55) * wearTint;
      const baseG = (138 + n1 * 30 + blockVar * 46) * wearTint;
      const baseB = (110 + n1 * 24 + blockVar * 34) * wearTint;

      // Subtle golden sand settled inside deep joints
      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(baseR * (1 - sandSeam * 0.35) + 98 * sandSeam * 0.35)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG * (1 - sandSeam * 0.35) + 76 * sandSeam * 0.35)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB * (1 - sandSeam * 0.35) + 52 * sandSeam * 0.35)));
      cImg.data[idx + 3] = 255;

      const rough = Math.max(0.42, Math.min(0.96, 0.68 + sandSeam * 0.26 + (0.5 - n2) * 0.16));
      const rg = Math.round(rough * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const nCan = createNormalFromHeight(heights, size, fluted ? 5.2 : 4.1);
  const aoCan = createAoFromHeight(heights, size, fluted ? 2.1 : 1.75);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(nCan, false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
    aoMap: configureTexture(aoCan, false, 1, 1, maxAniso),
  };
}

function buildMossyStoneSet(size: number, maxAniso: number): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const frac = ridgedFbm(u, v, 5, 3, 77);
      const mossNoise = fbmTileable(u, v, 6, 4, 151);
      const moss = Math.max(0, Math.min(1, (mossNoise - 0.44) * 3.4));
      const grain = (hash2d(x, y, 33) - 0.5) * 0.08;
      heights[y * size + x] = frac * 0.55 + moss * 0.28 + grain;

      const stoneR = 46 + frac * 28;
      const stoneG = 52 + frac * 30;
      const stoneB = 54 + frac * 28;
      const mossR = 46 + mossNoise * 24;
      const mossG = 82 + mossNoise * 38;
      const mossB = 56 + mossNoise * 22;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.round(stoneR * (1 - moss) + mossR * moss);
      cImg.data[idx + 1] = Math.round(stoneG * (1 - moss) + mossG * moss);
      cImg.data[idx + 2] = Math.round(stoneB * (1 - moss) + mossB * moss);
      cImg.data[idx + 3] = 255;

      // Wet dark stone is glossy (low roughness) vs velvety matte moss
      const rough = Math.max(0.28, Math.min(0.95, 0.42 * (1 - moss) + 0.9 * moss));
      const rg = Math.round(rough * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(createNormalFromHeight(heights, size, 4.0), false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
    aoMap: configureTexture(createAoFromHeight(heights, size, 1.7), false, 1, 1, maxAniso),
  };
}

function buildBronzeSet(size: number, seed: number, verdigrisAmount: number, maxAniso: number): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const brush = tileableNoise(u * 0.5, v * 14, 10, seed + 7);
      const patinaNoise = fbmTileable(u, v, 5, 4, seed + 99);
      const seamU = Math.min((u * 2) % 1, 1 - ((u * 2) % 1));
      const seamV = Math.min((v * 2) % 1, 1 - ((v * 2) % 1));
      const seam = seamU < 0.025 || seamV < 0.025 ? 1 : 0;

      // Rivet heads near panel corners
      const rx = ((u * 8) % 1) - 0.5;
      const ry = ((v * 8) % 1) - 0.5;
      const nearEdge = seamU < 0.09 || seamV < 0.09;
      const rivet = nearEdge && rx * rx + ry * ry < 0.032 ? 1 : 0;

      const patina = Math.max(0, Math.min(1, (patinaNoise + seam * 0.32 - (0.58 - verdigrisAmount * 0.38)) * 3.0));
      const h = 0.5 + brush * 0.14 - patina * 0.12 - seam * 0.45 + rivet * 0.38;
      heights[y * size + x] = h;

      const bronzeR = 198 + (brush - 0.5) * 34;
      const bronzeG = 152 + (brush - 0.5) * 28;
      const bronzeB = 82 + (brush - 0.5) * 18;
      const verdR = 64;
      const verdG = 128;
      const verdB = 110;

      const idx = (y * size + x) * 4;
      const ao = seam ? 0.45 : rivet ? 1.08 : 1.0;
      cImg.data[idx] = Math.min(255, Math.round((bronzeR * (1 - patina) + verdR * patina) * ao));
      cImg.data[idx + 1] = Math.min(255, Math.round((bronzeG * (1 - patina) + verdG * patina) * ao));
      cImg.data[idx + 2] = Math.min(255, Math.round((bronzeB * (1 - patina) + verdB * patina) * ao));
      cImg.data[idx + 3] = 255;

      const rough = Math.max(0.14, Math.min(0.95, 0.22 + patina * 0.6 + seam * 0.2));
      const rg = Math.round(rough * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(createNormalFromHeight(heights, size, 3.6), false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
    aoMap: configureTexture(createAoFromHeight(heights, size, 1.9), false, 1, 1, maxAniso),
  };
}

function buildTimberSet(size: number, maxAniso: number): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plank = Math.floor(v * 6);
    const seam = Math.abs((v * 6) % 1) < 0.038 ? 1 : 0;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = fbmTileable(u + plank * 0.37, v * 5, 4, 4, 149 + plank * 7);
      const fiber = tileableNoise(u * 12, v * 1.5, 16, 203);
      const h = (grain * 0.6 + fiber * 0.4) * (1 - seam * 0.72);
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const tone = 0.62 + grain * 0.38 - seam * 0.48;
      cImg.data[idx] = Math.round((104 + fiber * 24) * tone);
      cImg.data[idx + 1] = Math.round((74 + fiber * 18) * tone);
      cImg.data[idx + 2] = Math.round((48 + fiber * 12) * tone);
      cImg.data[idx + 3] = 255;

      const rg = Math.round(Math.max(0.58, Math.min(0.95, 0.8 + (0.5 - fiber) * 0.14)) * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(createNormalFromHeight(heights, size, 3.4), false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
    aoMap: configureTexture(createAoFromHeight(heights, size, 1.6), false, 1, 1, maxAniso),
  };
}

function buildWeaveSet(
  size: number,
  baseRgb: [number, number, number],
  baseRough: number,
  maxAniso: number,
  pattern: 'plain' | 'ripstop' | 'twill' | 'ribbed' | 'linen' = 'plain'
): PBRMaterialMaps {
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wear = fbmTileable(u, v, 5, 3, 271);
      let weave = 0.5;
      if (pattern === 'ripstop') {
        const fine = (Math.sin(u * Math.PI * 96) * 0.5 + 0.5) * 0.5 + (Math.sin(v * Math.PI * 96) * 0.5 + 0.5) * 0.5;
        const gridU = Math.pow(Math.abs(Math.sin(u * Math.PI * 12)), 18);
        const gridV = Math.pow(Math.abs(Math.sin(v * Math.PI * 12)), 18);
        const rip = Math.max(gridU, gridV);
        weave = fine * 0.45 + rip * 0.35 + wear * 0.2;
      } else if (pattern === 'twill') {
        const diag = Math.sin((u * 48 + v * 48) * Math.PI) * 0.5 + 0.5;
        const cross = Math.sin((u * 96 - v * 24) * Math.PI) * 0.5 + 0.5;
        weave = diag * 0.62 + cross * 0.16 + wear * 0.22;
      } else if (pattern === 'ribbed') {
        const rib = Math.sin(u * Math.PI * 64) * 0.5 + 0.5;
        const micro = Math.sin(v * Math.PI * 128) * 0.5 + 0.5;
        weave = rib * 0.72 + micro * 0.12 + wear * 0.16;
      } else if (pattern === 'linen') {
        const warp = Math.sin(u * Math.PI * 52 + fbmTileable(u, v, 8, 2, 13) * 0.8) * 0.5 + 0.5;
        const weft = Math.sin(v * Math.PI * 52 + fbmTileable(u, v, 8, 2, 37) * 0.8) * 0.5 + 0.5;
        weave = warp * 0.38 + weft * 0.38 + wear * 0.24;
      } else {
        const warp = Math.sin(u * Math.PI * 64) * 0.5 + 0.5;
        const weft = Math.sin(v * Math.PI * 64) * 0.5 + 0.5;
        weave = (warp * 0.5 + weft * 0.5) * 0.35 + wear * 0.65;
      }
      heights[y * size + x] = weave;

      const idx = (y * size + x) * 4;
      const shade = 0.78 + weave * 0.34;
      cImg.data[idx] = Math.min(255, Math.round(baseRgb[0] * shade));
      cImg.data[idx + 1] = Math.min(255, Math.round(baseRgb[1] * shade));
      cImg.data[idx + 2] = Math.min(255, Math.round(baseRgb[2] * shade));
      cImg.data[idx + 3] = 255;

      const rg = Math.round(Math.max(0.35, Math.min(0.98, baseRough + (0.5 - weave) * 0.12)) * 255);
      rImg.data[idx] = rg;
      rImg.data[idx + 1] = rg;
      rImg.data[idx + 2] = rg;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return {
    map: configureTexture(cCan, true, 1, 1, maxAniso),
    normalMap: configureTexture(createNormalFromHeight(heights, size, pattern === 'plain' ? 2.4 : 3.2), false, 1, 1, maxAniso),
    roughnessMap: configureTexture(rCan, false, 1, 1, maxAniso),
  };
}

function buildWaterNormal(size: number, maxAniso: number): THREE.CanvasTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = fbmTileable(u, v, 6, 3, 211);
      const w2 = fbmTileable(u + 0.3, v + 0.5, 10, 2, 239);
      const r1 = Math.sin((u * 8 + v * 6) * Math.PI * 2 + w1 * 3.0) * 0.5 + 0.5;
      heights[y * size + x] = w1 * 0.45 + w2 * 0.3 + r1 * 0.25;
    }
  }
  return configureTexture(createNormalFromHeight(heights, size, 2.8), false, 4, 4, maxAniso);
}

function buildInscriptionTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9e8462';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = hash2d(i, 1, 12) * size;
    const y = hash2d(i, 2, 12) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42,30,18,0.18)' : 'rgba(225,206,168,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = '#3d2d1b';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, size - 48, size - 48);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(38, 38, size - 76, size - 76);

  // Nested celestial rings & degree tick marks
  const cx = size / 2;
  const cy = size / 2;
  for (const r of [158, 126, 84, 38]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const inner = i % 3 === 0 ? 126 : 144;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 158, cy + Math.sin(a) * 158);
    ctx.stroke();
  }
  // Golden inlaid astrolabe star
  ctx.fillStyle = '#b98b3e';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? 34 : 13;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();

  return configureTexture(canvas, true, 1, 1, maxAniso);
}

function buildAstrolabeDialTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Obsidian stone radial base
  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.52);
  bg.addColorStop(0, '#2a2018');
  bg.addColorStop(0.55, '#191410');
  bg.addColorStop(1, '#0e0b09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle verdigris patina blotches
  for (let i = 0; i < 42; i++) {
    const a = hash2d(i, 3, 77) * Math.PI * 2;
    const rad = 40 + hash2d(i, 7, 77) * 200;
    const r = 8 + hash2d(i, 11, 77) * 28;
    ctx.fillStyle = 'rgba(54, 120, 108, 0.08)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Concentric brass meridian & zodiac rings
  const ringRadii = [238, 224, 192, 180, 140, 102, 58];
  ringRadii.forEach((r, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? '#d6b272' : '#7b623b';
    ctx.lineWidth = idx === 0 || idx === 2 ? 3.5 : 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 72 degree ticks + 12 zodiac radial spokes
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    ctx.strokeStyle = major ? '#f0cf88' : 'rgba(214, 178, 114, 0.55)';
    ctx.lineWidth = major ? 2.6 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (major ? 180 : 210), cy + Math.sin(a) * (major ? 180 : 210));
    ctx.lineTo(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
    ctx.stroke();
    if (major) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58);
      ctx.lineTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140);
      ctx.stroke();
    }
  }

  // Central inlaid 12-point solar compass star
  ctx.fillStyle = '#d6b272';
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = i % 2 === 0 ? 52 : 20;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();

  return configureTexture(canvas, true, 1, 1, maxAniso);
}

function buildSoftSprite(inner: string, mid: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextureSet(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  ultraQuality = false
): ProceduralTextureSet {
  const size = isSoftwareGl ? 256 : ultraQuality ? 1024 : 512;
  const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const basalt = buildBasaltSet(size, maxAniso);
  const sandstone = buildSandstoneSet(size, maxAniso);
  const travertine = buildAshlarTravertineSet(size, maxAniso, false);
  const flutedStone = buildAshlarTravertineSet(size, maxAniso, true);
  const mossyStone = buildMossyStoneSet(size, maxAniso);
  const verdigrisBronze = buildBronzeSet(size, 101, 0.72, maxAniso);
  const polishedBrass = buildBronzeSet(size, 131, 0.14, maxAniso);
  const timber = buildTimberSet(size, maxAniso);
  const ripstop = buildWeaveSet(size, [88, 94, 76], 0.9, maxAniso, 'ripstop');
  const twill = buildWeaveSet(size, [118, 104, 82], 0.88, maxAniso, 'twill');
  const ribbedCotton = buildWeaveSet(size, [212, 200, 180], 0.92, maxAniso, 'ribbed');
  const linen = buildWeaveSet(size, [186, 166, 134], 0.94, maxAniso, 'linen');
  const fabric = ripstop;
  const leather = buildWeaveSet(size, [96, 62, 38], 0.56, maxAniso, 'plain');
  const inscriptions = buildInscriptionTexture(maxAniso);
  const astrolabeDial = buildAstrolabeDialTexture(maxAniso);
  const waterNormal = buildWaterNormal(size, maxAniso);
  const contactShadow = buildSoftSprite('rgba(6,7,10,0.72)', 'rgba(6,7,10,0.28)');
  const sparkSprite = buildSoftSprite('rgba(255,250,232,1)', 'rgba(245,198,120,0.78)');
  const smokeSprite = buildSoftSprite('rgba(165,152,138,0.42)', 'rgba(130,118,104,0.16)');

  const dispose = () => {
    const seen = new Set<THREE.Texture>();
    const safeDispose = (t?: THREE.Texture) => {
      if (t && !seen.has(t)) {
        seen.add(t);
        t.dispose();
      }
    };
    const sets = [
      basalt,
      sandstone,
      travertine,
      flutedStone,
      mossyStone,
      verdigrisBronze,
      polishedBrass,
      timber,
      fabric,
      ripstop,
      twill,
      ribbedCotton,
      linen,
      leather,
    ];
    for (const s of sets) {
      safeDispose(s.map);
      safeDispose(s.normalMap);
      safeDispose(s.roughnessMap);
      safeDispose(s.aoMap);
    }
    safeDispose(inscriptions);
    safeDispose(astrolabeDial);
    safeDispose(waterNormal);
    safeDispose(contactShadow);
    safeDispose(sparkSprite);
    safeDispose(smokeSprite);
  };

  return {
    basalt,
    sandstone,
    travertine,
    flutedStone,
    verdigrisBronze,
    polishedBrass,
    timber,
    mossyStone,
    fabric,
    ripstop,
    twill,
    ribbedCotton,
    linen,
    leather,
    inscriptions,
    astrolabeDial,
    waterNormal,
    contactShadow,
    sparkSprite,
    smokeSprite,
    dispose,
  };
}
