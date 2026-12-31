import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { WorldRefs } from '../rendering/WorldBuilder.ts';
import { AtmosphereDirector } from './AtmosphereDirector.ts';

function makeMinimalWorld(): WorldRefs {
  const z2Batch = new THREE.Mesh();
  const z3Batch = new THREE.Mesh();
  const z2Prop = new THREE.Object3D();
  z2Prop.position.set(0, 0, -68);
  const z3Prop = new THREE.Object3D();
  z3Prop.position.set(0, 0, -135);
  const z1Prop = new THREE.Object3D();
  z1Prop.position.set(0, 0, -12);
  const hiddenRelic = new THREE.Object3D();
  hiddenRelic.position.set(0, 0, -12);
  hiddenRelic.visible = false;

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(0x5292c8) },
      uHorizon: { value: new THREE.Color(0xf2d1a0) },
      uGround: { value: new THREE.Color(0x9a6d44) },
      uCloudOpacity: { value: 0.3 },
      uTime: { value: 0 },
      uCelestialGlow: { value: 0 },
    },
  });

  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSplashTime: { value: 0 },
    },
  });

  return {
    skyDome: new THREE.Mesh(),
    skyMat,
    waterMesh: new THREE.Mesh(),
    waterMat,
    godRayMats: [],
    godRays: [],
    pennants: [],
    foliageGroups: [z1Prop, z2Prop, z3Prop],
    birds: [],
    dustPoints: new THREE.Points(),
    dustSheets: [],
    heatShimmers: [],
    lizards: [],
    flameMeshes: [],
    mirrorMeshes: new Map(),
    leverMeshes: new Map(),
    grappleMeshes: new Map(),
    astrolabeRings: [],
    pendulumMeshes: new Map(),
    dartMeshes: new Map(),
    counterweightMeshes: new Map(),
    ambientLanterns: [],
    underfloorGears: [],
    crownAltar: new THREE.Group(),
    campfireFlames: [],
    campfireLights: [],
    zone2Batches: [z2Batch],
    zone3Batches: [z3Batch],
    // Kept outside culled lists to verify director does not unhide collected relics
    relicMeshes: new Map([['relic_test', hiddenRelic]]),
  } as unknown as WorldRefs;
}

const mockRenderer = { toneMappingExposure: 1.0 } as THREE.WebGLRenderer;

test('AtmosphereDirector hides Zone 2 & 3 batches behind closed gates and reveals them when opened', () => {
  const scene = new THREE.Scene();
  const dir = new AtmosphereDirector(scene, true, false, 512);
  const cam = new THREE.PerspectiveCamera();
  const world = makeMinimalWorld();
  const playerPos = new THREE.Vector3(0, 0, 0);

  // Zone 1, Gate 1 closed, Gate 2 closed -> Z2 & Z3 hidden, Z1 visible, relic stays hidden
  dir.update(0.016, 1.0, {
    zone: 'zone1',
    darkness: false,
    underwater: false,
    scene,
    renderer: mockRenderer,
    camera: cam,
    cameraYaw: 0,
    playerPos,
    world,
    zone1GateOpen: false,
    zone2Solved: false,
  });

  assert.equal(world.zone2Batches![0].visible, false);
  assert.equal(world.zone3Batches![0].visible, false);
  assert.equal(world.foliageGroups[0].visible, true);
  assert.equal(world.foliageGroups[1].visible, false);
  assert.equal(world.foliageGroups[2].visible, false);
  assert.equal(world.relicMeshes.get('relic_test')!.visible, false);

  // Gate 1 opens -> Z2 revealed while Z3 stays hidden
  dir.update(0.016, 2.0, {
    zone: 'zone1',
    darkness: false,
    underwater: false,
    scene,
    renderer: mockRenderer,
    camera: cam,
    cameraYaw: 0,
    playerPos,
    world,
    zone1GateOpen: true,
    zone2Solved: false,
  });

  assert.equal(world.zone2Batches![0].visible, true);
  assert.equal(world.zone3Batches![0].visible, false);
  assert.equal(world.foliageGroups[1].visible, true);
  assert.equal(world.foliageGroups[2].visible, false);

  // Zone 3 entered -> both revealed, relic still untouched
  dir.update(0.016, 3.0, {
    zone: 'zone3',
    darkness: false,
    underwater: false,
    scene,
    renderer: mockRenderer,
    camera: cam,
    cameraYaw: 0,
    playerPos,
    world,
    zone1GateOpen: true,
    zone2Solved: true,
  });

  assert.equal(world.zone2Batches![0].visible, true);
  assert.equal(world.zone3Batches![0].visible, true);
  assert.equal(world.foliageGroups[2].visible, true);
  assert.equal(world.relicMeshes.get('relic_test')!.visible, false);
});

test('AtmosphereDirector updates shader uTime for flames, foliage, water, and sky', () => {
  const scene = new THREE.Scene();
  const dir = new AtmosphereDirector(scene, true, false, 512);
  const cam = new THREE.PerspectiveCamera();
  const world = makeMinimalWorld();
  const flameMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } } });
  const windUniform = { uTime: { value: 0 } };
  world.flameShaderMat = flameMat;
  world.foliageWindUniforms = [windUniform];

  dir.update(0.05, 4.25, {
    zone: 'zone1',
    darkness: false,
    underwater: false,
    scene,
    renderer: mockRenderer,
    camera: cam,
    cameraYaw: 0,
    playerPos: new THREE.Vector3(),
    world,
  });

  assert.equal(world.skyMat.uniforms.uTime.value, 4.25);
  assert.equal(world.waterMat.uniforms.uTime.value, 4.25);
  assert.equal(flameMat.uniforms.uTime.value, 4.25);
  assert.equal(windUniform.uTime.value, 4.25);
});
