import * as THREE from 'three';
import { scaleBoxUVs } from '../TextureFactory';
import {
  addBox,
  addCrumblingLedgeProp,
  addDartTrapProp,
  addLeverProp,
  buildCampfireSite,
  buildCisternReeds,
  buildGrappleRingMesh,
  buildHangingVine,
  buildMirrorMesh,
  createGodRayMaterial,
  type WorldBuildState,
} from './WorldProps';

export function buildCisternZone(state: WorldBuildState): {
  gate2Mesh: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMat: THREE.ShaderMaterial;
  buoyantRaft: THREE.Group;
  buoyantRaftColliderIndex: number;
  sunBeamCore: THREE.Mesh;
} {
  const { group, physics, textures, isSoftwareGl, mats } = state;
  const {
    basaltMat,
    travertineMat,
    flutedMat,
    mossyMat,
    verdigrisMat,
    brassMat,
    timberMat,
    leatherMat,
    vineMat,
    flameMat,
    grappleGlowMat,
  } = mats;

  // Basin & walkways
  addBox(group, physics, 38, 2.0, 56, 0, -4.6, -79, mossyMat, 'basalt', { castShadow: false, tileMeters: 4.0 });
  addBox(group, physics, 8, 2.0, 56, -15, -3.0, -79, travertineMat, 'sandstone', { castShadow: false, tileMeters: 3.4 });
  addBox(group, physics, 8, 2.0, 56, 15, -3.0, -79, travertineMat, 'sandstone', { castShadow: false, tileMeters: 3.4 });
  addBox(group, physics, 38, 2.0, 10, 0, -3.0, -56, travertineMat, 'sandstone', { castShadow: false, tileMeters: 3.4 });
  addBox(group, physics, 38, 2.0, 10, 0, -3.0, -100, travertineMat, 'sandstone', { castShadow: false, tileMeters: 3.4 });
  addBox(group, physics, 9.5, 2.0, 12, 0, -3.0, -78, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.8 });
  addBox(group, physics, 6.2, 2.0, 5.2, -7.8, -3.0, -78, mossyMat, 'basalt', { climbable: true, tileMeters: 2.6 });
  addBox(group, physics, 6.2, 2.0, 5.2, 7.8, -3.0, -78, mossyMat, 'basalt', { climbable: true, tileMeters: 2.6 });
  addBox(group, physics, 5.0, 2.0, 12.0, 0, -3.0, -66.5, mossyMat, 'basalt', { climbable: true, tileMeters: 2.6 });
  addBox(group, physics, 5.0, 2.0, 12.0, 0, -3.0, -89.5, mossyMat, 'basalt', { climbable: true, tileMeters: 2.6 });

  // Subterranean walls & ceiling with central oculus
  addBox(group, physics, 5, 22, 58, -21, 7, -79, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 5, 22, 58, 21, 7, -79, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 44, 2.5, 20, 0, 18, -60, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 44, 2.5, 20, 0, 18, -98, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 14, 2.5, 20, -16, 18, -79, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 14, 2.5, 20, 16, 18, -79, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });

  // Carved bronze oculus collar + instanced hanging stalactites
  const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.55, 10, 32), verdigrisMat);
  oculusRing.rotation.x = Math.PI / 2;
  oculusRing.position.set(0, 17.2, -78);
  group.add(oculusRing);

  const stalactiteGeo = new THREE.ConeGeometry(0.45, 3.6, 7);
  stalactiteGeo.rotateX(Math.PI);
  const stalInst = new THREE.InstancedMesh(stalactiteGeo, basaltMat, 14);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rad = 7.4 + (i % 3) * 2.8;
    dummy.position.set(Math.cos(a) * rad, 15.8, -78 + Math.sin(a) * rad);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(0.7 + (i % 4) * 0.25, 0.75 + (i % 3) * 0.45, 0.7 + (i % 4) * 0.22);
    dummy.updateMatrix();
    stalInst.setMatrixAt(i, dummy.matrix);
    if (i % 2 === 0) {
      state.foliageGroups.push(buildHangingVine(group, vineMat, Math.cos(a) * 6.3, 17.0, -78 + Math.sin(a) * 6.3, 4.8 + (i % 3) * 1.4, i * 1.4));
    }
  }
  stalInst.instanceMatrix.needsUpdate = true;
  stalInst.computeBoundingSphere();
  group.add(stalInst);

  // Submerged reeds for crouch stealth concealment
  for (const [rx, rz, rseed] of [
    [-10.2, -64.5, 0.5],
    [-10.4, -71.0, 1.4],
    [-10.2, -84.0, 2.3],
    [-10.5, -93.0, 3.1],
    [10.2, -66.0, 0.8],
    [10.4, -76.5, 2.0],
    [10.2, -88.0, 2.9],
    [10.3, -95.0, 3.7],
  ]) {
    state.foliageGroups.push(buildCisternReeds(group, vineMat, rx, -3.55, rz, rseed));
    state.reedCoverSpots.push({ x: rx, z: rz, radius: 2.3 });
  }

  // Darkened water-drip streaks beneath overhangs
  const dripMat = new THREE.MeshBasicMaterial({
    color: 0x0d1e24,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.95 + (i % 3) * 0.35, 6.5), dripMat);
    streak.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    streak.position.set(side * 18.42, 4.2, -62 - i * 4.5);
    group.add(streak);
  }

  // Swinging bronze pendulum blades
  const addPendulum = (id: string, px: number, py: number, pz: number, length: number, phase: number, speed: number) => {
    const pivotG = new THREE.Group();
    pivotG.position.set(px, py, pz);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, length, 8), verdigrisMat);
    arm.position.y = -length * 0.5;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 16, 1, false, 0, Math.PI), brassMat);
    blade.rotation.x = Math.PI / 2;
    blade.rotation.z = -Math.PI / 2;
    blade.position.y = -length;
    blade.castShadow = true;
    pivotG.add(arm, blade);
    group.add(pivotG);
    state.pendulums.push({ id, zone: 'zone2', pivot: { x: px, y: py, z: pz }, length, phase, speed, maxAngle: 0.72, hitCooldown: 0 });
    state.pendulumMeshes.set(id, pivotG);
  };
  addPendulum('pend_z2_1', 0, 5.4, -71.5, 6.6, 0.0, 1.9);
  addPendulum('pend_z2_2', 0, 5.4, -84.5, 6.6, Math.PI * 0.8, 2.05);

  // Buoyant wooden raft
  const buoyantRaft = new THREE.Group();
  for (let i = -2; i <= 2; i++) {
    const log = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(0.62, 0.28, 3.8), 0.62, 0.28, 3.8, 1.4), timberMat);
    log.position.set(i * 0.66, 0, 0);
    log.castShadow = true;
    log.receiveShadow = true;
    buoyantRaft.add(log);
  }
  const cross1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.35), leatherMat);
  cross1.position.set(0, 0.18, -1.2);
  const cross2 = cross1.clone();
  cross2.position.z = 1.2;
  buoyantRaft.add(cross1, cross2);
  buoyantRaft.position.set(6.5, -2.2, -70.5);
  group.add(buoyantRaft);
  const buoyantRaftColliderIndex = physics.colliders.length;
  physics.colliders.push({
    minX: 6.5 - 1.7,
    maxX: 6.5 + 1.7,
    minY: -2.5,
    maxY: -2.02,
    minZ: -70.5 - 1.9,
    maxZ: -70.5 + 1.9,
    surface: 'wood',
    climbable: true,
  });

  addCrumblingLedgeProp(state, 'crumble_z2_east', 'zone2', 11.4, -2.08, -74.2, 2.6, 0.42, 2.4);
  addDartTrapProp(state, 'dart_z2_1', 'zone2', 0, -2.0, -66.5, 1, 0, 6.2);

  // Soft Fresnel volumetric oculus god-ray
  const oculusRayMat = createGodRayMaterial(0xe3f6f2, 0.24);
  const oculusRay = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 8.2, 22, 24, 1, true), oculusRayMat);
  oculusRay.position.set(0, 7.6, -78);
  group.add(oculusRay);
  state.godRays.push(oculusRay);
  state.godRayMats.push(oculusRayMat);

  const sunBeamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.72, 19.5, 14),
    createGodRayMaterial(0xffe7a8, 0.44)
  );
  sunBeamCore.position.set(0, 8.2, -78);
  group.add(sunBeamCore);

  // Enhanced Fresnel turquoise cistern water shader (Voronoi-like dual caustics, depth tint, splash ripple, foam)
  const waterGeo = new THREE.PlaneGeometry(34, 44, isSoftwareGl ? 8 : 24, isSoftwareGl ? 8 : 24);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(0x30a7ad) },
      uDeepColor: { value: new THREE.Color(0x092f39) },
      uSkyColor: { value: new THREE.Color(0x80b5ca) },
      uSunColor: { value: new THREE.Color(0xfff0c8) },
      uOpacity: { value: isSoftwareGl ? 0.78 : 0.84 },
      uSplashPos: { value: new THREE.Vector2(0, -78) },
      uSplashTime: { value: 10.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uSplashPos;
      uniform float uSplashTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.65 + uTime * 1.4) * cos(wp.z * 0.55 - uTime * 1.1) * 0.032;
        float w2 = sin(wp.x * 1.4 - uTime * 1.9 + wp.z * 1.1) * 0.015;
        float sDist = distance(wp.xz, uSplashPos);
        float splash = exp(-uSplashTime * 1.8) * exp(-abs(sDist - uSplashTime * 4.5) * 0.9) * sin((sDist - uSplashTime * 4.5) * 6.0) * 0.08;
        wp.y += w1 + w2 + splash;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform float uOpacity;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float causticPattern(vec2 p, float t) {
        vec2 a = p * 0.85 + vec2(t * 0.14, -t * 0.11);
        vec2 b = p * 1.35 + vec2(-t * 0.19, t * 0.13);
        float v1 = abs(sin(a.x * 2.2 + sin(a.y * 1.9 + t * 0.7)) * cos(a.y * 2.1 - cos(a.x * 1.7)));
        float v2 = abs(sin(b.x * 2.4 - cos(b.y * 2.2 - t * 0.8)) * cos(b.y * 2.0 + sin(b.x * 2.1)));
        return pow(clamp(1.0 - min(v1, v2), 0.0, 1.0), 4.5);
      }

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rx = cos(vWorldPos.x * 1.8 + uTime * 1.5) * 0.08 + sin(vWorldPos.z * 2.4 - uTime * 1.1) * 0.06;
        float rz = sin(vWorldPos.z * 1.7 + uTime * 1.3) * 0.08 + cos(vWorldPos.x * 2.2 - uTime * 1.6) * 0.06;
        vec3 n = normalize(vec3(rx, 1.0, rz));
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.2);

        // Layered animated procedural caustics projected brightest under the oculus shaft
        float oculusDist = length(vWorldPos.xz - vec2(0.0, -78.0));
        float oculusBoost = mix(0.45, 1.4, exp(-oculusDist * oculusDist * 0.012));
        float caustics = causticPattern(vWorldPos.xz, uTime) * 0.34 * oculusBoost;

        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float depthFactor = clamp(edgeDist * 3.1, 0.0, 1.0);
        float shoreWave = 0.5 + 0.5 * sin(vWorldPos.x * 2.4 + vWorldPos.z * 1.9 + uTime * 2.2);
        float foamBand = 1.0 - smoothstep(0.0, 0.072, edgeDist + sin(uTime * 1.6 + vWorldPos.x * 1.5) * 0.01);
        float foam = foamBand * (0.42 + 0.38 * shoreWave);

        vec3 sunDir = normalize(vec3(0.2, 0.95, 0.1));
        vec3 halfVec = normalize(sunDir + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 92.0) * 0.95;

        // Warm reflected campfire/lantern shimmer across north-west basin edge
        vec3 lanternDir = normalize(vec3(-7.0, 3.2, -55.0) - vWorldPos);
        vec3 lanternHalf = normalize(lanternDir + viewDir);
        float lanternSpec = pow(max(dot(n, lanternHalf), 0.0), 42.0) * 0.42 * exp(-distance(vWorldPos.xz, vec2(-7.0, -55.0)) * 0.04);

        vec3 baseCol = mix(uShallowColor, uDeepColor, depthFactor);
        // Subtle turquoise subsurface scatter beneath oculus shaft
        baseCol += vec3(0.09, 0.36, 0.34) * exp(-oculusDist * 0.085) * (1.0 - depthFactor * 0.42);
        vec3 col =
          mix(baseCol, uSkyColor, fresnel * 0.58) +
          uSunColor * (caustics * 1.15 + spec) +
          vec3(1.0, 0.64, 0.28) * lanternSpec +
          vec3(0.86, 0.96, 0.95) * foam * 0.52;
        gl_FragColor = vec4(col, clamp(uOpacity + fresnel * 0.12 + foam * 0.16, 0.0, 0.96));
      }
    `,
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

  // Low-lying subterranean cistern mist wisps drifting gently above the water
  const mistMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    color: 0x8ccad2,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const mistGeo = new THREE.PlaneGeometry(11.5, 8.5);
  mistGeo.rotateX(-Math.PI / 2);
  const mistSpots: [number, number, number][] = [
    [-5.5, -72.0, 0.2],
    [6.0, -76.5, 1.9],
    [-4.0, -85.0, 3.4],
    [4.5, -91.0, 5.1],
  ];
  for (const [mx, mz, mp] of mistSpots) {
    const mist = new THREE.Mesh(mistGeo, mistMat);
    mist.position.set(mx, -2.02, mz);
    mist.userData = { baseX: mx, baseZ: mz, phase: mp };
    group.add(mist);
    state.dustSheets.push(mist);
  }

  // Campfire #2
  const cf2Pos = { x: -11.5, y: -2.0, z: -56.5 };
  buildCampfireSite(group, textures, cf2Pos.x, cf2Pos.y, cf2Pos.z, basaltMat, timberMat, flameMat, state.flameMeshes, state.smokeOrigins);
  const cf2Light = new THREE.PointLight(0xff9c44, 26, 16, 1.65);
  cf2Light.position.set(cf2Pos.x, cf2Pos.y + 1.4, cf2Pos.z);
  group.add(cf2Light);
  state.campfireLights.push(cf2Light);
  state.campfireOrigins.push(cf2Pos);
  state.campfires.push({ id: 'campfire_2', zone: 'zone2', position: cf2Pos, lit: true });

  addLeverProp(state, 'lever_z2_sluice', 'zone2', 11.5, -2.0, -60, 'Drain Cistern Sluice', 'sluice_wheel');
  addLeverProp(state, 'lever_z2_reset', 'zone2', -11.5, -2.0, -60, 'Reset Prism Mirrors', 'puzzle_reset');

  // Overhead truss + Grapple anchors
  addBox(group, physics, 36.0, 0.68, 1.0, 0, 5.65, -87.5, verdigrisMat, 'bronze', { collider: false, tileMeters: 2.2 });
  addBox(group, physics, 1.3, 1.4, 1.5, -18.2, 5.5, -87.5, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  addBox(group, physics, 1.3, 1.4, 1.5, 18.2, 5.5, -87.5, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  const g2Pos = { x: 0, y: 4.8, z: -87.5 };
  const g2Mesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g2Mesh.position.set(g2Pos.x, g2Pos.y, g2Pos.z);
  group.add(g2Mesh);
  state.grappleAnchors.push({ id: 'grapple_z2_cistern', zone: 'zone2', position: g2Pos, radius: 22, label: 'Grapple Cistern', active: true });
  state.grappleMeshes.set('grapple_z2_cistern', g2Mesh);
  state.scannableMeshes.push({ id: 'grapple_z2_cistern', obj: g2Mesh, baseEmissive: 0.35 });

  const g2LowPos = { x: -6.5, y: 1.6, z: -88.5 };
  const g2LowMesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g2LowMesh.position.set(g2LowPos.x, g2LowPos.y, g2LowPos.z);
  const g2LowChain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.1, 6), verdigrisMat);
  g2LowChain.position.set(g2LowPos.x, g2LowPos.y + 2.1, g2LowPos.z);
  group.add(g2LowMesh, g2LowChain);
  state.grappleAnchors.push({
    id: 'grapple_z2_low',
    zone: 'zone2',
    position: g2LowPos,
    radius: 18,
    label: 'Grapple Drained Alcove',
    requiresWaterLow: true,
    active: true,
  });
  state.grappleMeshes.set('grapple_z2_low', g2LowMesh);
  state.scannableMeshes.push({ id: 'grapple_z2_low', obj: g2LowMesh, baseEmissive: 0.35 });

  // Three rotatable bronze prism mirrors
  const addMirror = (id: string, x: number, y: number, z: number, initialYaw: number, targetYaw: number, emitsToId: string | null, label: string) => {
    const mm = buildMirrorMesh(verdigrisMat, brassMat, textures.contactShadow);
    mm.position.set(x, y, z);
    const head = mm.getObjectByName('mirrorHead')!;
    head.rotation.y = initialYaw;
    group.add(mm);
    state.mirrors.push({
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
    state.mirrorMeshes.set(id, mm);
    state.scannableMeshes.push({ id, obj: mm, baseEmissive: 0 });
  };
  addMirror('mirror_1', 0, -2.0, -78, Math.PI / 8, Math.PI * 0.5, 'mirror_2', 'Rotate Central Prism');
  addMirror('mirror_2', 13.5, -2.0, -78, -Math.PI, -Math.PI * 0.75, 'mirror_3', 'Rotate East Prism');
  addMirror('mirror_3', 13.5, -2.0, -96, Math.atan2(-0.864, 0.504) - Math.PI / 4, Math.atan2(-0.864, 0.504), 'receptor', 'Rotate Vault Prism');

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8a3,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1, 8), beamMat.clone());
    bm.rotation.z = Math.PI / 2;
    bm.visible = false;
    group.add(bm);
    state.mirrorBeams.push(bm);
  }

  // Wet mineral tide line bands
  const tideMat = new THREE.MeshStandardMaterial({
    color: 0x2a4547,
    roughness: 0.24,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62,
  });
  for (const side of [-1, 1]) {
    const tideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 34), tideMat);
    tideStrip.position.set(side * 16.4, -2.55, -78);
    group.add(tideStrip);
  }

  // Zone 2 -> Zone 3 Receptor Gate
  const gate2Mesh = new THREE.Group();
  const g2Left = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(4.0, 6.2, 1.1), 4.0, 6.2, 1.1, 2.5), verdigrisMat);
  g2Left.position.set(-2.05, 1.1, -104.5);
  const g2Right = g2Left.clone();
  g2Right.position.x = 2.05;
  const g2Core = new THREE.Mesh(new THREE.OctahedronGeometry(0.76, 0), brassMat);
  g2Core.position.set(0, 1.5, -103.65);
  const g2Ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 24), brassMat);
  g2Ring.position.set(0, 1.5, -103.65);
  gate2Mesh.add(g2Left, g2Right, g2Core, g2Ring);
  group.add(gate2Mesh);

  addBox(group, physics, 15, 16, 2.2, -11.5, 4, -104.5, basaltMat, 'basalt', { tileMeters: 4.0 });
  addBox(group, physics, 15, 16, 2.2, 11.5, 4, -104.5, basaltMat, 'basalt', { tileMeters: 4.0 });
  addBox(group, physics, 9.0, 7.2, 2.4, 0, 7.6, -104.5, flutedMat, 'basalt', { collider: false, tileMeters: 2.8 });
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

  return { gate2Mesh, waterMesh, waterMat, buoyantRaft, buoyantRaftColliderIndex, sunBeamCore };
}
