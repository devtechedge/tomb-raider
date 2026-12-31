import * as THREE from 'three';
import { scaleBoxUVs } from '../TextureFactory';
import {
  addBox,
  addContactShadow,
  addLeverProp,
  buildBrazier,
  buildGrappleRingMesh,
  createGodRayMaterial,
  type WorldBuildState,
} from './WorldProps';

export function buildAstrolabeZone(state: WorldBuildState): {
  crownAltar: THREE.Group;
  crownBeam: THREE.Mesh;
} {
  const { group, physics, textures, mats } = state;
  const { basaltMat, travertineMat, flutedMat, verdigrisMat, brassMat, flameMat, grappleGlowMat } = mats;

  addBox(group, physics, 52, 2.0, 60, 0, -3.0, -134, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.5 });

  // Bronze compass rose & degree inlay rings
  const floorInlay = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.35, 64), brassMat);
  floorInlay.rotation.x = -Math.PI / 2;
  floorInlay.position.set(0, -1.97, -134);
  group.add(floorInlay);
  const floorInlayInner = new THREE.Mesh(new THREE.RingGeometry(5.5, 5.95, 48), verdigrisMat);
  floorInlayInner.rotation.x = -Math.PI / 2;
  floorInlayInner.position.set(0, -1.96, -134);
  group.add(floorInlayInner);

  // Instanced radial brass floor spokes (8 -> 1 draw call)
  const spokeGeo = new THREE.PlaneGeometry(0.28, 10.6);
  spokeGeo.rotateX(-Math.PI / 2);
  const spokeInst = new THREE.InstancedMesh(spokeGeo, brassMat, 8);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    dummy.position.set(Math.sin(a) * 5.3, -1.965, -134 + Math.cos(a) * 5.3);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    spokeInst.setMatrixAt(i, dummy.matrix);
  }
  spokeInst.instanceMatrix.needsUpdate = true;
  group.add(spokeInst);

  // Vault outer ring walls
  addBox(group, physics, 5, 28, 60, -25, 10, -134, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.8 });
  addBox(group, physics, 5, 28, 60, 25, 10, -134, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.8 });
  addBox(group, physics, 54, 28, 5, 0, 10, -163, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.8 });

  // Celestial Astrolabe Dial mosaic beneath Sentinel
  const dialMat = new THREE.MeshStandardMaterial({
    map: textures.astrolabeDial,
    roughness: 0.42,
    metalness: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dialDisc = new THREE.Mesh(new THREE.CircleGeometry(15.2, 48), dialMat);
  dialDisc.rotation.x = -Math.PI / 2;
  dialDisc.position.set(0, -1.97, -134);
  dialDisc.receiveShadow = true;
  group.add(dialDisc);

  // Subtle rotating amber astrolabe light reflection projected across vault floor
  const floorReflectMat = new THREE.MeshBasicMaterial({
    map: textures.astrolabeDial,
    color: 0xffc670,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const floorReflectGeo = new THREE.CircleGeometry(14.8, 40);
  floorReflectGeo.rotateX(-Math.PI / 2);
  const floorReflectDisc = new THREE.Mesh(floorReflectGeo, floorReflectMat);
  floorReflectDisc.position.set(0, -1.945, -134);
  floorReflectDisc.userData.isReflectOverlay = true;
  group.add(floorReflectDisc);
  state.underfloorGears.push(floorReflectDisc);

  // Four destructible cover pillars
  const pillarCoords = [
    [-9.5, -124],
    [9.5, -124],
    [-9.5, -144],
    [9.5, -144],
  ];
  for (let pi = 0; pi < pillarCoords.length; pi++) {
    const [px, pz] = pillarCoords[pi];
    addContactShadow(group, textures.contactShadow, 2.3, px, -2.0, pz, 0.58);
    const colliderIndex = physics.colliders.length;
    const pMesh = addBox(group, physics, 2.8, 7.2, 2.8, px, 1.6, pz, flutedMat, 'sandstone', { climbable: true, tileMeters: 2.6 });
    const cap = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(3.45, 0.72, 3.45), 3.45, 0.72, 3.45, 2.2), verdigrisMat);
    cap.position.set(0, 3.8, 0);
    pMesh.add(cap);
    const pBase = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(3.35, 0.65, 3.35), 3.35, 0.65, 3.35, 2.2), travertineMat);
    pBase.position.set(0, -3.28, 0);
    pMesh.add(pBase);
    state.coverPillars.push(pMesh);
    state.destructiblePillars.push({
      id: `pillar_z3_${pi}`,
      position: { x: px, y: -2.0, z: pz },
      colliderIndex,
      broken: false,
    });
  }

  // Thermal aquifer steam vents
  const ventCoords = [
    { id: 'vent_z3_nw', x: -13.2, z: -130.5, period: 7.2, offset: 0.0 },
    { id: 'vent_z3_ne', x: 13.2, z: -130.5, period: 7.2, offset: 2.4 },
    { id: 'vent_z3_sw', x: -12.5, z: -140.5, period: 7.8, offset: 4.5 },
    { id: 'vent_z3_se', x: 12.5, z: -140.5, period: 7.8, offset: 1.2 },
  ];
  const ventPuffGeo = new THREE.SphereGeometry(0.62, 8, 6);
  for (const vc of ventCoords) {
    const grate = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.14, 12), verdigrisMat);
    grate.position.set(vc.x, -1.94, vc.z);
    group.add(grate);
    const puffs: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0xe6f0ef,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pm = new THREE.Mesh(ventPuffGeo, pMat);
      pm.position.set(vc.x, -1.5 + k * 0.9, vc.z);
      pm.userData = { offset: k * 0.25 };
      group.add(pm);
      puffs.push(pm);
    }
    state.steamVents.push({
      id: vc.id,
      zone: 'zone3',
      position: { x: vc.x, y: -2.0, z: vc.z },
      radius: 2.15,
      cyclePeriod: vc.period,
      phaseOffset: vc.offset,
      active: false,
      hitCooldown: 0,
    });
    state.steamVentMeshes.set(vc.id, puffs);
  }

  // Colossal counter-rotating brass celestial rings
  const ringRadii = [16.5, 12.2, 8.2];
  ringRadii.forEach((rad, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.54 - i * 0.08, 12, 64),
      i === 1 ? verdigrisMat : brassMat
    );
    ring.position.set(0, 12.5, -134);
    ring.rotation.x = i === 0 ? 0.42 : i === 1 ? -0.58 : 0.25;
    ring.rotation.y = i * 0.7;
    const orbCount = i === 0 ? 4 : i === 1 ? 3 : 2;
    for (let k = 0; k < orbCount; k++) {
      const ang = (k / orbCount) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46 - i * 0.08, 12, 10), i === 1 ? brassMat : verdigrisMat);
      orb.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0);
      ring.add(orb);
    }
    group.add(ring);
    state.astrolabeRings.push(ring);
  });

  // Zenith Fresnel god-ray
  const zenithRayMat = createGodRayMaterial(0xffefc2, 0.22);
  const zenithRay = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 10.6, 28, 24, 1, true), zenithRayMat);
  zenithRay.position.set(0, 11.5, -134);
  group.add(zenithRay);
  state.godRays.push(zenithRay);
  state.godRayMats.push(zenithRayMat);

  // Cantilevered grapple anchors
  const bossGrapples = [
    { id: 'grapple_z3_west', x: -13.5, y: 5.8, z: -134, side: -1, label: 'Grapple West Ring' },
    { id: 'grapple_z3_east', x: 13.5, y: 5.8, z: -134, side: 1, label: 'Grapple East Ring' },
  ];
  for (const bg of bossGrapples) {
    const bm = buildGrappleRingMesh(brassMat, grappleGlowMat);
    bm.position.set(bg.x, bg.y, bg.z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.45, 0.65), verdigrisMat);
    arm.position.set(bg.side * 18.0, bg.y + 0.72, bg.z);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.32, 0.45), brassMat);
    brace.position.set(bg.side * 19.2, bg.y - 0.65, bg.z);
    brace.rotation.z = bg.side * -0.42;
    group.add(bm, arm, brace);
    state.grappleAnchors.push({ id: bg.id, zone: 'zone3', position: { x: bg.x, y: bg.y, z: bg.z }, radius: 24, label: bg.label, active: true });
    state.grappleMeshes.set(bg.id, bm);
    state.scannableMeshes.push({ id: bg.id, obj: bm, baseEmissive: 0.35 });
  }

  // Three astrolabe alignment levers
  addLeverProp(state, 'lever_z3_ring1', 'zone3', -18.5, -2.0, -120, 'Align Outer Ring', 'astrolabe_ring', '0');
  addLeverProp(state, 'lever_z3_ring2', 'zone3', 18.5, -2.0, -120, 'Align Meridian Ring', 'astrolabe_ring', '1');
  addLeverProp(state, 'lever_z3_ring3', 'zone3', 0, -2.0, -152.5, 'Align Zenith Core', 'astrolabe_ring', '2');

  // Crown altar
  const crownAltar = new THREE.Group();
  crownAltar.position.set(0, -2.0, -156);
  addContactShadow(crownAltar, textures.contactShadow, 3.2, 0, 0, 0, 0.65);
  const altarStep = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.25, 0.45, 16), basaltMat);
  altarStep.position.y = 0.225;
  const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.55, 0.72, 16), travertineMat);
  altarBase.position.y = 0.75;
  const altarCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 0), brassMat);
  altarCore.position.y = 2.05;
  altarCore.name = 'crownCore';
  const altarHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.065, 8, 32),
    new THREE.MeshStandardMaterial({
      color: 0xf4cf78,
      emissive: 0xd69a34,
      emissiveIntensity: 0.95,
      metalness: 0.92,
      roughness: 0.18,
    })
  );
  altarHalo.position.y = 2.05;
  crownAltar.add(altarStep, altarBase, altarCore, altarHalo);
  group.add(crownAltar);

  const crownBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.95, 22, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd98a,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  crownBeam.position.set(0, 9.0, -156);
  group.add(crownBeam);

  // Braziers
  buildBrazier(group, textures, -14, -2.0, -134, verdigrisMat, brassMat, flameMat, state.flameMeshes, state.smokeOrigins);
  buildBrazier(group, textures, 14, -2.0, -134, verdigrisMat, brassMat, flameMat, state.flameMeshes, state.smokeOrigins);
  const b3L = new THREE.PointLight(0xffb466, 30, 32, 1.4);
  b3L.position.set(-14, 0.6, -134);
  group.add(b3L);
  state.braziers.push(b3L);
  const b3R = new THREE.PointLight(0xffb466, 28, 32, 1.5);
  b3R.position.set(14, 0.6, -134);
  group.add(b3R);
  state.braziers.push(b3R);

  // Rotating bronze under-floor secondary gearwork
  const gearGeo = new THREE.TorusGeometry(6.2, 0.28, 8, 28);
  gearGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Mesh(gearGeo, i % 2 === 0 ? verdigrisMat : brassMat);
    g.position.set(0, -2.55 - i * 0.45, -134);
    g.scale.setScalar(0.65 + i * 0.42);
    group.add(g);
    state.underfloorGears.push(g);
  }

  // Energy tethers linking concentric rings down to Sentinel arena center
  const tetherMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tetherGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true);
  const tetherAnchors: [number, number, number][] = [
    [-12.5, 5.5, -134],
    [12.5, 5.5, -134],
    [0, 10.5, -144],
  ];
  for (const [tx, ty, tz] of tetherAnchors) {
    const tm = new THREE.Mesh(tetherGeo, tetherMat.clone());
    const dx = 0 - tx;
    const dy = 1.6 - ty;
    const dz = -134 - tz;
    const len = Math.max(0.5, Math.hypot(dx, dy, dz));
    tm.position.set(tx * 0.5, (ty + 1.6) * 0.5, (tz - 134) * 0.5);
    tm.scale.set(1, len, 1);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    tm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(tm);
    state.sentinelTethers.push(tm);
  }

  return { crownAltar, crownBeam };
}
