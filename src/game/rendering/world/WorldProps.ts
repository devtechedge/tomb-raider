import * as THREE from 'three';
import type { PhysicsWorld } from '../../core/Physics';
import type {
  AABB,
  CampfireSpot,
  CounterweightBlockDef,
  CrumblingLedgeDef,
  DartTrapDef,
  DestructiblePillarDef,
  GrappleAnchor,
  LeverSwitch,
  MirrorContraption,
  PendulumTrapDef,
  PressurePlate,
  ShootableShortcutDef,
  SteamVentDef,
  SurfaceType,
  ZoneId,
} from '../../types';
import { scaleBoxUVs, type ProceduralTextureSet } from '../TextureFactory';

export interface WorldRefs {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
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
  campfireOrigins: { x: number; y: number; z: number }[];
  smokeOrigins: { x: number; y: number; z: number; scale: number }[];
  flameMeshes: THREE.Object3D[];
  relicMeshes: Map<string, THREE.Group>;
  shardMeshes: Map<string, THREE.Group>;
  gate1Mesh: THREE.Group;
  gate2Mesh: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMat: THREE.ShaderMaterial;
  astrolabeRings: THREE.Mesh[];
  godRays: THREE.Mesh[];
  godRayMats: THREE.ShaderMaterial[];
  pennants: THREE.Mesh[];
  foliageGroups: THREE.Group[];
  braziers: THREE.PointLight[];
  birds: THREE.Group[];
  dustPoints: THREE.Points;
  crownAltar: THREE.Group;
  crownBeam: THREE.Mesh;
  coverPillars: THREE.Mesh[];
  destructiblePillars: DestructiblePillarDef[];
  crumblingLedges: CrumblingLedgeDef[];
  crumblingMeshes: Map<string, THREE.Mesh>;
  pendulums: PendulumTrapDef[];
  pendulumMeshes: Map<string, THREE.Group>;
  dartTraps: DartTrapDef[];
  dartMeshes: Map<string, THREE.Mesh>;
  steamVents: SteamVentDef[];
  steamVentMeshes: Map<string, THREE.Mesh[]>;
  counterweightBlocks: CounterweightBlockDef[];
  counterweightMeshes: Map<string, THREE.Mesh>;
  buoyantRaft: THREE.Group;
  buoyantRaftColliderIndex: number;
  reedCoverSpots: { x: number; z: number; radius: number }[];
  dustSheets: THREE.Mesh[];
  heatShimmers: THREE.Mesh[];
  lizards: THREE.Group[];
  sunBeamCore: THREE.Mesh;
  zone1CircuitMats: THREE.MeshStandardMaterial[];
  ambientLanterns: THREE.Group[];
  underfloorGears: THREE.Mesh[];
  sentinelTethers: THREE.Mesh[];
  shortcuts: ShootableShortcutDef[];
  shortcutMeshes: Map<string, { platform: THREE.Mesh; rope: THREE.Mesh; knot: THREE.Mesh }>;
  scannableMeshes: { id: string; obj: THREE.Object3D; baseEmissive: number }[];
  dispose: () => void;
}

export interface WorldMaterialLibrary {
  basaltMat: THREE.MeshStandardMaterial;
  sandstoneMat: THREE.MeshStandardMaterial;
  travertineMat: THREE.MeshStandardMaterial;
  flutedMat: THREE.MeshStandardMaterial;
  mossyMat: THREE.MeshStandardMaterial;
  verdigrisMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  timberMat: THREE.MeshStandardMaterial;
  fabricMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  clayMat: THREE.MeshStandardMaterial;
  scrubMat: THREE.MeshStandardMaterial;
  vineMat: THREE.MeshStandardMaterial;
  inscriptionMat: THREE.MeshStandardMaterial;
  pennantMat: THREE.MeshStandardMaterial;
  flameMat: THREE.MeshBasicMaterial;
  grappleGlowMat: THREE.MeshStandardMaterial;
}

export interface WorldBuildState {
  group: THREE.Group;
  physics: PhysicsWorld;
  textures: ProceduralTextureSet;
  isSoftwareGl: boolean;
  mats: WorldMaterialLibrary;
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
  campfireOrigins: { x: number; y: number; z: number }[];
  smokeOrigins: { x: number; y: number; z: number; scale: number }[];
  flameMeshes: THREE.Object3D[];
  relicMeshes: Map<string, THREE.Group>;
  shardMeshes: Map<string, THREE.Group>;
  godRays: THREE.Mesh[];
  godRayMats: THREE.ShaderMaterial[];
  pennants: THREE.Mesh[];
  foliageGroups: THREE.Group[];
  braziers: THREE.PointLight[];
  birds: THREE.Group[];
  astrolabeRings: THREE.Mesh[];
  coverPillars: THREE.Mesh[];
  destructiblePillars: DestructiblePillarDef[];
  crumblingLedges: CrumblingLedgeDef[];
  crumblingMeshes: Map<string, THREE.Mesh>;
  pendulums: PendulumTrapDef[];
  pendulumMeshes: Map<string, THREE.Group>;
  dartTraps: DartTrapDef[];
  dartMeshes: Map<string, THREE.Mesh>;
  steamVents: SteamVentDef[];
  steamVentMeshes: Map<string, THREE.Mesh[]>;
  counterweightBlocks: CounterweightBlockDef[];
  counterweightMeshes: Map<string, THREE.Mesh>;
  reedCoverSpots: { x: number; z: number; radius: number }[];
  dustSheets: THREE.Mesh[];
  heatShimmers: THREE.Mesh[];
  lizards: THREE.Group[];
  zone1CircuitMats: THREE.MeshStandardMaterial[];
  ambientLanterns: THREE.Group[];
  underfloorGears: THREE.Mesh[];
  sentinelTethers: THREE.Mesh[];
  scannableMeshes: WorldRefs['scannableMeshes'];
}

export function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.Texture,
  radius: number,
  x: number,
  y: number,
  z: number,
  opacity = 0.55
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y + 0.018, z);
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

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

export function createSkyDome(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(235, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x3f6f9d) },
      uHorizon: { value: new THREE.Color(0xe6be8a) },
      uGround: { value: new THREE.Color(0x5b4029) },
      uSunColor: { value: new THREE.Color(0xfff0c8) },
      uSunDir: { value: new THREE.Vector3(0.46, 0.56, 0.68).normalize() },
      uCloudOpacity: { value: 0.34 },
      uCelestialGlow: { value: 0.0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uCloudOpacity;
      uniform float uCelestialGlow;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        float skyFactor = pow(clamp(h, 0.0, 1.0), 0.52);
        vec3 col = mix(uHorizon, uZenith, skyFactor);
        if (h < 0.0) {
          col = mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        }

        float haze = exp(-abs(h) * 6.5);
        col = mix(col, mix(uHorizon, uSunColor, 0.25), haze * 0.35);

        if (h > 0.03 && uCloudOpacity > 0.01) {
          vec2 uv = d.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv);
          float mask = smoothstep(0.47, 0.78, c) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.75, 0.98, h));
          vec3 cloudCol = mix(uHorizon * 1.08, uSunColor, 0.45);
          col = mix(col, cloudCol, mask * uCloudOpacity);
        }

        // Subtle celestial armillary rings brightening in Zone 3 as Astrolabe awakens
        if (uCelestialGlow > 0.01 && h > 0.08) {
          float ring1 = smoothstep(0.018, 0.0, abs(h - 0.56 - sin(d.x * 2.0 + uTime * 0.08) * 0.04));
          float ring2 = smoothstep(0.014, 0.0, abs(h - 0.38 - cos(d.z * 2.0 - uTime * 0.06) * 0.05));
          col += vec3(0.98, 0.84, 0.5) * (ring1 * 0.55 + ring2 * 0.35) * uCelestialGlow;
        }

        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.22;
        col += uSunColor * pow(sunDot, 180.0) * 0.9;
        col += uSunColor * smoothstep(0.9985, 0.9996, sunDot) * 2.2;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, mat };
}

export function createGodRayMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edge = pow(abs(dot(normalize(vNormalView), viewDir)), 1.75);
        float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.12, 1.0 - vUv.y);
        float verticalFade = mix(0.25, 1.0, vUv.y);
        float streak = 0.78 + 0.22 * sin(vUv.x * 24.0 + uTime * 0.18) * cos(vUv.y * 8.0 - uTime * 0.12);
        float alpha = edge * vert * verticalFade * streak * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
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

export function addFlamePlume(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  _flameMat: THREE.Material,
  flameMeshes: THREE.Object3D[],
  sparkTex?: THREE.Texture
): void {
  const outerMat = new THREE.SpriteMaterial({
    map: sparkTex,
    color: 0xff5a12,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outer = new THREE.Sprite(outerMat);
  outer.position.set(x, y + 0.42 * scale, z);
  outer.scale.set(0.88 * scale, 1.38 * scale, 1);
  outer.userData = { baseY: outer.position.y, baseScaleX: 0.88 * scale, baseScaleY: 1.38 * scale, phase: x * 1.7 + z * 2.3 };

  const midMat = new THREE.SpriteMaterial({
    map: sparkTex,
    color: 0xff9e2c,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mid = new THREE.Sprite(midMat);
  mid.position.set(x, y + 0.3 * scale, z);
  mid.scale.set(0.56 * scale, 0.96 * scale, 1);
  mid.userData = { baseY: mid.position.y, baseScaleX: 0.56 * scale, baseScaleY: 0.96 * scale, phase: x * 2.1 + z * 1.3 + 1.2 };

  const coreMat = new THREE.SpriteMaterial({
    map: sparkTex,
    color: 0xffe896,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const core = new THREE.Sprite(coreMat);
  core.position.set(x, y + 0.18 * scale, z);
  core.scale.set(0.34 * scale, 0.54 * scale, 1);
  core.userData = { baseY: core.position.y, baseScaleX: 0.34 * scale, baseScaleY: 0.54 * scale, phase: x * 3.1 + z * 0.9 + 2.4 };

  parent.add(outer, mid, core);
  flameMeshes.push(outer, mid, core);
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

  const coals = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.36, 0.1, 10),
    new THREE.MeshBasicMaterial({ color: 0x612108 })
  );
  coals.position.y = 1.54;
  const emberGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 0.06, 9),
    new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.72 })
  );
  emberGlow.position.y = 1.58;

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

  const ash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.82, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0x201915, roughness: 0.98 })
  );
  ash.position.y = 0.04;
  const embers = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.52, 0.07, 10),
    new THREE.MeshBasicMaterial({ color: 0xe64812 })
  );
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
