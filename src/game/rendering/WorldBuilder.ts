import * as THREE from 'three';
import { CHRONICLE_RELICS, createSeededRng, ORRERY_SHARDS } from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
import type { ShootableShortcutDef, ZoneId } from '../types';
import type { ProceduralTextureSet } from './TextureFactory';
import { applyWorldMacroVariation } from './world/WorldMaterials';
import {
  addBox,
  buildRelicMesh,
  buildShardMesh,
  createSharedCollectibleAssets,
  createSkyDome,
  disposeCachedCampMaterials,
  disposeCachedSkyPropMaterials,
  type WorldBuildState,
  type WorldMaterialLibrary,
  type WorldRefs,
} from './world/WorldProps';
import { buildSluiceZone } from './world/SluiceBuilder';
import { buildCisternZone } from './world/CisternBuilder';
import { buildAstrolabeZone } from './world/AstrolabeBuilder';
import { batchGroupStaticMeshes } from './world/GeometryBatcher';
import { applyEnvironmentDetailPass } from './world/EnvironmentDetailPass';
import { buildInstancedFlames } from './world/InstancedFlames';
import { buildWindFoliageBatches } from './world/WindFoliageBatch';

export type { WorldRefs };

function createWorldMaterials(textures: ProceduralTextureSet): WorldMaterialLibrary {
  return {
    basaltMat: applyWorldMacroVariation(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.basalt.map,
        normalMap: textures.basalt.normalMap,
        roughnessMap: textures.basalt.roughnessMap,
        aoMap: textures.basalt.aoMap,
        aoMapIntensity: 0.78,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.94,
        metalness: 0.04,
      }),
      { variantKey: 'basalt', driftStrength: 0.16, dustStrength: 0.08, wetZone2: true }
    ),
    sandstoneMat: applyWorldMacroVariation(
      new THREE.MeshStandardMaterial({
        color: 0xdab88f,
        map: textures.sandstone.map,
        normalMap: textures.sandstone.normalMap,
        roughnessMap: textures.sandstone.roughnessMap,
        aoMap: textures.sandstone.aoMap,
        aoMapIntensity: 0.68,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.94,
        metalness: 0.01,
      }),
      { variantKey: 'sandstone', driftStrength: 0.18, dustStrength: 0.14 }
    ),
    travertineMat: applyWorldMacroVariation(
      new THREE.MeshStandardMaterial({
        color: 0xddd0bc,
        map: textures.travertine.map,
        normalMap: textures.travertine.normalMap,
        roughnessMap: textures.travertine.roughnessMap,
        aoMap: textures.travertine.aoMap,
        aoMapIntensity: 0.76,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.78,
        metalness: 0.04,
      }),
      { variantKey: 'travertine', driftStrength: 0.16, dustStrength: 0.15, wetZone2: true }
    ),
    flutedMat: applyWorldMacroVariation(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.flutedStone.map,
        normalMap: textures.flutedStone.normalMap,
        roughnessMap: textures.flutedStone.roughnessMap,
        aoMap: textures.flutedStone.aoMap,
        aoMapIntensity: 0.82,
        normalScale: new THREE.Vector2(1.3, 1.3),
        roughness: 0.76,
        metalness: 0.04,
      }),
      { variantKey: 'fluted', driftStrength: 0.14, dustStrength: 0.12, wetZone2: true }
    ),
    mossyMat: applyWorldMacroVariation(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.mossyStone.map,
        normalMap: textures.mossyStone.normalMap,
        roughnessMap: textures.mossyStone.roughnessMap,
        aoMap: textures.mossyStone.aoMap,
        aoMapIntensity: 0.78,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.78,
        metalness: 0.05,
      }),
      { variantKey: 'mossy', driftStrength: 0.16, dustStrength: 0.04, wetZone2: true }
    ),
    verdigrisMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.verdigrisBronze.map,
      normalMap: textures.verdigrisBronze.normalMap,
      roughnessMap: textures.verdigrisBronze.roughnessMap,
      aoMap: textures.verdigrisBronze.aoMap,
      aoMapIntensity: 0.72,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.62,
      metalness: 0.76,
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.polishedBrass.map,
      normalMap: textures.polishedBrass.normalMap,
      roughnessMap: textures.polishedBrass.roughnessMap,
      aoMap: textures.polishedBrass.aoMap,
      aoMapIntensity: 0.58,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.24,
      metalness: 0.94,
    }),
    timberMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.timber.map,
      normalMap: textures.timber.normalMap,
      roughnessMap: textures.timber.roughnessMap,
      aoMap: textures.timber.aoMap,
      aoMapIntensity: 0.72,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.88,
      metalness: 0.02,
    }),
    fabricMat: new THREE.MeshStandardMaterial({
      color: 0xb9aa8d,
      map: textures.fabric.map,
      normalMap: textures.fabric.normalMap,
      roughnessMap: textures.fabric.roughnessMap,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    leatherMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.leather.map,
      normalMap: textures.leather.normalMap,
      roughnessMap: textures.leather.roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
    }),
    clayMat: new THREE.MeshStandardMaterial({
      color: 0x864c31,
      normalMap: textures.sandstone.normalMap,
      roughnessMap: textures.sandstone.roughnessMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.02,
    }),
    scrubMat: new THREE.MeshStandardMaterial({
      color: 0x565e3d,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    vineMat: new THREE.MeshStandardMaterial({
      color: 0x354529,
      roughness: 0.94,
      metalness: 0.0,
    }),
    inscriptionMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.inscriptions,
      roughness: 0.78,
      metalness: 0.08,
    }),
    pennantMat: new THREE.MeshStandardMaterial({
      color: 0x8d3a20,
      map: textures.linen.map,
      normalMap: textures.linen.normalMap,
      roughnessMap: textures.linen.roughnessMap,
      roughness: 0.94,
      side: THREE.DoubleSide,
    }),
    flameMat: new THREE.MeshBasicMaterial({
      color: 0xff5212,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
    grappleGlowMat: new THREE.MeshStandardMaterial({
      color: 0xe6bf6e,
      emissive: 0xd99b38,
      emissiveIntensity: 0.38,
      metalness: 0.92,
      roughness: 0.2,
    }),
  };
}

export function buildWorld(
  physics: PhysicsWorld,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): WorldRefs {
  const group = new THREE.Group();
  group.name = 'VesperaWorld';

  const sky = createSkyDome();
  group.add(sky.mesh);

  const mats = createWorldMaterials(textures);
  const state: WorldBuildState = {
    group,
    physics,
    textures,
    isSoftwareGl,
    mats,
    grappleAnchors: [],
    grappleMeshes: new Map(),
    mirrors: [],
    mirrorMeshes: new Map(),
    mirrorBeams: [],
    plates: [],
    plateMeshes: new Map(),
    levers: [],
    leverMeshes: new Map(),
    campfires: [],
    campfireLights: [],
    campfireOrigins: [],
    smokeOrigins: [],
    flameMeshes: [],
    relicMeshes: new Map(),
    shardMeshes: new Map(),
    godRays: [],
    godRayMats: [],
    pennants: [],
    foliageGroups: [],
    braziers: [],
    birds: [],
    astrolabeRings: [],
    coverPillars: [],
    destructiblePillars: [],
    crumblingLedges: [],
    crumblingMeshes: new Map(),
    pendulums: [],
    pendulumMeshes: new Map(),
    dartTraps: [],
    dartMeshes: new Map(),
    steamVents: [],
    steamVentMeshes: new Map(),
    counterweightBlocks: [],
    counterweightMeshes: new Map(),
    reedCoverSpots: [],
    dustSheets: [],
    heatShimmers: [],
    lizards: [],
    zone1CircuitMats: [],
    ambientLanterns: [],
    underfloorGears: [],
    sentinelTethers: [],
    scannableMeshes: [],
  };

  // Assemble the three handcrafted zones
  const { gate1Mesh } = buildSluiceZone(state);
  const { gate2Mesh, waterMesh, waterMat, buoyantRaft, buoyantRaftColliderIndex, sunBeamCore } = buildCisternZone(state);
  const { crownAltar, crownBeam } = buildAstrolabeZone(state);

  // Subtle heat-shimmer cards floating above campfires
  const shimmerMat = new THREE.MeshBasicMaterial({
    map: textures.smokeSprite,
    color: 0xffd79c,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const cf of state.campfireOrigins) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.4), shimmerMat);
    sh.position.set(cf.x, cf.y + 1.9, cf.z);
    sh.userData = { baseY: sh.position.y, phase: cf.x * 1.3 + cf.z };
    group.add(sh);
    state.heatShimmers.push(sh);
  }

  // Hanging expedition survey lanterns swaying subtly in canyon & cistern drafts
  const lanternCoords = [
    { x: -3.6, y: 4.8, z: -20 },
    { x: 3.6, y: 4.8, z: -36 },
    { x: -8.5, y: 2.2, z: -66 },
    { x: 8.5, y: 2.2, z: -86 },
  ];
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b2,
    emissive: 0xffb347,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.05,
  });
  const chainGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5);
  const capGeo = new THREE.ConeGeometry(0.24, 0.18, 6);
  const globeGeo = new THREE.CylinderGeometry(0.13, 0.12, 0.28, 6);
  const baseGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.08, 6);
  for (const lc of lanternCoords) {
    const lg = new THREE.Group();
    lg.position.set(lc.x, lc.y, lc.z);
    const chain = new THREE.Mesh(chainGeo, mats.verdigrisMat);
    chain.position.y = -0.7;
    const cap = new THREE.Mesh(capGeo, mats.verdigrisMat);
    cap.position.y = -1.42;
    const globe = new THREE.Mesh(globeGeo, lanternGlassMat);
    globe.position.y = -1.62;
    const base = new THREE.Mesh(baseGeo, mats.brassMat);
    base.position.y = -1.8;
    lg.add(chain, cap, globe, base);
    group.add(lg);
    state.ambientLanterns.push(lg);
  }

  // Collectibles: 9 Chronicle Relics & 6 Orrery Shards (shared materials & geometries)
  const sharedCollectibles = createSharedCollectibleAssets(textures.sparkSprite);
  for (let i = 0; i < CHRONICLE_RELICS.length; i++) {
    const r = CHRONICLE_RELICS[i];
    const rm = buildRelicMesh(mats.brassMat, i, sharedCollectibles);
    rm.position.set(r.position.x, r.position.y, r.position.z);
    group.add(rm);
    state.relicMeshes.set(r.id, rm);
    state.scannableMeshes.push({ id: r.id, obj: rm, baseEmissive: 0.75 });
  }
  for (const s of ORRERY_SHARDS) {
    const sm = buildShardMesh(sharedCollectibles);
    sm.position.set(s.position.x, s.position.y, s.position.z);
    group.add(sm);
    state.shardMeshes.set(s.id, sm);
    state.scannableMeshes.push({ id: s.id, obj: sm, baseEmissive: 0.8 });
  }

  // Shootable rope/pulley shortcuts
  const shortcuts: ShootableShortcutDef[] = [];
  const shortcutMeshes = new Map<string, { platform: THREE.Mesh; rope: THREE.Mesh; knot: THREE.Mesh }>();
  const shortcutSpecs: {
    id: string;
    zone: ZoneId;
    x: number;
    z: number;
    restY: number;
    droppedY: number;
    label: string;
  }[] = [
    { id: 'shortcut_z1_ledge', zone: 'zone1', x: 9.8, z: -21.5, restY: 4.2, droppedY: 0.75, label: 'Zone 1 Ledge Counterweight' },
    { id: 'shortcut_z2_gallery', zone: 'zone2', x: -11.8, z: -70.5, restY: 2.9, droppedY: -1.15, label: 'Cistern Alcove Shortcut' },
  ];
  const knotMat = new THREE.MeshStandardMaterial({
    color: 0xf4c052,
    emissive: 0xd99b38,
    emissiveIntensity: 0.55,
    roughness: 0.55,
    metalness: 0.1,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb8935c, roughness: 0.92 });
  for (const sc of shortcutSpecs) {
    const colIdx = physics.colliders.length;
    const plat = addBox(group, physics, 2.8, 0.45, 2.8, sc.x, sc.restY, sc.z, mats.travertineMat, 'sandstone', { tileMeters: 2.2 });
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4.6, 8), ropeMat);
    rope.position.set(sc.x, sc.restY + 2.4, sc.z);
    group.add(rope);
    const knot = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), knotMat);
    knot.position.set(sc.x, sc.restY + 1.55, sc.z);
    group.add(knot);
    shortcuts.push({
      id: sc.id,
      zone: sc.zone,
      ropeTarget: { x: sc.x, y: sc.restY + 1.55, z: sc.z },
      platformRestY: sc.restY,
      platformDroppedY: sc.droppedY,
      colliderIndex: colIdx,
      triggered: false,
      label: sc.label,
    });
    shortcutMeshes.set(sc.id, { platform: plat, rope, knot });
  }

  // Deterministic drifting dust motes across all 3 zones
  const seededRng = createSeededRng(20261229);
  const moteCount = isSoftwareGl ? 130 : 320;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (seededRng() - 0.5) * 34;
    motePositions[i * 3 + 1] = seededRng() * 14 - 1.5;
    motePositions[i * 3 + 2] = 6 - seededRng() * 164;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.24,
    map: textures.sparkSprite,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(moteGeo, moteMat);
  group.add(dustPoints);

  // Add seam weathering, instanced rubble scatter, wet-line/foam trim, and volumetric dust shafts
  applyEnvironmentDetailPass(state);

  // Replace ~33 flame sprite triplets with 1 GPU-instanced procedural FBM flame billboard mesh
  const flameBatch = buildInstancedFlames(group, state.flameMeshes);

  // Collapse ~33 animated foliage Groups into ~2 merged GPU vertex-wind meshes
  const foliageBatch = buildWindFoliageBatches(group, state.foliageGroups);

  // Build exclusion set of all animated, interactive, destructible, or named meshes
  const excludeBatch = new Set<THREE.Object3D>([
    sky.mesh,
    gate1Mesh,
    gate2Mesh,
    waterMesh,
    buoyantRaft,
    sunBeamCore,
    crownAltar,
    crownBeam,
    dustPoints,
    ...foliageBatch.meshes,
    ...(flameBatch ? [flameBatch.mesh] : []),
  ]);
  const addAll = (items: Iterable<THREE.Object3D>) => {
    for (const item of items) excludeBatch.add(item);
  };
  addAll(state.grappleMeshes.values());
  addAll(state.mirrorMeshes.values());
  addAll(state.mirrorBeams);
  addAll(state.plateMeshes.values());
  addAll(state.leverMeshes.values());
  addAll(state.flameMeshes);
  addAll(state.relicMeshes.values());
  addAll(state.shardMeshes.values());
  addAll(state.astrolabeRings);
  addAll(state.godRays);
  addAll(state.pennants);
  addAll(state.foliageGroups);
  addAll(state.birds);
  addAll(state.coverPillars);
  addAll(state.crumblingMeshes.values());
  addAll(state.pendulumMeshes.values());
  addAll(state.dartMeshes.values());
  for (const puffs of state.steamVentMeshes.values()) addAll(puffs);
  addAll(state.counterweightMeshes.values());
  addAll(state.dustSheets);
  addAll(state.heatShimmers);
  addAll(state.lizards);
  addAll(state.ambientLanterns);
  addAll(state.underfloorGears);
  addAll(state.sentinelTethers);
  for (const sm of shortcutMeshes.values()) {
    excludeBatch.add(sm.platform);
    excludeBatch.add(sm.rope);
    excludeBatch.add(sm.knot);
  }
  for (const sc of state.scannableMeshes) excludeBatch.add(sc.obj);
  const cogL = group.getObjectByName('gate1CogLeft');
  const cogR = group.getObjectByName('gate1CogRight');
  if (cogL) excludeBatch.add(cogL);
  if (cogR) excludeBatch.add(cogR);
  // Keep animated Zone 1 circuit channel meshes separate (PuzzleSystem drives emissiveIntensity)
  const circuitMatSet = new Set<THREE.Material>(state.zone1CircuitMats);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !Array.isArray(obj.material) && circuitMatSet.has(obj.material)) {
      excludeBatch.add(obj);
    }
  });

  // Internally batch rigid sub-meshes inside animated/interactive groups
  // while keeping every named pivot, weakpoint, glass pane, and core intact.
  const batchEach = (items: Iterable<THREE.Object3D>) => {
    for (const item of items) {
      if (item instanceof THREE.Group) batchGroupStaticMeshes(item, { disposeSources: true });
    }
  };
  batchEach(state.grappleMeshes.values());
  batchEach(state.relicMeshes.values());
  batchEach(state.shardMeshes.values());
  batchEach(state.astrolabeRings);
  batchEach(state.coverPillars);
  batchEach(state.crumblingMeshes.values());
  batchEach(state.pendulumMeshes.values());
  batchEach(state.dartMeshes.values());
  batchEach(state.counterweightMeshes.values());
  batchEach(state.ambientLanterns);
  batchEach(state.underfloorGears);
  batchEach(state.lizards);
  for (const mm of state.mirrorMeshes.values()) {
    const head = mm.getObjectByName('mirrorHead');
    if (head) {
      const glass = head.getObjectByName('mirrorGlass');
      batchGroupStaticMeshes(head, {
        exclude: glass ? new Set([glass]) : undefined,
        disposeSources: true,
      });
      batchGroupStaticMeshes(mm, { exclude: new Set([head]), disposeSources: true });
    }
  }
  for (const lm of state.leverMeshes.values()) {
    const arm = lm.getObjectByName('leverArm');
    if (arm) {
      batchGroupStaticMeshes(arm, { disposeSources: true });
      batchGroupStaticMeshes(lm, { exclude: new Set([arm]), disposeSources: true });
    }
  }
  for (const bird of state.birds) {
    const lw = bird.getObjectByName('leftWing');
    const rw = bird.getObjectByName('rightWing');
    if (lw) batchGroupStaticMeshes(lw, { disposeSources: true });
    if (rw) batchGroupStaticMeshes(rw, { disposeSources: true });
    const wingEx = new Set<THREE.Object3D>();
    if (lw) wingEx.add(lw);
    if (rw) wingEx.add(rw);
    batchGroupStaticMeshes(bird, { exclude: wingEx, disposeSources: true });
  }
  if (gate1Mesh instanceof THREE.Group) batchGroupStaticMeshes(gate1Mesh, { disposeSources: true });
  if (gate2Mesh instanceof THREE.Group) batchGroupStaticMeshes(gate2Mesh, { disposeSources: true });
  if (buoyantRaft instanceof THREE.Group) batchGroupStaticMeshes(buoyantRaft, { disposeSources: true });
  if (crownAltar instanceof THREE.Group) {
    const core = crownAltar.getObjectByName('crownCore');
    batchGroupStaticMeshes(crownAltar, {
      exclude: core ? new Set([core]) : undefined,
      disposeSources: true,
    });
  }
  if (cogL instanceof THREE.Group) batchGroupStaticMeshes(cogL, { disposeSources: true });
  if (cogR instanceof THREE.Group) batchGroupStaticMeshes(cogR, { disposeSources: true });

  const staticBatchStats = batchGroupStaticMeshes(group, {
    exclude: excludeBatch,
    batchTransparent: true,
    disposeSources: true,
    splitByZone: true,
  });

  physics.rebuildSpatialGrid();

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          });
        } else if (!disposedMats.has(obj.material)) {
          disposedMats.add(obj.material);
          obj.material.dispose();
        }
      } else if (obj instanceof THREE.Sprite) {
        if (!disposedMats.has(obj.material)) {
          disposedMats.add(obj.material);
          obj.material.dispose();
        }
      }
    });
    disposeCachedSkyPropMaterials();
    disposeCachedCampMaterials();
  };

  return {
    group,
    skyMat: sky.mat,
    skyDome: sky.mesh,
    grappleAnchors: state.grappleAnchors,
    grappleMeshes: state.grappleMeshes,
    mirrors: state.mirrors,
    mirrorMeshes: state.mirrorMeshes,
    mirrorBeams: state.mirrorBeams,
    plates: state.plates,
    plateMeshes: state.plateMeshes,
    levers: state.levers,
    leverMeshes: state.leverMeshes,
    campfires: state.campfires,
    campfireLights: state.campfireLights,
    campfireOrigins: state.campfireOrigins,
    smokeOrigins: state.smokeOrigins,
    flameMeshes: state.flameMeshes,
    relicMeshes: state.relicMeshes,
    shardMeshes: state.shardMeshes,
    gate1Mesh,
    gate2Mesh,
    waterMesh,
    waterMat,
    astrolabeRings: state.astrolabeRings,
    godRays: state.godRays,
    godRayMats: state.godRayMats,
    pennants: state.pennants,
    foliageGroups: state.foliageGroups,
    braziers: state.braziers,
    birds: state.birds,
    dustPoints,
    crownAltar,
    crownBeam,
    coverPillars: state.coverPillars,
    destructiblePillars: state.destructiblePillars,
    crumblingLedges: state.crumblingLedges,
    crumblingMeshes: state.crumblingMeshes,
    pendulums: state.pendulums,
    pendulumMeshes: state.pendulumMeshes,
    dartTraps: state.dartTraps,
    dartMeshes: state.dartMeshes,
    steamVents: state.steamVents,
    steamVentMeshes: state.steamVentMeshes,
    counterweightBlocks: state.counterweightBlocks,
    counterweightMeshes: state.counterweightMeshes,
    buoyantRaft,
    buoyantRaftColliderIndex,
    reedCoverSpots: state.reedCoverSpots,
    dustSheets: state.dustSheets,
    heatShimmers: state.heatShimmers,
    lizards: state.lizards,
    sunBeamCore,
    zone1CircuitMats: state.zone1CircuitMats,
    ambientLanterns: state.ambientLanterns,
    underfloorGears: state.underfloorGears,
    sentinelTethers: state.sentinelTethers,
    shortcuts,
    shortcutMeshes,
    scannableMeshes: state.scannableMeshes,
    flameShaderMat: flameBatch?.material ?? null,
    foliageWindUniforms: foliageBatch.uniforms,
    zone2Batches: staticBatchStats.zone2Meshes ?? [],
    zone3Batches: staticBatchStats.zone3Meshes ?? [],
    dispose,
  };
}
