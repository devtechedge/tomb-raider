import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SoundEngine } from '../audio/SoundEngine';
import { CharacterRig } from '../rendering/CharacterRig';
import { createProceduralTextureSet, type ProceduralTextureSet } from '../rendering/TextureFactory';
import { buildWorld, type WorldRefs } from '../rendering/WorldBuilder';
import { loadSaveData, persistSaveData } from '../storage/Persistence';
import { CombatSystem } from '../systems/CombatSystem';
import { EnemyManager } from '../systems/EnemyAI';
import { PuzzleSystem } from '../systems/PuzzleSystem';
import { ScannerSystem } from '../systems/ScannerSystem';
import { TraversalSystem } from '../systems/TraversalSystem';
import type {
  GameMode,
  GameSettings,
  HudSnapshot,
  InteractionPrompt,
  RunStats,
  SaveData,
  StealthState,
  UpgradeId,
  WeaponId,
  WeakpointScreenMarker,
  ZoneId,
} from '../types';
import { CameraRig } from './CameraRig';
import { PhysicsWorld } from './Physics';
import {
  BANDAGE_HEAL_AMOUNT,
  calculateMasteryMedal,
  canAffordUpgrade,
  CHRONICLE_RELICS,
  createDefaultSaveData,
  FIXED_DT,
  getCombatMultipliers,
  getUpgradeCost,
  getZoneFromZ,
  isSteamVentActive,
  medalRank,
  ORRERY_SHARDS,
  TOTAL_RELICS,
  TOTAL_SHARDS,
  WIND_DIR,
  ZONE_METADATA,
} from './rules';

export interface ProjectionFrame {
  cameraYaw: number;
  objectiveBearing: number | null;
  campfireBearing: number | null;
  prompt: { sx: number; sy: number; visible: boolean } | null;
  weakpoints: WeakpointScreenMarker[];
  weakpointCount: number;
}

// Zero-GC scratch objects outside render loop
const _aimDir = new THREE.Vector3();
const _shotOrigin = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _wpPos = new THREE.Vector3();
const _wristPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _shellColor = new THREE.Color();
const _shellEuler = new THREE.Euler();
const _shellQuat = new THREE.Quaternion();
const _shellScale = new THREE.Vector3();
const _zone1Bg = new THREE.Color(0xe4c39a);
const _zone2Bg = new THREE.Color(0x162636);
const _zone3Bg = new THREE.Color(0x1c1713);
const _zone1Fog = new THREE.Color(0xe4c39a);
const _zone2Fog = new THREE.Color(0x142636);
const _zone3Fog = new THREE.Color(0x1f1914);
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
const _dummyMat = new THREE.Matrix4();
const _dummyScale = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyPos = new THREE.Vector3();
const _sparkColor = new THREE.Color();

const PostGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uFocus: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uTime: { value: 0.0 },
    uFilterMode: { value: 0 }, // 0=natural, 1=golden, 2=mono, 3=indigo
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uFocus;
    uniform float uLowHp;
    uniform float uDamageFlash;
    uniform float uTime;
    uniform int uFilterMode;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      // Subtle low-HP / damage chromatic aberration
      float ca = (uLowHp * 0.0045 + uDamageFlash * 0.006) * dist;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + centered * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - centered * ca).b;

      // Focus slow-mo desaturation & warm amber edge vignette
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma * 1.04, luma * 0.99, luma * 0.90), uFocus * 0.48);

      // Photo mode color grades (in-shader — zero CSS filter!)
      if (uFilterMode == 1) {
        col = vec3(col.r * 1.12, col.g * 1.04, col.b * 0.85);
      } else if (uFilterMode == 2) {
        col = vec3(luma * 1.05);
      } else if (uFilterMode == 3) {
        col = vec3(col.r * 0.86, col.g * 0.95, col.b * 1.16);
      }

      // Gentle vignette (bright sunlit corners) + low-HP crimson pulse
      float vig = smoothstep(0.48, 0.96, dist);
      col *= 1.0 - vig * (0.12 + uFocus * 0.24);
      col = mix(col, vec3(0.55, 0.08, 0.05), clamp(vig * (uLowHp * 0.35 + uDamageFlash * 0.45), 0.0, 0.65));

      // Ultra-subtle film grain
      col += (rand(vUv + fract(uTime)) - 0.5) * 0.008;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmmoPickup {
  mesh: THREE.Mesh;
  weapon: WeaponId;
  amount: number;
  position: THREE.Vector3;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly onSaveUpdate: (save: SaveData) => void;

  public readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly textures: ProceduralTextureSet;
  private readonly physics = new PhysicsWorld();
  private readonly world: WorldRefs;
  private readonly character: CharacterRig;
  private readonly cameraRig = new CameraRig();
  private readonly traversal: TraversalSystem;
  private readonly puzzle = new PuzzleSystem();
  private readonly scanner: ScannerSystem;
  private readonly combat = new CombatSystem();
  private readonly enemies: EnemyManager;
  private readonly sound = new SoundEngine();

  // Post-processing (GPU only — direct render on software GL for speed)
  private composer: EffectComposer | null = null;
  private gradePass: ShaderPass | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  // Lighting rig
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly bounceLight: THREE.DirectionalLight;
  private readonly fog: THREE.FogExp2;

  // Pooled impact/spark particle system
  private readonly particleCount = 84;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];

  // Pooled brass pistol casings & red scattergun hulls
  private readonly shellCount = 36;
  private readonly shellMesh: THREE.InstancedMesh;
  private readonly shells: {
    active: boolean;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    rot: THREE.Vector3;
    rotVel: THREE.Vector3;
    life: number;
    maxLife: number;
    floorY: number;
    isHull: boolean;
  }[] = [];
  private shellCursor = 0;

  // 60 FPS RAF projection callback (bypasses 13 Hz React HUD throttle) — zero-alloc pool
  private onProjectionFrame: ((frame: ProjectionFrame) => void) | null = null;
  private promptWorldPos: THREE.Vector3 | null = new THREE.Vector3();
  private hasPromptWorldPos = false;
  private virtualSprint = false;
  private particleCursor = 0;
  private readonly weakpointPool: WeakpointScreenMarker[] = Array.from({ length: 12 }, () => ({
    id: '',
    x: 0,
    y: 0,
    visible: false,
    critical: false,
  }));
  private campfireBearingAccum = 1;
  private cachedCampfireBearing: number | null = null;

  // Temporary wet boot footprint decals (~6s after leaving Zone 2 cistern)
  private readonly footprintCount = 24;
  private readonly footprintMesh: THREE.InstancedMesh;
  private readonly footprints: {
    active: boolean;
    x: number;
    y: number;
    z: number;
    yaw: number;
    side: number;
    life: number;
    maxLife: number;
  }[] = [];
  private footprintCursor = 0;
  private footprintSide = 1;

  // Active boss shockwaves & ceiling debris telegraphs
  private readonly shockwaveGeo = new THREE.TorusGeometry(1, 0.14, 8, 36);
  private readonly debrisRingGeo = new THREE.RingGeometry(0.45, 2.35, 24);
  private readonly shockwaves: {
    mesh: THREE.Mesh;
    pos: THREE.Vector3;
    radius: number;
    maxRadius: number;
    damage: number;
    hitPlayer: boolean;
  }[] = [];
  private readonly fallingDebris: {
    mesh: THREE.Mesh;
    zone: ZoneId;
    x: number;
    z: number;
    timer: number;
    maxTimer: number;
  }[] = [];

  // Dropped ammo pickups
  private readonly ammoPickups: AmmoPickup[] = [];
  private readonly pickupGeo = new THREE.OctahedronGeometry(0.24, 0);
  private readonly pickupMatPistol = new THREE.MeshStandardMaterial({
    color: 0xe6bf6e,
    emissive: 0xc28a2e,
    emissiveIntensity: 0.7,
    metalness: 0.8,
    roughness: 0.25,
  });
  private readonly pickupMatBow = new THREE.MeshStandardMaterial({
    color: 0x62c7be,
    emissive: 0x2f8f88,
    emissiveIntensity: 0.7,
    metalness: 0.6,
    roughness: 0.25,
  });
  private readonly pickupMatSG = new THREE.MeshStandardMaterial({
    color: 0xd96b43,
    emissive: 0xa63c1a,
    emissiveIntensity: 0.7,
    metalness: 0.65,
    roughness: 0.3,
  });

  // Ambient rising smoke & campfire ember pools
  private readonly smokePoints: THREE.Points;
  private readonly smokeData: {
    ox: number;
    oy: number;
    oz: number;
    life: number;
    maxLife: number;
    driftX: number;
    driftZ: number;
    scale: number;
  }[] = [];
  private readonly emberPoints: THREE.Points;
  private readonly emberData: {
    ox: number;
    oy: number;
    oz: number;
    life: number;
    maxLife: number;
    phase: number;
  }[] = [];

  // Game state
  public save: SaveData;
  private mode: GameMode = 'title';
  private modalOrigin: 'title' | 'paused' | 'playing' = 'title';
  private zone: ZoneId = 'zone1';
  private hp = 100;
  private readonly maxHp = 100;
  private ghostHp = 100;
  private damageFlash = 0;
  private damageTaken = 0;
  private enemiesDefeated = 0;
  private silentTakedowns = 0;
  private trapKills = 0;
  private pillarStaggers = 0;
  private arrowsRecovered = 0;
  private wetBootsTimer = 0;
  private wasInWater = false;
  private inCover = false;
  private stealthState: StealthState = 'clear';
  private elapsedSec = 0;
  private zoneSplits: { zone1: number | null; zone2: number | null; zone3: number | null } = {
    zone1: null,
    zone2: null,
    zone3: null,
  };
  private toast: HudSnapshot['toast'] = null;
  private toastTimer = 0;
  private toastSeq = 1;
  private runStats: RunStats | null = null;
  private photoFilter: HudSnapshot['photoFilter'] = 'natural';
  private photoYawOffset = 0;
  private prompt: InteractionPrompt | null = null;
  private currentInteractAction: (() => void) | null = null;
  private bossDorsalActive = false;

  // Input state (clean Shift tap=dodge vs hold>=180ms=sprint)
  private readonly keys = new Set<string>();
  private shiftDownAt = 0;
  private shiftIsHeld = false;
  private jumpQueued = false;
  private dodgeQueued = false;
  private pointerLocked = false;
  private mouseDownLeft = false;
  private mouseDownRight = false;

  // Loop lifecycle
  private frameId = 0;
  private isTimerId = false;
  private lastTimestamp = 0;
  private simAccum = 0;
  private totalTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  // Bound event listeners
  private readonly handleResizeBound: () => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleMouseMoveBound: (e: MouseEvent) => void;
  private readonly handleMouseDownBound: (e: MouseEvent) => void;
  private readonly handleMouseUpBound: (e: MouseEvent) => void;
  private readonly handleContextMenuBound: (e: MouseEvent) => void;
  private readonly handlePointerLockChangeBound: () => void;
  private readonly handleBlurBound: () => void;
  private readonly handleVisibilityBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onSaveUpdate: (save: SaveData) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onSaveUpdate = onSaveUpdate;
    this.save = loadSaveData();
    this.sound.setSettings(this.save.settings.muted, this.save.settings.masterVolume);

    this.isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    const width = container.clientWidth || window.innerWidth;
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.save.settings.graphicsQuality !== 'performance';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _zone1Bg.clone();
    this.fog = new THREE.FogExp2(0xe4c39a, 0.0068);
    this.scene.fog = this.fog;

    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.15, 320);

    // Build textures, world & procedural sky dome FIRST so we can bake it into PMREM environment
    this.textures = createProceduralTextureSet(
      this.renderer,
      this.isSoftwareGl,
      false // keep fast startup at 512px GPU / 256px software GL
    );
    this.world = buildWorld(this.physics, this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);

    // Bake procedural sky dome into PMREMGenerator for authentic desert canyon bronze/brass reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envSkyGeo = new THREE.SphereGeometry(20, 24, 14);
    const envSkyMat = this.world.skyMat.clone();
    envSkyMat.side = THREE.BackSide;
    const envSkyMesh = new THREE.Mesh(envSkyGeo, envSkyMat);
    envScene.add(envSkyMesh);
    this.envRenderTarget = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    envSkyGeo.dispose();
    envSkyMat.dispose();

    // 3-point sunlit golden-hour canyon rig + warm sandstone upward bounce fill
    this.hemiLight = new THREE.HemisphereLight(0x8ec5f0, 0xc89464, 1.12);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdcb0, 3.45);
    this.sunLight.position.set(34, 42, 18);
    this.sunLight.castShadow =
      !this.isSoftwareGl && this.save.settings.graphicsQuality !== 'performance';
    const shadowSize = this.isSoftwareGl
      ? 1024
      : this.save.settings.graphicsQuality === 'performance'
      ? 1024
      : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9ec8eb, 0.85);
    this.rimLight.position.set(-22, 18, -28);
    this.scene.add(this.rimLight);

    // Shadowless warm sandstone floor bounce filling cliff overhangs and arch undersides
    this.bounceLight = new THREE.DirectionalLight(0xe6b47e, 0.62);
    this.bounceLight.position.set(-10, -14, 16);
    this.scene.add(this.bounceLight);

    this.applyGraphicsQuality(this.save.settings.graphicsQuality);

    // EffectComposer on GPU with calibrated bloom, grading shader, and explicit OutputPass (linear -> sRGB + ACES)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      const renderPass = new RenderPass(this.scene, this.camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width >> 1), Math.max(1, height >> 1)),
        0.18,
        0.45,
        0.92
      );
      this.gradePass = new ShaderPass(PostGradeShader);
      const outputPass = new OutputPass();
      this.composer.addPass(renderPass);
      this.composer.addPass(bloomPass);
      this.composer.addPass(this.gradePass);
      this.composer.addPass(outputPass);
    }

    this.character = new CharacterRig(this.textures);
    this.scene.add(this.character.root);

    this.traversal = new TraversalSystem(this.scene);
    this.scanner = new ScannerSystem(this.scene);
    this.enemies = new EnemyManager(this.scene, this.textures);

    // Pooled spark/dust particle instanced mesh
    const pGeo = new THREE.OctahedronGeometry(0.08, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    _sparkColor.setHex(0xffd27a);
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      _dummyMat.makeTranslation(0, -100, 0);
      this.particleMesh.setMatrixAt(i, _dummyMat);
      this.particleMesh.setColorAt(i, _sparkColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // Pooled brass pistol casings & red scattergun hulls
    const sGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.056, 7);
    sGeo.rotateZ(Math.PI / 2);
    const sMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.85,
    });
    this.shellMesh = new THREE.InstancedMesh(sGeo, sMat, this.shellCount);
    this.shellMesh.frustumCulled = false;
    this.scene.add(this.shellMesh);
    _shellColor.setHex(0xd6a84a);
    for (let i = 0; i < this.shellCount; i++) {
      this.shells.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.8,
        floorY: 0,
        isHull: false,
      });
      _dummyMat.makeTranslation(0, -100, 0);
      this.shellMesh.setMatrixAt(i, _dummyMat);
      this.shellMesh.setColorAt(i, _shellColor);
    }
    this.shellMesh.instanceMatrix.needsUpdate = true;
    if (this.shellMesh.instanceColor) this.shellMesh.instanceColor.needsUpdate = true;

    // Pooled wet boot footprint decals + shared boss hazard geometries
    this.shockwaveGeo.rotateX(Math.PI / 2);
    this.debrisRingGeo.rotateX(-Math.PI / 2);
    const fpGeo = new THREE.PlaneGeometry(0.14, 0.28);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({
      color: 0x241d17,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.footprintMesh = new THREE.InstancedMesh(fpGeo, fpMat, this.footprintCount);
    this.footprintMesh.frustumCulled = false;
    this.scene.add(this.footprintMesh);
    for (let i = 0; i < this.footprintCount; i++) {
      this.footprints.push({ active: false, x: 0, y: -100, z: 0, yaw: 0, side: 1, life: 0, maxLife: 6 });
      _dummyMat.makeTranslation(0, -100, 0);
      this.footprintMesh.setMatrixAt(i, _dummyMat);
    }
    this.footprintMesh.instanceMatrix.needsUpdate = true;

    // Continuous rising campfire & brazier smoke plumes
    const smokeOrigins = this.world.smokeOrigins.length
      ? this.world.smokeOrigins
      : [{ x: -7.5, y: 1.2, z: -7.5, scale: 1 }];
    const smokeCount = this.isSoftwareGl ? 32 : 64;
    const smokePos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      const origin = smokeOrigins[i % smokeOrigins.length];
      const maxLife = 2.8 + Math.random() * 1.8;
      const life = Math.random() * maxLife;
      this.smokeData.push({
        ox: origin.x,
        oy: origin.y,
        oz: origin.z,
        life,
        maxLife,
        driftX: (Math.random() - 0.5) * 0.45,
        driftZ: (Math.random() - 0.5) * 0.35 - 0.2,
        scale: origin.scale,
      });
      const t = life / maxLife;
      smokePos[i * 3] = origin.x + t * 0.3;
      smokePos[i * 3 + 1] = origin.y + t * 3.8 * origin.scale;
      smokePos[i * 3 + 2] = origin.z;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smokeMat = new THREE.PointsMaterial({
      size: 1.35,
      map: this.textures.smokeSprite,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.smokePoints = new THREE.Points(smokeGeo, smokeMat);
    this.smokePoints.frustumCulled = false;
    this.scene.add(this.smokePoints);

    // Floating warm campfire embers
    const emberOrigins = this.world.campfireOrigins.length
      ? this.world.campfireOrigins
      : [{ x: -7.5, y: 0.4, z: -7.5 }];
    const emberCount = this.isSoftwareGl ? 20 : 40;
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      const origin = emberOrigins[i % emberOrigins.length];
      const maxLife = 1.6 + Math.random() * 1.4;
      this.emberData.push({
        ox: origin.x,
        oy: origin.y + 0.3,
        oz: origin.z,
        life: Math.random() * maxLife,
        maxLife,
        phase: Math.random() * Math.PI * 2,
      });
      emberPos[i * 3] = origin.x;
      emberPos[i * 3 + 1] = origin.y + 0.5;
      emberPos[i * 3 + 2] = origin.z;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({
      size: 0.16,
      color: 0xffaa44,
      map: this.textures.sparkSprite,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.emberPoints.frustumCulled = false;
    this.scene.add(this.emberPoints);

    this.wireSystemCallbacks();
    this.resetRunState();

    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.mode;
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      if (this.mode === 'playing') e.preventDefault();
    };
    this.handlePointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.emitHud();
    };
    this.handleBlurBound = () => {
      this.keys.clear();
      this.shiftIsHeld = false;
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    };
    this.handleVisibilityBound = () => {
      if (document.hidden) {
        this.keys.clear();
        this.shiftIsHeld = false;
        this.mouseDownLeft = false;
        this.mouseDownRight = false;
      }
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDownBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenuBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);

    this.onSaveUpdate(this.save);
    this.emitHud();

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private wireSystemCallbacks(): void {
    this.traversal.onFootstep = (surface, intensity) => {
      this.sound.playFootstep(surface, intensity);
      const p = this.traversal.position;
      if (surface === 'water') {
        this.spawnBurst(p.x, p.y + 0.15, p.z, 5, 3.2, 0xa6e8eb);
      } else if (this.traversal.state === 'sprint') {
        // Subtle sand/pebble kick burst behind heels when sprinting
        this.spawnBurst(p.x, p.y + 0.08, p.z, 3, 2.2, surface === 'basalt' ? 0x6f675f : 0xcab084);
        this.enemies.notifySound(p.x, p.z, 11.5, this.zone);
      }
      if (this.wetBootsTimer > 0 && !this.traversal.inWater && this.traversal.grounded) {
        this.spawnWetFootprint(p.x, p.y + 0.025, p.z, this.traversal.yaw);
      }
    };
    this.traversal.onLand = (impactSpeed, surface) => {
      this.sound.playFootstep(surface, Math.min(1.5, impactSpeed / 6));
      this.cameraRig.triggerLandingDip(Math.min(0.4, impactSpeed * 0.032));
      this.spawnBurst(
        this.traversal.position.x,
        this.traversal.position.y + 0.08,
        this.traversal.position.z,
        6,
        3.8,
        0xc8ae84
      );
      if (impactSpeed > 6.5) {
        this.enemies.notifySound(this.traversal.position.x, this.traversal.position.z, 12.0, this.zone);
      }
    };
    this.traversal.onJump = (fromWater) => {
      if (fromWater) this.sound.playWaterSplash(0.75);
      else this.sound.playJumpEffort();
    };
    this.traversal.onLedgeGrab = () => this.sound.playLedgeGrab();
    this.traversal.onWaterSplash = (intensity) => {
      this.sound.playWaterSplash(intensity);
      const u = this.world.waterMat.uniforms;
      u.uSplashPos.value.set(this.traversal.position.x, this.traversal.position.z);
      u.uSplashTime.value = 0;
    };
    this.traversal.onFatalFall = () => {
      if (this.mode !== 'playing') return;
      this.hp = 0;
      this.sound.playPlayerHurt();
      this.finishRun('defeat');
    };
    this.traversal.onDodge = (isBackflip) => {
      const mult = getCombatMultipliers(
        this.save.settings.combatDifficulty,
        this.save.settings.ngPlus.glassCannon
      );
      this.combat.addFocus('dodge', this.save.upgrades.focusDuration, mult.focusGain);
      this.sound.playDodgeWhoosh(isBackflip);
      if (isBackflip) this.showToast('Acrobatic Flip · +Focus', 'gold');
    };
    this.traversal.onGrappleStart = () => {
      this.sound.playGrappleFire();
      this.cameraRig.addShake(0.18);
      // ONLY stagger Bronze Sentinel when explicitly grappling its dorsal anchor!
      if (this.bossDorsalActive) {
        this.bossDorsalActive = false;
        this.enemies.staggerBossFromGrapple();
        const mult = getCombatMultipliers(
          this.save.settings.combatDifficulty,
          this.save.settings.ngPlus.glassCannon
        );
        this.combat.addFocus('grapple_kick', this.save.upgrades.focusDuration, mult.focusGain);
        this.showToast('Sentinel destabilized — strike the exposed core!', 'gold');
      }
    };

    this.combat.onReloadComplete = () => this.sound.playReloadClick();
    this.combat.onEmptyClick = () => this.sound.playEmptyClick();
    this.combat.onWeaponSwap = () => this.sound.playWeaponSwap();
    this.combat.onBandageComplete = () => {
      this.hp = Math.min(this.maxHp, this.hp + BANDAGE_HEAL_AMOUNT);
      this.sound.playChime(587.33);
      this.showToast(`Bandage applied · +${BANDAGE_HEAL_AMOUNT} HP`, 'gold');
    };

    this.puzzle.onMechanismTrigger = (text, tone) => this.showToast(text, tone);
    this.puzzle.onPlayStone = () => {
      this.sound.playMechanismStone();
      this.cameraRig.addShake(0.28);
    };
    this.puzzle.onPlayChime = (pitch) => this.sound.playChime(pitch);
    this.puzzle.onRingAlignmentPulse = () => {
      this.enemies.pulseRingStun(this.zone);
      this.cameraRig.addShake(0.35);
      this.spawnBurst(0, 2.5, -138, 22, 8.0, 0xffd27a);
      this.sound.playChime(783.99);
    };

    this.enemies.onPlayerHit = (dmg, srcPos) => {
      if (this.mode !== 'playing' || this.hp <= 0) return;
      this.combat.cancelBandage();
      this.hp = Math.max(0, this.hp - dmg);
      this.damageTaken += dmg;
      this.damageFlash = 0.72;
      this.cameraRig.addShake(0.45);
      this.sound.playPlayerHurt();
      const kbDx = this.traversal.position.x - srcPos.x;
      const kbDz = this.traversal.position.z - srcPos.z;
      const kbLen = Math.max(0.1, Math.hypot(kbDx, kbDz));
      this.traversal.triggerHurt((kbDx / kbLen) * 3.8, (kbDz / kbLen) * 3.8);
      if (this.hp <= 0) {
        this.finishRun('defeat');
      }
    };
    this.enemies.onBossTelegraph = () => {
      const boss = this.enemies.enemies.find((e) => e.kind === 'sentinel');
      this.sound.playBossTelegraph(boss?.position);
    };
    this.enemies.onEnemyDefeated = (enemy, source) => {
      this.enemiesDefeated++;
      if (source === 'stealth') this.silentTakedowns++;
      else if (source === 'trap') this.trapKills++;
      const mult = getCombatMultipliers(
        this.save.settings.combatDifficulty,
        this.save.settings.ngPlus.glassCannon
      );
      this.combat.addFocus('kill', this.save.upgrades.focusDuration, mult.focusGain);
      this.spawnBurst(enemy.position.x, enemy.position.y + 1.2, enemy.position.z, 18, 6.2, 0xffaa44);
      if (enemy.kind === 'sentinel') {
        this.sound.playChime(523.25);
        this.showToast('The Bronze Sentinel falls — claim the Crown of Vespera!', 'gold');
      } else if (source === 'stealth') {
        this.showToast('Silent Takedown · +Focus', 'gold');
      } else if (source === 'trap') {
        this.showToast('Thermal Trap Kill!', 'gold');
      }
    };
    this.enemies.onPillarShatter = (pillarIndex, pos) => {
      const pm = this.world.coverPillars[pillarIndex];
      if (pm) pm.visible = false;
      const dp = this.world.destructiblePillars[pillarIndex];
      if (dp) {
        dp.broken = true;
        const col = this.physics.colliders[dp.colliderIndex];
        if (col) {
          col.minY = -999;
          col.maxY = -998;
          this.physics.markDirty();
        }
      }
      this.pillarStaggers++;
      this.cameraRig.addShake(0.55);
      this.sound.playMechanismStone();
      this.spawnBurst(pos.x, pos.y + 2.0, pos.z, 24, 7.5, 0xb89c78);
      this.showToast('Pillar shattered — Sentinel exposed!', 'gold');
    };
    this.enemies.onShockwave = (pos, maxRadius, damage) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff8a3c,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.16, pos.z);
      mesh.scale.set(0.5, 0.5, 1);
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, pos: pos.clone(), radius: 0.8, maxRadius, damage, hitPlayer: false });
      this.cameraRig.addShake(0.32);
    };
    this.enemies.onCeilingDebris = (zone, x, z) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd93829,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.debrisRingGeo, mat);
      mesh.position.set(x, -1.92, z);
      this.scene.add(mesh);
      this.fallingDebris.push({ mesh, zone, x, z, timer: 1.15, maxTimer: 1.15 });
    };
    this.enemies.onSpawnAmmoPickup = (pos, weapon, amount) => {
      const mat =
        weapon === 'pistols'
          ? this.pickupMatPistol
          : weapon === 'bow'
          ? this.pickupMatBow
          : this.pickupMatSG;
      const mesh = new THREE.Mesh(this.pickupGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.55, pos.z);
      this.scene.add(mesh);
      this.ammoPickups.push({ mesh, weapon, amount, position: new THREE.Vector3(pos.x, pos.y + 0.55, pos.z) });
    };
  }

  public applyGraphicsQuality(quality: GameSettings['graphicsQuality']): void {
    const dpr = this.isSoftwareGl
      ? 1
      : quality === 'ultra'
      ? Math.min(window.devicePixelRatio || 1, 2)
      : quality === 'balanced'
      ? Math.min(window.devicePixelRatio || 1, 1.35)
      : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality !== 'performance';
    if (this.sunLight) {
      this.sunLight.castShadow = !this.isSoftwareGl && quality !== 'performance';
    }
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
    }
  }

  private clearAmmoPickups(): void {
    for (const p of this.ammoPickups) {
      this.scene.remove(p.mesh);
    }
    this.ammoPickups.length = 0;
  }

  private clearHazards(): void {
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves.length = 0;
    for (const db of this.fallingDebris) {
      this.scene.remove(db.mesh);
      (db.mesh.material as THREE.Material).dispose();
    }
    this.fallingDebris.length = 0;
    for (const fp of this.footprints) fp.active = false;
    for (let i = 0; i < this.footprintCount; i++) {
      _dummyMat.makeTranslation(0, -100, 0);
      this.footprintMesh.setMatrixAt(i, _dummyMat);
    }
    this.footprintMesh.instanceMatrix.needsUpdate = true;
  }

  private resetRunState(): void {
    this.zone = 'zone1';
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.damageFlash = 0;
    this.damageTaken = 0;
    this.enemiesDefeated = 0;
    this.silentTakedowns = 0;
    this.trapKills = 0;
    this.pillarStaggers = 0;
    this.arrowsRecovered = 0;
    this.wetBootsTimer = 0;
    this.wasInWater = false;
    this.inCover = false;
    this.stealthState = 'clear';
    this.elapsedSec = 0;
    this.zoneSplits = { zone1: null, zone2: null, zone3: null };
    this.runStats = null;
    this.photoYawOffset = 0;
    this.prompt = null;
    this.currentInteractAction = null;
    this.bossDorsalActive = false;

    this.clearAmmoPickups();
    this.clearHazards();
    this.traversal.reset();
    this.cameraRig.resetBehindPlayer(0);
    this.puzzle.reset(this.world, this.physics);
    this.combat.reset(this.save.upgrades);

    const mult = getCombatMultipliers(
      this.save.settings.combatDifficulty,
      this.save.settings.ngPlus.glassCannon
    );
    this.enemies.spawnAll(mult.enemyHp);

    for (const r of CHRONICLE_RELICS) {
      const m = this.world.relicMeshes.get(r.id);
      if (m) m.visible = !this.save.discoveredRelics.includes(r.id);
    }
    for (const s of ORRERY_SHARDS) {
      const m = this.world.shardMeshes.get(s.id);
      if (m) m.visible = !this.save.collectedShards.includes(s.id);
    }
  }

  public startNewGame(): void {
    this.sound.unlock();
    this.sound.playUiChime();
    this.sound.setPaused(false);
    this.resetRunState();
    this.setMode('playing');
    this.keys.clear();
    this.shiftIsHeld = false;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.showToast('The Sun-Bleached Sluice · Reach the Sunken Astrolabe', 'neutral');
  }

  public setMode(next: GameMode): void {
    if ((next === 'settings' || next === 'relics') && this.mode !== next) {
      this.modalOrigin =
        this.mode === 'title' ? 'title' : this.mode === 'paused' ? 'paused' : 'playing';
    }
    this.mode = next;
    if (typeof document !== 'undefined') {
      document.body.dataset.state =
        next === 'gameover'
          ? 'gameover'
          : next === 'playing'
          ? 'playing'
          : next === 'title'
          ? 'title'
          : 'paused';
    }
    this.sound.setPaused(next === 'paused' || next === 'settings' || next === 'relics');
    if (next !== 'playing') {
      this.keys.clear();
      this.shiftIsHeld = false;
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  public resumeGame(): void {
    this.sound.unlock();
    this.setMode('playing');
  }

  public requestPointerLock(): void {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore in sandboxed iframes/headless browsers
    }
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.save = {
      ...this.save,
      settings: {
        ...this.save.settings,
        ...partial,
        ngPlus: partial.ngPlus
          ? { ...this.save.settings.ngPlus, ...partial.ngPlus }
          : this.save.settings.ngPlus,
      },
    };
    this.sound.setSettings(this.save.settings.muted, this.save.settings.masterVolume);
    this.applyGraphicsQuality(this.save.settings.graphicsQuality);
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);
    this.emitHud();
  }

  public resetSaveData(): void {
    this.save = createDefaultSaveData();
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);
    this.sound.setSettings(this.save.settings.muted, this.save.settings.masterVolume);
    this.resetRunState();
    this.showToast('All saved progress and settings reset.');
    this.emitHud();
  }

  public captureScreenshot(): void {
    try {
      this.renderFrame();
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `vespera-photo-${Date.now()}.png`;
      a.click();
      this.sound.playUiChime();
      this.showToast('Screenshot saved.', 'gold');
    } catch {
      this.showToast('Could not capture screenshot in this browser.', 'warning');
    }
  }

  public purchaseUpgrade(id: UpgradeId): void {
    const avail = this.save.collectedShards.length - this.save.spentShards;
    const currentLvl = this.save.upgrades[id];
    const cost = getUpgradeCost(id, currentLvl);
    if (cost === null || !canAffordUpgrade(avail, id, currentLvl)) return;

    this.save = {
      ...this.save,
      spentShards: this.save.spentShards + cost,
      upgrades: {
        ...this.save.upgrades,
        [id]: currentLvl + 1,
      },
    };
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);
    this.sound.playChime(659.25);
    this.showToast('Field upgrade crafted.', 'gold');
    this.emitHud();
  }

  public setPhotoFilter(filter: HudSnapshot['photoFilter']): void {
    this.photoFilter = filter;
    this.emitHud();
  }

  public triggerScanner(): void {
    if (this.mode !== 'playing') return;
    if (
      this.scanner.trigger(
        this.traversal.position,
        this.save.upgrades.scannerRadius,
        this.save.settings.puzzleDifficulty
      )
    ) {
      this.sound.playScannerPulse();
      if (this.save.settings.puzzleDifficulty === 'purist') {
        this.showToast('Purist Mode — scanner echoes suppressed.');
      }
      this.emitHud();
    }
  }

  public toggleFocus(): void {
    if (this.mode !== 'playing') return;
    const active = this.combat.toggleFocus();
    this.sound.playFocusToggle(active);
    this.emitHud();
  }

  public switchWeapon(id: WeaponId): void {
    this.combat.switchWeapon(id);
    this.emitHud();
  }

  public triggerInteract(): void {
    if (this.mode !== 'playing') return;
    if (this.currentInteractAction) {
      this.currentInteractAction();
    }
  }

  public triggerReload(): void {
    if (this.mode !== 'playing') return;
    this.combat.startReload();
    this.emitHud();
  }

  public triggerBandage(): void {
    if (this.mode !== 'playing') return;
    if (this.combat.startBandage(this.hp, this.maxHp)) {
      this.sound.playReloadClick();
      this.showToast('Wrapping field bandage...', 'neutral');
      this.emitHud();
    } else if (this.combat.bandages <= 0) {
      this.showToast('No field bandages left', 'warning');
    }
  }

  public triggerDistraction(): void {
    if (this.mode !== 'playing') return;
    if (!this.combat.triggerDistraction()) return;
    this.cameraRig.getAimForward(_aimDir);
    const tx = this.traversal.position.x + _aimDir.x * 11;
    const tz = this.traversal.position.z + _aimDir.z * 11;
    this.spawnBurst(tx, this.traversal.position.y + 0.15, tz, 9, 3.6, 0xd4c29a);
    this.sound.playFootstep('sandstone', 0.9);
    this.enemies.notifySound(tx, tz, 16, this.zone);
    this.showToast('Pebble tossed — guards alerted', 'neutral');
    this.emitHud();
  }

  public setProjectionCallback(cb: ((frame: ProjectionFrame) => void) | null): void {
    this.onProjectionFrame = cb;
  }

  public touchMove(dx: number, dz: number): void {
    this.keys.delete('KeyW');
    this.keys.delete('KeyS');
    this.keys.delete('KeyA');
    this.keys.delete('KeyD');
    if (dz > 0.22) this.keys.add('KeyW');
    if (dz < -0.22) this.keys.add('KeyS');
    if (dx < -0.22) this.keys.add('KeyA');
    if (dx > 0.22) this.keys.add('KeyD');
    this.virtualSprint = dz > 0.82 && Math.hypot(dx, dz) > 0.85;
  }

  public touchLook(dx: number, dy: number): void {
    const sens = 0.0045 * this.save.settings.mouseSensitivity;
    const inv = this.save.settings.invertY ? -1 : 1;
    this.cameraRig.yaw -= dx * sens;
    this.cameraRig.pitch = THREE.MathUtils.clamp(
      this.cameraRig.pitch - dy * sens * inv,
      -1.05,
      0.72
    );
  }

  public touchAction(
    action: 'jump' | 'dodge' | 'fire' | 'scan' | 'interact' | 'focus' | 'reload'
  ): void {
    this.sound.unlock();
    if (action === 'jump') this.jumpQueued = true;
    if (action === 'dodge') this.dodgeQueued = true;
    if (action === 'fire') this.fireActiveWeapon();
    if (action === 'scan') this.triggerScanner();
    if (action === 'interact') this.triggerInteract();
    if (action === 'focus') this.toggleFocus();
    if (action === 'reload') this.triggerReload();
  }

  private showToast(text: string, tone: 'neutral' | 'gold' | 'warning' = 'neutral'): void {
    this.toast = { text, id: this.toastSeq++, tone };
    this.toastTimer = 3.6;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    colorHex = 0xffd27a
  ): void {
    _sparkColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleMesh.setColorAt(this.particleCursor, _sparkColor);
      this.particleCursor = (this.particleCursor + 1) % this.particleCount;
      p.active = true;
      p.pos.set(x, y, z);
      p.vel.set(
        (Math.random() - 0.5) * speed,
        Math.random() * speed * 0.85 + 1.2,
        (Math.random() - 0.5) * speed
      );
      p.life = 0.35 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.scale = 0.65 + Math.random() * 0.85;
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private fireActiveWeapon(): void {
    if (this.mode !== 'playing') return;
    const shot = this.combat.tryFire(this.save.upgrades);
    if (!shot.fired) return;

    this.character.triggerMuzzleFlash(shot.weapon, shot.barrelIndex);
    if (shot.weapon === 'pistols' || shot.weapon === 'scattergun') {
      this.ejectShellCasing(shot.weapon, shot.barrelIndex);
      this.enemies.notifySound(this.traversal.position.x, this.traversal.position.z, 24, this.zone);
    }
    this.sound.playWeaponFire(shot.weapon, this.combat.focusActive);
    this.cameraRig.addRecoil(
      shot.weapon === 'scattergun' ? 0.032 : 0.011,
      (Math.random() - 0.5) * 0.012
    );
    this.cameraRig.addShake(shot.weapon === 'scattergun' ? 0.28 : 0.07);

    this.cameraRig.getAimForward(_aimDir);
    _shotOrigin.copy(this.camera.position);

    let hitAny = false;
    let critAny = false;
    let killedAny = false;
    let shieldBlocked = false;

    for (let p = 0; p < shot.pellets; p++) {
      const rx = (Math.random() - 0.5) * shot.spread;
      const ry = (Math.random() - 0.5) * shot.spread;
      const rz = (Math.random() - 0.5) * shot.spread;
      const dirX = _aimDir.x + rx;
      const dirY = _aimDir.y + ry;
      const dirZ = _aimDir.z + rz;
      const len = Math.hypot(dirX, dirY, dirZ) || 1;
      const nx = dirX / len;
      const ny = dirY / len;
      const nz = dirZ / len;

      // TRUE WALL & COVER OCCLUSION FIRST — shots cannot pass through stone pillars or closed gates
      const wallHit = this.physics.raycastWallHit(
        _shotOrigin.x,
        _shotOrigin.y,
        _shotOrigin.z,
        nx,
        ny,
        nz,
        shot.range
      );

      let bestEnemy = null;
      let bestDist = wallHit.dist;
      let isCrit = false;

      for (const e of this.enemies.enemies) {
        if (e.state === 'dead') continue;

        // Check weakpoint sphere (Sentinel only grants weakpoint crit when vents exposed/staggered!)
        const wpActive = e.kind !== 'sentinel' || e.exposedVents || e.state === 'stagger';
        if (wpActive) {
          e.weakpointMesh.getWorldPosition(_wpPos);
          _toEnemy.subVectors(_wpPos, _shotOrigin);
          const projWp = _toEnemy.x * nx + _toEnemy.y * ny + _toEnemy.z * nz;
          if (projWp > 0 && projWp < bestDist) {
            const perpSq = _toEnemy.lengthSq() - projWp * projWp;
            if (perpSq <= (e.weakpointRadius * 1.4) ** 2) {
              bestDist = projWp;
              bestEnemy = e;
              isCrit = true;
              continue;
            }
          }
        }

        // Body cylinder approximation
        _toEnemy.set(
          e.position.x - _shotOrigin.x,
          e.position.y + e.height * 0.52 - _shotOrigin.y,
          e.position.z - _shotOrigin.z
        );
        const projBody = _toEnemy.x * nx + _toEnemy.y * ny + _toEnemy.z * nz;
        if (projBody > 0 && projBody < bestDist) {
          const perpSq = _toEnemy.lengthSq() - projBody * projBody;
          if (perpSq <= (e.radius * 1.45) ** 2) {
            bestDist = projBody;
            bestEnemy = e;
            isCrit = false;
          }
        }
      }

      if (bestEnemy) {
        const hitX = _shotOrigin.x + nx * bestDist;
        const hitY = _shotOrigin.y + ny * bestDist;
        const hitZ = _shotOrigin.z + nz * bestDist;

        // Functional Breacher ballistic shield block
        if (!isCrit && this.enemies.checkShieldBlock(bestEnemy, _shotOrigin)) {
          shieldBlocked = true;
          this.spawnBurst(hitX, hitY, hitZ, 7, 5.2, 0xffd27a);
          this.sound.playShieldClang(bestEnemy.position);
          continue;
        }

        hitAny = true;
        if (isCrit) critAny = true;
        let dmg = this.combat.computeShotDamage(shot.weapon, isCrit, this.save.upgrades);
        // Zone 3 Sentinel thermal shield scales damage from 0.35 (0 rings) -> 1.0 (3 aligned rings)
        if (bestEnemy.kind === 'sentinel') {
          dmg = Math.max(1, Math.round(dmg * this.puzzle.getBossShieldMultiplier()));
        }
        const killed = this.enemies.applyDamage(
          bestEnemy,
          dmg,
          shot.stagger * (isCrit ? 1.5 : 1),
          'combat',
          shot.weapon === 'bow'
        );
        if (killed) killedAny = true;
        if (isCrit) {
          const mult = getCombatMultipliers(
            this.save.settings.combatDifficulty,
            this.save.settings.ngPlus.glassCannon
          );
          this.combat.addFocus('crit', this.save.upgrades.focusDuration, mult.focusGain);
        }
        this.spawnBurst(
          hitX,
          hitY,
          hitZ,
          isCrit ? 10 : 5,
          isCrit ? 5.5 : 3.2,
          isCrit ? 0xffc64b : bestEnemy.kind === 'sentinel' ? 0xf4a042 : 0xd9b282
        );
      } else if (wallHit.hit) {
        // Surface-matched impact spark/dust burst on walls, pillars, bronze gates
        const color =
          wallHit.surface === 'bronze'
            ? 0xffd27a
            : wallHit.surface === 'water'
            ? 0x99e8ed
            : wallHit.surface === 'wood'
            ? 0x9c7248
            : 0xcab596;
        this.spawnBurst(
          _shotOrigin.x + nx * wallHit.dist,
          _shotOrigin.y + ny * wallHit.dist,
          _shotOrigin.z + nz * wallHit.dist,
          4,
          3.4,
          color
        );
      }
    }

    if (hitAny) {
      this.combat.triggerHitFeedback(critAny, killedAny);
      this.sound.playImpact(critAny, hitAny && !critAny);
    } else if (shieldBlocked) {
      this.showToast('Shield blocked — flank or stagger!', 'warning');
    }
  }

  private finishRun(outcome: 'victory' | 'defeat'): void {
    const relicsCount = this.save.discoveredRelics.length;
    const medal = calculateMasteryMedal({
      clearTimeSec: this.elapsedSec,
      relicsFound: relicsCount,
      damageTaken: this.damageTaken,
      maxFocusCombo: this.combat.maxFocusCombo,
      outcome,
    });

    let isNewBestTime = false;
    if (outcome === 'victory') {
      if (this.zoneSplits.zone3 === null) {
        this.zoneSplits.zone3 = this.elapsedSec;
      }
      if (this.save.bestClearTimeSec === null || this.elapsedSec < this.save.bestClearTimeSec) {
        this.save.bestClearTimeSec = this.elapsedSec;
        isNewBestTime = true;
      }
      if (medalRank(medal) > medalRank(this.save.bestMedal)) {
        this.save.bestMedal = medal;
      }
      this.save.hasCompletedOnce = true;
      this.sound.playChime(783.99);
    } else if (this.save.settings.ngPlus.oneLife) {
      // Honor One-Life NG+ Ironman modifier
      this.save.highestZone = 'zone1';
      this.showToast('One-Life failed — descent reset to Zone 1.', 'warning');
    }
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);

    this.runStats = {
      outcome,
      clearTimeSec: this.elapsedSec,
      relicsFound: relicsCount,
      totalRelics: TOTAL_RELICS,
      shardsFound: this.save.collectedShards.length,
      damageTaken: this.damageTaken,
      enemiesDefeated: this.enemiesDefeated,
      maxFocusCombo: this.combat.maxFocusCombo,
      highestZone: this.zone,
      bossHpRemainingPct: this.enemies.getBossHpPct(),
      medal,
      isNewBestTime,
      combatDifficulty: this.save.settings.combatDifficulty,
      puzzleDifficulty: this.save.settings.puzzleDifficulty,
      zoneSplits: { ...this.zoneSplits },
      silentTakedowns: this.silentTakedowns,
      trapKills: this.trapKills,
      pillarStaggers: this.pillarStaggers,
      arrowsRecovered: this.arrowsRecovered,
    };

    this.setMode('gameover');
  }

  private updateCollectiblesAndInteractions(dt: number): void {
    const p = this.traversal.position;

    // Spin & collect dropped ammo pickups
    for (let i = this.ammoPickups.length - 1; i >= 0; i--) {
      const pk = this.ammoPickups[i];
      pk.mesh.rotation.y += dt * 2.5;
      pk.mesh.position.y = pk.position.y + Math.sin(this.totalTime * 3.5 + i) * 0.08;
      if (Math.hypot(p.x - pk.position.x, p.z - pk.position.z) < 1.8) {
        this.combat.addAmmoPickup(pk.weapon, pk.amount);
        if (pk.weapon === 'bow') this.arrowsRecovered += pk.amount;
        this.scene.remove(pk.mesh);
        this.ammoPickups.splice(i, 1);
        this.sound.playReloadClick();
        const label =
          pk.weapon === 'pistols'
            ? `+${pk.amount} 9mm Rounds`
            : pk.weapon === 'bow'
            ? `+${pk.amount} Arrows`
            : `+${pk.amount} Shells`;
        this.showToast(label, 'neutral');
      }
    }

    // Spin & collect Chronicle Relics (only accessible in Zone 2 basin when drained or near!)
    for (const r of CHRONICLE_RELICS) {
      const m = this.world.relicMeshes.get(r.id);
      if (!m || !m.visible) continue;
      m.rotation.y += dt * 1.4;
      m.position.y = r.position.y + Math.sin(this.totalTime * 2.2 + r.position.x) * 0.14;
      if (r.id === 'relic_cistern_urn' && !this.puzzle.zone2WaterLow) continue;
      const dist = Math.hypot(p.x - r.position.x, p.z - r.position.z);
      if (dist < 1.9 && Math.abs(p.y - r.position.y) < 2.2) {
        m.visible = false;
        if (!this.save.discoveredRelics.includes(r.id)) {
          this.save = {
            ...this.save,
            discoveredRelics: [...this.save.discoveredRelics, r.id],
          };
          persistSaveData(this.save);
          this.onSaveUpdate(this.save);
        }
        this.sound.playChime(659.25);
        this.spawnBurst(r.position.x, r.position.y, r.position.z, 12, 4.2, 0xf4cf78);
        this.showToast(`Relic Found: ${r.name}`, 'gold');
      }
    }

    // Spin & collect Orrery Shards
    for (const s of ORRERY_SHARDS) {
      const m = this.world.shardMeshes.get(s.id);
      if (!m || !m.visible) continue;
      m.rotation.y += dt * 2.0;
      m.position.y = s.position.y + Math.sin(this.totalTime * 2.8 + s.position.z) * 0.12;
      const dist = Math.hypot(p.x - s.position.x, p.z - s.position.z);
      if (dist < 1.9 && Math.abs(p.y - s.position.y) < 2.2) {
        m.visible = false;
        if (!this.save.collectedShards.includes(s.id)) {
          this.save = {
            ...this.save,
            collectedShards: [...this.save.collectedShards, s.id],
          };
          persistSaveData(this.save);
          this.onSaveUpdate(this.save);
        }
        this.sound.playChime(880);
        this.spawnBurst(s.position.x, s.position.y, s.position.z, 10, 4.0, 0x6ce0d6);
        this.showToast('Orrery Shard collected — spend at Campfire', 'gold');
      }
    }

    this.prompt = null;
    this.hasPromptWorldPos = false;
    this.currentInteractAction = null;
    this.bossDorsalActive = false;

    const projectToScreen = (
      x: number,
      y: number,
      z: number
    ): { sx: number; sy: number; visible: boolean } => {
      if (this.promptWorldPos) {
        this.promptWorldPos.set(x, y, z);
        this.hasPromptWorldPos = true;
      }
      _proj.set(x, y, z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) return { sx: 0.5, sy: 0.5, visible: false };
      return {
        sx: (_proj.x + 1) * 0.5,
        sy: (1 - _proj.y) * 0.5,
        visible: true,
      };
    };

    // 1. Check Campfires (restoring HP + reserve ammo!)
    for (const cf of this.world.campfires) {
      const d = Math.hypot(p.x - cf.position.x, p.z - cf.position.z);
      if (d < 3.4) {
        const sc = projectToScreen(cf.position.x, cf.position.y + 1.8, cf.position.z);
        this.prompt = {
          key: 'E',
          label: 'Rest at Campfire',
          sublabel: 'Heal · Refill · Upgrades',
          screenX: sc.sx,
          screenY: sc.sy,
          visible: sc.visible,
        };
        this.currentInteractAction = () => {
          this.hp = this.maxHp;
          this.ghostHp = this.maxHp;
          this.combat.refillAll();
          this.sound.playChime(523.25);
          this.showToast('Vitals restored & ammo refilled.', 'gold');
          this.setMode('campfire');
        };
        return;
      }
    }

    // 2. Check Final Crown Altar
    const bossAlive = this.enemies.enemies.some(
      (e) => e.kind === 'sentinel' && e.state !== 'dead'
    );
    const altarDist = Math.hypot(p.x - 0, p.z - -156);
    if (altarDist < 4.5 && !bossAlive) {
      const sc = projectToScreen(0, 0.5, -156);
      this.prompt = {
        key: 'E',
        label: 'Claim Crown of Vespera',
        screenX: sc.sx,
        screenY: sc.sy,
        visible: sc.visible,
      };
      this.currentInteractAction = () => this.finishRun('victory');
      return;
    }

    // 3. Check Mirrors
    for (const m of this.world.mirrors) {
      const d = Math.hypot(p.x - m.position.x, p.z - m.position.z);
      if (d < 3.8 && Math.abs(p.y - m.position.y) < 2.5) {
        const sc = projectToScreen(m.position.x, m.position.y + 2.4, m.position.z);
        this.prompt = {
          key: 'E',
          label: m.label,
          sublabel: m.locked ? 'Locked' : 'Rotate',
          screenX: sc.sx,
          screenY: sc.sy,
          visible: sc.visible,
        };
        this.currentInteractAction = () =>
          this.puzzle.rotateMirror(
            this.world,
            m.id,
            this.save.settings.puzzleDifficulty,
            this.physics
          );
        return;
      }
    }

    // 4. Check Levers
    for (const l of this.world.levers) {
      if (l.activated && l.type !== 'sluice_wheel' && l.type !== 'puzzle_reset') continue;
      const d = Math.hypot(p.x - l.position.x, p.z - l.position.z);
      if (d < 3.2 && Math.abs(p.y - l.position.y) < 2.5) {
        const sc = projectToScreen(l.position.x, l.position.y + 1.5, l.position.z);
        this.prompt = {
          key: 'E',
          label: l.label,
          screenX: sc.sx,
          screenY: sc.sy,
          visible: sc.visible,
        };
        this.currentInteractAction = () =>
          this.puzzle.activateLever(
            this.world,
            this.physics,
            l.id,
            this.save.settings.puzzleDifficulty
          );
        return;
      }
    }

    // 4b. Check Silent / Aerial Takedown targets
    const td = this.enemies.findTakedownTarget(p, this.keys.has('KeyC'), !this.traversal.grounded);
    if (td) {
      const sc = projectToScreen(
        td.enemy.position.x,
        td.enemy.position.y + td.enemy.height * 0.82,
        td.enemy.position.z
      );
      this.prompt = {
        key: 'E',
        label: td.aerial ? 'Aerial Takedown' : 'Silent Takedown',
        sublabel: 'Stealth',
        screenX: sc.sx,
        screenY: sc.sy,
        visible: sc.visible,
      };
      this.currentInteractAction = () => {
        if (this.enemies.executeTakedown(td.enemy)) {
          this.cameraRig.addShake(0.24);
          this.spawnBurst(td.enemy.position.x, td.enemy.position.y + 1.1, td.enemy.position.z, 12, 4.5, 0xffd27a);
        }
      };
      return;
    }

    // 4c. Check movable Zone 1 counterweight blocks
    for (const blk of this.world.counterweightBlocks) {
      if (blk.latchedPlateId || blk.zone !== this.zone) continue;
      const d = Math.hypot(p.x - blk.position.x, p.z - blk.position.z);
      if (d < 2.85 && Math.abs(p.y - (blk.position.y - 0.625)) < 1.5) {
        const sc = projectToScreen(blk.position.x, blk.position.y + 1.1, blk.position.z);
        this.prompt = {
          key: 'E',
          label: 'Push Counterweight',
          sublabel: 'Slide onto plate',
          screenX: sc.sx,
          screenY: sc.sy,
          visible: sc.visible,
        };
        this.currentInteractAction = () => {
          const dx = blk.position.x - p.x;
          const dz = blk.position.z - p.z;
          const len = Math.hypot(dx, dz) || 1;
          this.puzzle.nudgeCounterweightBlock(
            this.world,
            this.physics,
            blk.id,
            dx / len,
            dz / len
          );
        };
        return;
      }
    }

    // 5. Check Bronze Sentinel dorsal grapple anchor or Core Overdrive Finisher
    if (this.zone === 'zone3') {
      const dorsal = this.enemies.getBossDorsalAnchor();
      if (dorsal && dorsal.grappleable) {
        const dist = dorsal.position.distanceTo(p);
        if (dorsal.finisherReady && dist <= 16.0) {
          const sc = projectToScreen(dorsal.position.x, dorsal.position.y, dorsal.position.z);
          this.prompt = {
            key: 'E',
            label: 'Core Overdrive Takedown',
            sublabel: 'Finish Sentinel',
            screenX: sc.sx,
            screenY: sc.sy,
            visible: sc.visible,
          };
          this.currentInteractAction = () => {
            if (this.enemies.executeBossFinisher()) {
              this.cameraRig.addShake(0.75);
              this.spawnBurst(0, 2.5, -138, 30, 9.5, 0xffd27a);
            }
          };
          return;
        }
        if (dist <= 14.0 && dist >= 2.2) {
          const sc = projectToScreen(dorsal.position.x, dorsal.position.y, dorsal.position.z);
          this.prompt = {
            key: 'E',
            label: 'Rip Dorsal Plate',
            sublabel: 'Stagger Sentinel',
            screenX: sc.sx,
            screenY: sc.sy,
            visible: sc.visible,
          };
          this.currentInteractAction = () => {
            this.bossDorsalActive = true;
            this.traversal.startGrapple({
              id: 'boss_dorsal',
              zone: 'zone3',
              position: {
                x: dorsal.position.x,
                y: dorsal.position.y,
                z: dorsal.position.z,
              },
              radius: 14,
              label: 'Dorsal Anchor',
              active: true,
            });
          };
          return;
        }
      }
    }

    // 6. Check World Grapple Anchors (camera-look-weighted & respects water drain state)
    const maxGrappleRange = 20 + this.save.upgrades.grappleRange * 4;
    this.camera.getWorldDirection(_camDir);
    const anchor = this.traversal.findBestAnchor(
      this.world.grappleAnchors,
      maxGrappleRange,
      this.camera.position,
      _camDir,
      this.puzzle.zone2WaterLow
    );
    if (anchor) {
      const sc = projectToScreen(anchor.position.x, anchor.position.y, anchor.position.z);
      this.prompt = {
        key: 'E',
        label: anchor.label,
        sublabel: 'Kinetix-IV',
        screenX: sc.sx,
        screenY: sc.sy,
        visible: sc.visible,
      };
      this.currentInteractAction = () => this.traversal.startGrapple(anchor);
    }
  }

  private updateAtmosphere(dt: number): void {
    const newZone = getZoneFromZ(this.traversal.position.z);
    if (newZone !== this.zone) {
      this.zone = newZone;
      if (this.zone === 'zone2' && this.zoneSplits.zone1 === null) {
        this.zoneSplits.zone1 = this.elapsedSec;
        this.save.highestZone = this.save.highestZone === 'zone3' ? 'zone3' : 'zone2';
        this.showToast('Hall of Mirrors & Cistern', 'neutral');
      } else if (this.zone === 'zone3' && this.zoneSplits.zone2 === null) {
        this.zoneSplits.zone2 = this.elapsedSec;
        this.save.highestZone = 'zone3';
        this.showToast('The Sunken Astrolabe — Defeat The Bronze Sentinel', 'warning');
      }
    }

    const darkness = this.save.settings.ngPlus.darknessDescent;
    const skyU = this.world.skyMat.uniforms;
    const lerpAmt = Math.min(1, dt * 1.8);
    if (this.zone === 'zone1') {
      _targetBg.copy(darkness ? _zone3Bg : _zone1Bg);
      _targetFog.copy(darkness ? _zone3Fog : _zone1Fog);
      this.renderer.toneMappingExposure = THREE.MathUtils.damp(
        this.renderer.toneMappingExposure,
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
    } else if (this.zone === 'zone2') {
      _targetBg.copy(_zone2Bg);
      _targetFog.copy(_zone2Fog);
      this.renderer.toneMappingExposure = THREE.MathUtils.damp(
        this.renderer.toneMappingExposure,
        darkness ? 0.88 : 1.04,
        1.8,
        dt
      );
      this.fog.density = THREE.MathUtils.damp(this.fog.density, darkness ? 0.034 : 0.015, 2.0, dt);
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
      this.renderer.toneMappingExposure = THREE.MathUtils.damp(
        this.renderer.toneMappingExposure,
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

    this.world.skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);
    skyU.uTime.value = this.totalTime;
    for (const gm of this.world.godRayMats) {
      gm.uniforms.uTime.value = this.totalTime;
    }

    // Update Fresnel water shader uniforms
    const wu = this.world.waterMat.uniforms;
    wu.uTime.value = this.totalTime;
    wu.uSplashTime.value += dt;

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_targetBg, lerpAmt);
    }
    this.fog.color.lerp(_targetFog, lerpAmt);

    // Shadow map texel snapping eliminates shimmering edges while moving
    const shadowMapRes = this.sunLight.shadow.mapSize.x || 1024;
    const frustumWorldSize = 56;
    const texelSize = frustumWorldSize / shadowMapRes;
    const snapX = Math.floor(this.traversal.position.x / texelSize) * texelSize;
    const snapY = Math.floor(this.traversal.position.y / texelSize) * texelSize;
    const snapZ = Math.floor(this.traversal.position.z / texelSize) * texelSize;
    this.sunLight.target.position.set(snapX, snapY, snapZ);
    // Keep high golden-hour sun elevation matching initial Zone 1 lighting setup
    this.sunLight.position.set(snapX + 34, snapY + 42, snapZ + 18);

    // Ambient motion (pennants, lush wind-swaying foliage, articulated birds, dust, flames, smoke, embers)
    for (let i = 0; i < this.world.pennants.length; i++) {
      this.world.pennants[i].rotation.x = 0.14 + Math.sin(this.totalTime * 2.6 + i) * 0.12;
      this.world.pennants[i].rotation.z = Math.cos(this.totalTime * 1.8 + i) * 0.05;
    }
    for (let i = 0; i < this.world.foliageGroups.length; i++) {
      const fg = this.world.foliageGroups[i];
      const phase = i * 1.37;
      fg.rotation.x = Math.sin(this.totalTime * 1.7 + phase) * 0.055;
      fg.rotation.z = Math.cos(this.totalTime * 1.3 + phase) * 0.048;
    }
    for (const b of this.world.birds) {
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
      const flap = Math.sin(this.totalTime * 6.5 + ud.flapPhase) * 0.42;
      const lw = b.getObjectByName('leftWing');
      const rw = b.getObjectByName('rightWing');
      if (lw) lw.rotation.z = flap;
      if (rw) rw.rotation.z = -flap;
    }
    this.world.dustPoints.position.y = Math.sin(this.totalTime * 0.35) * 0.4;

    // Micro-world life: wind-driven ground dust sheets, campfire heat shimmer, scurrying desert lizards
    for (let i = 0; i < this.world.dustSheets.length; i++) {
      const ds = this.world.dustSheets[i];
      const ud = ds.userData as { baseX: number; baseZ: number; phase: number };
      const drift = ((this.totalTime * 0.9 + ud.phase) % 6.0) - 3.0;
      ds.position.x = ud.baseX + drift * WIND_DIR.x;
      ds.position.z = ud.baseZ + drift * WIND_DIR.z;
    }
    for (let i = 0; i < this.world.heatShimmers.length; i++) {
      const sh = this.world.heatShimmers[i];
      sh.scale.x = 0.92 + Math.sin(this.totalTime * 9.5 + i * 2.1) * 0.14;
      sh.scale.y = 0.95 + Math.cos(this.totalTime * 7.8 + i) * 0.12;
      sh.rotation.y = this.cameraRig.yaw;
    }
    for (let i = 0; i < this.world.lizards.length; i++) {
      const lg = this.world.lizards[i];
      const ud = lg.userData as { cx: number; cz: number; radius: number; angle: number; speed: number };
      ud.angle += dt * ud.speed;
      const nx = ud.cx + Math.cos(ud.angle) * ud.radius;
      const nz = ud.cz + Math.sin(ud.angle) * ud.radius;
      lg.position.set(nx, 0.04, nz);
      lg.rotation.y = -ud.angle;
    }

    for (let i = 0; i < this.world.flameMeshes.length; i++) {
      const fm = this.world.flameMeshes[i];
      const ud = fm.userData as {
        baseY?: number;
        baseScaleX?: number;
        baseScaleY?: number;
        phase?: number;
      };
      const ph = ud.phase ?? i * 1.7;
      const flicker =
        0.88 +
        Math.sin(this.totalTime * 13.0 + ph) * 0.12 +
        Math.cos(this.totalTime * 21.0 + ph * 1.3) * 0.06;
      if (ud.baseScaleY !== undefined) {
        fm.scale.y = ud.baseScaleY * flicker;
        const bx = ud.baseScaleX ?? 1;
        fm.scale.x = bx * (0.94 + Math.sin(this.totalTime * 9.5 + ph) * 0.08);
        if (!(fm instanceof THREE.Sprite)) {
          fm.scale.z = 0.94 + Math.cos(this.totalTime * 8.2 + ph) * 0.08;
        }
      }
      if (ud.baseY !== undefined) {
        fm.position.y = ud.baseY + (flicker - 1.0) * 0.08;
      }
    }

    for (let i = 0; i < this.world.campfireLights.length; i++) {
      this.world.campfireLights[i].intensity =
        24 + Math.sin(this.totalTime * 11 + i * 3) * 4.5 + Math.cos(this.totalTime * 19 + i) * 1.8;
    }

    const sAttr = this.smokePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.smokeData.length; i++) {
      const sd = this.smokeData[i];
      sd.life += dt;
      if (sd.life >= sd.maxLife) sd.life = 0;
      const t = sd.life / sd.maxLife;
      const sway = Math.sin(this.totalTime * 1.4 + i) * 0.28 * t;
      sAttr.setXYZ(
        i,
        sd.ox + sd.driftX * t * 2.2 + sway,
        sd.oy + t * 3.8 * sd.scale,
        sd.oz + sd.driftZ * t * 2.2
      );
    }
    sAttr.needsUpdate = true;

    const eAttr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.emberData.length; i++) {
      const ed = this.emberData[i];
      ed.life += dt;
      if (ed.life >= ed.maxLife) ed.life = 0;
      const t = ed.life / ed.maxLife;
      eAttr.setXYZ(
        i,
        ed.ox + Math.sin(this.totalTime * 3.2 + ed.phase) * (0.18 + t * 0.52),
        ed.oy + t * 3.2,
        ed.oz + Math.cos(this.totalTime * 2.7 + ed.phase) * (0.18 + t * 0.48)
      );
    }
    eAttr.needsUpdate = true;

    const core = this.world.crownAltar.getObjectByName('crownCore');
    if (core) {
      core.rotation.y += dt * 1.2;
      core.position.y = 2.05 + Math.sin(this.totalTime * 2.5) * 0.14;
    }

    // Update post-FX uniforms
    if (this.gradePass) {
      this.gradePass.uniforms.uFocus.value = THREE.MathUtils.damp(
        this.gradePass.uniforms.uFocus.value,
        this.combat.focusActive ? 1.0 : 0.0,
        8.0,
        dt
      );
      const lowHpTarget = this.hp < 35 ? 1 - this.hp / 35 : 0;
      this.gradePass.uniforms.uLowHp.value = THREE.MathUtils.damp(
        this.gradePass.uniforms.uLowHp.value,
        lowHpTarget,
        6.0,
        dt
      );
      this.gradePass.uniforms.uDamageFlash.value = this.damageFlash;
      this.gradePass.uniforms.uTime.value = this.totalTime;
      this.gradePass.uniforms.uFilterMode.value =
        this.mode === 'photo'
          ? this.photoFilter === 'golden'
            ? 1
            : this.photoFilter === 'monochrome'
            ? 2
            : this.photoFilter === 'indigo'
            ? 3
            : 0
          : 0;
    }
  }

  private updateParticles(dt: number): void {
    let anyChange = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChange = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummyMat.makeTranslation(0, -100, 0);
        this.particleMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      p.vel.y -= 11.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.scale * (p.life / p.maxLife);
      _dummyPos.copy(p.pos);
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.particleMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyChange) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private ejectShellCasing(weapon: WeaponId, barrelIndex: number): void {
    const s = this.shells[this.shellCursor];
    this.shellCursor = (this.shellCursor + 1) % this.shellCount;
    const isHull = weapon === 'scattergun';
    const side = weapon === 'pistols' ? (barrelIndex % 2 === 0 ? -1 : 1) : 1;
    const yaw = this.traversal.yaw;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);

    s.active = true;
    s.isHull = isHull;
    s.life = 1.9;
    s.maxLife = 1.9;
    s.floorY = this.traversal.position.y + 0.025;
    s.pos.set(
      this.traversal.position.x + rightX * (0.28 * side) + fwdX * 0.38,
      this.traversal.position.y + 1.32,
      this.traversal.position.z + rightZ * (0.28 * side) + fwdZ * 0.38
    );
    const ejectSpeed = isHull ? 2.4 : 2.9;
    s.vel.set(
      rightX * side * (ejectSpeed + Math.random() * 0.8) + fwdX * (Math.random() - 0.5) * 0.6,
      1.95 + Math.random() * 0.75,
      rightZ * side * (ejectSpeed + Math.random() * 0.8) + fwdZ * (Math.random() - 0.5) * 0.6
    );
    s.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    s.rotVel.set(14 + Math.random() * 12, 8 + Math.random() * 8, 12 + Math.random() * 10);

    _shellColor.setHex(isHull ? 0xb83324 : 0xdcb04c);
    this.shellMesh.setColorAt(
      (this.shellCursor + this.shellCount - 1) % this.shellCount,
      _shellColor
    );
    if (this.shellMesh.instanceColor) this.shellMesh.instanceColor.needsUpdate = true;
  }

  private updateShellCasings(dt: number): void {
    let anyChange = false;
    for (let i = 0; i < this.shellCount; i++) {
      const s = this.shells[i];
      if (!s.active) continue;
      anyChange = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummyMat.makeTranslation(0, -100, 0);
        this.shellMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      s.vel.y -= 13.5 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < s.floorY) {
        s.pos.y = s.floorY;
        s.vel.y = Math.abs(s.vel.y) * 0.36;
        s.vel.x *= 0.64;
        s.vel.z *= 0.64;
        s.rotVel.multiplyScalar(0.55);
      }
      s.rot.addScaledVector(s.rotVel, dt);
      const fade = s.life < 0.35 ? s.life / 0.35 : 1.0;
      const sx = (s.isHull ? 1.38 : 1.0) * fade;
      const sy = (s.isHull ? 1.25 : 0.9) * fade;
      _shellEuler.set(s.rot.x, s.rot.y, s.rot.z);
      _shellQuat.setFromEuler(_shellEuler);
      _shellScale.set(sx, sy, sy);
      _dummyMat.compose(s.pos, _shellQuat, _shellScale);
      this.shellMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyChange) {
      this.shellMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private spawnWetFootprint(x: number, y: number, z: number, yaw: number): void {
    const fp = this.footprints[this.footprintCursor];
    this.footprintCursor = (this.footprintCursor + 1) % this.footprintCount;
    this.footprintSide *= -1;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    fp.active = true;
    fp.x = x + rightX * 0.13 * this.footprintSide;
    fp.y = y;
    fp.z = z + rightZ * 0.13 * this.footprintSide;
    fp.yaw = yaw;
    fp.side = this.footprintSide;
    fp.life = 6.0;
    fp.maxLife = 6.0;
  }

  private updateFootprints(dt: number): void {
    if (this.traversal.inWater) {
      this.wasInWater = true;
      this.wetBootsTimer = 6.0;
    } else if (this.wasInWater) {
      this.wasInWater = false;
      this.wetBootsTimer = 6.0;
    } else if (this.wetBootsTimer > 0) {
      this.wetBootsTimer = Math.max(0, this.wetBootsTimer - dt);
    }

    let anyChange = false;
    for (let i = 0; i < this.footprintCount; i++) {
      const fp = this.footprints[i];
      if (!fp.active) continue;
      anyChange = true;
      fp.life -= dt;
      if (fp.life <= 0) {
        fp.active = false;
        _dummyMat.makeTranslation(0, -100, 0);
        this.footprintMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      const fade = Math.min(1, fp.life / 2.2);
      _dummyPos.set(fp.x, fp.y, fp.z);
      _shellEuler.set(0, fp.yaw, 0);
      _dummyQuat.setFromEuler(_shellEuler);
      _dummyScale.set(fade, 1, fade);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.footprintMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyChange) {
      this.footprintMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateTrapsAndHazards(dt: number): void {
    const p = this.traversal.position;
    const isCrouching = this.keys.has('KeyC');
    const hurtPlayer = (dmg: number, sx: number, sy: number, sz: number) => {
      if (this.traversal.invulnTimer > 0 || this.mode !== 'playing') return;
      this.enemies.onPlayerHit?.(dmg, new THREE.Vector3(sx, sy, sz));
    };

    // 1. Crumbling travertine ledges (1.15s tremble then collapse)
    for (const l of this.world.crumblingLedges) {
      if (l.state === 'fallen') continue;
      const mesh = this.world.crumblingMeshes.get(l.id);
      if (l.state === 'solid') {
        if (
          this.traversal.grounded &&
          Math.abs(p.x - l.position.x) < l.size.x * 0.55 &&
          Math.abs(p.z - l.position.z) < l.size.z * 0.55 &&
          Math.abs(p.y - (l.position.y + l.size.y * 0.5)) < 0.35
        ) {
          l.state = 'shaking';
          l.timer = 1.15;
          this.sound.playMechanismStone();
        }
      } else if (l.state === 'shaking') {
        l.timer -= dt;
        if (mesh) {
          mesh.position.x = l.position.x + Math.sin(this.totalTime * 48) * 0.06;
          mesh.position.y = l.position.y - (1.15 - l.timer) * 0.08;
        }
        if (l.timer <= 0) {
          l.state = 'fallen';
          if (mesh) mesh.visible = false;
          const col = this.physics.colliders[l.colliderIndex];
          if (col) {
            col.minY = -999;
            col.maxY = -998;
            this.physics.markDirty();
          }
          this.spawnBurst(l.position.x, l.position.y, l.position.z, 12, 5.0, 0xbfa27a);
        }
      }
    }

    // 2. Swinging bronze pendulums in Zone 2
    for (const pd of this.world.pendulums) {
      pd.hitCooldown = Math.max(0, pd.hitCooldown - dt);
      const angle = Math.sin(this.totalTime * pd.speed + pd.phase) * pd.maxAngle;
      const pm = this.world.pendulumMeshes.get(pd.id);
      if (pm) pm.rotation.z = angle;
      if (this.zone === pd.zone && pd.hitCooldown <= 0) {
        const bx = pd.pivot.x + Math.sin(angle) * pd.length;
        const by = pd.pivot.y - Math.cos(angle) * pd.length;
        const bz = pd.pivot.z;
        if (Math.hypot(p.x - bx, p.z - bz) < 1.3 && Math.abs(p.y + 0.85 - by) < 1.45) {
          pd.hitCooldown = 1.1;
          hurtPlayer(22, bx, by, bz);
        }
      }
    }

    // 3. Recessed dart pressure strips (0.35s telegraph, crouch/dodge clears low darts)
    for (const dtDef of this.world.dartTraps) {
      const dm = this.world.dartMeshes.get(dtDef.id);
      const mat = dm?.material as THREE.MeshStandardMaterial | undefined;
      if (dtDef.state === 'armed') {
        if (
          this.zone === dtDef.zone &&
          Math.abs(p.x - dtDef.position.x) < dtDef.halfWidth &&
          Math.abs(p.z - dtDef.position.z) < dtDef.halfWidth &&
          Math.abs(p.y - dtDef.position.y) < 0.7
        ) {
          dtDef.state = 'telegraph';
          dtDef.timer = 0.35;
          if (mat) mat.emissiveIntensity = 1.2;
          this.sound.playEmptyClick();
        }
      } else if (dtDef.state === 'telegraph') {
        dtDef.timer -= dt;
        if (dtDef.timer <= 0) {
          dtDef.state = 'firing';
          dtDef.timer = 0.25;
          if (mat) mat.emissiveIntensity = 2.0;
          this.spawnBurst(dtDef.position.x - dtDef.dirX * 3, dtDef.position.y + 1.15, dtDef.position.z, 6, 6.5, 0xffc05e);
          // Standing player gets clipped; crouching or rolling ducks cleanly beneath dart line
          if (!isCrouching && this.traversal.state !== 'dodge' && Math.abs(p.z - dtDef.position.z) < 1.1 && Math.abs(p.x - dtDef.position.x) < dtDef.length * 0.5) {
            hurtPlayer(16, dtDef.position.x - dtDef.dirX * 4, dtDef.position.y + 1.15, dtDef.position.z);
          }
        }
      } else if (dtDef.state === 'firing') {
        dtDef.timer -= dt;
        if (dtDef.timer <= 0) {
          dtDef.state = 'cooldown';
          dtDef.timer = 2.2;
          if (mat) mat.emissiveIntensity = 0;
        }
      } else if (dtDef.state === 'cooldown') {
        dtDef.timer -= dt;
        if (dtDef.timer <= 0) dtDef.state = 'armed';
      }
    }

    // 4. Thermal aquifer steam vents (damages player AND enemies!)
    for (const v of this.world.steamVents) {
      v.hitCooldown = Math.max(0, v.hitCooldown - dt);
      v.active = isSteamVentActive(this.totalTime, v.cyclePeriod, v.phaseOffset);
      const puffs = this.world.steamVentMeshes.get(v.id);
      if (puffs) {
        for (let k = 0; k < puffs.length; k++) {
          const pm = puffs[k];
          const off = (pm.userData.offset as number) ?? 0;
          const phase = (this.totalTime * 1.6 + off) % 1;
          pm.position.y = v.position.y + 0.35 + phase * (v.active ? 4.4 : 1.0);
          const sc = v.active ? 0.8 + phase * 1.4 : 0.45;
          pm.scale.setScalar(sc);
          (pm.material as THREE.MeshBasicMaterial).opacity = v.active ? (1 - phase) * 0.58 : (1 - phase) * 0.14;
        }
      }
      if (v.active && v.hitCooldown <= 0 && this.zone === v.zone) {
        if (Math.hypot(p.x - v.position.x, p.z - v.position.z) < v.radius && p.y < v.position.y + 3.2) {
          v.hitCooldown = 0.75;
          hurtPlayer(12, v.position.x, v.position.y, v.position.z);
        }
        for (const e of this.enemies.enemies) {
          if (e.state === 'dead' || e.zone !== v.zone) continue;
          if (Math.hypot(e.position.x - v.position.x, e.position.z - v.position.z) < v.radius + e.radius) {
            this.enemies.applyDamage(e, 26, 20, 'trap', false);
            v.hitCooldown = 0.75;
          }
        }
      }
    }

    // 5. Boss expanding jumpable shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += dt * 11.5;
      sw.mesh.scale.set(sw.radius, sw.radius, 1);
      const t = sw.radius / sw.maxRadius;
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - t));
      const d = Math.hypot(p.x - sw.pos.x, p.z - sw.pos.z);
      if (!sw.hitPlayer && Math.abs(d - sw.radius) < 0.75 && p.y <= -1.35) {
        sw.hitPlayer = true;
        hurtPlayer(sw.damage, sw.pos.x, sw.pos.y, sw.pos.z);
      }
      if (sw.radius >= sw.maxRadius) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // 6. Boss Phase 3 falling ceiling masonry debris telegraphs
    for (let i = this.fallingDebris.length - 1; i >= 0; i--) {
      const db = this.fallingDebris[i];
      db.timer -= dt;
      const frac = 1 - Math.max(0, db.timer / db.maxTimer);
      db.mesh.scale.setScalar(0.35 + frac * 0.65);
      (db.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + frac * 0.6;
      if (db.timer <= 0) {
        this.spawnBurst(db.x, -1.6, db.z, 18, 6.2, 0xc49c6e);
        this.cameraRig.addShake(0.35);
        this.sound.playMechanismStone();
        if (this.zone === db.zone && Math.hypot(p.x - db.x, p.z - db.z) < 2.4) {
          hurtPlayer(20, db.x, -1.5, db.z);
        }
        this.scene.remove(db.mesh);
        (db.mesh.material as THREE.Material).dispose();
        this.fallingDebris.splice(i, 1);
      }
    }
  }

  private emitProjectionFrame(): void {
    if (!this.onProjectionFrame || this.mode !== 'playing') return;

    const p = this.traversal.position;
    let promptProj: { sx: number; sy: number; visible: boolean } | null = null;
    if (this.hasPromptWorldPos && this.promptWorldPos && this.prompt) {
      _proj.copy(this.promptWorldPos).project(this.camera);
      promptProj =
        _proj.z >= -1 && _proj.z <= 1
          ? { sx: (_proj.x + 1) * 0.5, sy: (1 - _proj.y) * 0.5, visible: true }
          : { sx: 0.5, sy: 0.5, visible: false };
    }

    let weakpointCount = 0;
    if (this.combat.focusActive || this.mouseDownRight) {
      for (const e of this.enemies.enemies) {
        if (weakpointCount >= this.weakpointPool.length) break;
        if (e.state === 'dead' || e.zone !== this.zone) continue;
        e.weakpointMesh.getWorldPosition(_wpPos);
        _proj.copy(_wpPos).project(this.camera);
        if (_proj.z >= -1 && _proj.z <= 1) {
          const slot = this.weakpointPool[weakpointCount++];
          slot.id = e.id;
          slot.x = (_proj.x + 1) * 0.5;
          slot.y = (1 - _proj.y) * 0.5;
          slot.visible = true;
          slot.critical = e.kind === 'sentinel' ? e.exposedVents || e.state === 'stagger' : true;
        }
      }
    }

    // Objective bearing: next gate / cistern altar / crown altar relative to world -Z (North = 0)
    const objZ = this.zone === 'zone1' ? -38 : this.zone === 'zone2' ? -96 : -156;
    const objectiveBearing = Math.atan2(0 - p.x, -(objZ - p.z));

    // Nearest campfire bearing (throttled ~5 Hz)
    this.campfireBearingAccum += FIXED_DT;
    if (this.campfireBearingAccum >= 0.2) {
      this.campfireBearingAccum = 0;
      let bestCfDist = Infinity;
      let nextBearing: number | null = null;
      for (const cf of this.world.campfires) {
        const d = Math.hypot(cf.position.x - p.x, cf.position.z - p.z);
        if (d < bestCfDist) {
          bestCfDist = d;
          nextBearing = Math.atan2(cf.position.x - p.x, -(cf.position.z - p.z));
        }
      }
      this.cachedCampfireBearing = nextBearing;
    }

    this.onProjectionFrame({
      cameraYaw: this.cameraRig.yaw,
      objectiveBearing,
      campfireBearing: this.cachedCampfireBearing,
      prompt: promptProj,
      weakpoints: this.weakpointPool,
      weakpointCount,
    });
  }

  private stepSimulation(realDt: number): void {
    this.totalTime += realDt;
    this.ghostHp = THREE.MathUtils.damp(this.ghostHp, this.hp, 4.5, realDt);
    this.damageFlash = Math.max(0, this.damageFlash - realDt * 2.2);
    if (this.toastTimer > 0) {
      this.toastTimer -= realDt;
      if (this.toastTimer <= 0) this.toast = null;
    }

    if (this.mode === 'title') {
      this.cameraRig.updateTitleOrbit(this.camera, this.totalTime, this.traversal.position);
      this.character.root.position.copy(this.traversal.position);
      this.character.root.rotation.y = this.traversal.yaw;
      this.character.update(realDt, this.totalTime, 'idle', 0, false, 0, false, false, 'pistols');
      this.updateAtmosphere(realDt);
      return;
    }

    if (this.mode === 'photo') {
      this.cameraRig.updateGameplay(this.camera, this.traversal.position, this.physics, realDt, {
        aiming: false,
        sprinting: false,
        focusActive: false,
        grappling: false,
        crouching: false,
        photoMode: true,
        photoYawOffset: this.photoYawOffset,
      });
      this.updateAtmosphere(realDt);
      return;
    }

    if (this.mode !== 'playing') {
      return;
    }

    this.elapsedSec += realDt;
    this.combat.update(realDt, this.save.upgrades);

    if (this.combat.hitstopTimer > 0) {
      this.updateParticles(realDt * 0.25);
      return;
    }

    const timeScale = this.combat.focusActive ? 0.3 : 1.0;
    const simDt = realDt * timeScale;

    const moveX =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const moveZ =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const aiming = this.mouseDownRight || this.keys.has('KeyZ');
    // Hold Shift >= 180ms or push mobile thumbstick full forward activates Sprint cleanly
    const sprint =
      (this.virtualSprint ||
        (this.shiftIsHeld && performance.now() - this.shiftDownAt >= 180)) &&
      !aiming;
    const crouch = this.keys.has('KeyC');

    this.character.getLeftWristWorldPosition(_wristPos);

    this.traversal.update(
      simDt,
      {
        moveX,
        moveZ,
        sprint,
        crouch,
        jumpPressed: this.jumpQueued,
        jumpHeld: this.keys.has('Space'),
        dodgePressed: this.dodgeQueued,
        aiming,
        cameraYaw: this.cameraRig.yaw,
      },
      this.physics,
      this.save.upgrades.grappleRange * 0.14,
      _wristPos
    );
    this.jumpQueued = false;
    this.dodgeQueued = false;

    if (this.mouseDownLeft) {
      this.fireActiveWeapon();
    }

    this.puzzle.update(simDt, this.traversal.position, this.world, this.physics);
    this.scanner.update(realDt, this.world, this.save.settings.puzzleDifficulty);

    // Reed & intact pillar stealth cover detection
    this.inCover = false;
    const px = this.traversal.position.x;
    const pz = this.traversal.position.z;
    for (const rc of this.world.reedCoverSpots) {
      if (Math.hypot(px - rc.x, pz - rc.z) <= rc.radius && crouch) {
        this.inCover = true;
        break;
      }
    }
    if (!this.inCover && this.zone === 'zone3') {
      for (const dp of this.world.destructiblePillars) {
        if (!dp.broken && Math.hypot(px - dp.position.x, pz - dp.position.z) <= 2.3) {
          this.inCover = true;
          break;
        }
      }
    }

    const mult = getCombatMultipliers(
      this.save.settings.combatDifficulty,
      this.save.settings.ngPlus.glassCannon
    );
    const combatLevel = this.enemies.update(
      simDt,
      this.traversal.position,
      this.traversal.invulnTimer > 0,
      mult.enemyDmg,
      this.zone,
      this.physics,
      {
        crouching: crouch,
        inCover: this.inCover,
        darkness: this.save.settings.ngPlus.darknessDescent,
        cameraPos: this.camera.position,
        destructiblePillars: this.world.destructiblePillars,
      }
    );
    this.stealthState = this.enemies.getStealthState(this.zone);

    const enclosure = this.physics.queryOverheadEnclosure(
      this.traversal.position.x,
      this.traversal.position.y + 1.4,
      this.traversal.position.z
    );
    this.sound.updateAtmosphere(this.zone, combatLevel, enclosure, realDt);
    this.camera.getWorldDirection(_camDir);
    this.sound.updateListener(this.camera.position, _camDir);

    this.updateTrapsAndHazards(simDt);
    this.updateCollectiblesAndInteractions(simDt);
    this.updateParticles(simDt);
    this.updateShellCasings(realDt);
    this.updateFootprints(realDt);
    this.updateAtmosphere(realDt);

    // Raycast height below Nadia for dynamic contact shadow scaling/fade
    const groundDist = this.physics.raycastWallDistance(
      this.traversal.position.x,
      this.traversal.position.y + 0.25,
      this.traversal.position.z,
      0,
      -1,
      0,
      6.0
    );
    const heightAbove = this.traversal.grounded ? 0 : Math.max(0, groundDist - 0.25);

    const hSpeed = Math.hypot(this.traversal.velocity.x, this.traversal.velocity.z);
    this.character.root.position.copy(this.traversal.position);
    this.character.root.rotation.y = this.traversal.yaw;
    this.character.update(
      simDt,
      this.totalTime,
      this.traversal.state,
      hSpeed,
      aiming,
      this.cameraRig.pitch,
      this.traversal.inWater,
      this.scanner.active,
      this.combat.activeWeapon,
      {
        backflipProgress: this.traversal.backflipProgress,
        reloading: this.combat.weapons[this.combat.activeWeapon].reloading,
        groundHeightAbove: heightAbove,
        yaw: this.traversal.yaw,
        cameraYaw: this.cameraRig.yaw,
        windX: WIND_DIR.x,
        windZ: WIND_DIR.z,
        bandaging: this.combat.bandageTimer > 0,
      }
    );

    this.cameraRig.updateGameplay(this.camera, this.traversal.position, this.physics, realDt, {
      aiming,
      sprinting: this.traversal.state === 'sprint',
      focusActive: this.combat.focusActive,
      grappling: this.traversal.state === 'grapple_swing',
      crouching: crouch,
      photoMode: false,
      photoYawOffset: 0,
    });
  }

  private emitHud(): void {
    const weakpoints: WeakpointScreenMarker[] = [];
    if (this.mode === 'playing' && (this.combat.focusActive || this.mouseDownRight)) {
      for (const e of this.enemies.enemies) {
        if (e.state === 'dead' || e.zone !== this.zone) continue;
        e.weakpointMesh.getWorldPosition(_wpPos);
        _proj.copy(_wpPos).project(this.camera);
        if (_proj.z >= -1 && _proj.z <= 1) {
          weakpoints.push({
            id: e.id,
            x: (_proj.x + 1) * 0.5,
            y: (1 - _proj.y) * 0.5,
            visible: true,
            critical: e.kind === 'sentinel' ? e.exposedVents || e.state === 'stagger' : true,
          });
        }
      }
    }

    const meta = ZONE_METADATA[this.zone];
    const snapshot: HudSnapshot = {
      mode: this.mode,
      zone: this.zone,
      zoneTitle: meta.title,
      zoneSubtitle: meta.subtitle,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      ghostHp: Math.round(this.ghostHp),
      focus: Math.round(this.combat.focus),
      maxFocus: Math.round(this.combat.maxFocus),
      focusActive: this.combat.focusActive,
      focusCombo: this.combat.focusCombo,
      stamina: Math.round(this.traversal.stamina),
      staminaExhausted: this.traversal.staminaExhausted,
      traversal: this.traversal.state,
      activeWeapon: this.combat.activeWeapon,
      weapons: {
        pistols: { ...this.combat.weapons.pistols },
        bow: { ...this.combat.weapons.bow },
        scattergun: { ...this.combat.weapons.scattergun },
      },
      reloadProgress: this.combat.getReloadProgress(),
      weaponDrawTimer: this.combat.drawTimer,
      aiming: this.mouseDownRight || this.keys.has('KeyZ'),
      pointerLocked: this.pointerLocked,
      scannerActive: this.scanner.active,
      scannerCooldownPct: this.scanner.getCooldownPct(),
      elapsedSec: this.elapsedSec,
      zoneSplits: { ...this.zoneSplits },
      relicsFound: this.save.discoveredRelics.length,
      totalRelics: TOTAL_RELICS,
      shardsAvailable: Math.max(0, this.save.collectedShards.length - this.save.spentShards),
      shardsTotal: TOTAL_SHARDS,
      mirrorsAligned: this.puzzle.mirrorsAlignedCount,
      mirrorsTotal: 3,
      astrolabeProgress: this.puzzle.zone3RingsAligned.filter(Boolean).length,
      prompt: this.prompt,
      boss: this.zone === 'zone3' ? this.enemies.getBossHud() : null,
      toast: this.toast,
      hitMarker: this.combat.hitMarkerTimer,
      critMarker: this.combat.critMarkerTimer,
      damageFlash: this.damageFlash,
      photoFilter: this.photoFilter,
      weakpoints,
      zone1GateOpen: this.puzzle.zone1GateOpen,
      zone2WaterLow: this.puzzle.zone2WaterLow,
      zone2Solved: this.puzzle.zone2Solved,
      zone3RingsAligned: this.puzzle.zone3RingsAligned.filter(Boolean).length,
      runStats: this.runStats,
      hasCompletedOnce: this.save.hasCompletedOnce,
      bandages: this.combat.bandages,
      maxBandages: this.combat.maxBandages,
      bandageProgress: this.combat.getBandageProgress(),
      stealthState: this.stealthState,
      inCover: this.inCover,
      distractionCooldownPct: this.combat.getDistractionCooldownPct(),
      silentTakedowns: this.silentTakedowns,
      trapKills: this.trapKills,
      pillarStaggers: this.pillarStaggers,
    };

    this.onHudUpdate(snapshot);
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.isTimerId = true;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync =
        typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.isTimerId = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = now;

    this.simAccum += rawDt;
    while (this.simAccum >= FIXED_DT) {
      this.stepSimulation(FIXED_DT);
      this.simAccum -= FIXED_DT;
    }

    this.renderFrame();
    this.emitProjectionFrame();

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.075) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private onResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (
      e.code === 'Tab' ||
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'AltLeft' ||
      e.code === 'AltRight'
    ) {
      e.preventDefault();
    }

    if (this.mode === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startNewGame();
      }
      return;
    }

    if (e.code === 'Escape') {
      if (this.mode === 'playing') {
        this.setMode('paused');
      } else if (this.mode === 'settings' || this.mode === 'relics') {
        this.setMode(this.modalOrigin === 'title' ? 'title' : this.modalOrigin === 'paused' ? 'paused' : 'playing');
      } else if (this.mode === 'paused' || this.mode === 'campfire' || this.mode === 'photo') {
        this.setMode('playing');
      }
      return;
    }

    if (e.code === 'KeyP' && !e.repeat) {
      if (this.mode === 'playing') this.setMode('photo');
      else if (this.mode === 'photo') this.setMode('playing');
      return;
    }

    if (this.mode === 'photo') {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.photoYawOffset -= 0.1;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.photoYawOffset += 0.1;
      return;
    }

    if (this.mode !== 'playing') return;

    this.sound.unlock();
    const isFresh = !this.keys.has(e.code);
    this.keys.add(e.code);

    if (isFresh) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.shiftDownAt = performance.now();
        this.shiftIsHeld = true;
      } else if (e.code === 'AltLeft' || e.code === 'AltRight') {
        this.dodgeQueued = true;
      } else if (e.code === 'Space') {
        // Space while aiming performs acrobatic dodge/backflip cleanly!
        if (this.mouseDownRight || this.keys.has('KeyZ')) {
          this.dodgeQueued = true;
        } else {
          this.jumpQueued = true;
        }
      }
      if (e.code === 'KeyE') this.triggerInteract();
      if (e.code === 'KeyQ') this.cameraRig.toggleShoulder();
      if (e.code === 'KeyR') this.combat.startReload();
      if (e.code === 'KeyF') this.toggleFocus();
      if (e.code === 'KeyH') this.triggerBandage();
      if (e.code === 'KeyG') this.triggerDistraction();
      if (e.code === 'Tab' || e.code === 'KeyV') this.triggerScanner();
      if (e.code === 'Digit1') this.switchWeapon('pistols');
      if (e.code === 'Digit2') this.switchWeapon('bow');
      if (e.code === 'Digit3') this.switchWeapon('scattergun');
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      const heldMs = performance.now() - this.shiftDownAt;
      this.shiftIsHeld = false;
      // Short Shift tap (< 180ms) triggers dodge roll cleanly without conflicting with Sprint hold!
      if (heldMs < 180 && this.mode === 'playing') {
        this.dodgeQueued = true;
      }
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.mode !== 'playing' && this.mode !== 'photo') return;
    if (!this.pointerLocked && !this.mouseDownRight && !this.mouseDownLeft) return;
    const sens = 0.0024 * this.save.settings.mouseSensitivity;
    const inv = this.save.settings.invertY ? -1 : 1;
    if (this.mode === 'photo') {
      this.photoYawOffset -= e.movementX * sens;
      return;
    }
    this.cameraRig.yaw -= e.movementX * sens;
    this.cameraRig.pitch = THREE.MathUtils.clamp(
      this.cameraRig.pitch - e.movementY * sens * inv,
      -1.05,
      0.72
    );
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.mode !== 'playing') return;
    this.sound.unlock();
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.fireActiveWeapon();
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    } else if (e.button === 1) {
      e.preventDefault();
      this.toggleFocus();
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimerId) clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDownBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenuBound);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);

    this.clearAmmoPickups();
    this.clearHazards();
    this.pickupGeo.dispose();
    this.pickupMatPistol.dispose();
    this.pickupMatBow.dispose();
    this.pickupMatSG.dispose();
    this.shockwaveGeo.dispose();
    this.debrisRingGeo.dispose();
    this.footprintMesh.geometry.dispose();
    (this.footprintMesh.material as THREE.Material).dispose();

    this.traversal.dispose();
    this.scanner.dispose();
    this.enemies.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.shellMesh.geometry.dispose();
    (this.shellMesh.material as THREE.Material).dispose();
    this.smokePoints.geometry.dispose();
    (this.smokePoints.material as THREE.Material).dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.composer?.dispose();
    this.envRenderTarget?.dispose();
    this.pmrem.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
