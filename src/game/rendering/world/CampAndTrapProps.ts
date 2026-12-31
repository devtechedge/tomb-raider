import * as THREE from 'three';
import { scaleBoxUVs, type ProceduralTextureSet } from '../TextureFactory';
import { addContactShadow, addFlamePlume } from './SkyAndAtmosphereProps';

let _brazierCoalsMat: THREE.MeshBasicMaterial | null = null;
let _brazierEmberGlowMat: THREE.MeshBasicMaterial | null = null;
let _campfireAshMat: THREE.MeshStandardMaterial | null = null;
let _campfireEmberMat: THREE.MeshBasicMaterial | null = null;

function getCampSharedMats() {
  if (!_brazierCoalsMat) {
    _brazierCoalsMat = new THREE.MeshBasicMaterial({ name: 'brazierCoals', color: 0x612108 });
    _brazierEmberGlowMat = new THREE.MeshBasicMaterial({
      name: 'brazierEmberGlow',
      color: 0xff5a18,
      transparent: true,
      opacity: 0.72,
    });
    _campfireAshMat = new THREE.MeshStandardMaterial({
      name: 'campfireAsh',
      color: 0x201915,
      roughness: 0.98,
    });
    _campfireEmberMat = new THREE.MeshBasicMaterial({ name: 'campfireEmber', color: 0xe64812 });
  }
  return {
    coals: _brazierCoalsMat,
    emberGlow: _brazierEmberGlowMat!,
    ash: _campfireAshMat!,
    embers: _campfireEmberMat!,
  };
}

export function disposeCachedCampMaterials(): void {
  _brazierCoalsMat?.dispose();
  _brazierEmberGlowMat?.dispose();
  _campfireAshMat?.dispose();
  _campfireEmberMat?.dispose();
  _brazierCoalsMat = null;
  _brazierEmberGlowMat = null;
  _campfireAshMat = null;
  _campfireEmberMat = null;
}

export function buildBrazier(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  x: number,
  y: number,
  z: number,
  bronzeMat: THREE.Material,
  brassMat: THREE.Material,
  flameMat: THREE.Material,
  flameMeshes: THREE.Object3D[],
  smokeOrigins: { x: number; y: number; z: number; scale: number }[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addContactShadow(g, textures.contactShadow, 0.9, 0, 0, 0, 0.58);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 0.2, 8), bronzeMat);
  plinth.position.y = 0.1;
  plinth.castShadow = true;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.14), bronzeMat);
    strut.position.set(Math.cos(a) * 0.34, 0.54, Math.sin(a) * 0.34);
    strut.rotation.y = -a;
    strut.rotation.z = 0.2;
    g.add(strut);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 1.1, 10), bronzeMat);
  stem.position.y = 0.72;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 14), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.18;

  const bowlProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.5, 0.18),
    new THREE.Vector2(0.6, 0.36),
    new THREE.Vector2(0.54, 0.39),
    new THREE.Vector2(0.44, 0.22),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlProfile, 14), bronzeMat);
  bowl.position.y = 1.24;
  bowl.castShadow = true;

  const shared = getCampSharedMats();
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.1, 10), shared.coals);
  coals.position.y = 1.54;
  const emberGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.06, 9), shared.emberGlow);
  emberGlow.position.y = 1.58;
  emberGlow.userData.allowBatch = true;

  g.add(plinth, stem, collar, bowl, coals, emberGlow);
  addFlamePlume(g, 0, 1.58, 0, 1.05, flameMat, flameMeshes, textures.sparkSprite);
  smokeOrigins.push({ x, y: y + 2.25, z, scale: 0.75 });
  parent.add(g);
  return g;
}

export function buildCampfireSite(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  x: number,
  y: number,
  z: number,
  basaltMat: THREE.Material,
  timberMat: THREE.Material,
  flameMat: THREE.Material,
  flameMeshes: THREE.Object3D[],
  smokeOrigins: { x: number; y: number; z: number; scale: number }[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addContactShadow(g, textures.contactShadow, 1.45, 0, 0, 0, 0.65);

  const stoneGeo = new THREE.DodecahedronGeometry(0.24, 0);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const stone = new THREE.Mesh(stoneGeo, basaltMat);
    stone.scale.set(1.0 + (i % 3) * 0.22, 0.62 + (i % 2) * 0.18, 0.9 + ((i + 1) % 3) * 0.14);
    stone.position.set(Math.cos(a) * 0.88, 0.1, Math.sin(a) * 0.88);
    stone.rotation.set(i * 0.4, a, 0.1);
    stone.castShadow = true;
    stone.receiveShadow = true;
    g.add(stone);
  }

  const shared = getCampSharedMats();
  const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.82, 0.08, 12), shared.ash);
  ash.position.y = 0.04;
  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.07, 10), shared.embers);
  embers.position.y = 0.08;
  g.add(ash, embers);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.25;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.15, 7), timberMat);
    log.position.set(Math.cos(a) * 0.22, 0.19, Math.sin(a) * 0.22);
    log.rotation.set(0.32 * Math.sin(a), a, Math.PI / 2 - 0.32);
    log.castShadow = true;
    g.add(log);
  }

  addFlamePlume(g, 0, 0.14, 0, 1.25, flameMat, flameMeshes, textures.sparkSprite);
  smokeOrigins.push({ x, y: y + 1.15, z, scale: 1.25 });
  parent.add(g);
  return g;
}

export function buildExpeditionCamp(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  fabricMat: THREE.Material,
  timberMat: THREE.Material,
  leatherMat: THREE.Material,
  brassMat: THREE.Material,
  basaltMat: THREE.Material
): void {
  const camp = new THREE.Group();
  camp.position.set(-10.4, 0, -2.4);

  const tent = new THREE.Group();
  tent.rotation.y = 0.56;
  addContactShadow(tent, textures.contactShadow, 2.3, 0, 0, 0, 0.5);
  const slopeGeo = new THREE.PlaneGeometry(2.6, 1.95);
  const lSlope = new THREE.Mesh(slopeGeo, fabricMat);
  lSlope.position.set(0, 0.72, 0.55);
  lSlope.rotation.x = -0.78;
  lSlope.castShadow = true;
  lSlope.receiveShadow = true;
  const rSlope = new THREE.Mesh(slopeGeo, fabricMat);
  rSlope.position.set(0, 0.72, -0.55);
  rSlope.rotation.x = 0.78;
  rSlope.rotation.y = Math.PI;
  rSlope.castShadow = true;
  rSlope.receiveShadow = true;
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.85, 7), timberMat);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.y = 1.42;
  for (const sx of [-1.22, 1.22]) {
    for (const sz of [-0.5, 0.5]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.65, 6), timberMat);
      pole.position.set(sx, 0.72, sz);
      pole.rotation.x = sz > 0 ? -0.52 : 0.52;
      tent.add(pole);
    }
  }
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.1, 10), leatherMat);
  bedroll.rotation.x = Math.PI / 2;
  bedroll.position.set(0.35, 0.18, 0.0);
  tent.add(lSlope, rSlope, ridge, bedroll);
  camp.add(tent);

  const crateG = new THREE.Group();
  crateG.position.set(2.35, 0, -0.6);
  crateG.rotation.y = -0.28;
  addContactShadow(crateG, textures.contactShadow, 0.85, 0, 0, 0, 0.52);
  const crate = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(0.92, 0.62, 0.72), 0.92, 0.62, 0.72, 1.2), timberMat);
  crate.position.y = 0.31;
  crate.castShadow = true;
  crate.receiveShadow = true;
  const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.75), brassMat);
  strap1.position.y = 0.16;
  const strap2 = strap1.clone();
  strap2.position.y = 0.46;
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.048, 7, 16), leatherMat);
  rope.rotation.x = Math.PI / 2;
  rope.position.set(0.05, 0.67, 0);
  crateG.add(crate, strap1, strap2, rope);
  camp.add(crateG);

  const tripod = new THREE.Group();
  tripod.position.set(3.55, 0, 0.65);
  addContactShadow(tripod, textures.contactShadow, 0.6, 0, 0, 0, 0.42);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.45, 6), timberMat);
    leg.position.set(Math.cos(a) * 0.24, 0.66, Math.sin(a) * 0.24);
    leg.rotation.z = Math.cos(a) * 0.22;
    leg.rotation.x = -Math.sin(a) * 0.22;
    tripod.add(leg);
  }
  const scopeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 10), brassMat);
  scopeBase.position.y = 1.36;
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.42, 10), brassMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 1.48, -0.05);
  tripod.add(scopeBase, scope);
  camp.add(tripod);

  const bRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), basaltMat);
  bRock.scale.set(1.25, 0.55, 1.1);
  bRock.position.set(-1.5, 0.2, 1.2);
  camp.add(bRock);

  parent.add(camp);
}

export function buildAmphora(
  parent: THREE.Group,
  clayMat: THREE.Material,
  shadowTex: THREE.Texture,
  x: number,
  y: number,
  z: number,
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  addContactShadow(g, shadowTex, 0.42, 0, 0, 0, 0.48);
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.31, 0.52),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.13, 0.88),
    new THREE.Vector2(0.18, 0.98),
    new THREE.Vector2(0.15, 1.0),
    new THREE.Vector2(0.11, 0.86),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 12), clayMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 5, 10, Math.PI), clayMat);
    handle.position.set(s * 0.2, 0.72, 0);
    handle.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(handle);
  }
  parent.add(g);
  return g;
}

export interface SharedCollectibleAssets {
  goldMat: THREE.MeshStandardMaterial;
  jadeMat: THREE.MeshStandardMaterial;
  relicGlintMat: THREE.SpriteMaterial;
  shardCrystalMat: THREE.MeshPhysicalMaterial;
  shardCoreMat: THREE.MeshBasicMaterial;
  shardRingMat: THREE.MeshStandardMaterial;
  shardGlintMat: THREE.SpriteMaterial;
  shardCrystalGeo: THREE.BufferGeometry;
  shardCoreGeo: THREE.BufferGeometry;
  shardRingGeo: THREE.BufferGeometry;
}

export function createSharedCollectibleAssets(sparkTex: THREE.Texture): SharedCollectibleAssets {
  const shardCrystalGeo = new THREE.OctahedronGeometry(0.24, 1);
  shardCrystalGeo.scale(0.68, 1.52, 0.68);
  const shardCoreGeo = new THREE.OctahedronGeometry(0.09, 0);
  shardCoreGeo.scale(0.65, 1.35, 0.65);
  const shardRingGeo = new THREE.TorusGeometry(0.3, 0.018, 6, 20);
  return {
    goldMat: new THREE.MeshStandardMaterial({
      color: 0xf4cf78,
      emissive: 0xc98c2c,
      emissiveIntensity: 0.42,
      metalness: 0.94,
      roughness: 0.16,
    }),
    jadeMat: new THREE.MeshStandardMaterial({
      color: 0x3b8f7e,
      emissive: 0x164a42,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.18,
    }),
    relicGlintMat: new THREE.SpriteMaterial({
      map: sparkTex,
      color: 0xffe49c,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    shardCrystalMat: new THREE.MeshPhysicalMaterial({
      color: 0x7ceae2,
      emissive: 0x1f8e88,
      emissiveIntensity: 0.52,
      roughness: 0.06,
      metalness: 0.14,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.85,
      iridescenceIOR: 1.52,
      envMapIntensity: 2.2,
    }),
    shardCoreMat: new THREE.MeshBasicMaterial({
      color: 0xe6fffc,
      transparent: true,
      opacity: 0.92,
    }),
    shardRingMat: new THREE.MeshStandardMaterial({
      color: 0xe6c37a,
      metalness: 0.92,
      roughness: 0.22,
    }),
    shardGlintMat: new THREE.SpriteMaterial({
      map: sparkTex,
      color: 0x9cf7f0,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    shardCrystalGeo,
    shardCoreGeo,
    shardRingGeo,
  };
}

export function buildRelicMesh(
  brassMat: THREE.Material,
  variantIdx: number,
  shared: SharedCollectibleAssets
): THREE.Group {
  const g = new THREE.Group();
  const mode = variantIdx % 3;
  if (mode === 0) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20), brassMat);
    disc.rotation.x = Math.PI / 2;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 8, 28), shared.goldMat);
    const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.02, 8, 24), brassMat);
    meridian.rotation.y = Math.PI / 2;
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.56, 6), shared.goldMat);
    pointer.rotation.z = 0.45;
    g.add(disc, outerRing, meridian, pointer);
  } else if (mode === 1) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.042, 8, 18), shared.goldMat);
    const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), shared.jadeMat);
    stone.scale.set(0.85, 1.15, 0.48);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 12), brassMat);
    crown.position.y = 0.28;
    g.add(bezel, stone, crown);
  } else {
    const pts = [
      new THREE.Vector2(0.0, -0.26),
      new THREE.Vector2(0.12, -0.24),
      new THREE.Vector2(0.2, -0.05),
      new THREE.Vector2(0.16, 0.14),
      new THREE.Vector2(0.09, 0.24),
      new THREE.Vector2(0.14, 0.3),
    ];
    const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), brassMat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 20), shared.goldMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.04;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 6, 22), shared.goldMat);
    halo.rotation.x = Math.PI / 3;
    g.add(vase, band, halo);
  }
  const glint = new THREE.Sprite(shared.relicGlintMat);
  glint.scale.set(0.9, 0.9, 1);
  g.add(glint);
  return g;
}

export function buildShardMesh(shared: SharedCollectibleAssets): THREE.Group {
  const g = new THREE.Group();
  const crystal = new THREE.Mesh(shared.shardCrystalGeo, shared.shardCrystalMat);
  crystal.castShadow = true;
  const core = new THREE.Mesh(shared.shardCoreGeo, shared.shardCoreMat);
  const ring = new THREE.Mesh(shared.shardRingGeo, shared.shardRingMat);
  ring.rotation.x = Math.PI / 2;
  const glint = new THREE.Sprite(shared.shardGlintMat);
  glint.scale.set(0.75, 0.75, 1);
  glint.position.y = 0.08;
  g.add(crystal, core, ring, glint);
  return g;
}

export function buildHangingVine(parent: THREE.Group, mat: THREE.Material, x: number, y: number, z: number, len: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(Math.sin(seed) * 0.24, -len * 0.35, Math.cos(seed) * 0.18),
    new THREE.Vector3(Math.cos(seed * 1.4) * 0.3, -len * 0.7, Math.sin(seed * 1.2) * 0.22),
    new THREE.Vector3(Math.sin(seed * 2.1) * 0.18, -len, Math.cos(seed * 1.9) * 0.14),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 10, 0.028, 5, false);
  const stem = new THREE.Mesh(geo, mat);
  g.add(stem);

  const leafGeo = new THREE.ConeGeometry(0.085, 0.22, 4);
  leafGeo.scale(1.0, 1.0, 0.28);
  const leafCount = Math.max(4, Math.floor(len * 2.2));
  for (let i = 1; i < leafCount; i++) {
    const t = i / leafCount;
    const p = curve.getPoint(t);
    const leaf = new THREE.Mesh(leafGeo, mat);
    leaf.position.copy(p);
    leaf.rotation.set(0.5 + Math.sin(seed + i) * 0.4, i * 2.1 + seed, Math.cos(seed + i) * 0.65);
    g.add(leaf);
  }
  parent.add(g);
  return g;
}

export function buildDesertFern(
  parent: THREE.Group,
  leafMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const frondGeo = new THREE.BoxGeometry(0.14, 0.018, 0.95);
  frondGeo.translate(0, 0, 0.45);
  const count = 9;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + seed;
    const f = new THREE.Mesh(frondGeo, leafMat);
    const tier = i % 2 === 0 ? 0.42 : 0.72;
    f.rotation.y = ang;
    f.rotation.x = -tier;
    f.scale.setScalar(scale * (0.8 + (i % 3) * 0.14));
    f.castShadow = true;
    g.add(f);
  }
  parent.add(g);
  return g;
}

export function buildGnarledShrub(
  parent: THREE.Group,
  barkMat: THREE.Material,
  leafMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(Math.sin(seed) * 0.18, 0.55 * scale, Math.cos(seed) * 0.14),
    new THREE.Vector3(Math.cos(seed) * 0.28, 1.15 * scale, -Math.sin(seed) * 0.2),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 8, 0.095 * scale, 6, false), barkMat);
  trunk.castShadow = true;
  g.add(trunk);

  const tuftGeo = new THREE.ConeGeometry(0.32 * scale, 0.24 * scale, 6);
  const branchCount = 4;
  for (let i = 0; i < branchCount; i++) {
    const a = (i / branchCount) * Math.PI * 2 + seed;
    const bPts = [
      trunkCurve.getPoint(0.55 + (i % 2) * 0.35),
      new THREE.Vector3(
        Math.cos(a) * 0.65 * scale,
        (1.25 + (i % 2) * 0.28) * scale,
        Math.sin(a) * 0.65 * scale
      ),
    ];
    const bGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bPts), 5, 0.04 * scale, 5, false);
    g.add(new THREE.Mesh(bGeo, barkMat));
    for (let k = 0; k < 3; k++) {
      const fan = new THREE.Mesh(tuftGeo, leafMat);
      fan.position.copy(bPts[1]).add(new THREE.Vector3((k - 1) * 0.18 * scale, k * 0.07 * scale, Math.sin(k + a) * 0.14 * scale));
      fan.rotation.set(0.18 * (k - 1), a + k * 0.8, 0.12);
      fan.scale.set(1.25, 0.5, 0.95);
      fan.castShadow = true;
      g.add(fan);
    }
  }
  parent.add(g);
  return g;
}

export function buildCisternReeds(
  parent: THREE.Group,
  reedMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const bladeGeo = new THREE.CylinderGeometry(0.012, 0.028, 1.35, 5);
  bladeGeo.translate(0, 0.65, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    const rad = 0.08 + (i % 3) * 0.11;
    const b = new THREE.Mesh(bladeGeo, reedMat);
    b.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    b.rotation.set(Math.sin(a) * 0.16, a, Math.cos(a) * 0.16);
    b.scale.y = 0.72 + (i % 4) * 0.16;
    g.add(b);
  }
  parent.add(g);
  return g;
}

export function buildAmphoraClusterInstanced(
  parent: THREE.Group,
  clayMat: THREE.Material,
  shadowTex: THREE.Texture,
  specs: [number, number, number, number][]
): void {
  if (specs.length === 0) return;
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.28, 0.28),
    new THREE.Vector2(0.31, 0.52),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.13, 0.88),
    new THREE.Vector2(0.18, 0.98),
    new THREE.Vector2(0.15, 1.0),
    new THREE.Vector2(0.11, 0.86),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 12);
  const inst = new THREE.InstancedMesh(bodyGeo, clayMat, specs.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < specs.length; i++) {
    const [x, y, z, s] = specs[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, i * 1.4, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    addContactShadow(parent, shadowTex, 0.42 * s, x, y, z, 0.48);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  parent.add(inst);
}
