import * as THREE from 'three';
import { CHRONICLE_RELICS, createSeededRng, ORRERY_SHARDS } from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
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
} from '../types';
import { scaleBoxUVs, type ProceduralTextureSet } from './TextureFactory';
import { applyWorldMacroVariation } from './world/WorldMaterials';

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

function addContactShadow(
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

function createSkyDome(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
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
        // Horizon-to-zenith Rayleigh gradient with crisp atmospheric band
        float skyFactor = pow(clamp(h, 0.0, 1.0), 0.52);
        vec3 col = mix(uHorizon, uZenith, skyFactor);
        // Ground hemisphere dust bounce
        if (h < 0.0) {
          col = mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        }

        // Subtle horizon haze glow
        float haze = exp(-abs(h) * 6.5);
        col = mix(col, mix(uHorizon, uSunColor, 0.25), haze * 0.35);

        // Wispy high-altitude cirrus clouds
        if (h > 0.03 && uCloudOpacity > 0.01) {
          vec2 uv = d.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv);
          float mask = smoothstep(0.47, 0.78, c) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.75, 0.98, h));
          vec3 cloudCol = mix(uHorizon * 1.08, uSunColor, 0.45);
          col = mix(col, cloudCol, mask * uCloudOpacity);
        }

        // Mie solar scatter & crisp sun disc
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

function createGodRayMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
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
        // Soften silhouettes sharply using Fresnel so shaft never reads as a hard cone
        float edge = pow(abs(dot(normalize(vNormalView), viewDir)), 1.75);
        // Vertical attenuation: brighter near oculus, dissolves into mist at base
        float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.12, 1.0 - vUv.y);
        float verticalFade = mix(0.25, 1.0, vUv.y);
        // Subtle drifting dusty striations
        float streak = 0.78 + 0.22 * sin(vUv.x * 24.0 + uTime * 0.18) * cos(vUv.y * 8.0 - uTime * 0.12);
        float alpha = edge * vert * verticalFade * streak * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function buildCompositeArch(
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
    // Ground contact shadow under plinth
    addContactShadow(g, textures.contactShadow, 2.35, sx, 0, 0, 0.52);

    // Stepped monumental plinth base
    const plinthLow = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 1.1, 0.65, 4.1), colW + 1.1, 0.65, 4.1, 2.5), stoneMat);
    plinthLow.position.set(sx, 0.325, 0);
    plinthLow.castShadow = true;
    plinthLow.receiveShadow = true;
    const plinthHigh = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 0.6, 0.85, 3.6), colW + 0.6, 0.85, 3.6, 2.5), trimMat);
    plinthHigh.position.set(sx, 1.075, 0);
    plinthHigh.castShadow = true;
    plinthHigh.receiveShadow = true;

    // Fluted column shaft
    const shaftH = height - 2.3;
    const pier = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW, shaftH, 3.15), colW, shaftH, 3.15, 2.4), flutedMat);
    pier.position.set(sx, 1.5 + shaftH / 2, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;

    // Weathered bronze structural tie-bands around shaft
    for (const bandY of [height * 0.38, height * 0.72]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(colW + 0.16, 0.24, 3.3), bronzeMat);
      band.position.set(sx, bandY, 0);
      g.add(band);
    }

    // Carved capital + stepped corbel brackets
    const capNeck = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 0.5, 0.55, 3.6), colW + 0.5, 0.55, 3.6, 2.2), trimMat);
    capNeck.position.set(sx, height - 0.65, 0);
    const capTop = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(colW + 1.05, 0.65, 4.15), colW + 1.05, 0.65, 4.15, 2.4), stoneMat);
    capTop.position.set(sx, height - 0.05, 0);
    capTop.castShadow = true;

    // Corbel bracket projecting inward toward arch span
    const corbel = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(1.15, 1.25, 2.6), 1.15, 1.25, 2.6, 2.2), trimMat);
    corbel.position.set(sx - side * (colW / 2 + 0.35), height - 1.25, 0);
    corbel.rotation.z = side * 0.22;

    g.add(plinthLow, plinthHigh, pier, capNeck, capTop, corbel);

    // Suspended bronze chain lantern hanging beneath corbel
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

  // Multi-tiered architrave lintel, frieze, cornice & projecting keystone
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

  // Curved elliptical stone voussoir arch vault with true normal alignment
  const archSpanR = (span - colW * 0.65) * 0.5;
  const ellipseRatio = 0.52;
  const voussoirCount = 15;
  const archCenterY = height - archSpanR * ellipseRatio - 0.15;
  for (let v = 0; v < voussoirCount; v++) {
    const t = v / (voussoirCount - 1);
    const theta = THREE.MathUtils.lerp(Math.PI * 0.04, Math.PI * 0.96, t);
    const vx = Math.cos(theta) * archSpanR;
    const vy = archCenterY + Math.sin(theta) * (archSpanR * ellipseRatio);
    // Normal vector to ellipse (x/a)^2 + (y/b)^2 = 1 is (cos(t)/a, sin(t)/b)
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

  // Recessed bronze solar boss / keystone medallion
  const keystone = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(1.9, 2.75, 4.15), 1.9, 2.75, 4.15, 2.2), trimMat);
  keystone.position.set(0, height + 1.25, 0);
  const bossRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 8, 20), bronzeMat);
  bossRing.position.set(0, height + 1.25, 2.12);
  const bossBack = bossRing.clone();
  bossBack.position.z = -2.12;

  g.add(architrave, frieze, cornice, keystone, bossRing, bossBack);
  parent.add(g);
}

function addFlamePlume(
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

function buildBrazier(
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

  // Tripod claw foot base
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

  // Sculpted LatheGeometry fire bowl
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

  // Glowing ember coals bed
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

function buildCampfireSite(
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

  // Irregular stone ring around fire pit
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

  // Charred ash bed & glowing ember disc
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

  // Crossed weathered firewood logs
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.25;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.15, 7), timberMat);
    log.position.set(Math.cos(a) * 0.22, 0.19, Math.sin(a) * 0.22);
    log.rotation.set(0.32 * Math.sin(a), a, Math.PI / 2 - 0.32);
    log.castShadow = true;
    g.add(log);
  }

  // Layered warm fire tongues
  addFlamePlume(g, 0, 0.14, 0, 1.25, flameMat, flameMeshes, textures.sparkSprite);
  smokeOrigins.push({ x, y: y + 1.15, z, scale: 1.25 });
  parent.add(g);
  return g;
}

function buildExpeditionCamp(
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

  // Weathered canvas A-frame tent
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
  // Ridge pole & A-frame poles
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
  // Rolled bedroll inside entrance
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.1, 10), leatherMat);
  bedroll.rotation.x = Math.PI / 2;
  bedroll.position.set(0.35, 0.18, 0.0);
  tent.add(lSlope, rSlope, ridge, bedroll);
  camp.add(tent);

  // Wooden supply crate with brass straps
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
  // Coiled expedition rope resting atop crate
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.048, 7, 16), leatherMat);
  rope.rotation.x = Math.PI / 2;
  rope.position.set(0.05, 0.67, 0);
  crateG.add(crate, strap1, strap2, rope);
  camp.add(crateG);

  // Surveyor tripod & brass theodolite positioned neatly clear of the campfire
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

  // Ground anchor boulders framing tent corner
  const bRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), basaltMat);
  bRock.scale.set(1.25, 0.55, 1.1);
  bRock.position.set(-1.5, 0.2, 1.2);
  camp.add(bRock);

  parent.add(camp);
}

function buildAmphora(parent: THREE.Group, clayMat: THREE.Material, shadowTex: THREE.Texture, x: number, y: number, z: number, scale = 1): THREE.Group {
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
  // Subtle ear handles
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 5, 10, Math.PI), clayMat);
    handle.position.set(s * 0.2, 0.72, 0);
    handle.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(handle);
  }
  parent.add(g);
  return g;
}

function buildGrappleRingMesh(brassMat: THREE.Material, glowMat: THREE.Material): THREE.Group {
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

function buildMirrorMesh(bronzeMat: THREE.Material, brassMat: THREE.Material, shadowTex: THREE.Texture): THREE.Group {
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

function buildLeverMesh(bronzeMat: THREE.Material, brassMat: THREE.Material, shadowTex: THREE.Texture): THREE.Group {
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

interface SharedCollectibleAssets {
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

function createSharedCollectibleAssets(sparkTex: THREE.Texture): SharedCollectibleAssets {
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
    // Zero-extra-pass iridescent Fresnel gemstone (replaces expensive full-scene transmission pass!)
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

function buildRelicMesh(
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

function buildShardMesh(shared: SharedCollectibleAssets): THREE.Group {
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

function buildHangingVine(parent: THREE.Group, mat: THREE.Material, x: number, y: number, z: number, len: number, seed: number): THREE.Group {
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

function buildDesertFern(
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

function buildGnarledShrub(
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
    // Layered flat botanical leaf fans (never spheres)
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

function buildCisternReeds(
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

export function buildWorld(
  physics: PhysicsWorld,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): WorldRefs {
  const group = new THREE.Group();
  group.name = 'VesperaWorld';

  // Atmospheric procedural sky dome
  const sky = createSkyDome();
  group.add(sky.mesh);

  // Core shared PBR materials (height-derived cavity AO + world-space macro-variation shader)
  const basaltMat = applyWorldMacroVariation(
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
  );
  const sandstoneMat = applyWorldMacroVariation(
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
  );
  const travertineMat = applyWorldMacroVariation(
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
  );
  const flutedMat = applyWorldMacroVariation(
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
  );
  const mossyMat = applyWorldMacroVariation(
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
  );
  const verdigrisMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.verdigrisBronze.map,
    normalMap: textures.verdigrisBronze.normalMap,
    roughnessMap: textures.verdigrisBronze.roughnessMap,
    aoMap: textures.verdigrisBronze.aoMap,
    aoMapIntensity: 0.72,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.62,
    metalness: 0.76,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.polishedBrass.map,
    normalMap: textures.polishedBrass.normalMap,
    roughnessMap: textures.polishedBrass.roughnessMap,
    aoMap: textures.polishedBrass.aoMap,
    aoMapIntensity: 0.58,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.24,
    metalness: 0.94,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.timber.map,
    normalMap: textures.timber.normalMap,
    roughnessMap: textures.timber.roughnessMap,
    aoMap: textures.timber.aoMap,
    aoMapIntensity: 0.72,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.88,
    metalness: 0.02,
  });
  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0xb9aa8d,
    map: textures.fabric.map,
    normalMap: textures.fabric.normalMap,
    roughnessMap: textures.fabric.roughnessMap,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.leather.map,
    normalMap: textures.leather.normalMap,
    roughnessMap: textures.leather.roughnessMap,
    roughness: 0.72,
    metalness: 0.05,
  });
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0x864c31,
    normalMap: textures.sandstone.normalMap,
    roughnessMap: textures.sandstone.roughnessMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.86,
    metalness: 0.02,
  });
  const scrubMat = new THREE.MeshStandardMaterial({
    color: 0x565e3d,
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x354529,
    roughness: 0.94,
    metalness: 0.0,
  });
  const inscriptionMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.inscriptions,
    roughness: 0.78,
    metalness: 0.08,
  });
  const pennantMat = new THREE.MeshStandardMaterial({
    color: 0x8d3a20,
    map: textures.linen.map,
    normalMap: textures.linen.normalMap,
    roughnessMap: textures.linen.roughnessMap,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff5212,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const grappleGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe6bf6e,
    emissive: 0xd99b38,
    emissiveIntensity: 0.38,
    metalness: 0.92,
    roughness: 0.2,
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
  const campfireOrigins: { x: number; y: number; z: number }[] = [];
  const smokeOrigins: { x: number; y: number; z: number; scale: number }[] = [];
  const flameMeshes: THREE.Object3D[] = [];
  const relicMeshes = new Map<string, THREE.Group>();
  const shardMeshes = new Map<string, THREE.Group>();
  const godRays: THREE.Mesh[] = [];
  const godRayMats: THREE.ShaderMaterial[] = [];
  const pennants: THREE.Mesh[] = [];
  const foliageGroups: THREE.Group[] = [];
  const braziers: THREE.PointLight[] = [];
  const birds: THREE.Group[] = [];
  const astrolabeRings: THREE.Mesh[] = [];
  const coverPillars: THREE.Mesh[] = [];
  const destructiblePillars: DestructiblePillarDef[] = [];
  const crumblingLedges: CrumblingLedgeDef[] = [];
  const crumblingMeshes = new Map<string, THREE.Mesh>();
  const pendulums: PendulumTrapDef[] = [];
  const pendulumMeshes = new Map<string, THREE.Group>();
  const dartTraps: DartTrapDef[] = [];
  const dartMeshes = new Map<string, THREE.Mesh>();
  const steamVents: SteamVentDef[] = [];
  const steamVentMeshes = new Map<string, THREE.Mesh[]>();
  const counterweightBlocks: CounterweightBlockDef[] = [];
  const counterweightMeshes = new Map<string, THREE.Mesh>();
  const reedCoverSpots: { x: number; z: number; radius: number }[] = [];
  const dustSheets: THREE.Mesh[] = [];
  const heatShimmers: THREE.Mesh[] = [];
  const lizards: THREE.Group[] = [];
  const scannableMeshes: WorldRefs['scannableMeshes'] = [];

  // =========================================================================
  // OUTER CANYON TERRAIN BACKDROP (Noise-displaced Socotra basalt cliffs!)
  // =========================================================================
  const vistaFloorGeo = new THREE.PlaneGeometry(360, 360, 12, 12);
  vistaFloorGeo.rotateX(-Math.PI / 2);
  const vistaFloor = new THREE.Mesh(vistaFloorGeo, sandstoneMat);
  vistaFloor.position.set(0, -14, -70);
  vistaFloor.receiveShadow = true;
  group.add(vistaFloor);

  // Noise-displaced stratified basalt cliff spire geometry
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

  // Instanced angular talus boulders & scree framing wall edges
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

  // Instanced dry desert grass/scrub tufts tucked beside boulders & ruins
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

  // Craggy layered basalt cliff buttresses breaking up flat flanking canyon walls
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
  // Starting overlook terrace
  addBox(group, physics, 32, 4, 24, 0, -2, -2, sandstoneMat, 'sandstone', { castShadow: false, tileMeters: 4.5 });
  // Natural carved travertine path slabs with stepped curb edging
  addBox(group, physics, 5.2, 0.14, 18, 0, 0.07, -4, travertineMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.6 });
  addBox(group, physics, 0.45, 0.24, 18, -2.75, 0.12, -4, flutedMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.0 });
  addBox(group, physics, 0.45, 0.24, 18, 2.75, 0.12, -4, flutedMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.0 });

  // Flanking cliff barrier walls
  addBox(group, physics, 6, 16, 56, -19, 6, -18, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.2 });
  addBox(group, physics, 6, 16, 56, 19, 6, -18, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.2 });
  addBox(group, physics, 44, 14, 5, 0, 5, 11, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.2 });

  // Elevated side alcoves for relics
  addBox(group, physics, 6, 1.0, 6, -12, 0.5, -8, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.5 });
  addBox(group, physics, 7, 2.2, 7, 13.5, 1.1, -24, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.5 });
  addBox(group, physics, 3.2, 1.0, 3.2, 9.2, 0.5, -24, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.2 });

  // Collapsed Aqueduct chasm (z: -14 to -22) — genuine grapple or side stepping ledges required
  addBox(group, physics, 3.6, 3.6, 2.8, -4.5, -1.85, -17.5, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.4 });
  addBox(group, physics, 3.4, 3.4, 2.8, 3.5, -1.85, -18.5, travertineMat, 'sandstone', { climbable: true, tileMeters: 2.4 });

  // Fallen broken fluted column drum resting beside chasm for archaeological depth
  const fallenCol = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 3.2, 12), flutedMat);
  fallenCol.rotation.set(0.08, 0.65, Math.PI / 2);
  fallenCol.position.set(7.4, 0.56, -13.2);
  fallenCol.castShadow = true;
  fallenCol.receiveShadow = true;
  group.add(fallenCol);
  addContactShadow(group, textures.contactShadow, 1.4, 7.4, 0, -13.2, 0.45);

  // North courtyard beyond aqueduct (z: -22 to -46)
  addBox(group, physics, 32, 4, 25, 0, -2, -34.5, sandstoneMat, 'sandstone', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 4.8, 0.14, 18, 0, 0.07, -34, travertineMat, 'sandstone', { collider: false, castShadow: false, tileMeters: 2.6 });

  // Left carved relief stone with astrolabe inscription
  const tabletMesh = new THREE.Mesh(scaleBoxUVs(new THREE.BoxGeometry(2.6, 3.2, 0.44), 2.6, 3.2, 0.44, 2.6), inscriptionMat);
  tabletMesh.position.set(-10, 1.6, -26);
  tabletMesh.rotation.y = 0.4;
  tabletMesh.castShadow = true;
  group.add(tabletMesh);
  addContactShadow(group, textures.contactShadow, 1.6, -10, 0, -26, 0.48);
  scannableMeshes.push({ id: 'insc_1', obj: tabletMesh, baseEmissive: 0 });

  // Grand Fluted Composite Arches framing the sightline from Spawn
  buildCompositeArch(group, textures, 0, 0, -12, 14, 11.5, sandstoneMat, flutedMat, travertineMat, verdigrisMat, flameMat, flameMeshes, smokeOrigins, true);
  buildCompositeArch(group, textures, 0, 0, -28, 15, 12.0, basaltMat, flutedMat, travertineMat, verdigrisMat, flameMat, flameMeshes, smokeOrigins, true);

  // Archaeological terracotta amphorae clusters
  buildAmphora(group, clayMat, textures.contactShadow, -5.8, 0, -10.8, 1.05);
  buildAmphora(group, clayMat, textures.contactShadow, -5.05, 0, -11.3, 0.78);
  buildAmphora(group, clayMat, textures.contactShadow, 5.8, 0, -10.4, 0.96);
  buildAmphora(group, clayMat, textures.contactShadow, 8.6, 0, -3.5, 0.88);
  buildAmphora(group, clayMat, textures.contactShadow, -9.2, 0, -30.5, 1.0);
  buildAmphora(group, clayMat, textures.contactShadow, 8.8, 0, -40.2, 1.1);

  // Leaning wooden scaffolding ladder against left cliff wall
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

  // Hanging leafed vines draping from Arch 1 & Arch 2 + canyon ferns & gnarled desert shrubs
  foliageGroups.push(buildHangingVine(group, vineMat, -4.5, 12.2, -11.6, 3.6, 0.7));
  foliageGroups.push(buildHangingVine(group, vineMat, 5.2, 12.2, -12.2, 2.9, 1.9));
  foliageGroups.push(buildHangingVine(group, vineMat, -5.6, 12.8, -27.8, 4.1, 2.7));
  foliageGroups.push(buildHangingVine(group, vineMat, 4.4, 12.8, -28.4, 3.2, 3.9));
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
    foliageGroups.push(buildDesertFern(group, vineMat, fx, fy, fz, fs, fseed));
  }
  foliageGroups.push(buildGnarledShrub(group, timberMat, vineMat, -12.5, 1.0, -8.5, 1.15, 0.8));
  foliageGroups.push(buildGnarledShrub(group, timberMat, vineMat, 13.8, 2.2, -24.2, 1.28, 2.4));
  foliageGroups.push(buildGnarledShrub(group, timberMat, vineMat, 12.2, 0, -3.8, 0.95, 1.6));
  // Subtle damp moss cushions flanking travertine curb edges
  for (const [mx, mz, mr] of [
    [-3.1, -6.8, 0.72],
    [3.0, -9.2, 0.65],
    [-3.2, -29.5, 0.82],
    [3.3, -36.4, 0.7],
  ]) {
    const moss = new THREE.Mesh(new THREE.CylinderGeometry(mr, mr * 1.15, 0.06, 9), vineMat);
    moss.position.set(mx, 0.02, mz);
    moss.scale.set(1.3, 1.0, 0.85);
    group.add(moss);
  }

  // Grapple Anchor #1 over the collapsed aqueduct
  const g1Pos = { x: 0, y: 6.4, z: -18.0 };
  const g1Mesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g1Mesh.position.set(g1Pos.x, g1Pos.y, g1Pos.z);
  group.add(g1Mesh);
  grappleAnchors.push({ id: 'grapple_z1_aqueduct', zone: 'zone1', position: g1Pos, radius: 22, label: 'Grapple Aqueduct', active: true });
  grappleMeshes.set('grapple_z1_aqueduct', g1Mesh);
  scannableMeshes.push({ id: 'grapple_z1_aqueduct', obj: g1Mesh, baseEmissive: 0.35 });

  // Overhead heavy weathered timber cross-beam anchored into canyon buttresses with knee-braces
  addBox(group, physics, 32.0, 0.92, 1.3, 0, 7.1, -18.0, timberMat, 'wood', { collider: false, tileMeters: 2.2 });
  addBox(group, physics, 1.4, 1.5, 1.7, -14.8, 6.9, -18.0, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  addBox(group, physics, 1.4, 1.5, 1.7, 14.8, 6.9, -18.0, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  for (const side of [-1, 1]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.2, 0.45), timberMat);
    brace.position.set(side * 12.6, 5.85, -18.0);
    brace.rotation.z = side * 0.72;
    group.add(brace);
  }
  // Vertical bronze mounting rod connecting grapple ring flush into overhead timber beam
  const g1Mount = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.95, 10), brassMat);
  g1Mount.position.set(g1Pos.x, 6.72, g1Pos.z);
  group.add(g1Mount);

  // Fluttering expedition pennants reacting to canyon breeze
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
    pennants.push(pMesh);
  }

  // Articulated soaring canyon birds with inner/outer tapered wing segments & fanned tail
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
    birds.push(bg);
  }

  // Zone 1 Braziers, Expedition Camp & Campfire #1
  buildBrazier(group, textures, -4.4, 0, -4.5, verdigrisMat, brassMat, flameMat, flameMeshes, smokeOrigins);
  buildBrazier(group, textures, 4.4, 0, -4.5, verdigrisMat, brassMat, flameMat, flameMeshes, smokeOrigins);
  const braz1Light = new THREE.PointLight(0xffa652, 20, 18, 1.75);
  braz1Light.position.set(0, 2.3, -4.5);
  group.add(braz1Light);
  braziers.push(braz1Light);

  buildExpeditionCamp(group, textures, fabricMat, timberMat, leatherMat, brassMat, basaltMat);

  const cf1Pos = { x: -7.5, y: 0, z: -7.5 };
  buildCampfireSite(group, textures, cf1Pos.x, cf1Pos.y, cf1Pos.z, basaltMat, timberMat, flameMat, flameMeshes, smokeOrigins);
  const cf1Light = new THREE.PointLight(0xff9c44, 26, 15, 1.65);
  cf1Light.position.set(cf1Pos.x, cf1Pos.y + 1.4, cf1Pos.z);
  group.add(cf1Light);
  campfireLights.push(cf1Light);
  campfireOrigins.push(cf1Pos);
  campfires.push({ id: 'campfire_1', zone: 'zone1', position: cf1Pos, lit: true });

  // Zone 1 Counterweight Pressure Plates + Bronze Gate Lever
  const addPlate = (id: string, zone: ZoneId, x: number, y: number, z: number) => {
    addContactShadow(group, textures.contactShadow, 1.5, x, y, z, 0.45);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.34, 0.24, 16), verdigrisMat.clone());
    mesh.position.set(x, y + 0.12, z);
    mesh.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.05, 6, 20), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.12;
    mesh.add(rim);
    group.add(mesh);
    plates.push({ id, zone, position: { x, y, z }, radius: 1.45, pressed: false, weighted: false });
    plateMeshes.set(id, mesh);
    scannableMeshes.push({ id, obj: mesh, baseEmissive: 0 });
  };
  addPlate('plate_z1_left', 'zone1', -6.0, 0, -37.5);
  addPlate('plate_z1_right', 'zone1', 6.0, 0, -37.5);

  // Zone 1 movable counterweight blocks (push or grapple-pull onto stone plates; stepping also works!)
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
    counterweightBlocks.push({
      id: bd.id,
      zone: 'zone1',
      homePosition: { x: bd.x, y: 0.625, z: bd.z },
      position: { x: bd.x, y: 0.625, z: bd.z },
      size: 1.35,
      colliderIndex,
      latchedPlateId: null,
    });
    counterweightMeshes.set(bd.id, bMesh);
    scannableMeshes.push({ id: bd.id, obj: bMesh, baseEmissive: 0 });
  }

  // Zone 1 crumbling travertine shortcut ledges (1.15s collapse after tremble)
  const addCrumblingLedge = (id: string, zone: ZoneId, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const colliderIndex = physics.colliders.length;
    const mat = travertineMat.clone();
    const mesh = addBox(group, physics, w, h, d, x, y, z, mat, 'sandstone', { climbable: true, tileMeters: 2.0 });
    crumblingLedges.push({
      id,
      zone,
      position: { x, y, z },
      size: { x: w, y: h, z: d },
      colliderIndex,
      state: 'solid',
      timer: 0,
    });
    crumblingMeshes.set(id, mesh);
  };
  addCrumblingLedge('crumble_z1_center', 'zone1', -0.4, -0.22, -16.8, 2.9, 0.44, 2.4);
  addCrumblingLedge('crumble_z1_far', 'zone1', 0.4, -0.22, -19.8, 2.7, 0.44, 2.3);

  // Recessed Dart Pressure Strips (0.35s click telegraph, crouch/roll under)
  const addDartTrap = (id: string, zone: ZoneId, x: number, y: number, z: number, dirX: number, dirZ: number, length: number) => {
    const stripGeo = scaleBoxUVs(new THREE.BoxGeometry(1.1, 0.08, 3.6), 1.1, 0.08, 3.6, 1.5);
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x6f553b, roughness: 0.78, metalness: 0.28, emissive: 0x8a3a18, emissiveIntensity: 0 });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(x, y + 0.04, z);
    if (Math.abs(dirZ) > 0.5) strip.rotation.y = Math.PI / 2;
    group.add(strip);
    dartTraps.push({ id, zone, position: { x, y, z }, dirX, dirZ, halfWidth: 1.55, length, state: 'armed', timer: 0 });
    dartMeshes.set(id, strip);
  };
  addDartTrap('dart_z1_1', 'zone1', 0, 0, -30.5, 1, 0, 7.2);
  addDartTrap('dart_z2_1', 'zone2', 0, -2.0, -66.5, 1, 0, 6.2);

  // Zone 1 wind-driven ground dust sheet planes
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
    dustSheets.push(ds);
  }

  // Tiny scurrying desert lizards/scarabs for living micro-world storytelling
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
    lizards.push(lg);
  }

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
    const lm = buildLeverMesh(verdigrisMat, brassMat, textures.contactShadow);
    lm.position.set(x, y, z);
    group.add(lm);
    levers.push({ id, zone, position: { x, y, z }, activated: false, label, type, targetId });
    leverMeshes.set(id, lm);
    scannableMeshes.push({ id, obj: lm, baseEmissive: 0 });
  };
  addLever('lever_z1_gate', 'zone1', 0, 0, -41.5, 'Unlatch Hydraulic Gate', 'hydraulic_gate', 'gate_1');

  // Zone 1 -> Zone 2 Monumental Hydraulic Gate (with lintel, cogwheels, racks & chains)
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
  // Twin vertical brass gear racks & horizontal cross ribs
  for (const ry of [1.4, 3.3, 5.1]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.2, 1.24), brassMat);
    rib.position.set(0, ry, -45.2);
    gate1Mesh.add(rib);
  }
  group.add(gate1Mesh);

  // Wall jambs + full masonry lintel header flanking Gate 1 so sky never peeks through
  addBox(group, physics, 12, 12.2, 2.4, -10, 6.1, -45.2, basaltMat, 'basalt', { tileMeters: 3.8 });
  addBox(group, physics, 12, 12.2, 2.4, 10, 6.1, -45.2, basaltMat, 'basalt', { tileMeters: 3.8 });
  addBox(group, physics, 8.8, 6.0, 2.6, 0, 9.2, -45.2, flutedMat, 'basalt', { collider: false, tileMeters: 2.8 });
  // Twin mounted bronze counterweight cogwheels bolted into the gate masonry jambs
  for (const sx of [-4.9, 4.9]) {
    const cogG = new THREE.Group();
    cogG.position.set(sx, 7.6, -43.92);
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

  // Smooth stone stair ramp descending from Zone 1 into Zone 2
  for (let i = 0; i < 6; i++) {
    const sy = -0.35 * (i + 1);
    const sz = -46.8 - i * 1.15;
    addBox(group, physics, 9.5, 2.0, 1.4, 0, sy - 0.85, sz, travertineMat, 'sandstone', { castShadow: false, tileMeters: 2.6 });
  }

  // =========================================================================
  // ZONE 2 — HALL OF MIRRORS & CISTERN (z: -53 to -105)
  // =========================================================================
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

  // Subterranean enclosing walls + vaulted ceiling with central Oculus
  addBox(group, physics, 5, 22, 58, -21, 7, -79, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 5, 22, 58, 21, 7, -79, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 44, 2.5, 20, 0, 18, -60, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 44, 2.5, 20, 0, 18, -98, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 14, 2.5, 20, -16, 18, -79, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });
  addBox(group, physics, 14, 2.5, 20, 16, 18, -79, basaltMat, 'basalt', { collider: false, castShadow: false, tileMeters: 4.5 });

  // Carved circular bronze oculus collar + hanging stalactites & root curtains
  const oculusRing = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.55, 10, 32), verdigrisMat);
  oculusRing.rotation.x = Math.PI / 2;
  oculusRing.position.set(0, 17.2, -78);
  group.add(oculusRing);

  const stalactiteGeo = new THREE.ConeGeometry(0.45, 3.6, 7);
  stalactiteGeo.rotateX(Math.PI);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rad = 7.4 + (i % 3) * 2.8;
    const st = new THREE.Mesh(stalactiteGeo, basaltMat);
    st.scale.set(0.7 + (i % 4) * 0.25, 0.75 + (i % 3) * 0.45, 0.7 + (i % 4) * 0.22);
    st.position.set(Math.cos(a) * rad, 15.8, -78 + Math.sin(a) * rad);
    group.add(st);
    if (i % 2 === 0) {
      foliageGroups.push(buildHangingVine(group, vineMat, Math.cos(a) * 6.3, 17.0, -78 + Math.sin(a) * 6.3, 4.8 + (i % 3) * 1.4, i * 1.4));
    }
  }
  // Lush reeds flanking Zone 2 cistern water edges (provide crouch stealth concealment!)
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
    foliageGroups.push(buildCisternReeds(group, vineMat, rx, -3.55, rz, rseed));
    reedCoverSpots.push({ x: rx, z: rz, radius: 2.3 });
  }
  // Stealth reed clumps flanking Zone 1 courtyard edges
  for (const [rx, rz, rseed] of [
    [-8.8, -26.5, 0.4],
    [8.8, -29.0, 1.6],
    [-8.5, -33.2, 2.7],
    [8.5, -32.2, 3.2],
  ]) {
    foliageGroups.push(buildCisternReeds(group, vineMat, rx, -0.05, rz, rseed));
    reedCoverSpots.push({ x: rx, z: rz, radius: 2.1 });
  }

  // Zone 2 darkened water-drip streaks beneath cistern overhangs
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

  // Zone 2 swinging bronze pendulum blades/counterweights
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
    pendulums.push({ id, zone: 'zone2', pivot: { x: px, y: py, z: pz }, length, phase, speed, maxAngle: 0.72, hitCooldown: 0 });
    pendulumMeshes.set(id, pivotG);
  };
  addPendulum('pend_z2_1', 0, 5.4, -71.5, 6.6, 0.0, 1.9);
  addPendulum('pend_z2_2', 0, 5.4, -84.5, 6.6, Math.PI * 0.8, 2.05);

  // Zone 2 buoyant wooden raft tied to cistern water level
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

  // Crumbling ledge in Zone 2 cistern crossing
  addCrumblingLedge('crumble_z2_east', 'zone2', 11.4, -2.08, -74.2, 2.6, 0.42, 2.4);

  // Soft Fresnel Volumetric Oculus god-ray piercing the cistern
  const oculusRayMat = createGodRayMaterial(0xe3f6f2, 0.24);
  const rayGeo = new THREE.CylinderGeometry(5.1, 8.2, 22, 24, 1, true);
  const oculusRay = new THREE.Mesh(rayGeo, oculusRayMat);
  oculusRay.position.set(0, 7.6, -78);
  group.add(oculusRay);
  godRays.push(oculusRay);
  godRayMats.push(oculusRayMat);

  const sunBeamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.72, 19.5, 14),
    createGodRayMaterial(0xffe7a8, 0.44)
  );
  sunBeamCore.position.set(0, 8.2, -78);
  group.add(sunBeamCore);

  // Custom Fresnel turquoise cistern water shader (dual ripples, caustics, absorption, edge foam)
  const waterGeo = new THREE.PlaneGeometry(34, 44, isSoftwareGl ? 8 : 24, isSoftwareGl ? 8 : 24);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(0x2d9ba1) },
      uDeepColor: { value: new THREE.Color(0x0b3640) },
      uSkyColor: { value: new THREE.Color(0x7aaec2) },
      uSunColor: { value: new THREE.Color(0xffeec4) },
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
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rx = cos(vWorldPos.x * 1.8 + uTime * 1.5) * 0.08 + sin(vWorldPos.z * 2.4 - uTime * 1.1) * 0.06;
        float rz = sin(vWorldPos.z * 1.7 + uTime * 1.3) * 0.08 + cos(vWorldPos.x * 2.2 - uTime * 1.6) * 0.06;
        vec3 n = normalize(vec3(rx, 1.0, rz));
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.2);
        // Subtle turquoise floor caustics
        float c1 = sin(vWorldPos.x * 2.3 + uTime * 1.1) * sin(vWorldPos.z * 2.1 - uTime * 0.9);
        float c2 = cos((vWorldPos.x - vWorldPos.z) * 1.7 + uTime * 1.35);
        float caustics = smoothstep(0.32, 0.95, (c1 + c2) * 0.5 + 0.5) * 0.22;
        // Edge foam rim near basin walls
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float foam = (1.0 - smoothstep(0.0, 0.065, edgeDist)) * (0.45 + 0.3 * sin(vWorldPos.x * 3.0 + uTime * 2.0));
        // Sun specular shimmer through oculus
        vec3 sunDir = normalize(vec3(0.2, 0.95, 0.1));
        vec3 halfVec = normalize(sunDir + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 90.0) * 0.85;
        vec3 baseCol = mix(uShallowColor, uDeepColor, clamp(edgeDist * 3.2, 0.0, 1.0));
        vec3 col = mix(baseCol, uSkyColor, fresnel * 0.58) + uSunColor * (caustics * 0.35 + spec) + vec3(0.85, 0.95, 0.94) * foam * 0.48;
        gl_FragColor = vec4(col, clamp(uOpacity + fresnel * 0.12 + foam * 0.14, 0.0, 0.95));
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

  // Campfire #2 in Zone 2 entry
  const cf2Pos = { x: -11.5, y: -2.0, z: -56.5 };
  buildCampfireSite(group, textures, cf2Pos.x, cf2Pos.y, cf2Pos.z, basaltMat, timberMat, flameMat, flameMeshes, smokeOrigins);
  const cf2Light = new THREE.PointLight(0xff9c44, 26, 16, 1.65);
  cf2Light.position.set(cf2Pos.x, cf2Pos.y + 1.4, cf2Pos.z);
  group.add(cf2Light);
  campfireLights.push(cf2Light);
  campfireOrigins.push(cf2Pos);
  campfires.push({ id: 'campfire_2', zone: 'zone2', position: cf2Pos, lit: true });

  // Zone 2 Sluice Wheel + Reset Lever
  addLever('lever_z2_sluice', 'zone2', 11.5, -2.0, -60, 'Drain Cistern Sluice', 'sluice_wheel');
  addLever('lever_z2_reset', 'zone2', -11.5, -2.0, -60, 'Reset Prism Mirrors', 'puzzle_reset');

  // Zone 2 Overhead Bronze Truss anchoring Grapple Ring #2 (no floating hardware!)
  addBox(group, physics, 36.0, 0.68, 1.0, 0, 5.65, -87.5, verdigrisMat, 'bronze', { collider: false, tileMeters: 2.2 });
  addBox(group, physics, 1.3, 1.4, 1.5, -18.2, 5.5, -87.5, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  addBox(group, physics, 1.3, 1.4, 1.5, 18.2, 5.5, -87.5, travertineMat, 'sandstone', { collider: false, tileMeters: 2.0 });
  const g2Pos = { x: 0, y: 4.8, z: -87.5 };
  const g2Mesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g2Mesh.position.set(g2Pos.x, g2Pos.y, g2Pos.z);
  group.add(g2Mesh);
  grappleAnchors.push({ id: 'grapple_z2_cistern', zone: 'zone2', position: g2Pos, radius: 22, label: 'Grapple Cistern', active: true });
  grappleMeshes.set('grapple_z2_cistern', g2Mesh);
  scannableMeshes.push({ id: 'grapple_z2_cistern', obj: g2Mesh, baseEmissive: 0.35 });

  // Submerged Sluice Relic Anchor (unlocked once Zone 2 water drains low!)
  const g2LowPos = { x: -6.5, y: 1.6, z: -88.5 };
  const g2LowMesh = buildGrappleRingMesh(brassMat, grappleGlowMat);
  g2LowMesh.position.set(g2LowPos.x, g2LowPos.y, g2LowPos.z);
  const g2LowChain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.1, 6), verdigrisMat);
  g2LowChain.position.set(g2LowPos.x, g2LowPos.y + 2.1, g2LowPos.z);
  group.add(g2LowMesh, g2LowChain);
  grappleAnchors.push({
    id: 'grapple_z2_low',
    zone: 'zone2',
    position: g2LowPos,
    radius: 18,
    label: 'Grapple Drained Alcove',
    requiresWaterLow: true,
    active: true,
  });
  grappleMeshes.set('grapple_z2_low', g2LowMesh);
  scannableMeshes.push({ id: 'grapple_z2_low', obj: g2LowMesh, baseEmissive: 0.35 });

  // Three Rotatable Bronze Prism Mirrors
  const addMirror = (id: string, x: number, y: number, z: number, initialYaw: number, targetYaw: number, emitsToId: string | null, label: string) => {
    const mm = buildMirrorMesh(verdigrisMat, brassMat, textures.contactShadow);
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
    mirrorBeams.push(bm);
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

  // =========================================================================
  // ZONE 3 — THE SUNKEN ASTROLABE (z: -105 to -162, floor y: -2.0)
  // =========================================================================
  addBox(group, physics, 52, 2.0, 60, 0, -3.0, -134, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.5 });

  // Detailed bronze compass rose & astrolabe degree inlay rings on arena floor
  const floorInlay = new THREE.Mesh(new THREE.RingGeometry(10.5, 11.35, 64), brassMat);
  floorInlay.rotation.x = -Math.PI / 2;
  floorInlay.position.set(0, -1.97, -134);
  group.add(floorInlay);
  const floorInlayInner = new THREE.Mesh(new THREE.RingGeometry(5.5, 5.95, 48), verdigrisMat);
  floorInlayInner.rotation.x = -Math.PI / 2;
  floorInlayInner.position.set(0, -1.96, -134);
  group.add(floorInlayInner);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 10.6), brassMat);
    spoke.rotation.x = -Math.PI / 2;
    spoke.rotation.z = a;
    spoke.position.set(Math.sin(a) * 5.3, -1.965, -134 + Math.cos(a) * 5.3);
    group.add(spoke);
  }

  // Vault outer ring walls
  addBox(group, physics, 5, 28, 60, -25, 10, -134, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.8 });
  addBox(group, physics, 5, 28, 60, 25, 10, -134, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.8 });
  addBox(group, physics, 54, 28, 5, 0, 10, -163, basaltMat, 'basalt', { castShadow: false, tileMeters: 4.8 });

  // Bespoke high-contrast Celestial Astrolabe Dial floor mosaic beneath the Sentinel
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

  // Four fluted stone cover pillars with bronze capitals (destructible by Sentinel shield-ram charge!)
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
    coverPillars.push(pMesh);
    destructiblePillars.push({
      id: `pillar_z3_${pi}`,
      position: { x: px, y: -2.0, z: pz },
      colliderIndex,
      broken: false,
    });
  }

  // Zone 3 thermal aquifer steam vents (damages/staggers BOTH player & Sentinel/reinforcements!)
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
    steamVents.push({
      id: vc.id,
      zone: 'zone3',
      position: { x: vc.x, y: -2.0, z: vc.z },
      radius: 2.15,
      cyclePeriod: vc.period,
      phaseOffset: vc.offset,
      active: false,
      hitCooldown: 0,
    });
    steamVentMeshes.set(vc.id, puffs);
  }

  // Colossal counter-rotating brass celestial rings with degree plates & planetary orbs
  const ringRadii = [16.5, 12.2, 8.2];
  ringRadii.forEach((rad, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.54 - i * 0.08, 12, 64),
      i === 1 ? verdigrisMat : brassMat
    );
    ring.position.set(0, 12.5, -134);
    ring.rotation.x = i === 0 ? 0.42 : i === 1 ? -0.58 : 0.25;
    ring.rotation.y = i * 0.7;
    // Add planetary indicator spheres & degree ticks riveted directly to each ring
    const orbCount = i === 0 ? 4 : i === 1 ? 3 : 2;
    for (let k = 0; k < orbCount; k++) {
      const ang = (k / orbCount) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46 - i * 0.08, 12, 10), i === 1 ? brassMat : verdigrisMat);
      orb.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0);
      ring.add(orb);
    }
    group.add(ring);
    astrolabeRings.push(ring);
  });

  // Dramatic Vault Zenith Fresnel God-Ray illuminating the Astrolabe core
  const zenithRayMat = createGodRayMaterial(0xffefc2, 0.22);
  const zenithRay = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 10.6, 28, 24, 1, true), zenithRayMat);
  zenithRay.position.set(0, 11.5, -134);
  group.add(zenithRay);
  godRays.push(zenithRay);
  godRayMats.push(zenithRayMat);

  // Two cantilevered vault wall grapple anchors (anchored solidly into basalt buttresses!)
  const bossGrapples = [
    { id: 'grapple_z3_west', x: -13.5, y: 5.8, z: -134, side: -1, label: 'Grapple West Ring' },
    { id: 'grapple_z3_east', x: 13.5, y: 5.8, z: -134, side: 1, label: 'Grapple East Ring' },
  ];
  for (const bg of bossGrapples) {
    const bm = buildGrappleRingMesh(brassMat, grappleGlowMat);
    bm.position.set(bg.x, bg.y, bg.z);
    // Cantilevered bronze bracket arm bolted into side wall
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.45, 0.65), verdigrisMat);
    arm.position.set(bg.side * 18.0, bg.y + 0.72, bg.z);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.32, 0.45), brassMat);
    brace.position.set(bg.side * 19.2, bg.y - 0.65, bg.z);
    brace.rotation.z = bg.side * -0.42;
    group.add(bm, arm, brace);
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

  // Vertical Astrolabe energy beam emerging from Crown Altar as rings align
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

  // Zone 3 physical bronze brazier pedestals housing accent lights & flames
  buildBrazier(group, textures, -14, -2.0, -134, verdigrisMat, brassMat, flameMat, flameMeshes, smokeOrigins);
  buildBrazier(group, textures, 14, -2.0, -134, verdigrisMat, brassMat, flameMat, flameMeshes, smokeOrigins);

  const b3L = new THREE.PointLight(0xffb466, 30, 32, 1.4);
  b3L.position.set(-14, 0.6, -134);
  group.add(b3L);
  braziers.push(b3L);

  const b3R = new THREE.PointLight(0xffb466, 28, 32, 1.5);
  b3R.position.set(14, 0.6, -134);
  group.add(b3R);
  braziers.push(b3R);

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
  for (const cf of campfireOrigins) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.4), shimmerMat);
    sh.position.set(cf.x, cf.y + 1.9, cf.z);
    sh.userData = { baseY: sh.position.y, phase: cf.x * 1.3 + cf.z };
    group.add(sh);
    heatShimmers.push(sh);
  }

  // Phase 3/4 Micro-detail & Environmental Storytelling
  const zone1CircuitMats: THREE.MeshStandardMaterial[] = [];
  const ambientLanterns: THREE.Group[] = [];
  const underfloorGears: THREE.Mesh[] = [];
  const sentinelTethers: THREE.Mesh[] = [];

  // Zone 1 glowing floor circuit channels leading from both pressure plates toward the gate lever & hydraulic gate
  const z1Plates = plates.filter((p) => p.zone === 'zone1');
  const z1Lever = levers.find((l) => l.type === 'hydraulic_gate');
  if (z1Lever) {
    const gateTargetX = 0;
    const gateTargetZ = -44.2;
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
      zone1CircuitMats.push(cMat);
      makeChannel(pl.position.x, pl.position.z, z1Lever.position.x, z1Lever.position.z, cMat);
    });
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0x3b3022,
      emissive: 0xffc65a,
      emissiveIntensity: 0.08,
      roughness: 0.3,
      metalness: 0.78,
    });
    zone1CircuitMats.push(gateMat);
    makeChannel(z1Lever.position.x, z1Lever.position.z, gateTargetX, gateTargetZ, gateMat);
  }

  // Zone 2 wet mineral tide line bands along cistern side walls (above low water level)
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
  for (const lc of lanternCoords) {
    const lg = new THREE.Group();
    lg.position.set(lc.x, lc.y, lc.z);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5), verdigrisMat);
    chain.position.y = -0.7;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 6), verdigrisMat);
    cap.position.y = -1.42;
    const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.28, 6), lanternGlassMat);
    globe.position.y = -1.62;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.08, 6), brassMat);
    base.position.y = -1.8;
    lg.add(chain, cap, globe, base);
    group.add(lg);
    ambientLanterns.push(lg);
  }

  // Zone 3 rotating bronze under-floor secondary gearwork visible inside vault floor ring
  const gearGeo = new THREE.TorusGeometry(6.2, 0.28, 8, 28);
  gearGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Mesh(gearGeo, i % 2 === 0 ? verdigrisMat : brassMat);
    g.position.set(0, -2.55 - i * 0.45, -134);
    g.scale.setScalar(0.65 + i * 0.42);
    group.add(g);
    underfloorGears.push(g);
  }

  // Zone 3 subtle energy tethers connecting concentric astrolabe rings down to the Sentinel arena center
  const tetherMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.22,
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
    sentinelTethers.push(tm);
  }

  // =========================================================================
  // COLLECTIBLES: 9 Chronicle Relics & 6 Orrery Shards (SHARED materials!)
  // =========================================================================
  const sharedCollectibles = createSharedCollectibleAssets(textures.sparkSprite);
  for (let i = 0; i < CHRONICLE_RELICS.length; i++) {
    const r = CHRONICLE_RELICS[i];
    const rm = buildRelicMesh(brassMat, i, sharedCollectibles);
    rm.position.set(r.position.x, r.position.y, r.position.z);
    group.add(rm);
    relicMeshes.set(r.id, rm);
    scannableMeshes.push({ id: r.id, obj: rm, baseEmissive: 0.75 });
  }
  for (const s of ORRERY_SHARDS) {
    const sm = buildShardMesh(sharedCollectibles);
    sm.position.set(s.position.x, s.position.y, s.position.z);
    group.add(sm);
    shardMeshes.set(s.id, sm);
    scannableMeshes.push({ id: s.id, obj: sm, baseEmissive: 0.8 });
  }

  // Shootable rope/pulley shortcuts in Zone 1 & Zone 2 (hit with Bow/Kestrel-9 to drop stepping stones)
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
    {
      id: 'shortcut_z1_ledge',
      zone: 'zone1',
      x: 9.8,
      z: -21.5,
      restY: 4.2,
      droppedY: 0.75,
      label: 'Zone 1 Ledge Counterweight',
    },
    {
      id: 'shortcut_z2_gallery',
      zone: 'zone2',
      x: -11.8,
      z: -70.5,
      restY: 2.9,
      droppedY: -1.15,
      label: 'Cistern Alcove Shortcut',
    },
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
    const plat = addBox(group, physics, 2.8, 0.45, 2.8, sc.x, sc.restY, sc.z, travertineMat, 'sandstone', {
      tileMeters: 2.2,
    });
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

  // Drifting golden dust & pollen motes across all 3 zones (deterministic seeded PRNG)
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

  // Build spatial hash grid once all static world colliders are registered
  physics.rebuildSpatialGrid();

  // Deduplicated disposal prevents double-disposing shared collectible/world materials & geometries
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
  };

  return {
    group,
    skyMat: sky.mat,
    skyDome: sky.mesh,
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
    campfireOrigins,
    smokeOrigins,
    flameMeshes,
    relicMeshes,
    shardMeshes,
    gate1Mesh,
    gate2Mesh,
    waterMesh,
    waterMat,
    astrolabeRings,
    godRays,
    godRayMats,
    pennants,
    foliageGroups,
    braziers,
    birds,
    dustPoints,
    crownAltar,
    crownBeam,
    coverPillars,
    destructiblePillars,
    crumblingLedges,
    crumblingMeshes,
    pendulums,
    pendulumMeshes,
    dartTraps,
    dartMeshes,
    steamVents,
    steamVentMeshes,
    counterweightBlocks,
    counterweightMeshes,
    buoyantRaft,
    buoyantRaftColliderIndex,
    reedCoverSpots,
    dustSheets,
    heatShimmers,
    lizards,
    sunBeamCore,
    zone1CircuitMats,
    ambientLanterns,
    underfloorGears,
    sentinelTethers,
    shortcuts,
    shortcutMeshes,
    scannableMeshes,
    dispose,
  };
}
