import * as THREE from 'three';
import type { WorldRefs } from '../rendering/WorldBuilder';
import { updateWorldSharedUniforms } from '../rendering/world/WorldMaterials';
import { updateWorldSharedUniforms } from '../rendering/world/WorldMaterials';
import type { ZoneId } from '../types';
import { getZoneEnvConfig, WIND_DIR } from './rules';

const _zone1Bg = new THREE.Color(0xe4c39a);
const _zone2Bg = new THREE.Color(0x162636);
const _zone3Bg = new THREE.Color(0x1c1713);
const _zone1Fog = new THREE.Color(0xe4c39a);
const _zone2Fog = new THREE.Color(0x142636);
const _zone3Fog = new THREE.Color(0x1f1914);
const _underwaterBg = new THREE.Color(0x0c2e38);
const _underwaterFog = new THREE.Color(0x0d3640);
const _zone1Zenith = new THREE.Color(0x5292c8);
const _zone2Zenith = new THREE.Color(0x0f2030);
const _zone3Zenith = new THREE.Color(0x16110e);
const _zone1Horizon = new THREE.Color(0xf2d1a0);
const _zone2Horizon = new THREE.Color(0x325e6b);
const _zone3Horizon = new THREE.Color(0x463222);
const _zone1Ground = new THREE.Color(0x9a6d44);
const _zone2Ground = new THREE.Color(0x12232c);
const _zone3Ground = new THREE.Color(0x19130e);
const _targetBg = new THREE.Color();
const _targetFog = new THREE.Color();
const _cullPos = new THREE.Vector3();

/**
 * Coordinates smooth zone lighting, sky dome gradients, fog density/underwater tinting,
 * sun shadow texel snapping, foliage/pennants/birds/lizards, mist sheets, and god-rays.
 */
export class AtmosphereDirector {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly bounceLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;
  private lastCullKey = '';

  constructor(
    scene: THREE.Scene,
    isSoftwareGl: boolean,
    shadowsEnabled: boolean,
    shadowMapSize: number
  ) {
    scene.background = _zone1Bg.clone();
    this.fog = new THREE.FogExp2(0xe4c39a, 0.0068);
    scene.fog = this.fog;

    // 3-point sunlit golden-hour canyon rig + warm sandstone upward bounce fill
    this.hemiLight = new THREE.HemisphereLight(0x8ec5f0, 0xc89464, 1.12);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdcb0, 3.45);
    this.sunLight.position.set(34, 42, 18);
    this.sunLight.castShadow = !isSoftwareGl && shadowsEnabled;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b8e8, 1.05);
    this.rimLight.position.set(-22, 18, -28);
    scene.add(this.rimLight);

    // Shadowless warm sandstone floor bounce filling cliff overhangs and arch undersides
    this.bounceLight = new THREE.DirectionalLight(0xe6b47e, 0.62);
    this.bounceLight.position.set(-10, -14, 16);
    scene.add(this.bounceLight);
  }

  public update(
    dt: number,
    totalTime: number,
    params: {
      zone: ZoneId;
      darkness: boolean;
      underwater: boolean;
      scene: THREE.Scene;
      renderer: THREE.WebGLRenderer;
      camera: THREE.PerspectiveCamera;
      cameraYaw: number;
      playerPos: THREE.Vector3;
      world: WorldRefs;
      envMaps?: Record<ZoneId, THREE.WebGLRenderTarget> | null;
      astrolabeGlow?: number;
      zone1GateOpen?: boolean;
      zone2Solved?: boolean;
      waterLevelY?: number;
      dryness?: number;
      timeOfDayOverride?: number | null;
    }
  ): void {
    const { zone, darkness, underwater, scene, renderer, camera, cameraYaw, playerPos, world, envMaps } =
      params;
    updateWorldSharedUniforms({
      waterLevelY: params.waterLevelY ?? -0.25,
      dryness: params.dryness ?? 0,
      timeSec: totalTime,
      zoneFloorY: zone === 'zone2' ? -2.2 : 0.0,
    });
    const skyU = world.skyMat.uniforms;
    const lerpAmt = Math.min(1, dt * 1.8);

    // Swap baked per-zone PMREM reflection map and blend intensity smoothly
    if (envMaps && envMaps[zone]) {
      const targetTex = envMaps[zone].texture;
      if (scene.environment !== targetTex) {
        scene.environment = targetTex;
      }
    }
    const envCfg = getZoneEnvConfig(zone);
    const targetEnvInt = darkness ? envCfg.environmentIntensity * 0.42 : underwater ? envCfg.environmentIntensity * 0.72 : envCfg.environmentIntensity;
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = THREE.MathUtils.damp(
        scene.environmentIntensity ?? 1,
        targetEnvInt,
        2.2,
        dt
      );
    }

    if (zone === 'zone1') {
      _targetBg.copy(darkness ? _zone3Bg : _zone1Bg);
      _targetFog.copy(darkness ? _zone3Fog : _zone1Fog);
      renderer.toneMappingExposure = THREE.MathUtils.damp(
        renderer.toneMappingExposure,
        darkness ? 0.96 : 1.24,
        1.8,
        dt
      );
      this.fog.density = THREE.MathUtils.damp(this.fog.density, darkness ? 0.03 : 0.0068, 2.0, dt);
      this.sunLight.intensity = THREE.MathUtils.damp(
        this.sunLight.intensity,
        darkness ? 0.35 : 3.45,
        2.0,
        dt
      );
      this.hemiLight.intensity = THREE.MathUtils.damp(
        this.hemiLight.intensity,
        darkness ? 0.22 : 1.12,
        2.0,
        dt
      );
      this.bounceLight.intensity = THREE.MathUtils.damp(
        this.bounceLight.intensity,
        darkness ? 0.06 : 0.62,
        2.0,
        dt
      );
      skyU.uZenith.value.lerp(darkness ? _zone3Zenith : _zone1Zenith, lerpAmt);
      skyU.uHorizon.value.lerp(darkness ? _zone3Horizon : _zone1Horizon, lerpAmt);
      skyU.uGround.value.lerp(darkness ? _zone3Ground : _zone1Ground, lerpAmt);
      skyU.uCloudOpacity.value = THREE.MathUtils.damp(
        skyU.uCloudOpacity.value,
        darkness ? 0.05 : 0.32,
        1.5,
        dt
      );
    } else if (zone === 'zone2') {
      _targetBg.copy(underwater ? _underwaterBg : _zone2Bg);
      _targetFog.copy(underwater ? _underwaterFog : _zone2Fog);
      renderer.toneMappingExposure = THREE.MathUtils.damp(
        renderer.toneMappingExposure,
        darkness ? 0.88 : underwater ? 0.94 : 1.04,
        1.8,
        dt
      );
      this.fog.density = THREE.MathUtils.damp(
        this.fog.density,
        underwater ? 0.065 : darkness ? 0.034 : 0.015,
        3.0,
        dt
      );
      this.sunLight.intensity = THREE.MathUtils.damp(
        this.sunLight.intensity,
        darkness ? 0.22 : 1.25,
        2.0,
        dt
      );
      this.hemiLight.intensity = THREE.MathUtils.damp(
        this.hemiLight.intensity,
        darkness ? 0.18 : 0.78,
        2.0,
        dt
      );
      this.bounceLight.intensity = THREE.MathUtils.damp(
        this.bounceLight.intensity,
        darkness ? 0.04 : 0.28,
        2.0,
        dt
      );
      skyU.uZenith.value.lerp(_zone2Zenith, lerpAmt);
      skyU.uHorizon.value.lerp(_zone2Horizon, lerpAmt);
      skyU.uGround.value.lerp(_zone2Ground, lerpAmt);
      skyU.uCloudOpacity.value = THREE.MathUtils.damp(skyU.uCloudOpacity.value, 0.14, 1.5, dt);
    } else {
      _targetBg.copy(_zone3Bg);
      _targetFog.copy(_zone3Fog);
      renderer.toneMappingExposure = THREE.MathUtils.damp(
        renderer.toneMappingExposure,
        darkness ? 0.92 : 1.1,
        1.8,
        dt
      );
      this.fog.density = THREE.MathUtils.damp(this.fog.density, darkness ? 0.032 : 0.0125, 2.0, dt);
      this.sunLight.intensity = THREE.MathUtils.damp(
        this.sunLight.intensity,
        darkness ? 0.28 : 1.45,
        2.0,
        dt
      );
      this.hemiLight.intensity = THREE.MathUtils.damp(
        this.hemiLight.intensity,
        darkness ? 0.22 : 0.72,
        2.0,
        dt
      );
      this.bounceLight.intensity = THREE.MathUtils.damp(
        this.bounceLight.intensity,
        darkness ? 0.06 : 0.34,
        2.0,
        dt
      );
      skyU.uZenith.value.lerp(_zone3Zenith, lerpAmt);
      skyU.uHorizon.value.lerp(_zone3Horizon, lerpAmt);
      skyU.uGround.value.lerp(_zone3Ground, lerpAmt);
      skyU.uCloudOpacity.value = THREE.MathUtils.damp(skyU.uCloudOpacity.value, 0.05, 1.5, dt);
    }

    world.skyDome.position.set(camera.position.x, 0, camera.position.z);
    skyU.uTime.value = totalTime;
    if (skyU.uCelestialGlow) {
      const targetGlow = zone === 'zone3' ? Math.max(0.15, params.astrolabeGlow ?? 0) : 0;
      skyU.uCelestialGlow.value = THREE.MathUtils.damp(
        skyU.uCelestialGlow.value,
        targetGlow,
        1.8,
        dt
      );
    }
    for (const gm of world.godRayMats) {
      gm.uniforms.uTime.value = totalTime;
    }
    if (world.flameShaderMat) {
      world.flameShaderMat.uniforms.uTime.value = totalTime;
    }
    if (world.foliageWindUniforms) {
      for (let i = 0; i < world.foliageWindUniforms.length; i++) {
        world.foliageWindUniforms[i].uTime.value = totalTime;
      }
    }

    // Update Fresnel water shader uniforms
    const wu = world.waterMat.uniforms;
    wu.uTime.value = totalTime;
    wu.uSplashTime.value += dt;

    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(_targetBg, underwater ? Math.min(1, dt * 5.0) : lerpAmt);
    }
    this.fog.color.lerp(_targetFog, underwater ? Math.min(1, dt * 5.0) : lerpAmt);

    // Shadow map texel snapping eliminates shimmering edges while moving
    const shadowMapRes = this.sunLight.shadow.mapSize.x || 1024;
    const frustumWorldSize = 56;
    const texelSize = frustumWorldSize / shadowMapRes;
    const snapX = Math.floor(playerPos.x / texelSize) * texelSize;
    const snapY = Math.floor(playerPos.y / texelSize) * texelSize;
    const snapZ = Math.floor(playerPos.z / texelSize) * texelSize;
    const todAngle =
      typeof params.timeOfDayOverride === 'number'
        ? params.timeOfDayOverride
        : zone === 'zone1'
        ? Math.sin(totalTime * 0.015) * 0.22
        : 0;
    const sunOffX = 34 * Math.cos(todAngle) + 18 * Math.sin(todAngle);
    const sunOffZ = -34 * Math.sin(todAngle) + 18 * Math.cos(todAngle);
    const sunOffY = Math.max(16, 42 - Math.abs(todAngle) * 18);
    this.sunLight.target.position.set(snapX, snapY, snapZ);
    this.sunLight.position.set(snapX + sunOffX, snapY + sunOffY, snapZ + sunOffZ);

    // Ambient motion (pennants, foliage, soaring birds, drifting dust, flames, campfires)
    for (let i = 0; i < world.pennants.length; i++) {
      world.pennants[i].rotation.x = 0.14 + Math.sin(totalTime * 2.6 + i) * 0.12;
      world.pennants[i].rotation.z = Math.cos(totalTime * 1.8 + i) * 0.05;
    }
    for (let i = 0; i < world.foliageGroups.length; i++) {
      const fg = world.foliageGroups[i];
      const phase = i * 1.37;
      fg.rotation.x = Math.sin(totalTime * 1.7 + phase) * 0.055;
      fg.rotation.z = Math.cos(totalTime * 1.3 + phase) * 0.048;
    }
    for (const b of world.birds) {
      const ud = b.userData as {
        angle: number;
        radius: number;
        height: number;
        centerZ: number;
        flapPhase: number;
      };
      ud.angle += dt * 0.35;
      b.position.set(
        Math.cos(ud.angle) * ud.radius,
        ud.height + Math.sin(ud.angle * 2) * 0.8,
        ud.centerZ + Math.sin(ud.angle) * ud.radius
      );
      b.rotation.y = -ud.angle;
      const flap = Math.sin(totalTime * 6.5 + ud.flapPhase) * 0.42;
      const lw = b.getObjectByName('leftWing');
      const rw = b.getObjectByName('rightWing');
      if (lw) lw.rotation.z = flap;
      if (rw) rw.rotation.z = -flap;
    }
    world.dustPoints.position.y = Math.sin(totalTime * 0.35) * 0.4;

    // Micro-world life: wind-driven dust sheets, campfire heat shimmer, scurrying desert lizards
    for (let i = 0; i < world.dustSheets.length; i++) {
      const ds = world.dustSheets[i];
      const ud = ds.userData as { baseX: number; baseZ: number; phase: number };
      const drift = ((totalTime * 0.9 + ud.phase) % 6.0) - 3.0;
      ds.position.x = ud.baseX + drift * WIND_DIR.x;
      ds.position.z = ud.baseZ + drift * WIND_DIR.z;
    }
    for (let i = 0; i < world.heatShimmers.length; i++) {
      const sh = world.heatShimmers[i];
      sh.scale.x = 0.92 + Math.sin(totalTime * 9.5 + i * 2.1) * 0.14;
      sh.scale.y = 0.95 + Math.cos(totalTime * 7.8 + i) * 0.12;
      sh.rotation.y = cameraYaw;
    }
    for (let i = 0; i < world.lizards.length; i++) {
      const lg = world.lizards[i];
      const ud = lg.userData as { cx: number; cz: number; radius: number; angle: number; speed: number };
      ud.angle += dt * ud.speed;
      const nx = ud.cx + Math.cos(ud.angle) * ud.radius;
      const nz = ud.cz + Math.sin(ud.angle) * ud.radius;
      lg.position.set(nx, 0.04, nz);
      lg.rotation.y = -ud.angle;
    }

    for (let i = 0; i < world.flameMeshes.length; i++) {
      const fm = world.flameMeshes[i];
      const ud = fm.userData as {
        baseY?: number;
        baseScaleX?: number;
        baseScaleY?: number;
        phase?: number;
      };
      const ph = ud.phase ?? i * 1.7;
      const flicker =
        0.88 +
        Math.sin(totalTime * 13.0 + ph) * 0.12 +
        Math.cos(totalTime * 21.0 + ph * 1.3) * 0.06;
      if (ud.baseScaleY !== undefined) {
        fm.scale.y = ud.baseScaleY * flicker;
        const bx = ud.baseScaleX ?? 1;
        fm.scale.x = bx * (0.94 + Math.sin(totalTime * 9.5 + ph) * 0.08);
        if (!(fm instanceof THREE.Sprite)) {
          fm.scale.z = 0.94 + Math.cos(totalTime * 8.2 + ph) * 0.08;
        }
      }
      if (ud.baseY !== undefined) {
        fm.position.y = ud.baseY + (flicker - 1.0) * 0.08;
      }
    }

    for (let i = 0; i < world.campfireLights.length; i++) {
      world.campfireLights[i].intensity =
        24 + Math.sin(totalTime * 11 + i * 3) * 4.5 + Math.cos(totalTime * 19 + i) * 1.8;
    }

    const core = world.crownAltar.getObjectByName('crownCore');
    if (core) {
      core.rotation.y += dt * 1.2;
      core.position.y = 2.05 + Math.sin(totalTime * 2.5) * 0.14;
    }

    // Subtle secondary ambient motion on hanging lanterns and under-floor astrolabe gearwork
    if (world.ambientLanterns) {
      for (let i = 0; i < world.ambientLanterns.length; i++) {
        const l = world.ambientLanterns[i];
        l.rotation.z = Math.sin(totalTime * 1.55 + i * 1.9) * 0.075;
        l.rotation.x = Math.cos(totalTime * 1.2 + i * 1.4) * 0.04;
      }
    }
    if (world.underfloorGears) {
      for (let i = 0; i < world.underfloorGears.length; i++) {
        const g = world.underfloorGears[i];
        g.rotation.y += dt * (i % 2 === 0 ? 0.14 : -0.19);
      }
    }

    // Zero-GC gate-occluded visibility culling for props hidden behind closed Gate 1 / Gate 2
    const g1Open = params.zone1GateOpen ?? true;
    const g2Open = params.zone2Solved ?? true;
    const cullKey = `${params.zone}|${g1Open ? 1 : 0}|${g2Open ? 1 : 0}`;
    if (this.lastCullKey !== cullKey) {
      this.lastCullKey = cullKey;
      const hideZ2 = params.zone === 'zone1' && !g1Open;
      const hideZ3 = params.zone !== 'zone3' && !g2Open;
      const updateGroup = (items?: Iterable<THREE.Object3D>) => {
        if (!items) return;
        for (const obj of items) {
          let wz = obj.userData._cachedWorldZ as number | undefined;
          if (wz === undefined) {
            obj.getWorldPosition(_cullPos);
            wz = _cullPos.z;
            obj.userData._cachedWorldZ = wz;
          }
          if (hideZ2 && wz < -44) obj.visible = false;
          else if (hideZ3 && wz < -104) obj.visible = false;
          else obj.visible = true;
        }
      };
      updateGroup(world.foliageGroups);
      updateGroup(world.flameMeshes);
      updateGroup(world.mirrorMeshes.values());
      updateGroup(world.leverMeshes.values());
      updateGroup(world.grappleMeshes.values());
      updateGroup(world.astrolabeRings);
      updateGroup(world.pendulumMeshes.values());
      updateGroup(world.dartMeshes.values());
      updateGroup(world.counterweightMeshes.values());
      updateGroup(world.ambientLanterns);
      updateGroup(world.underfloorGears);
      updateGroup(world.godRays);
      updateGroup(world.dustSheets);
      updateGroup(world.heatShimmers);
      if (world.zone2Batches) {
        for (const z2 of world.zone2Batches) z2.visible = !hideZ2;
      }
      if (world.zone3Batches) {
        for (const z3 of world.zone3Batches) z3.visible = !hideZ3;
      }
    }
  }
}
