import * as THREE from 'three';
import type { PhysicsWorld } from '../../core/Physics';
import type { AABB, LeverSwitch, SurfaceType, ZoneId } from '../../types';
import { scaleBoxUVs, type ProceduralTextureSet } from '../TextureFactory';
import { addContactShadow } from './SkyAndAtmosphereProps';
import type { WorldBuildState } from './WorldProps';

export function addBox(
  parent: THREE.Group,
  physics: PhysicsWorld,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  surface: SurfaceType,
  options?: {
    climbable?: boolean;
    isGate?: boolean;
    gateId?: string;
    castShadow?: boolean;
    receiveShadow?: boolean;
    collider?: boolean;
    tileMeters?: number;
  }
): THREE.Mesh {
  const geo = scaleBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d, options?.tileMeters ?? 3.4);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = options?.castShadow ?? true;
  mesh.receiveShadow = options?.receiveShadow ?? true;
  parent.add(mesh);

  if (options?.collider !== false) {
    const box: AABB = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      surface,
      climbable: options?.climbable,
      isGate: options?.isGate,
      gateId: options?.gateId,
    };
    physics.colliders.push(box);
  }
  return mesh;
}

export function addLeverProp(
  state: WorldBuildState,
  id: string,
  zone: ZoneId,
  x: number,
  y: number,
  z: number,
  label: string,
  type: LeverSwitch['type'],
  targetId?: string
): void {
  const lm = buildLeverMesh(state.mats.verdigrisMat, state.mats.brassMat, state.textures.contactShadow);
  lm.position.set(x, y, z);
  state.group.add(lm);
  state.levers.push({ id, zone, position: { x, y, z }, activated: false, label, type, targetId });
  state.leverMeshes.set(id, lm);
  state.scannableMeshes.push({ id, obj: lm, baseEmissive: 0 });
}

export function addPlateProp(
  state: WorldBuildState,
  id: string,
  zone: ZoneId,
  x: number,
  y: number,
  z: number
): void {
  addContactShadow(state.group, state.textures.contactShadow, 1.5, x, y, z, 0.45);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.34, 0.24, 16), state.mats.verdigrisMat.clone());
  mesh.position.set(x, y + 0.12, z);
  mesh.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.05, 6, 20), state.mats.brassMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.12;
  mesh.add(rim);
  state.group.add(mesh);
  state.plates.push({ id, zone, position: { x, y, z }, radius: 1.45, pressed: false, weighted: false });
  state.plateMeshes.set(id, mesh);
  state.scannableMeshes.push({ id, obj: mesh, baseEmissive: 0 });
}

export function addCrumblingLedgeProp(
  state: WorldBuildState,
  id: string,
  zone: ZoneId,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number
): void {
  const colliderIndex = state.physics.colliders.length;
  const mat = state.mats.travertineMat.clone();
  const mesh = addBox(state.group, state.physics, w, h, d, x, y, z, mat, 'sandstone', { climbable: true, tileMeters: 2.0 });
  state.crumblingLedges.push({
    id,
    zone,
    position: { x, y, z },
    size: { x: w, y: h, z: d },
    colliderIndex,
    state: 'solid',
    timer: 0,
  });
  state.crumblingMeshes.set(id, mesh);
}

export function addDartTrapProp(
  state: WorldBuildState,
  id: string,
  zone: ZoneId,
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirZ: number,
  length: number
): void {
  const stripGeo = scaleBoxUVs(new THREE.BoxGeometry(1.1, 0.08, 3.6), 1.1, 0.08, 3.6, 1.5);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x6f553b,
    roughness: 0.78,
    metalness: 0.28,
    emissive: 0x8a3a18,
    emissiveIntensity: 0,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.position.set(x, y + 0.04, z);
  if (Math.abs(dirZ) > 0.5) strip.rotation.y = Math.PI / 2;
  state.group.add(strip);
  state.dartTraps.push({
    id,
    zone,
    position: { x, y, z },
    dirX,
    dirZ,
    halfWidth: 1.55,
    length,
    state: 'armed',
    timer: 0,
  });
  state.dartMeshes.set(id, strip);
}

export function buildCompositeArch(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  x: number,
  y: number,
  z: number,
  span: number,
  height: number,
  stoneMat: THREE.Material,
  flutedMat: THREE.Material,
  trimMat: THREE.Material,
  bronzeMat: THREE.Material,
  flameMat: THREE.Material,
  flameMeshes: THREE.Object3D[],
  smokeOrigins: { x: number; y: number; z: number; scale: number }[],
  withLanterns = true
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const colW = 2.55;

  for (const side of [-1, 1]) {
    const sx = side * (span / 2);
    addContactShadow(g, textures.contactShadow, 2.35, sx, 0, 0, 0.52);

    const plinthLow = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 1.1, 0.65, 4.1), colW + 1.1, 0.65, 4.1, 2.5), stoneMat);
    plinthLow.position.set(sx, 0.325, 0);
    plinthLow.castShadow = true;
    plinthLow.receiveShadow = true;
    const plinthHigh = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 0.6, 0.85, 3.6), colW + 0.6, 0.85, 3.6, 2.5), trimMat);
    plinthHigh.position.set(sx, 1.075, 0);
    plinthHigh.castShadow = true;
    plinthHigh.receiveShadow = true;

    const shaftH = height - 2.3;
    const pier = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW, shaftH, 3.15), colW, shaftH, 3.15, 2.4), flutedMat);
    pier.position.set(sx, 1.5 + shaftH / 2, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;

    for (const bandY of [height * 0.38, height * 0.72]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(colW + 0.16, 0.24, 3.3), bronzeMat);
      band.position.set(sx, bandY, 0);
      g.add(band);
    }

    const capNeck = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 0.5, 0.55, 3.6), colW + 0.5, 0.55, 3.6, 2.2), trimMat);
    capNeck.position.set(sx, height - 0.65, 0);
    const capTop = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 1.05, 0.65, 4.15), colW + 1.05, 0.65, 4.15, 2.4), stoneMat);
    capTop.position.set(sx, height - 0.05, 0);
    capTop.castShadow = true;

    const corbel = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(1.15, 1.25, 2.6), 1.15, 1.25, 2.6, 2.2), trimMat);
    corbel.position.set(sx - side * (colW / 2 + 0.35), height - 1.25, 0);
    corbel.rotation.z = side * 0.22;

    g.add(plinthLow, plinthHigh, pier, capNeck, capTop, corbel);

    if (withLanterns) {
      const lx = sx - side * 1.95;
      const chainLen = 1.9;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, chainLen, 6), bronzeMat);
      chain.position.set(lx, height - 1.3 - chainLen / 2, 0.2);
      const cageTop = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 6), bronzeMat);
      cageTop.position.set(lx, height - 1.3 - chainLen, 0.2);
      const cageCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd17d, transparent: true, opacity: 0.92 })
      );
      cageCore.position.set(lx, height - 1.3 - chainLen - 0.24, 0.2);
      cageCore.userData = { baseY: cageCore.position.y, phase: x + z + side };
      const cageHalo = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), flameMat);
      cageHalo.position.copy(cageCore.position);
      const cageBot = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 6), bronzeMat);
      cageBot.rotation.x = Math.PI;
      cageBot.position.set(lx, height - 1.3 - chainLen - 0.46, 0.2);
      g.add(chain, cageTop, cageCore, cageHalo, cageBot);
      flameMeshes.push(cageCore, cageHalo);
      smokeOrigins.push({ x: x + lx, y: y + cageCore.position.y + 0.2, z: z + 0.2, scale: 0.35 });
    }
  }

  const lintelW = span + colW + 1.4;
  const architrave = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(lintelW, 1.35, 3.5), lintelW, 1.35, 3.5, 3.2), stoneMat);
  architrave.position.set(0, height + 0.92, 0);
  architrave.castShadow = true;
  architrave.receiveShadow = true;

  const frieze = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(lintelW - 0.6, 0.75, 3.15), lintelW - 0.6, 0.75, 3.15, 2.8), trimMat);
  frieze.position.set(0, height + 1.95, 0);

  const cornice = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(lintelW + 1.0, 0.62, 4.25), lintelW + 1.0, 0.62, 4.25, 3.0), stoneMat);
  cornice.position.set(0, height + 2.6, 0);
  cornice.castShadow = true;

  const archSpanR = (span - colW * 0.65) * 0.5;
  const ellipseRatio = 0.52;
  const voussoirCount = 15;
  const archCenterY = height - archSpanR * ellipseRatio - 0.15;
  for (let v = 0; v < voussoirCount; v++) {
    const t = v / (voussoirCount - 1);
    const theta = THREE.MathUtils.lerp(Math.PI * 0.04, Math.PI * 0.96, t);
    const vx = Math.cos(theta) * archSpanR;
    const vy = archCenterY + Math.sin(theta) * (archSpanR * ellipseRatio);
    const nx = Math.cos(theta);
    const ny = Math.sin(theta) / ellipseRatio;
    const normalAngle = Math.atan2(ny, nx);
    const isKey = v === Math.floor(voussoirCount / 2);
    const blockW = isKey ? 1.18 : 1.05;
    const blockH = isKey ? 1.24 : 0.96;
    const block = new THREE.Mesh(
      scaleBoxUVs(new THREE.BoxGeometry(blockW, blockH, 3.28), blockW, blockH, 3.28, 2.0),
      isKey ? trimMat : stoneMat
    );
    block.position.set(vx, vy, 0);
    block.rotation.z = normalAngle - Math.PI * 0.5;
    block.castShadow = true;
    block.receiveShadow = true;
    g.add(block);
  }

  const keystone = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(1.9, 2.75, 4.15), 1.9, 2.75, 4.15, 2.2), trimMat);
  keystone.position.set(0, height + 1.25, 0);
  const bossRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 8, 20), bronzeMat);
  bossRing.position.set(0, height + 1.25, 2.12);
  const bossBack = bossRing.clone();
  bossBack.position.z = -2.12;

  g.add(architrave, frieze, cornice, keystone, bossRing, bossBack);
  parent.add(g);
}

export function buildGrappleRingMesh(brassMat: THREE.Material, glowMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.6, 10), brassMat);
  mount.position.y = 0.36;
  const flange = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 14), brassMat);
  flange.rotation.x = Math.PI / 2;
  flange.position.y = 0.62;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.082, 10, 22), glowMat);
  ring.rotation.x = Math.PI / 2;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.1), brassMat);
  g.add(mount, flange, ring, cross);
  return g;
}

export function buildMirrorMesh(bronzeMat: THREE.Material, brassMat: THREE.Material, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, shadowTex, 1.35, 0, 0, 0, 0.62);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.04, 0.24, 10), bronzeMat);
  plinth.position.y = 0.12;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.88, 10), bronzeMat);
  pedestal.position.y = 0.66;
  pedestal.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.085, 8, 20), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.12;

  const head = new THREE.Group();
  head.name = 'mirrorHead';
  head.position.y = 2.08;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.78, 0.26), bronzeMat);
  frame.castShadow = true;
  const trimFrame = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.075, 8, 4), brassMat);
  trimFrame.rotation.z = Math.PI / 4;
  trimFrame.position.z = 0.13;
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6f4,
    metalness: 0.96,
    roughness: 0.06,
    emissive: 0xffe4a1,
    emissiveIntensity: 0.08,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.38), glassMat);
  glass.name = 'mirrorGlass';
  glass.position.z = 0.14;
  const backGlass = glass.clone();
  backGlass.position.z = -0.14;
  backGlass.rotation.y = Math.PI;
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 6), brassMat);
  fin.position.set(0, 1.1, 0);
  head.add(frame, trimFrame, glass, backGlass, fin);
  g.add(plinth, pedestal, collar, head);
  return g;
}

export function buildLeverMesh(bronzeMat: THREE.Material, brassMat: THREE.Material, shadowTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, shadowTex, 0.72, 0, 0, 0, 0.52);
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.86), bronzeMat);
  basePlate.position.y = 0.08;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.64), bronzeMat);
  plinth.position.y = 0.44;
  plinth.castShadow = true;
  const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12), brassMat);
  gear.rotation.z = Math.PI / 2;
  gear.position.set(0.42, 0.58, 0);
  const arm = new THREE.Group();
  arm.name = 'leverArm';
  arm.position.y = 0.72;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.08, 8), brassMat);
  rod.position.y = 0.52;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), brassMat);
  knob.position.y = 1.08;
  arm.add(rod, knob);
  arm.rotation.x = -0.45;
  g.add(basePlate, plinth, gear, arm);
  return g;
}
