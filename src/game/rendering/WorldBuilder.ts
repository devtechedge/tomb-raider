import * as THREE from 'three';
import { CHRONICLE_RELICS, ORRERY_SHARDS } from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
import type {
  AABB,
  CampfireSpot,
  GrappleAnchor,
  LeverSwitch,
  MirrorContraption,
  PressurePlate,
  SurfaceType,
  ZoneId,
} from '../types';
import type { ProceduralTextureSet } from './TextureFactory';

export interface WorldRefs {
  group: THREE.Group;
  grappleAnchors: GrappleAnchor[];
  grappleMeshes: Map<string, THREE.Object3D>;
  mirrors: MirrorContraption[];
  mirrorMeshes: Map<string, THREE.Group>;
  mirrorBeams: THREE.Mesh[];
  plates: PressurePlate[];
  plateMeshes: Map<string, THREE.Mesh>;
  levers: LeverSwitch[];
  leverMeshes: Map<string, THREE.Group>;
  campfires: CampfireSpot[];
  campfireLights: THREE.PointLight[];
  relicMeshes: Map<string, THREE.Group>;
  shardMeshes: Map<string, THREE.Group>;
  gate1Mesh: THREE.Group;
  gate2Mesh: THREE.Group;
  waterMesh: THREE.Mesh;
  astrolabeRings: THREE.Mesh[];
  godRays: THREE.Mesh[];
  pennants: THREE.Mesh[];
  braziers: THREE.PointLight[];
  birds: THREE.Mesh[];
  dustPoints: THREE.Points;
  crownAltar: THREE.Group;
  coverPillars: THREE.Mesh[];
  sunBeamCore: THREE.Mesh;
  scannableMeshes: { id: string; obj: THREE.Object3D; baseEmissive: number }[];
  dispose: () => void;
}

function addBox(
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
  options?: { climbable?: boolean; isGate?: boolean; gateId?: string; castShadow?: boolean; receiveShadow?: boolean; collider?: boolean }
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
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

function buildCompositeArch(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  span: number,
  height: number,
  stoneMat: THREE.Material,
  trimMat: THREE.Material
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const colW = 2.4;
  // Left & right piers
  const lPier = new THREE.Mesh(new THREE.BoxGeometry(colW, height, 3.2), stoneMat);
  lPier.position.set(-span / 2, height / 2, 0);
  lPier.castShadow = true;
  lPier.receiveShadow = true;
  const rPier = lPier.clone();
  rPier.position.x = span / 2;
  // Capital ledges
  const lCap = new THREE.Mesh(new THREE.BoxGeometry(colW + 0.9, 0.9, 3.8), trimMat);
  lCap.position.set(-span / 2, height - 0.2, 0);
  const rCap = lCap.clone();
  rCap.position.x = span / 2;
  // Overhead lintel + keystone
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(span + colW + 1.2, 1.8, 3.4), stoneMat);
  lintel.position.set(0, height + 0.85, 0);
  lintel.castShadow = true;
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 3.9), trimMat);
  keystone.position.set(0, height + 0.9, 0);
  g.add(lPier, rPier, lCap, rCap, lintel, keystone);
  parent.add(g);
}

function buildBrazier(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  bronzeMat: THREE.Material,
  flameMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.58, 0.28, 10), bronzeMat);
  base.position.y = 0.14;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.15, 10), bronzeMat);
  stem.position.y = 0.8;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.26, 0.36, 12), bronzeMat);
  bowl.position.y = 1.45;
  const coals = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.38, 0.12, 10),
    new THREE.MeshBasicMaterial({ color: 0x3b1708 })
  );
  coals.position.y = 1.62;
  const outerFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), flameMat);
  outerFlame.scale.set(0.85, 1.55, 0.85);
  outerFlame.position.y = 1.88;
  const innerFlame = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.92 })
  );
  innerFlame.scale.set(0.75, 1.35, 0.75);
  innerFlame.position.y = 1.79;
  g.add(base, stem, bowl, coals, outerFlame, innerFlame);
  parent.add(g);
  return g;
}

function buildGrappleRingMesh(brassMat: THREE.Material, glowMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.55, 8), brassMat);
  mount.position.y = 0.35;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 8, 18), glowMat);
  ring.rotation.x = Math.PI / 2;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.1), brassMat);
  g.add(mount, ring, cross);
  return g;
}

function buildMirrorMesh(bronzeMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 1.05, 8), bronzeMat);
  pedestal.position.y = 0.525;
  pedestal.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.09, 8, 16), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.1;

  const head = new THREE.Group();
  head.name = 'mirrorHead';
  head.position.y = 2.05;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 0.24), bronzeMat);
  frame.castShadow = true;
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6f4,
    metalness: 0.96,
    roughness: 0.08,
    emissive: 0xffe4a1,
    emissiveIntensity: 0.08,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.38), glassMat);
  glass.name = 'mirrorGlass';
  glass.position.z = 0.13;
  const backGlass = glass.clone();
  backGlass.position.z = -0.13;
  backGlass.rotation.y = Math.PI;
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 6), brassMat);
  fin.position.set(0, 1.05, 0);
  head.add(frame, glass, backGlass, fin);
  g.add(pedestal, collar, head);
  return g;
}

function buildLeverMesh(bronzeMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, 0.7), bronzeMat);
  plinth.position.y = 0.36;
  const arm = new THREE.Group();
  arm.name = 'leverArm';
  arm.position.y = 0.72;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.05, 8), brassMat);
  rod.position.y = 0.5;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), brassMat);
  knob.position.y = 1.05;
  arm.add(rod, knob);
  arm.rotation.x = -0.45;
  g.add(plinth, arm);
  return g;
}

function buildRelicMesh(brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), brassMat);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.032, 6, 18),
    new THREE.MeshStandardMaterial({
      color: 0xf4cf78,
      emissive: 0xd99b38,
      emissiveIntensity: 0.75,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  g.add(core, ring);
  return g;
}

function buildShardMesh(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x76e0d4,
    emissive: 0x39b8ab,
    emissiveIntensity: 0.8,
    roughness: 0.14,
    metalness: 0.45,
  });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat);
  crystal.scale.set(0.75, 1.4, 0.75);
  g.add(crystal);
  return g;
}

export function buildWorld(
  physics: PhysicsWorld,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): WorldRefs {
  const group = new THREE.Group();
  group.name = 'VesperaWorld';

  // Core shared PBR materials
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basalt.map,
    normalMap: textures.basalt.normalMap,
    roughnessMap: textures.basalt.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
  });
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandstone.map,
    normalMap: textures.sandstone.normalMap,
    roughnessMap: textures.sandstone.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
  });
  const travertineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.travertine.map,
    normalMap: textures.travertine.normalMap,
    roughnessMap: textures.travertine.roughnessMap,
    roughness: 0.7,
    metalness: 0.04,
  });
  const mossyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mossyStone.map,
    normalMap: textures.mossyStone.normalMap,
    roughnessMap: textures.mossyStone.roughnessMap,
    roughness: 0.74,
    metalness: 0.05,
  });
  const verdigrisMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.verdigrisBronze.map,
    normalMap: textures.verdigrisBronze.normalMap,
    roughnessMap: textures.verdigrisBronze.roughnessMap,
    roughness: 0.65,
    metalness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.polishedBrass.map,
    normalMap: textures.polishedBrass.normalMap,
    roughnessMap: textures.polishedBrass.roughnessMap,
    roughness: 0.25,
    metalness: 0.92,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.timber.map,
    normalMap: textures.timber.normalMap,
    roughnessMap: textures.timber.roughnessMap,
    roughness: 0.85,
    metalness: 0.02,
  });
  const inscriptionMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.inscriptions,
    roughness: 0.76,
    metalness: 0.08,
  });
  const pennantMat = new THREE.MeshStandardMaterial({
    color: 0x9b4628,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff8a2b,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const grappleGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe6bf6e,
    emissive: 0xd99b38,
    emissiveIntensity: 0.35,
    metalness: 0.9,
    roughness: 0.22,
  });

  const grappleAnchors: GrappleAnchor[] = [];
  const grappleMeshes = new Map<string, THREE.Object3D>();
  const mirrors: MirrorContraption[] = [];
  const mirrorMeshes = new Map<string, THREE.Group>();
  const mirrorBeams: THREE.Mesh[] = [];
  const plates: PressurePlate[] = [];
  const plateMeshes = new Map<string, THREE.Mesh>();
  const levers: LeverSwitch[] = [];
  const leverMeshes = new Map<string, THREE.Group>();
  const campfires: CampfireSpot[] = [];
  const campfireLights: THREE.PointLight[] = [];
  const relicMeshes = new Map<string, THREE.Group>();
  const shardMeshes = new Map<string, THREE.Group>();
  const godRays: THREE.Mesh[] = [];
  const pennants: THREE.Mesh[] = [];
  const braziers: THREE.PointLight[] = [];
  const birds: THREE.Mesh[] = [];
  const astrolabeRings: THREE.Mesh[] = [];
  const coverPillars: THREE.Mesh[] = [];
  const scannableMeshes: WorldRefs['scannableMeshes'] = [];

  // =========================================================================
  // OUTER CANYON TERRAIN BACKDROP (No rectangular box void!)
  // =========================================================================
  const vistaFloorGeo = new THREE.PlaneGeometry(340, 340);
  vistaFloorGeo.rotateX(-Math.PI / 2);
  const vistaFloor = new THREE.Mesh(vistaFloorGeo, sandstoneMat);
  vistaFloor.position.set(0, -14, -70);
  vistaFloor.receiveShadow = true;
  group.add(vistaFloor);

  // Instanced natural basalt cliff columns framing the outer horizon
  const cliffGeo = new THREE.CylinderGeometry(3.2, 4.6, 28, 7);
  const cliffCount = 46;
  const cliffInst = new THREE.InstancedMesh(cliffGeo, basaltMat, cliffCount);
  cliffInst.castShadow = false;
  cliffInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < cliffCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 22 - Math.floor(i / 2) * 8.4;
    const x = side * (24 + ((i * 7) % 14) + Math.abs(Math.sin(z * 0.08)) * 5);
    const scaleY = 0.7 + ((i * 13) % 10) * 0.14;
    const scaleXZ = 0.85 + ((i * 5) % 8) * 0.1;
    dummy.position.set(x, 8 + scaleY * 4, z);
    dummy.rotation.set(0, i * 0.9, (side * 0.05));
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    cliffInst.setMatrixAt(i, dummy.matrix);
    const shade = 0.82 + ((i * 17) % 10) * 0.032;
    cColor.setRGB(shade, shade * 0.96, shade * 0.92);
    cliffInst.setColorAt(i, cColor);
  }
  cliffInst.instanceMatrix.needsUpdate = true;
  if (cliffInst.instanceColor) cliffInst.instanceColor.needsUpdate = true;
  cliffInst.computeBoundingSphere();
  group.add(cliffInst);

  // =========================================================================
  // ZONE 1 — THE SUN-BLEACHED SLUICE (z: 8 to -46)
  // =========================================================================
  // Starting overlook terrace
  addBox(group, physics, 32, 4, 24, 0, -2, -2, sandstoneMat, 'sandstone', { castShadow: false });
  // Natural carved travertine path slabs
  addBox(group, physics, 5.2, 0.12, 18, 0, 0.06, -4, travertineMat, 'sandstone', { collider: false, castShadow: false });
  // Flanking cliff barrier walls (natural thick rock edges)
  addBox(group, physics, 6, 16, 56, -19, 6, -18, basaltMat, 'basalt', { castShadow: false });
  addBox(group, physics, 6, 16, 56, 19, 6, -18, basaltMat, 'basalt', { castShadow: false });
  addBox(group, physics, 44, 14, 5, 0, 5, 11, basaltMat, 'basalt', { castShadow: false });

  // Elevated side alcoves for relics (climbed/jumped)
  addBox(group, physics, 6, 1.0, 6, -12, 0.5, -8, travertineMat, 'sandstone', { climbable: true });
  addBox(group, physics, 7, 2.2, 7, 13.5, 1.1, -24, travertineMat, 'sandstone', { climbable: true });
  // Stepping block to right alcove
  addBox(group, physics, 3.2, 1.0, 3.2, 9.2, 0.5, -24, travertineMat, 'sandstone', { climbable: true });

  // Collapsed Aqueduct chasm (z: -14 to -22) with stepping stones + grapple overhead
  addBox(group, physics, 3.6, 3.6, 2.8, -4.5, -1.85, -17.5, travertineMat, 'sandstone', { climbable: true });
  addBox(group, physics, 3.4, 3.4, 2.8, 3.5, -1.85, -18.5, travertineMat, 'sandstone', { climbable: true });
  addBox(group, physics, 4.2, 3.5, 8.2, 0, -2.0, -18.0, mossyMat, 'basalt', { climbable: true }); // Low safe bridge spine

  // North courtyard beyond aqueduct (z: -22 to -46)
  addBox(group, physics, 32, 4, 25, 0, -2, -34.5, sandstoneMat, 'sandstone', { castShadow: false });
  // Subtle worn travertine runner leading to Zone 1 Gate
  addBox(group, physics, 4.8, 0.12, 18, 0, 0.06, -34, travertineMat, 'sandstone', { collider: false, castShadow: false });

  // Left carved relief stone with astrolabe inscription
  const tabletMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.4), inscriptionMat);
  tabletMesh.position.set(-10, 1.6, -26);
  tabletMesh.rotation.y = 0.4;
  group.add(tabletMesh);
  scannableMeshes.push({ id: 'insc_1', obj: tabletMesh, baseEmissive: 0 });

  // Grand Basalt Arches framing the sightline from Spawn
  buildCompositeArch(group, 0, 0, -12, 14, 11.5, sandstoneMat, travertineMat);
  buildCompositeArch(group, 0, 0, -28, 15, 12.0, basaltMat, travertineMat);

  // Grapple Anchor #1 over the collapsed aqueduct
  const g1Pos = { x: 0, y: 6.4, z: -18.0 };
  const g1Mesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g1Mesh.position.set(g1Pos.x, g1Pos.y, g1Pos.z);
  group.add(g1Mesh);
  grappleAnchors.push({ id: 'grapple_z1_aqueduct', zone: 'zone1', position: g1Pos, radius: 22, label: 'Grapple Aqueduct', active: true });
  grappleMeshes.set('grapple_z1_aqueduct', g1Mesh);
  scannableMeshes.push({ id: 'grapple_z1_aqueduct', obj: g1Mesh, baseEmissive: 0.35 });

  // Overhead beam holding grapple anchor
  addBox(group, physics, 18, 0.9, 1.2, 0, 7.1, -18.0, timberMat, 'wood', { collider: false });

  // Fluttering expedition pennants reacting to canyon breeze
  const pennantGeo = new THREE.PlaneGeometry(0.85, 2.6, 2, 5);
  pennantGeo.translate(0, -1.3, 0);
  const pennantCoords = [
    [-7.2, 9.6, -12],
    [7.2, 9.6, -12],
    [-7.5, 9.8, -28],
    [7.5, 9.8, -28],
    [-4.8, 6.4, -44.2],
    [4.8, 6.4, -44.2],
  ];
  for (const [px, py, pz] of pennantCoords) {
    const pMesh = new THREE.Mesh(pennantGeo, pennantMat);
    pMesh.position.set(px, py, pz);
    group.add(pMesh);
    pennants.push(pMesh);
  }

  // Soaring canyon birds circling overhead
  const birdGeo = new THREE.ConeGeometry(0.28, 0.9, 3);
  birdGeo.rotateX(Math.PI / 2);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a231c });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(birdGeo, birdMat);
    b.position.set((i - 3) * 4, 15 + (i % 3) * 2.2, -16 - i * 4);
    b.userData = { angle: i * 1.1, radius: 10 + (i % 3) * 4, height: 14 + (i % 2) * 3, centerZ: -20 };
    group.add(b);
    birds.push(b);
  }

  // Zone 1 Braziers & Campfire #1
  buildBrazier(group, -4.4, 0, -4.5, verdigrisMat, flameMat);
  buildBrazier(group, 4.4, 0, -4.5, verdigrisMat, flameMat);
  const braz1Light = new THREE.PointLight(0xffa652, 18, 16, 1.8);
  braz1Light.position.set(0, 2.2, -4.5);
  group.add(braz1Light);
  braziers.push(braz1Light);

  const cf1Pos = { x: -7.5, y: 0, z: -7.5 };
  buildBrazier(group, cf1Pos.x, cf1Pos.y, cf1Pos.z, timberMat, flameMat);
  const cf1Light = new THREE.PointLight(0xff9c44, 24, 14, 1.7);
  cf1Light.position.set(cf1Pos.x, cf1Pos.y + 1.8, cf1Pos.z);
  group.add(cf1Light);
  campfireLights.push(cf1Light);
  campfires.push({ id: 'campfire_1', zone: 'zone1', position: cf1Pos, lit: true });

  // Zone 1 Counterweight Pressure Plates + Bronze Gate Lever
  const addPlate = (id: string, zone: ZoneId, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.22, 12), verdigrisMat.clone());
    mesh.position.set(x, y + 0.11, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    plates.push({ id, zone, position: { x, y, z }, radius: 1.45, pressed: false, weighted: false });
    plateMeshes.set(id, mesh);
    scannableMeshes.push({ id, obj: mesh, baseEmissive: 0 });
  };
  addPlate('plate_z1_left', 'zone1', -6.0, 0, -37.5);
  addPlate('plate_z1_right', 'zone1', 6.0, 0, -37.5);

  const addLever = (
    id: string,
    zone: ZoneId,
    x: number,
    y: number,
    z: number,
    label: string,
    type: LeverSwitch['type'],
    targetId?: string
  ) => {
    const lm = buildLeverMesh(verdigrisMat, brassMat);
    lm.position.set(x, y, z);
    group.add(lm);
    levers.push({ id, zone, position: { x, y, z }, activated: false, label, type, targetId });
    leverMeshes.set(id, lm);
    scannableMeshes.push({ id, obj: lm, baseEmissive: 0 });
  };
  addLever('lever_z1_gate', 'zone1', 0, 0, -41.5, 'Unlatch Hydraulic Gate', 'hydraulic_gate', 'gate_1');

  // Zone 1 -> Zone 2 Monumental Hydraulic Gate
  const gate1Mesh = new THREE.Group();
  const g1Left = new THREE.Mesh(new THREE.BoxGeometry(3.8, 6.2, 1.1), verdigrisMat);
  g1Left.position.set(-1.95, 3.1, -45.2);
  const g1Right = g1Left.clone();
  g1Right.position.x = 1.95;
  const g1Seal = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.14, 8, 24), brassMat);
  g1Seal.position.set(0, 3.3, -44.6);
  gate1Mesh.add(g1Left, g1Right, g1Seal);
  group.add(gate1Mesh);
  // Wall jambs flanking Gate 1
  addBox(group, physics, 12, 12, 2.2, -10, 6, -45.2, basaltMat, 'basalt');
  addBox(group, physics, 12, 12, 2.2, 10, 6, -45.2, basaltMat, 'basalt');
  // Gate 1 blocker collider
  physics.colliders.push({
    minX: -4.0,
    maxX: 4.0,
    minY: 0,
    maxY: 6.5,
    minZ: -45.9,
    maxZ: -44.5,
    surface: 'bronze',
    isGate: true,
    gateId: 'gate_1',
  });

  // Smooth stone stair ramp descending from Zone 1 (y: 0, z: -46) into Zone 2 (y: -2.0, z: -53)
  for (let i = 0; i < 6; i++) {
    const sy = -0.35 * (i + 1);
    const sz = -46.8 - i * 1.15;
    addBox(group, physics, 9.5, 2.0, 1.4, 0, sy - 0.85, sz, travertineMat, 'sandstone', { castShadow: false });
  }

  // =========================================================================
  // ZONE 2 — HALL OF MIRRORS & CISTERN (z: -53 to -105)
  // =========================================================================
  // Cistern basin floor (deep under water)
  addBox(group, physics, 38, 2.0, 56, 0, -4.6, -79, mossyMat, 'basalt', { castShadow: false });
  // Raised perimeter dry walkways (y: -2.0)
  addBox(group, physics, 8, 2.0, 56, -15, -3.0, -79, travertineMat, 'sandstone', { castShadow: false });
  addBox(group, physics, 8, 2.0, 56, 15, -3.0, -79, travertineMat, 'sandstone', { castShadow: false });
  addBox(group, physics, 38, 2.0, 10, 0, -3.0, -56, travertineMat, 'sandstone', { castShadow: false });
  addBox(group, physics, 38, 2.0, 10, 0, -3.0, -100, travertineMat, 'sandstone', { castShadow: false });
  // Central mirror island
  addBox(group, physics, 9.5, 2.0, 12, 0, -3.0, -78, travertineMat, 'sandstone', { climbable: true });
  // Connecting low stepping causeways
  addBox(group, physics, 6.2, 2.0, 5.2, -7.8, -3.0, -78, mossyMat, 'basalt', { climbable: true });
  addBox(group, physics, 6.2, 2.0, 5.2, 7.8, -3.0, -78, mossyMat, 'basalt', { climbable: true });
  addBox(group, physics, 5.0, 2.0, 12.0, 0, -3.0, -66.5, mossyMat, 'basalt', { climbable: true });
  addBox(group, physics, 5.0, 2.0, 12.0, 0, -3.0, -89.5, mossyMat, 'basalt', { climbable: true });

  // Subterranean enclosing walls + vaulted ceiling with central Oculus
  addBox(group, physics, 5, 22, 58, -21, 7, -79, basaltMat, 'basalt', { castShadow: false });
  addBox(group, physics, 5, 22, 58, 21, 7, -79, basaltMat, 'basalt', { castShadow: false });
  // Ceiling panels leaving a central oculus shaft open at (0, 18, -78)
  addBox(group, physics, 44, 2.5, 20, 0, 18, -60, basaltMat, 'basalt', { collider: false, castShadow: false });
  addBox(group, physics, 44, 2.5, 20, 0, 18, -98, basaltMat, 'basalt', { collider: false, castShadow: false });
  addBox(group, physics, 14, 2.5, 20, -16, 18, -79, basaltMat, 'basalt', { collider: false, castShadow: false });
  addBox(group, physics, 14, 2.5, 20, 16, 18, -79, basaltMat, 'basalt', { collider: false, castShadow: false });

  // Dramatic volumetric Oculus god-ray piercing the cistern
  const rayGeo = new THREE.ConeGeometry(7.2, 22, 20, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xdff5f0,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const oculusRay = new THREE.Mesh(rayGeo, rayMat);
  oculusRay.position.set(0, 7.6, -78);
  group.add(oculusRay);
  godRays.push(oculusRay);

  const sunBeamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.75, 19.5, 12),
    new THREE.MeshBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  sunBeamCore.position.set(0, 8.2, -78);
  group.add(sunBeamCore);

  // Turquoise reflective cistern water
  const waterGeo = new THREE.PlaneGeometry(34, 44);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1e6f74,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.16,
    metalness: 0.55,
    transparent: true,
    opacity: isSoftwareGl ? 0.68 : 0.78,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, -2.35, -78);
  group.add(waterMesh);
  physics.waterVolumes.push({
    minX: -16,
    maxX: 16,
    minZ: -98,
    maxZ: -58,
    baseSurfaceY: -2.35,
    surfaceY: -2.35,
    minY: -4.2,
  });

  // Campfire #2 in Zone 2 entry
  const cf2Pos = { x: -11.5, y: -2.0, z: -56.5 };
  buildBrazier(group, cf2Pos.x, cf2Pos.y, cf2Pos.z, timberMat, flameMat);
  const cf2Light = new THREE.PointLight(0xff9c44, 24, 15, 1.7);
  cf2Light.position.set(cf2Pos.x, cf2Pos.y + 1.8, cf2Pos.z);
  group.add(cf2Light);
  campfireLights.push(cf2Light);
  campfires.push({ id: 'campfire_2', zone: 'zone2', position: cf2Pos, lit: true });

  // Zone 2 Sluice Wheel + Reset Lever
  addLever('lever_z2_sluice', 'zone2', 11.5, -2.0, -60, 'Drain Cistern Sluice', 'sluice_wheel');
  addLever('lever_z2_reset', 'zone2', -11.5, -2.0, -60, 'Reset Prism Mirrors', 'puzzle_reset');

  // Zone 2 Grapple Ring over southern cistern
  const g2Pos = { x: 0, y: 4.8, z: -87.5 };
  const g2Mesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g2Mesh.position.set(g2Pos.x, g2Pos.y, g2Pos.z);
  group.add(g2Mesh);
  grappleAnchors.push({ id: 'grapple_z2_cistern', zone: 'zone2', position: g2Pos, radius: 22, label: 'Grapple Cistern', active: true });
  grappleMeshes.set('grapple_z2_cistern', g2Mesh);
  scannableMeshes.push({ id: 'grapple_z2_cistern', obj: g2Mesh, baseEmissive: 0.35 });

  // Three Rotatable Bronze Prism Mirrors
  const addMirror = (id: string, x: number, y: number, z: number, initialYaw: number, targetYaw: number, emitsToId: string | null, label: string) => {
    const mm = buildMirrorMesh(verdigrisMat, brassMat);
    mm.position.set(x, y, z);
    const head = mm.getObjectByName('mirrorHead')!;
    head.rotation.y = initialYaw;
    group.add(mm);
    mirrors.push({
      id,
      zone: 'zone2',
      position: { x, y, z },
      yaw: initialYaw,
      targetYaw,
      locked: false,
      receivesBeam: id === 'mirror_1',
      emitsToId,
      label,
    });
    mirrorMeshes.set(id, mm);
    scannableMeshes.push({ id, obj: mm, baseEmissive: 0 });
  };

  addMirror('mirror_1', 0, -2.0, -78, 0.78, Math.PI * 0.5, 'mirror_2', 'Rotate Central Prism');
  addMirror('mirror_2', 13.5, -2.0, -78, -0.45, Math.PI, 'mirror_3', 'Rotate East Prism');
  addMirror('mirror_3', 13.5, -2.0, -96, 1.15, -Math.PI * 0.5, 'receptor', 'Rotate Vault Prism');

  // Light beam segments (hidden until upstream mirror aligns)
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8a3,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 8), beamMat.clone());
    bm.rotation.z = Math.PI / 2;
    bm.visible = false;
    group.add(bm);
    mirrorBeams.push(bm);
  }

  // Zone 2 -> Zone 3 Receptor Gate
  const gate2Mesh = new THREE.Group();
  const g2Left = new THREE.Mesh(new THREE.BoxGeometry(4.0, 6.2, 1.1), verdigrisMat);
  g2Left.position.set(-2.05, 1.1, -104.5);
  const g2Right = g2Left.clone();
  g2Right.position.x = 2.05;
  const g2Core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), brassMat);
  g2Core.position.set(0, 1.5, -103.7);
  gate2Mesh.add(g2Left, g2Right, g2Core);
  group.add(gate2Mesh);

  addBox(group, physics, 15, 16, 2.2, -11.5, 4, -104.5, basaltMat, 'basalt');
  addBox(group, physics, 15, 16, 2.2, 11.5, 4, -104.5, basaltMat, 'basalt');
  physics.colliders.push({
    minX: -4.2,
    maxX: 4.2,
    minY: -2.0,
    maxY: 5.5,
    minZ: -105.3,
    maxZ: -103.7,
    surface: 'bronze',
    isGate: true,
    gateId: 'gate_2',
  });

  // =========================================================================
  // ZONE 3 — THE SUNKEN ASTROLABE (z: -105 to -162, floor y: -2.0)
  // =========================================================================
  // Monumental octagonal vault arena floor
  addBox(group, physics, 52, 2.0, 60, 0, -3.0, -134, basaltMat, 'basalt', { castShadow: false });
  // Brass astrolabe inlaid floor ring (offset +0.02 Y to prevent Z-fighting)
  const floorInlay = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.2, 48), brassMat);
  floorInlay.rotation.x = -Math.PI / 2;
  floorInlay.position.set(0, -1.97, -134);
  group.add(floorInlay);
  const floorInlayInner = new THREE.Mesh(new THREE.RingGeometry(5.5, 5.9, 36), verdigrisMat);
  floorInlayInner.rotation.x = -Math.PI / 2;
  floorInlayInner.position.set(0, -1.96, -134);
  group.add(floorInlayInner);

  // Vault outer ring pillars & walls
  addBox(group, physics, 5, 28, 60, -25, 10, -134, basaltMat, 'basalt', { castShadow: false });
  addBox(group, physics, 5, 28, 60, 25, 10, -134, basaltMat, 'basalt', { castShadow: false });
  addBox(group, physics, 54, 28, 5, 0, 10, -163, basaltMat, 'basalt', { castShadow: false });

  // Four crumbling stone cover pillars for the Bronze Sentinel encounter
  const pillarCoords = [
    [-9.5, -124],
    [9.5, -124],
    [-9.5, -144],
    [9.5, -144],
  ];
  for (const [px, pz] of pillarCoords) {
    const pMesh = addBox(group, physics, 2.8, 7.2, 2.8, px, 1.6, pz, travertineMat, 'sandstone', { climbable: true });
    coverPillars.push(pMesh);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 3.4), verdigrisMat);
    cap.position.set(px, 5.4, pz);
    group.add(cap);
  }

  // Colossal counter-rotating brass celestial rings suspended above the arena
  const ringRadii = [16.5, 12.2, 8.2];
  ringRadii.forEach((rad, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.52 - i * 0.08, 12, 64), i === 1 ? verdigrisMat : brassMat);
    ring.position.set(0, 12.5, -134);
    ring.rotation.x = i === 0 ? 0.42 : i === 1 ? -0.58 : 0.25;
    ring.rotation.y = i * 0.7;
    group.add(ring);
    astrolabeRings.push(ring);
  });

  // Dramatic Vault Zenith God-Ray illuminating the Astrolabe core
  const zenithRay = new THREE.Mesh(new THREE.ConeGeometry(9.5, 28, 20, 1, true), rayMat);
  zenithRay.position.set(0, 11.5, -134);
  group.add(zenithRay);
  godRays.push(zenithRay);

  // Two high arena grapple anchors for acrobatic evasion during the boss fight
  const bossGrapples = [
    { id: 'grapple_z3_west', x: -13.5, y: 5.8, z: -134, label: 'Grapple West Ring' },
    { id: 'grapple_z3_east', x: 13.5, y: 5.8, z: -134, label: 'Grapple East Ring' },
  ];
  for (const bg of bossGrapples) {
    const bm = buildGrappleRingMesh(brassMat, grappleGlowMat);
    bm.position.set(bg.x, bg.y, bg.z);
    group.add(bm);
    grappleAnchors.push({ id: bg.id, zone: 'zone3', position: { x: bg.x, y: bg.y, z: bg.z }, radius: 24, label: bg.label, active: true });
    grappleMeshes.set(bg.id, bm);
    scannableMeshes.push({ id: bg.id, obj: bm, baseEmissive: 0.35 });
  }

  // Three Astrolabe Alignment Levers
  addLever('lever_z3_ring1', 'zone3', -18.5, -2.0, -120, 'Align Outer Ring', 'astrolabe_ring', '0');
  addLever('lever_z3_ring2', 'zone3', 18.5, -2.0, -120, 'Align Meridian Ring', 'astrolabe_ring', '1');
  addLever('lever_z3_ring3', 'zone3', 0, -2.0, -152.5, 'Align Zenith Core', 'astrolabe_ring', '2');

  // Final Astrolabe Crown Altar
  const crownAltar = new THREE.Group();
  crownAltar.position.set(0, -2.0, -156);
  const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 0.9, 12), travertineMat);
  altarBase.position.y = 0.45;
  const altarCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), brassMat);
  altarCore.position.y = 2.0;
  altarCore.name = 'crownCore';
  const altarHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.06, 8, 28),
    new THREE.MeshStandardMaterial({
      color: 0xf4cf78,
      emissive: 0xd69a34,
      emissiveIntensity: 0.9,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  altarHalo.position.y = 2.0;
  crownAltar.add(altarBase, altarCore, altarHalo);
  group.add(crownAltar);

  // Subtle Zone 3 braziers (keep active PointLights capped <= 6 total)
  const b3L = new THREE.PointLight(0xffb466, 28, 30, 1.4);
  b3L.position.set(-14, 4.5, -134);
  group.add(b3L);
  braziers.push(b3L);

  const b3R = new THREE.PointLight(0x52c7c2, 24, 30, 1.5);
  b3R.position.set(14, 4.5, -134);
  group.add(b3R);
  braziers.push(b3R);

  // =========================================================================
  // COLLECTIBLES: 9 Chronicle Relics & 6 Orrery Shards
  // =========================================================================
  for (const r of CHRONICLE_RELICS) {
    const rm = buildRelicMesh(brassMat);
    rm.position.set(r.position.x, r.position.y, r.position.z);
    group.add(rm);
    relicMeshes.set(r.id, rm);
    scannableMeshes.push({ id: r.id, obj: rm, baseEmissive: 0.75 });
  }
  for (const s of ORRERY_SHARDS) {
    const sm = buildShardMesh();
    sm.position.set(s.position.x, s.position.y, s.position.z);
    group.add(sm);
    shardMeshes.set(s.id, sm);
    scannableMeshes.push({ id: s.id, obj: sm, baseEmissive: 0.8 });
  }

  // Drifting golden dust & pollen motes across all 3 zones
  const moteCount = isSoftwareGl ? 120 : 280;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (Math.random() - 0.5) * 34;
    motePositions[i * 3 + 1] = Math.random() * 14 - 1.5;
    motePositions[i * 3 + 2] = 6 - Math.random() * 164;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.22,
    map: textures.sparkSprite,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(moteGeo, moteMat);
  group.add(dustPoints);

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    group,
    grappleAnchors,
    grappleMeshes,
    mirrors,
    mirrorMeshes,
    mirrorBeams,
    plates,
    plateMeshes,
    levers,
    leverMeshes,
    campfires,
    campfireLights,
    relicMeshes,
    shardMeshes,
    gate1Mesh,
    gate2Mesh,
    waterMesh,
    astrolabeRings,
    godRays,
    pennants,
    braziers,
    birds,
    dustPoints,
    crownAltar,
    coverPillars,
    sunBeamCore,
    scannableMeshes,
    dispose,
  };
}
