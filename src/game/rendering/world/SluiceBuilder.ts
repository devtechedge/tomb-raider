import * as THREE from 'three';
import { scaleBoxUVs } from '../TextureFactory';
import {
  addBox,
  addContactShadow,
  addCrumblingLedgeProp,
  addDartTrapProp,
  addLeverProp,
  addPlateProp,
  buildAmphoraClusterInstanced,
  buildBrazier,
  buildCampfireSite,
  buildCisternReeds,
  buildCompositeArch,
  buildDesertFern,
  buildExpeditionCamp,
  buildGnarledShrub,
  buildGrappleRingMesh,
  buildHangingVine,
  type WorldBuildState,
} from './WorldProps';

export function buildSluiceZone(state: WorldBuildState): { gate1Mesh: THREE.Group } {
  const { group, physics, textures, isSoftwareGl, mats } = state;
  const {
    basaltMat,
    sandstoneMat,
    travertineMat,
    flutedMat,
    verdigrisMat,
    brassMat,
    timberMat,
    fabricMat,
    leatherMat,
    clayMat,
    scrubMat,
    vineMat,
    inscriptionMat,
    pennantMat,
    flameMat,
    grappleGlowMat,
  } = mats;

  // =========================================================================
  // OUTER CANYON TERRAIN BACKDROP (Noise-displaced Socotra basalt cliffs!)
  // =========================================================================
  const vistaFloorGeo = new THREE.PlaneGeometry(360, 360, 12, 12);
  vistaFloorGeo.rotateX(-Math.PI / 2);
  const vistaFloor = new THREE.Mesh(vistaFloorGeo, sandstoneMat);
  vistaFloor.position.set(0, -14, -70);
  vistaFloor.receiveShadow = true;
  group.add(vistaFloor);

  const cliffGeo = new THREE.CylinderGeometry(3.4, 5.2, 30, 11, 7);
  const posAttr = cliffGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const angle = Math.atan2(vz, vx);
    const strata = Math.sin(vy * 0.62) * 0.42 + Math.cos(vy * 1.45) * 0.16;
    const ridge = Math.sin(angle * 3.0 + vy * 0.12) * 0.55;
    const radScale = 1.0 + (strata + ridge) * 0.14;
    posAttr.setX(i, vx * radScale);
    posAttr.setZ(i, vz * radScale);
  }
  cliffGeo.computeVertexNormals();

  const cliffCount = 52;
  const cliffInst = new THREE.InstancedMesh(cliffGeo, basaltMat, cliffCount);
  cliffInst.castShadow = false;
  cliffInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < cliffCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 26 - Math.floor(i / 2) * 8.2;
    const x = side * (22.5 + ((i * 7) % 13) + Math.abs(Math.sin(z * 0.08)) * 5.2);
    const scaleY = 0.72 + ((i * 13) % 10) * 0.15;
    const scaleXZ = 0.85 + ((i * 5) % 8) * 0.11;
    dummy.position.set(x, 7.5 + scaleY * 4.2, z);
    dummy.rotation.set(0, i * 0.9, side * 0.06);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    cliffInst.setMatrixAt(i, dummy.matrix);
    const shade = 0.76 + ((i * 17) % 10) * 0.036;
    cColor.setRGB(shade, shade * 0.95, shade * 0.89);
    cliffInst.setColorAt(i, cColor);
  }
  cliffInst.instanceMatrix.needsUpdate = true;
  if (cliffInst.instanceColor) cliffInst.instanceColor.needsUpdate = true;
  cliffInst.computeBoundingSphere();
  group.add(cliffInst);

  const boulderGeo = new THREE.DodecahedronGeometry(0.95, 1);
  const bp = boulderGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const n = 0.82 + 0.34 * Math.sin(bp.getX(i) * 4.1 + bp.getY(i) * 3.3 + bp.getZ(i) * 2.9);
    bp.setXYZ(i, bp.getX(i) * n, bp.getY(i) * n * 0.68, bp.getZ(i) * n);
  }
  boulderGeo.computeVertexNormals();
  const boulderCount = 68;
  const boulderInst = new THREE.InstancedMesh(boulderGeo, basaltMat, boulderCount);
  boulderInst.castShadow = !isSoftwareGl;
  boulderInst.receiveShadow = true;
  for (let i = 0; i < boulderCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const isZone2 = i >= 38;
    const z = isZone2 ? -54 - (i - 38) * 1.65 : 8 - (i / 38) * 52;
    const x = side * (12.8 + ((i * 11) % 5) * 0.85);
    const s = 0.42 + ((i * 7) % 10) * 0.11;
    const by = isZone2 ? -2.0 + s * 0.32 : 0 + s * 0.28;
    dummy.position.set(x, by, z);
    dummy.rotation.set(i * 0.5, i * 1.13, i * 0.25);
    dummy.scale.set(s * 1.25, s * 0.85, s);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(i, dummy.matrix);
    const shade = 0.72 + ((i * 13) % 8) * 0.04;
    cColor.setRGB(shade, shade * 0.94, shade * 0.88);
    boulderInst.setColorAt(i, cColor);
  }
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);

  const bladeGeo = new THREE.ConeGeometry(0.06, 0.78, 4);
  bladeGeo.translate(0, 0.36, 0);
  const scrubCount = 180;
  const scrubInst = new THREE.InstancedMesh(bladeGeo, scrubMat, scrubCount);
  for (let i = 0; i < scrubCount; i++) {
    const cluster = Math.floor(i / 6);
    const bladeIdx = i % 6;
    const side = cluster % 2 === 0 ? -1 : 1;
    const baseZ = 7 - cluster * 1.65;
    const baseX = side * (10.6 + ((cluster * 7) % 6) * 0.78);
    const a = (bladeIdx / 6) * Math.PI * 2 + cluster * 0.8;
    const lean = 0.28 + (bladeIdx % 3) * 0.16;
    const s = 0.62 + ((i * 5) % 6) * 0.15;
    dummy.position.set(baseX + Math.cos(a) * 0.12, -0.02, baseZ + Math.sin(a) * 0.12);
    dummy.rotation.set(Math.sin(a) * lean, a, Math.cos(a) * lean);
    dummy.scale.set(s * 0.85, s, s * 0.85);
    dummy.updateMatrix();
    scrubInst.setMatrixAt(i, dummy.matrix);
    cColor.setHSL(0.18 + (i % 5) * 0.02, 0.28, 0.26 + (i % 4) * 0.045);
    scrubInst.setColorAt(i, cColor);
  }
  scrubInst.instanceMatrix.needsUpdate = true;
  if (scrubInst.instanceColor) scrubInst.instanceColor.needsUpdate = true;
  scrubInst.computeBoundingSphere();
  group.add(scrubInst);

  const buttressGeo = new THREE.CylinderGeometry(2.6, 3.8, 17, 9, 5);
  const bPos = buttressGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const jag = 1.0 + Math.sin(vy * 0.85 + vx * 0.6) * 0.16 + Math.cos(vz * 0.9 - vy * 0.4) * 0.12;
    bPos.setXYZ(i, vx * jag, vy, vz * jag);
  }
  buttressGeo.computeVertexNormals();
  const buttressCount = 16;
  const buttressInst = new THREE.InstancedMesh(buttressGeo, basaltMat, buttressCount);
  buttressInst.receiveShadow = true;
  for (let i = 0; i < buttressCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 4 - Math.floor(i / 2) * 6.4;
    dummy.position.set(side * (16.4 + (i % 3) * 0.6), 7.8, z);
    dummy.rotation.set(0, i * 1.1, side * 0.04);
    dummy.scale.set(0.82 + (i % 3) * 0.14, 0.92 + (i % 4) * 0.12, 1.15);
    dummy.updateMatrix();
    buttressInst.setMatrixAt(i, dummy.matrix);
    const sh = 0.72 + (i % 5) * 0.05;
    cColor.setRGB(sh, sh * 0.95, sh * 0.9);
    buttressInst.setColorAt(i, cColor);
  }
  buttressInst.instanceMatrix.needsUpdate = true;
  if (buttressInst.instanceColor) buttressInst.instanceColor.needsUpdate = true;
  buttressInst.computeBoundingSphere();
  group.add(buttressInst);

  // =========================================================================
  // ZONE 1 — THE SUN-BLEACHED SLUICE (z: 8 to -46)
  // =========================================================================
  addBox(group, physics, 32, 4, 24, 0, -2, -2, sandstoneMat, 'sandstone', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 5.2, 0.14, 18, 0, 0.07, -4, travertineMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.6 });
  addBox(group, physics, 0.45, 0.24, 18, -2.75, 0.12, -4, flutedMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.0 });
  addBox(group, physics, 0.45, 0.24, 18, 2.75, 0.12, -4, flutedMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.0 });

  addBox(group, physics, 6, 16, 56, -19, 6, -18, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.2 });
  addBox(group, physics, 6, 16, 56, 19, 6, -18, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.2 });
  addBox(group, physics, 44, 14, 5, 0, 5, 11, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.2 });

  addBox(group, physics, 6, 1.0, 6, -12, 0.5, -8, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.5 });
  addBox(group, physics, 7, 2.2, 7, 13.5, 1.1, -24, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.5 });
  addBox(group, physics, 3.2, 1.0, 3.2, 9.2, 0.5, -24, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.2 });

  addBox(group, physics, 3.6, 3.6, 2.8, -4.5, -1.85, -17.5, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.4 });
  addBox(group, physics, 3.4, 3.4, 2.8, 3.5, -1.85, -18.5, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.4 });

  const fallenCol = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 3.2, 12), flutedMat);
  fallenCol.rotation.set(0.08, 0.65, Math.PI / 2);
  fallenCol.position.set(7.4, 0.56, -13.2);
  fallenCol.castShadow = true;
  fallenCol.receiveShadow = true;
  group.add(fallenCol);
  addContactShadow(group, textures.contactShadow, 1.4, 7.4, 0, -13.2, 0.45);

  addBox(group, physics, 32, 4, 25, 0, -2, -34.5, sandstoneMat, 'sandstone', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 4.8, 0.14, 18, 0, 0.07, -34, travertineMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.6 });

  // Chipped step nosing bevels & bronze relief glyph plaques along Zone 1 sightline
  for (let i = 0; i < 4; i++) {
    const zPos = -2 - i * 4.5;
    addBox(group, physics, 5.4, 0.06, 0.24, 0, 0.145, zPos, travertineMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 1.8 });
  }
  const grimeMat = new THREE.MeshBasicMaterial({ color: 0x261d14, transparent: true, opacity: 0.26, depthWrite: false });
  for (const side of [-1, 1]) {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.8, 1.35), inscriptionMat);
    plaque.position.set(side * 15.88, 2.2, -12.0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.04, 1.58), verdigrisMat);
    frame.position.set(side * 15.93, 2.2, -12.0);
    const grime = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 5.8), grimeMat);
    grime.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    grime.position.set(side * 15.94, 3.1, -27.8);
    group.add(frame, plaque, grime);
  }

  const tabletMesh = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(2.6, 3.2, 0.44), 2.6, 3.2, 0.44, 2.6), inscriptionMat);
  tabletMesh.position.set(-10, 1.6, -26);
  tabletMesh.rotation.y = 0.4;
  tabletMesh.castShadow = true;
  group.add(tabletMesh);
  addContactShadow(group, textures.contactShadow, 1.6, -10, 0, -26, 0.48);
  state.scannableMeshes.push({ id: 'insc_1', obj: tabletMesh, baseEmissive: 0 });

  buildCompositeArch(group, textures, 0, 0, -12, 14, 11.5, sandstoneMat, flutedMat, travertineMat, verdigrisMat, flameMat, state.flameMeshes, state.smokeOrigins, true);
  buildCompositeArch(group, textures, 0, 0, -28, 15, 12.0, basaltMat, flutedMat, travertineMat, verdigrisMat, flameMat, state.flameMeshes, state.smokeOrigins, true);

  // Instanced terracotta amphora clusters (reduces draw calls from 18 to 1)
  buildAmphoraClusterInstanced(group, clayMat, textures.contactShadow, [
    [-5.8, 0, -10.8, 1.05],
    [-5.05, 0, -11.3, 0.78],
    [5.8, 0, -10.4, 0.96],
    [8.6, 0, -3.5, 0.88],
    [-9.2, 0, -30.5, 1.0],
    [8.8, 0, -40.2, 1.1],
  ]);

  const ladderG = new THREE.Group();
  ladderG.position.set(-15.2, 0, -15.5);
  ladderG.rotation.z = -0.18;
  ladderG.rotation.y = 0.1;
  for (const lz of [-0.32, 0.32]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 6.2, 6), timberMat);
    rail.position.set(0, 3.1, lz);
    ladderG.add(rail);
  }
  for (let r = 0; r < 11; r++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 6), timberMat);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(0, 0.45 + r * 0.52, 0);
    ladderG.add(rung);
  }
  group.add(ladderG);

  state.foliageGroups.push(buildHangingVine(group, vineMat, -4.5, 12.2, -11.6, 3.6, 0.7));
  state.foliageGroups.push(buildHangingVine(group, vineMat, 5.2, 12.2, -12.2, 2.9, 1.9));
  state.foliageGroups.push(buildHangingVine(group, vineMat, -5.6, 12.8, -27.8, 4.1, 2.7));
  state.foliageGroups.push(buildHangingVine(group, vineMat, 4.4, 12.8, -28.4, 3.2, 3.9));
  const fernCoords: [number, number, number, number, number][] = [
    [-7.6, 0, -3.2, 0.92, 0.4],
    [6.4, 0, -6.5, 1.08, 1.8],
    [10.2, 0, -10.8, 0.85, 2.6],
    [-9.4, 0, -24.5, 1.0, 0.9],
    [9.8, 0, -31.2, 0.95, 3.1],
    [-11.2, 0, -39.0, 1.15, 1.2],
    [10.8, 0, -39.6, 0.9, 2.2],
  ];
  for (const [fx, fy, fz, fs, fseed] of fernCoords) {
    state.foliageGroups.push(buildDesertFern(group, vineMat, fx, fy, fz, fs, fseed));
  }
  state.foliageGroups.push(buildGnarledShrub(group, timberMat, vineMat, -12.5, 1.0, -8.5, 1.15, 0.8));
  state.foliageGroups.push(buildGnarledShrub(group, timberMat, vineMat, 13.8, 2.2, -24.2, 1.28, 2.4));
  state.foliageGroups.push(buildGnarledShrub(group, timberMat, vineMat, 12.2, 0, -3.8, 0.95, 1.6));

  // Instanced damp moss cushions flanking travertine curb edges
  const mossSpecs: [number, number, number][] = [
    [-3.1, -6.8, 0.72],
    [3.0, -9.2, 0.65],
    [-3.2, -29.5, 0.82],
    [3.3, -36.4, 0.7],
  ];
  const mossGeo = new THREE.CylinderGeometry(1.0, 1.15, 0.06, 9);
  const mossInst = new THREE.InstancedMesh(mossGeo, vineMat, mossSpecs.length);
  for (let i = 0; i < mossSpecs.length; i++) {
    const [mx, mz, mr] = mossSpecs[i];
    dummy.position.set(mx, 0.02, mz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(mr * 1.3, 1.0, mr * 0.85);
    dummy.updateMatrix();
    mossInst.setMatrixAt(i, dummy.matrix);
  }
  mossInst.instanceMatrix.needsUpdate = true;
  group.add(mossInst);

  // Grapple Anchor #1
  const g1Pos = { x: 0, y: 6.4, z: -18.0 };
  const g1Mesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g1Mesh.position.set(g1Pos.x, g1Pos.y, g1Pos.z);
  group.add(g1Mesh);
  state.grappleAnchors.push({ id: 'grapple_z1_aqueduct', zone: 'zone1', position: g1Pos, radius: 22, label: 'Grapple Aqueduct', active: true });
  state.grappleMeshes.set('grapple_z1_aqueduct', g1Mesh);
  state.scannableMeshes.push({ id: 'grapple_z1_aqueduct', obj: g1Mesh, baseEmissive: 0.35 });

  addBox(group, physics, 32.0, 0.92, 1.3, 0, 7.1, -18.0, timberMat, 'wood', { collider: false, tileMeters: 2.2 });
  addBox(group, physics, 1.4, 1.5, 1.7, -14.8, 6.9, -18.0, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  addBox(group, physics, 1.4, 1.5, 1.7, 14.8, 6.9, -18.0, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  for (const side of [-1, 1]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 0.45), timberMat);
    brace.position.set(side * 12.6, 5.85, -18.0);
    brace.rotation.z = side * 0.72;
    group.add(brace);
  }
  const g1Mount = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.95, 10), brassMat);
  g1Mount.position.set(g1Pos.x, 6.72, g1Pos.z);
  group.add(g1Mount);

  const pennantGeo = new THREE.PlaneGeometry(0.88, 2.7, 2, 6);
  pennantGeo.translate(0, -1.35, 0);
  const pennantCoords = [
    [-7.1, 9.7, -12],
    [7.1, 9.7, -12],
    [-7.5, 10.0, -28],
    [7.5, 10.0, -28],
    [-4.8, 6.4, -44.2],
    [4.8, 6.4, -44.2],
  ];
  for (const [px, py, pz] of pennantCoords) {
    const pMesh = new THREE.Mesh(pennantGeo, pennantMat);
    pMesh.position.set(px, py, pz);
    group.add(pMesh);
    state.pennants.push(pMesh);
  }

  // Soaring canyon birds
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.75, side: THREE.DoubleSide });
  const bodyGeo = new THREE.ConeGeometry(0.12, 0.62, 6);
  bodyGeo.rotateX(Math.PI / 2);
  const tailGeo = new THREE.ConeGeometry(0.16, 0.34, 4);
  tailGeo.scale(1.2, 0.14, 1.0);
  tailGeo.rotateX(-Math.PI / 2);
  const innerWingGeo = new THREE.PlaneGeometry(0.42, 0.28);
  innerWingGeo.rotateX(-Math.PI / 2);
  const outerWingGeo = new THREE.ConeGeometry(0.14, 0.44, 3);
  outerWingGeo.scale(1.0, 1.0, 0.12);
  for (let i = 0; i < 7; i++) {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, birdMat);
    const tail = new THREE.Mesh(tailGeo, birdMat);
    tail.position.set(0, 0, -0.34);

    const leftPivot = new THREE.Group();
    const lInner = new THREE.Mesh(innerWingGeo, birdMat);
    lInner.position.set(-0.21, 0, 0);
    const lOuter = new THREE.Mesh(outerWingGeo, birdMat);
    lOuter.rotation.z = Math.PI / 2;
    lOuter.position.set(-0.6, 0.02, -0.04);
    leftPivot.add(lInner, lOuter);
    leftPivot.name = 'leftWing';

    const rightPivot = new THREE.Group();
    const rInner = new THREE.Mesh(innerWingGeo, birdMat);
    rInner.position.set(0.21, 0, 0);
    const rOuter = new THREE.Mesh(outerWingGeo, birdMat);
    rOuter.rotation.z = -Math.PI / 2;
    rOuter.position.set(0.6, 0.02, -0.04);
    rightPivot.add(rInner, rOuter);
    rightPivot.name = 'rightWing';

    bg.add(body, tail, leftPivot, rightPivot);
    bg.position.set((i - 3) * 4, 15.5 + (i % 3) * 2.2, -16 - i * 4);
    bg.userData = {
      angle: i * 1.0,
      radius: 10.5 + (i % 3) * 4,
      height: 14.5 + (i % 2) * 3,
      centerZ: -20,
      flapPhase: i * 1.3,
    };
    group.add(bg);
    state.birds.push(bg);
  }

  // Braziers, Camp & Campfire #1
  buildBrazier(group, textures, -4.4, 0, -4.5, verdigrisMat, brassMat, flameMat, state.flameMeshes, state.smokeOrigins);
  buildBrazier(group, textures, 4.4, 0, -4.5, verdigrisMat, brassMat, flameMat, state.flameMeshes, state.smokeOrigins);
  const braz1Light = new THREE.PointLight(0xffa652, 20, 18, 1.75);
  braz1Light.position.set(0, 2.3, -4.5);
  group.add(braz1Light);
  state.braziers.push(braz1Light);

  buildExpeditionCamp(group, textures, fabricMat, timberMat, leatherMat, brassMat, basaltMat);

  const cf1Pos = { x: -7.5, y: 0, z: -7.5 };
  buildCampfireSite(group, textures, cf1Pos.x, cf1Pos.y, cf1Pos.z, basaltMat, timberMat, flameMat, state.flameMeshes, state.smokeOrigins);
  const cf1Light = new THREE.PointLight(0xff9c44, 26, 15, 1.65);
  cf1Light.position.set(cf1Pos.x, cf1Pos.y + 1.4, cf1Pos.z);
  group.add(cf1Light);
  state.campfireLights.push(cf1Light);
  state.campfireOrigins.push(cf1Pos);
  state.campfires.push({ id: 'campfire_1', zone: 'zone1', position: cf1Pos, lit: true });

  // Pressure plates & counterweight blocks
  addPlateProp(state, 'plate_z1_left', 'zone1', -6.0, 0, -37.5);
  addPlateProp(state, 'plate_z1_right', 'zone1', 6.0, 0, -37.5);

  const blockDefs = [
    { id: 'block_z1_left', x: -8.6, z: -34.2 },
    { id: 'block_z1_right', x: 8.6, z: -34.2 },
  ];
  for (const bd of blockDefs) {
    const colliderIndex = physics.colliders.length;
    const bMesh = addBox(group, physics, 1.35, 1.25, 1.35, bd.x, 0.625, bd.z, verdigrisMat, 'bronze', { tileMeters: 1.4 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 1.42), brassMat);
    band.position.y = 0.25;
    bMesh.add(band);
    state.counterweightBlocks.push({
      id: bd.id,
      zone: 'zone1',
      homePosition: { x: bd.x, y: 0.625, z: bd.z },
      position: { x: bd.x, y: 0.625, z: bd.z },
      size: 1.35,
      colliderIndex,
      latchedPlateId: null,
    });
    state.counterweightMeshes.set(bd.id, bMesh);
    state.scannableMeshes.push({ id: bd.id, obj: bMesh, baseEmissive: 0 });
  }

  addCrumblingLedgeProp(state, 'crumble_z1_center', 'zone1', -0.4, -0.22, -16.8, 2.9, 0.44, 2.4);
  addCrumblingLedgeProp(state, 'crumble_z1_far', 'zone1', 0.4, -0.22, -19.8, 2.7, 0.44, 2.3);
  addDartTrapProp(state, 'dart_z1_1', 'zone1', 0, 0, -30.5, 1, 0, 7.2);

  // Stealth reed clumps flanking Zone 1 courtyard edges
  for (const [rx, rz, rseed] of [
    [-8.8, -26.5, 0.4],
    [8.8, -29.0, 1.6],
    [-8.5, -33.2, 2.7],
    [8.5, -32.2, 3.2],
  ]) {
    state.foliageGroups.push(buildCisternReeds(group, vineMat, rx, -0.05, rz, rseed));
    state.reedCoverSpots.push({ x: rx, z: rz, radius: 2.1 });
  }

  // Wind-driven ground dust sheet planes
  const dustSheetMat = new THREE.MeshBasicMaterial({
    map: textures.smokeSprite,
    color: 0xe6c391,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 6; i++) {
    const ds = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 3.2), dustSheetMat);
    ds.rotation.x = -Math.PI / 2;
    ds.position.set((i % 2 === 0 ? -1 : 1) * (3 + i * 0.9), 0.12 + (i % 2) * 0.06, -4 - i * 6.8);
    ds.userData = { baseX: ds.position.x, baseZ: ds.position.z, phase: i * 1.1 };
    group.add(ds);
    state.dustSheets.push(ds);
  }

  // Desert lizards/scarabs
  const lizardMat = new THREE.MeshStandardMaterial({ color: 0x5c4732, roughness: 0.72 });
  for (let i = 0; i < 6; i++) {
    const lg = new THREE.Group();
    const lBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.11, 3, 6), lizardMat);
    lBody.rotation.x = Math.PI / 2;
    const lTail = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.14, 4), lizardMat);
    lTail.rotation.x = Math.PI / 2;
    lTail.position.z = 0.12;
    lg.add(lBody, lTail);
    const lx = (i % 2 === 0 ? -1 : 1) * (4.5 + (i % 3) * 1.9);
    const lz = -3.5 - i * 5.8;
    lg.position.set(lx, 0.04, lz);
    lg.userData = { cx: lx, cz: lz, radius: 1.4 + (i % 3) * 0.5, angle: i * 1.3, speed: 1.4 + (i % 2) * 0.8 };
    group.add(lg);
    state.lizards.push(lg);
  }

  addLeverProp(state, 'lever_z1_gate', 'zone1', 0, 0, -41.5, 'Unlatch Hydraulic Gate', 'hydraulic_gate', 'gate_1');

  // Zone 1 -> Zone 2 Hydraulic Gate
  const gate1Mesh = new THREE.Group();
  const g1Left = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(3.85, 6.2, 1.1), 3.85, 6.2, 1.1, 2.5), verdigrisMat);
  g1Left.position.set(-1.95, 3.1, -45.2);
  g1Left.castShadow = true;
  const g1Right = g1Left.clone();
  g1Right.position.x = 1.95;
  const g1Seal = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.14, 10, 28), brassMat);
  g1Seal.position.set(0, 3.3, -44.58);
  const g1Hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 12), brassMat);
  g1Hub.rotation.x = Math.PI / 2;
  g1Hub.position.set(0, 3.3, -44.58);
  gate1Mesh.add(g1Left, g1Right, g1Seal, g1Hub);
  for (const ry of [1.4, 3.3, 5.1]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.2, 1.24), brassMat);
    rib.position.set(0, ry, -45.2);
    gate1Mesh.add(rib);
  }
  group.add(gate1Mesh);

  addBox(group, physics, 12, 12.2, 2.4, -10, 6.1, -45.2, basaltMat, 'basalt', { tileMeters: 3.8 });
  addBox(group, physics, 12, 12.2, 2.4, 10, 6.1, -45.2, basaltMat, 'basalt', { tileMeters: 3.8 });
  addBox(group, physics, 8.8, 6.0, 2.6, 0, 9.2, -45.2, flutedMat, 'basalt', { collider: false, tileMeters: 2.8 });
  for (const sx of [-4.9, 4.9]) {
    const cogG = new THREE.Group();
    cogG.position.set(sx, 7.6, -43.92);
    cogG.name = sx < 0 ? 'gate1CogLeft' : 'gate1CogRight';
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.15, 8, 20), brassMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.45, 12), verdigrisMat);
    hub.rotation.x = Math.PI / 2;
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.72, 10), brassMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.z = -0.32;
    cogG.add(rim, hub, axle);
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.24, 0.12), brassMat);
      spoke.rotation.z = ang;
      cogG.add(spoke);
    }
    group.add(cogG);
  }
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

  // Glowing floor circuit channels leading from plates to lever & gate
  const z1Plates = state.plates.filter((p) => p.zone === 'zone1');
  const z1Lever = state.levers.find((l) => l.type === 'hydraulic_gate');
  if (z1Lever) {
    const makeChannel = (x1: number, z1: number, x2: number, z2: number, mat: THREE.MeshStandardMaterial) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.max(0.2, Math.hypot(dx, dz));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, len), mat);
      mesh.position.set((x1 + x2) * 0.5, 0.035, (z1 + z2) * 0.5);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    z1Plates.forEach((pl) => {
      const cMat = new THREE.MeshStandardMaterial({
        color: 0x3b3022,
        emissive: 0xe6aa42,
        emissiveIntensity: 0.08,
        roughness: 0.35,
        metalness: 0.72,
      });
      state.zone1CircuitMats.push(cMat);
      makeChannel(pl.position.x, pl.position.z, z1Lever.position.x, z1Lever.position.z, cMat);
    });
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0x3b3022,
      emissive: 0xffc65a,
      emissiveIntensity: 0.08,
      roughness: 0.3,
      metalness: 0.78,
    });
    state.zone1CircuitMats.push(gateMat);
    makeChannel(z1Lever.position.x, z1Lever.position.z, 0, -44.2, gateMat);
  }

  // Smooth stone stair ramp descending from Zone 1 into Zone 2
  for (let i = 0; i < 6; i++) {
    const sy = -0.35 * (i + 1);
    const sz = -46.8 - i * 1.15;
    addBox(group, physics, 9.5, 2.0, 1.4, 0, sy - 0.85, sz, travertineMat, 'sandstone', { castShadow: false, tileMeters: 2.6 });
  }

  return { gate1Mesh };
}
