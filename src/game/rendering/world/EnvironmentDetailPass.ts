import * as THREE from 'three';
import { createGodRayMaterial, type WorldBuildState } from './WorldProps';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Adds grounded micro-detail before static geometry batching:
 * 1) Wall-to-floor seam darkening strips along canyon walls, cistern plinths, and sanctum ring.
 * 2) Single InstancedMesh rubble/pebble scatter per zone.
 * 3) Zone 2 cistern waterline wet-band + soft shoreline foam trim.
 * 4) Subtle additive dust-sunbeam shafts in Zone 1 canyon gaps and Zone 3 oculus dome.
 */
export function applyEnvironmentDetailPass(state: WorldBuildState): void {
  const { group } = state;

  // 1) Wall-to-floor seam weathering darkening material (zero z-fight, polygonOffset)
  const seamMat = new THREE.MeshBasicMaterial({
    name: 'seamWeathering',
    color: 0x16110c,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const addSeamStrip = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, seamMat);
    m.position.set(x, y, z);
    m.renderOrder = 1;
    m.userData.allowBatch = true;
    group.add(m);
  };

  // Zone 1 canyon base seams
  addSeamStrip(-19.6, 0.24, -14, 1.35, 0.48, 52);
  addSeamStrip(19.6, 0.24, -14, 1.35, 0.48, 52);
  addSeamStrip(0, 0.24, -39.5, 38, 0.48, 1.4);

  // Zone 2 cistern rim darkening & wet-line band
  const wetLineMat = new THREE.MeshStandardMaterial({
    name: 'cisternWetLine',
    color: 0x1c2b2c,
    roughness: 0.24,
    metalness: 0.08,
    transparent: true,
    opacity: 0.62,
  });
  const addWetBand = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wetLineMat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
  };
  addWetBand(-20.4, -1.65, -78, 0.9, 1.55, 50);
  addWetBand(20.4, -1.65, -78, 0.9, 1.55, 50);
  addWetBand(0, -1.65, -103.5, 42, 1.55, 0.9);
  addWetBand(0, -1.65, -53.2, 42, 1.55, 0.9);

  // Soft shoreline foam trim (static subtle ring edge)
  const foamMat = new THREE.MeshBasicMaterial({
    name: 'cisternFoamTrim',
    color: 0x9fe4df,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const foamGeo = new THREE.PlaneGeometry(40.2, 0.65);
  foamGeo.rotateX(-Math.PI / 2);
  for (const fz of [-54.2, -102.2]) {
    const f = new THREE.Mesh(foamGeo.clone(), foamMat);
    f.position.set(0, -1.04, fz);
    f.renderOrder = 2;
    f.userData.allowBatch = true;
    group.add(f);
  }
  const foamSideGeo = new THREE.PlaneGeometry(0.65, 48.0);
  foamSideGeo.rotateX(-Math.PI / 2);
  for (const fx of [-19.4, 19.4]) {
    const f = new THREE.Mesh(foamSideGeo.clone(), foamMat);
    f.position.set(fx, -1.04, -78.2);
    f.renderOrder = 2;
    f.userData.allowBatch = true;
    group.add(f);
  }
  foamGeo.dispose();
  foamSideGeo.dispose();

  // Zone 3 astrolabe sanctum floor ring seam
  const sanctumSeam = new THREE.Mesh(new THREE.RingGeometry(19.6, 21.8, 40), seamMat);
  sanctumSeam.rotation.x = -Math.PI / 2;
  sanctumSeam.position.set(0, 0.03, -152);
  sanctumSeam.renderOrder = 1;
  sanctumSeam.userData.allowBatch = true;
  group.add(sanctumSeam);

  // 2) Instanced rubble/pebble scatter (1 draw call per zone)
  const pebbleGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const dummy = new THREE.Object3D();

  const buildZoneRubble = (
    name: string,
    seed: number,
    mat: THREE.Material,
    count: number,
    placeFn: (rng: () => number, i: number) => [number, number, number, number, number]
  ) => {
    const rng = seededRand(seed);
    const inst = new THREE.InstancedMesh(pebbleGeo, mat, count);
    inst.name = name;
    inst.castShadow = false;
    inst.receiveShadow = true;
    for (let i = 0; i < count; i++) {
      const [x, y, z, s, ry] = placeFn(rng, i);
      dummy.position.set(x, y + s * 0.05, z);
      dummy.rotation.set(rng() * 0.4, ry, rng() * 0.4);
      dummy.scale.set(s * (0.85 + rng() * 0.55), s * (0.38 + rng() * 0.35), s * (0.85 + rng() * 0.55));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  };

  buildZoneRubble('rubble_zone1', 101, state.mats.sandstoneMat, 96, (rng, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (9.5 + rng() * 9.8);
    const z = 8 - rng() * 44;
    return [x, 0, z, 0.55 + rng() * 1.4, rng() * Math.PI * 2];
  });

  buildZoneRubble('rubble_zone2', 202, state.mats.basaltMat, 80, (rng, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (11.5 + rng() * 8.2);
    const z = -54 - rng() * 48;
    return [x, -2.18, z, 0.5 + rng() * 1.25, rng() * Math.PI * 2];
  });

  buildZoneRubble('rubble_zone3', 303, state.mats.basaltMat, 88, (rng) => {
    const ang = rng() * Math.PI * 2;
    const r = 13.5 + rng() * 11.5;
    return [Math.cos(ang) * r, 0, -152 + Math.sin(ang) * r, 0.6 + rng() * 1.5, rng() * Math.PI * 2];
  });

  // 3) Volumetric additive dust-sunbeam shafts in Zone 1 canyon gaps & Zone 3 oculus dome
  const addDustShaft = (
    x: number,
    y: number,
    z: number,
    topR: number,
    botR: number,
    h: number,
    rx: number,
    rz: number,
    colorHex: number,
    opacity: number
  ) => {
    const mat = createGodRayMaterial(colorHex, opacity);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, h, 14, 1, true), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    mesh.renderOrder = 3;
    group.add(mesh);
    state.godRays.push(mesh);
    state.godRayMats.push(mat);
  };

  addDustShaft(-6.5, 11.5, -10, 1.3, 4.4, 24, 0.14, -0.26, 0xffdfb0, 0.085);
  addDustShaft(7.2, 12.2, -26, 1.5, 4.9, 26, 0.12, -0.22, 0xffd59c, 0.075);
  addDustShaft(0, 18.0, -152, 2.8, 8.6, 36, 0.0, 0.0, 0xffdf9e, 0.095);
}
