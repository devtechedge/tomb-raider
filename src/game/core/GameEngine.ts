import * as THREE from 'three';
import { BallisticsSystem } from './BallisticsSystem';
import { ElementalChemistry } from './ElementalChemistry';
import { BallisticsSystem } from './BallisticsSystem';
import { ElementalChemistry } from './ElementalChemistry';
import { SoundEngine } from '../audio/SoundEngine';
import { CharacterRig } from '../rendering/CharacterRig';
import { createProceduralTextureSet, type ProceduralTextureSet } from '../rendering/TextureFactory';
import { buildWorld, type WorldRefs } from '../rendering/WorldBuilder';
import { loadSaveData, persistSaveData } from '../storage/Persistence';
import { CombatSystem } from '../systems/CombatSystem';
import { EnemyManager } from '../systems/EnemyAI';
import { HazardSystem } from '../systems/HazardSystem';
import { PuzzleSystem } from '../systems/PuzzleSystem';
import { ScannerSystem } from '../systems/ScannerSystem';
import { TraversalSystem } from '../systems/TraversalSystem';
import { VfxManager } from '../systems/VfxManager';
import type {
  ArrowType,
  GameMode,
  GameSettings,
  HudSnapshot,
  InteractionPrompt,
  OutfitPatina,
  RunStats,
  SaveData,
  ScarfFinishId,
  StealthState,
  UpgradeId,
  WeaponId,
  WeakpointScreenMarker,
  ZoneId,
} from '../types';
import { AtmosphereDirector } from './AtmosphereDirector';
import { CameraRig } from './CameraRig';
import { CheckpointManager } from './CheckpointManager';
import { CinematicDirector } from './CinematicDirector';
import { DebrisRigidBodySystem } from './DebrisRigidBodySystem';
import { InputController } from './InputController';
import { ParticlePool } from './ParticlePool';
import { PhysicsWorld } from './Physics';
import { PostFXPipeline, resolveGraphicsTier } from './PostFXPipeline';
import { buildHudSnapshot, buildZoneMapSnapshot } from './HudAssembler';
import { wireEngineCallbacks } from './EngineCallbacks';
import { updateCollectiblesAndInteractions } from './InteractionController';
import { buildFinishRunResult, resetRunSystems } from './RunLifecycleController';
import { runTrapsAndHazards } from './TrapHazardRunner';
import { hasGrappleStrikeTarget, resolveWeaponFire } from './WeaponFireController';
import {
  createExplorationState,
  markExplored,
  type ZoneMapSnapshot,
} from './ZoneMapProjection';
import {
  canContinueFromCheckpoint,
  computeCustomWaypointBearing,
  computeModalFrameDecision,
  isOpaqueModalMode,
  canAffordUpgrade,
  createDefaultSaveData,
  FIXED_DT,
  getCombatMultipliers,
  getUpgradeCost,
  getZoneEnvConfig,
  getZoneFromZ,
  WIND_DIR,
  ZONE_METADATA,
} from './rules';

export type { ZoneMapSnapshot };

export interface PerfStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  activeParticles: number;
  qualityTier: string;
  pixelRatio: number;
  musicState: string;
}

export interface ProjectionFrame {
  cameraYaw: number;
  objectiveBearing: number | null;
  campfireBearing: number | null;
  waypointBearing: number | null;
  prompt: { sx: number; sy: number; visible: boolean } | null;
  weakpoints: WeakpointScreenMarker[];
  weakpointCount: number;
}

// Zero-GC module-level scratch objects
const _proj = new THREE.Vector3();
const _wpPos = new THREE.Vector3();
const _wristPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _tetherFrom = new THREE.Vector3();
const _tetherTo = new THREE.Vector3();
const _tetherDir = new THREE.Vector3();
const _tetherUp = new THREE.Vector3(0, 1, 0);

const TETHER_ORIGINS: [number, number, number][] = [
  [-12.5, 5.5, -134],
  [12.5, 5.5, -134],
  [0, 10.5, -144],
];

/**
 * Thin simulation & rendering orchestrator delegating input, post-FX,
 * particles/decals, and atmosphere/lighting to dedicated core modules.
 */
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

  // Modular core subsystems
  private readonly atmosphere: AtmosphereDirector;
  private readonly postFx: PostFXPipeline;
  private readonly particles: ParticlePool;
  private readonly debris: DebrisRigidBodySystem;
  private readonly ballistics: BallisticsSystem;
  private readonly elemental: ElementalChemistry;
  private readonly ballistics: BallisticsSystem;
  private readonly elemental: ElementalChemistry;
  private readonly vfx: VfxManager;
  private readonly hazards = new HazardSystem();
  private readonly input: InputController;
  private readonly checkpoints = new CheckpointManager();
  private readonly cinematics = new CinematicDirector();
  private readonly exploration = createExplorationState();
  private envMaps: Record<ZoneId, THREE.WebGLRenderTarget> | null = null;
  private smoothedFrameMs = 16.6;

  // 60 FPS RAF projection callback (bypasses ~13 Hz React HUD throttle)
  private onProjectionFrame: ((frame: ProjectionFrame) => void) | null = null;
  private promptWorldPos: THREE.Vector3 | null = new THREE.Vector3();
  private hasPromptWorldPos = false;
  private readonly weakpointPool: WeakpointScreenMarker[] = Array.from({ length: 12 }, () => ({
    id: '',
    x: 0,
    y: 0,
    visible: false,
    critical: false,
  }));
  private campfireBearingAccum = 1;
  private cachedCampfireBearing: number | null = null;

  // Game state
  public save: SaveData;
  private mode: GameMode = 'title';
  private modalOrigin: 'title' | 'paused' | 'playing' = 'title';
  private zone: ZoneId = 'zone1';
  private hp = 100;
  private readonly maxHp = 100;
  private ghostHp = 100;
  private breathSec = 16;
  private readonly maxBreathSec = 16;
  private breathWarnCooldown = 0;
  private damageFlash = 0;
  private damageArc: HudSnapshot['damageArc'] = null;
  private damageArcSeq = 1;
  private splitDeltaSec: number | null = null;
  private shortcutsCut = 0;
  private damageTaken = 0;
  private enemiesDefeated = 0;
  private silentTakedowns = 0;
  private trapKills = 0;
  private pillarStaggers = 0;
  private arrowsRecovered = 0;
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
  private zoneBanner: HudSnapshot['zoneBanner'] = null;
  private zoneBannerTimer = 0;
  private bannerSeq = 1;
  private audioCaption: HudSnapshot['audioCaption'] = null;
  private captionTimer = 0;
  private captionSeq = 1;
  private savePulseId = 0;
  private contextPrompt: HudSnapshot['contextPrompt'] = null;
  private contextPromptTimer = 0;
  private contextSeq = 1;
  private runStats: RunStats | null = null;
  private photoFilter: HudSnapshot['photoFilter'] = 'natural';
  private photoYawOffset = 0;
  private photoFov = 54;
  private photoRoll = 0;
  private photoAperture = 0;
  private photoFocalDist = 12;
  private photoTimeOfDay: number | null = null;
  private photoBokehEnabled = true;
  private activeArrowType: ArrowType = 'standard';
  private customWaypoint: { x: number; z: number } | null = null;
  private wasInWaterPostFx = false;
  private prompt: InteractionPrompt | null = null;
  private currentInteractAction: (() => void) | null = null;
  private bossDorsalActive = false;
  private contextLost = false;
  private modalNeedsRender = true;
  private prevBowPerfectDraw = false;
  private readonly brazierOrigins: { x: number; y: number; z: number }[] = [];

  // Loop lifecycle
  private frameId = 0;
  private isTimerId = false;
  private lastTimestamp = 0;
  private simAccum = 0;
  private totalTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  private readonly handleResizeBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onSaveUpdate: (save: SaveData) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onSaveUpdate = onSaveUpdate;
    this.save = loadSaveData();
    this.sound.setSettings(
      this.save.settings.muted,
      this.save.settings.masterVolume,
      this.save.settings.musicVolume,
      this.save.settings.sfxVolume,
      this.save.settings.ambienceVolume
    );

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
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.save.settings.baseFov, width / height, 0.15, 320);

    // Build textures, world & procedural sky dome FIRST so we can bake it into PMREM
    this.textures = createProceduralTextureSet(this.renderer, this.isSoftwareGl, false);
    this.world = buildWorld(this.physics, this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const bakeZonePmrem = (zone: ZoneId): THREE.WebGLRenderTarget => {
      const cfg = getZoneEnvConfig(zone);
      const envScene = new THREE.Scene();
      const envGeo = new THREE.SphereGeometry(20, 20, 12);
      const envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          topColor: { value: new THREE.Color(cfg.zenith) },
          midColor: { value: new THREE.Color(cfg.horizon) },
          botColor: { value: new THREE.Color(cfg.ground) },
          accentColor: { value: new THREE.Color(cfg.accentColor) },
          accentIntensity: { value: cfg.accentIntensity },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 botColor;
          uniform vec3 accentColor;
          uniform float accentIntensity;
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 col = y > 0.0
              ? mix(midColor, topColor, pow(y, 0.72))
              : mix(midColor, botColor, pow(-y, 0.85));
            float spot = pow(max(0.0, dot(normalize(vDir), normalize(vec3(0.45, 0.55, -0.35)))), 10.0);
            col += accentColor * spot * accentIntensity;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(envGeo, envMat));
      const rt = this.pmrem.fromScene(envScene, 0.04);
      envGeo.dispose();
      envMat.dispose();
      return rt;
    };
    const z1Env = bakeZonePmrem('zone1');
    this.envMaps = this.isSoftwareGl
      ? { zone1: z1Env, zone2: z1Env, zone3: z1Env }
      : { zone1: z1Env, zone2: bakeZonePmrem('zone2'), zone3: bakeZonePmrem('zone3') };
    this.scene.environment = this.envMaps.zone1.texture;
    this.scene.environmentIntensity = getZoneEnvConfig('zone1').environmentIntensity;

    const resolvedTier = resolveGraphicsTier(this.save.settings.graphicsQuality, this.isSoftwareGl);
    this.atmosphere = new AtmosphereDirector(
      this.scene,
      this.isSoftwareGl,
      resolvedTier.shadows,
      resolvedTier.shadowMapSize
    );

    this.postFx = new PostFXPipeline(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      this.isSoftwareGl
    );
    this.postFx.applyQuality(this.save.settings.graphicsQuality, this.atmosphere.sunLight);

    this.character = new CharacterRig(this.textures);
    this.character.applyPatina(this.save.patina ?? 'classic');
    this.character.applyScarfFinish(this.save.scarfFinish ?? 'crimson');
    this.scene.add(this.character.root);

    this.traversal = new TraversalSystem(this.scene);
    this.scanner = new ScannerSystem(this.scene);
    this.enemies = new EnemyManager(this.scene, this.textures);
    this.particles = new ParticlePool(
      this.scene,
      this.textures,
      this.world.smokeOrigins,
      this.world.campfireOrigins,
      this.isSoftwareGl
    );
    this.debris = new DebrisRigidBodySystem(this.scene);
    this.ballistics = new BallisticsSystem(this.scene);
    this.elemental = new ElementalChemistry(this.scene);
    this.debris.spawnBuoyantShard(-5.5, -0.35, -72.0, 0x8d6338, 1.85);
    this.debris.spawnBuoyantShard(5.5, -0.35, -78.0, 0x7e5832, 1.75);
    for (const light of this.world.braziers) {
      this.brazierOrigins.push({ x: light.position.x, y: light.position.y, z: light.position.z });
    }

    this.vfx = new VfxManager(this.scene);

    this.input = new InputController(this.renderer.domElement, {
      getMode: () => this.mode,
      getSettings: () => this.save.settings,
      onStartNewGame: () => this.startNewGame(),
      onEscape: () => this.handleEscape(),
      onTogglePhotoMode: () => this.setMode(this.mode === 'playing' ? 'photo' : 'playing'),
      onPhotoYawDelta: (d) => {
        this.photoYawOffset += d;
      },
      onLookDelta: (dx, dy, source) => {
        const baseScale = source === 'touch' ? 0.0045 : source === 'gamepad' ? 0.008 : 0.0024;
        const sens = baseScale * this.save.settings.mouseSensitivity;
        const inv = this.save.settings.invertY ? -1 : 1;
        this.cameraRig.yaw -= dx * sens;
        this.cameraRig.pitch = THREE.MathUtils.clamp(
          this.cameraRig.pitch - dy * sens * inv,
          -1.05,
          0.72
        );
      },
      onFirePress: () => this.fireActiveWeapon(),
      onToggleFocus: () => this.toggleFocus(),
      onInteract: () => this.triggerInteract(),
      onShoulderSwap: () => this.cameraRig.toggleShoulder(),
      onReload: () => this.triggerReload(),
      onBandage: () => this.triggerBandage(),
      onDistraction: () => this.triggerDistraction(),
      onScanner: () => this.triggerScanner(),
      onSwitchWeapon: (id) => this.switchWeapon(id),
      onRequestPointerLock: () => this.requestPointerLock(),
      onUnlockAudio: () => this.sound.unlock(),
      onUserGesture: () => this.sound.markUserGesture(),
      onOpenMap: () => this.openMap(this.mode === 'map' ? 'playing' : 'playing'),
      onPointerLockChange: () => this.emitHud(),
    });

    this.wireSystemCallbacks();
    this.resetRunState();

    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.mode;
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.showToast('Graphics context interrupted — restoring...', 'warning');
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.modalNeedsRender = true;
      this.postFx.applyQuality(this.save.settings.graphicsQuality, this.atmosphere.sunLight);
      this.showToast('Graphics context restored', 'gold');
    };
    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.onSaveUpdate(this.save);
    this.emitHud();

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private wireSystemCallbacks(): void {
    wireEngineCallbacks({
      getMode: () => this.mode,
      getZone: () => this.zone,
      getHp: () => this.hp,
      getMaxHp: () => this.maxHp,
      getSave: () => this.save,
      getBossDorsalActive: () => this.bossDorsalActive,
      setBossDorsalActive: (v) => { this.bossDorsalActive = v; },
      setHp: (hp) => { this.hp = hp; },
      addDamageTaken: (dmg) => { this.damageTaken += dmg; },
      setDamageFlash: (v) => { this.damageFlash = v; },
      setDamageArc: (angleRad) => { this.damageArc = { angleRad, intensity: 1.0, id: this.damageArcSeq++ }; },
      onEnemyDefeatedStat: (source) => {
        this.enemiesDefeated++;
        if (source === 'stealth') this.silentTakedowns++;
        else if (source === 'trap') this.trapKills++;
      },
      onPillarStaggerStat: () => { this.pillarStaggers++; },
      onCaption: (text, tone) => {
        this.audioCaption = { text, id: this.captionSeq++, tone };
        this.captionTimer = 2.6;
      },
      showToast: (text, tone) => this.showToast(text, tone),
      showContextPrompt: (text, key) => this.showContextPrompt(text, key),
      triggerHaptic: (w, s, ms) => this.triggerHaptic(w, s, ms),
      saveCheckpoint: () => this.saveCheckpoint(),
      respawnAtCheckpoint: () => this.respawnAtCheckpoint(),
      finishDefeat: () => this.finishRun('defeat'),
      sound: this.sound,
      traversal: this.traversal,
      combat: this.combat,
      puzzle: this.puzzle,
      enemies: this.enemies,
      checkpoints: this.checkpoints,
      cinematics: this.cinematics,
      cameraRig: this.cameraRig,
      particles: this.particles,
      debris: this.debris,
      vfx: this.vfx,
      postFx: this.postFx,
      world: this.world,
      physics: this.physics,
    });
  }

  public applyGraphicsQuality(quality: GameSettings['graphicsQuality']): void {
    this.postFx.applyQuality(quality, this.atmosphere.sunLight);
  }

  private saveCheckpoint(): void {
    const { save } = this.checkpoints.save(
      this.save,
      this.zone,
      this.traversal.position,
      this.traversal.yaw,
      this.puzzle
    );
    this.save = save;
    this.savePulseId++;
    this.onSaveUpdate(this.save);
  }

  private respawnAtCheckpoint(): void {
    const cp = this.checkpoints.lastCheckpoint;
    if (!cp) return;
    this.traversal.position.set(cp.x, cp.y + 0.25, cp.z);
    this.traversal.velocity.set(0, 0, 0);
    this.traversal.yaw = cp.yaw;
    this.traversal.activeAnchor = null;
    this.zone = cp.zone;
    this.hp = Math.max(40, Math.round(this.maxHp * 0.75));
    this.ghostHp = this.hp;
    this.damageFlash = 0.45;
    this.puzzle.applyCheckpoint(this.world, this.physics, cp);
    this.cameraRig.resetBehindPlayer(cp.yaw);
    this.character.root.position.copy(this.traversal.position);
    this.character.root.rotation.y = cp.yaw;
    this.cameraRig.updateGameplay(this.camera, this.traversal.position, this.physics, 0.016, {
      aiming: false,
      sprinting: false,
      focusActive: false,
      grappling: false,
      crouching: false,
      photoMode: false,
      photoYawOffset: 0,
      baseFov: this.save.settings.baseFov,
      reducedMotion: this.save.settings.reducedMotion,
    });
    this.updateAtmosphere(0.016);
    this.postFx.render();
    this.showToast('Restored at last checkpoint — puzzle progress preserved', 'gold');
    this.emitHud();
  }

  public fastTravelToCampfire(campfireId: string): boolean {
    if (this.stealthState === 'combat') {
      this.showToast('Cannot fast travel while in combat', 'warning');
      return false;
    }
    if (!this.checkpoints.isCampfireDiscovered(campfireId)) return false;
    const cf = this.world.campfires.find((c) => c.id === campfireId);
    if (!cf) return false;
    const dest = this.checkpoints.buildFastTravelTarget(cf);
    this.traversal.position.set(dest.x, dest.y, dest.z);
    this.traversal.velocity.set(0, 0, 0);
    this.traversal.yaw = dest.yaw;
    this.traversal.activeAnchor = null;
    this.zone = dest.zone;
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.combat.refillAll();
    this.cameraRig.resetBehindPlayer(dest.yaw);
    this.cinematics.triggerFadePulse(0.9);
    this.sound.playChime(523.25);
    this.saveCheckpoint();
    this.showToast(`Fast traveled to ${ZONE_METADATA[dest.zone].subtitle}`, 'gold');
    this.setMode('playing');
    return true;
  }

  public skipCinematic(): void {
    this.cinematics.skip();
  }

  public getPerfStats(): PerfStats {
    const info = this.renderer.info;
    const tier = this.postFx.getActiveTier();
    return {
      fps: this.smoothedFrameMs > 0 ? Math.round(1000 / this.smoothedFrameMs) : 60,
      frameMs: Number(this.smoothedFrameMs.toFixed(1)),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      activeParticles: this.particles.getActiveCount(),
      qualityTier: `${tier.resolved} (${tier.mode})`,
      pixelRatio: Number(tier.pixelRatio.toFixed(2)),
      musicState: this.sound.getMusicState(),
    };
  }

  private clearAmmoPickups(): void {
    this.vfx.clear();
  }

  private clearHazards(): void {
    this.vfx.clear();
    this.particles.reset();
    this.debris.reset();
    this.ballistics.reset();
    this.elemental.reset();
    this.ballistics.reset();
    this.elemental.reset();
  }

  private resetRunState(): void {
    this.zone = 'zone1';
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.breathSec = this.maxBreathSec;
    this.breathWarnCooldown = 0;
    this.damageFlash = 0;
    this.damageArc = null;
    this.splitDeltaSec = null;
    this.shortcutsCut = 0;
    this.damageTaken = 0;
    this.enemiesDefeated = 0;
    this.silentTakedowns = 0;
    this.trapKills = 0;
    this.pillarStaggers = 0;
    this.arrowsRecovered = 0;
    this.inCover = false;
    this.stealthState = 'clear';
    this.elapsedSec = 0;
    this.zoneSplits = { zone1: null, zone2: null, zone3: null };
    this.runStats = null;
    this.photoYawOffset = 0;
    this.customWaypoint = null;
    this.wasInWaterPostFx = false;
    this.prompt = null;
    this.currentInteractAction = null;
    this.bossDorsalActive = false;
    resetRunSystems({
      world: this.world,
      physics: this.physics,
      traversal: this.traversal,
      cameraRig: this.cameraRig,
      puzzle: this.puzzle,
      combat: this.combat,
      enemies: this.enemies,
      checkpoints: this.checkpoints,
      cinematics: this.cinematics,
      exploration: this.exploration,
      save: this.save,
      clearEffects: () => {
        this.clearAmmoPickups();
        this.clearHazards();
      },
    });
  }

  public startNewGame(fromGesture = true): void {
    if (fromGesture) {
      this.sound.markUserGesture();
      this.sound.unlock();
    }
    this.sound.playUiChime();
    this.sound.setPaused(false);
    this.resetRunState();
    this.setMode('playing');
    this.input.clearTransient();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.showZoneBanner('zone1');
    this.saveCheckpoint();
  }

  public continueFromSavedCheckpoint(fromGesture = true): boolean {
    if (!canContinueFromCheckpoint(this.save) || !this.save.checkpoint) {
      return false;
    }
    if (fromGesture) {
      this.sound.markUserGesture();
      this.sound.unlock();
    }
    this.sound.playUiChime();
    this.sound.setPaused(false);
    const savedCp = this.save.checkpoint;
    this.resetRunState();
    this.checkpoints.lastCheckpoint = savedCp;
    this.respawnAtCheckpoint();
    this.setMode('playing');
    this.input.clearTransient();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.showZoneBanner(savedCp.zone);
    return true;
  }

  public reloadLastCheckpoint(): void {
    if (!this.checkpoints.canReload(this.save.settings.ngPlus.oneLife)) return;
    this.respawnAtCheckpoint();
    this.setMode('playing');
  }

  public openSettings(origin: 'title' | 'paused' | 'playing'): void {
    this.modalOrigin = origin;
    this.setMode('settings');
  }

  public openRelics(origin: 'title' | 'paused' | 'playing'): void {
    this.modalOrigin = origin;
    this.setMode('relics');
  }

  public openMap(origin: 'title' | 'paused' | 'playing'): void {
    if (this.mode === 'map') {
      this.closeModal();
      return;
    }
    this.modalOrigin = origin;
    this.setMode('map');
  }

  public getMapSnapshot(): ZoneMapSnapshot {
    return buildZoneMapSnapshot({
      zone: this.zone,
      traversal: this.traversal,
      stealthState: this.stealthState,
      scanner: this.scanner,
      puzzle: this.puzzle,
      world: this.world,
      exploration: this.exploration,
      checkpoints: this.checkpoints,
      save: this.save,
      shortcutsCut: this.shortcutsCut,
    });
  }

  public closeModal(): void {
    this.setMode(this.modalOrigin);
  }

  private handleEscape(): void {
    if (this.cinematics.isActive()) {
      this.cinematics.skip();
      return;
    }
    if (this.mode === 'playing') {
      this.setMode('paused');
    } else if (this.mode === 'settings' || this.mode === 'relics' || this.mode === 'map') {
      this.closeModal();
    } else if (this.mode === 'paused' || this.mode === 'campfire' || this.mode === 'photo') {
      this.setMode('playing');
    }
  }

  public setMode(next: GameMode): void {
    if (
      (next === 'settings' || next === 'relics' || next === 'map') &&
      this.mode !== next &&
      this.mode !== 'settings' &&
      this.mode !== 'relics' &&
      this.mode !== 'map'
    ) {
      this.modalOrigin = this.mode === 'title' ? 'title' : this.mode === 'paused' ? 'paused' : 'playing';
    }
    if (isOpaqueModalMode(next) || isOpaqueModalMode(this.mode)) {
      this.modalNeedsRender = true;
      this.lastTimestamp = performance.now();
      this.simAccum = 0;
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
    this.sound.setPaused(next === 'paused' || next === 'settings' || next === 'relics' || next === 'map');
    if (next !== 'playing') {
      this.input.clearTransient();
      this.input.exitPointerLockIfNeeded();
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
    this.sound.setSettings(
      this.save.settings.muted,
      this.save.settings.masterVolume,
      this.save.settings.musicVolume,
      this.save.settings.sfxVolume,
      this.save.settings.ambienceVolume
    );
    this.applyGraphicsQuality(this.save.settings.graphicsQuality);
    persistSaveData(this.save);
    this.savePulseId++;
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
      this.postFx.render();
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
    this.savePulseId++;
    this.onSaveUpdate(this.save);
    this.sound.playChime(659.25);
    this.showToast('Field upgrade crafted.', 'gold');
    this.emitHud();
  }

  public setPhotoFilter(filter: HudSnapshot['photoFilter']): void {
    this.photoFilter = filter;
    this.emitHud();
  }

  public setPhotoFov(fov: number): void {
    this.photoFov = THREE.MathUtils.clamp(fov, 28, 95);
  }

  public setPhotoRoll(rollDeg: number): void {
    this.photoRoll = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(rollDeg, -25, 25));
  }

  public setPhotoAperture(aperture: number): void {
    this.photoAperture = THREE.MathUtils.clamp(aperture, 0, 1);
  }

  public setPhotoFocalDist(dist: number): void {
    this.photoFocalDist = THREE.MathUtils.clamp(dist, 2, 48);
  }

  public setPhotoTimeOfDay(angleRad: number | null): void {
    this.photoTimeOfDay = angleRad === null ? null : THREE.MathUtils.clamp(angleRad, -1.2, 1.2);
  }

  public setPhotoBokehEnabled(enabled: boolean): void {
    this.photoBokehEnabled = enabled;
  }

  public cycleArrowType(): void {
    const order: ArrowType[] = ['standard', 'fire', 'emp'];
    const idx = order.indexOf(this.activeArrowType);
    this.activeArrowType = order[(idx + 1) % order.length];
    this.sound.playWeaponSwap();
    const label = this.activeArrowType === 'fire' ? 'Fire Arrows' : this.activeArrowType === 'emp' ? 'EMP Shock Arrows' : 'Broadhead Arrows';
    this.showToast(`${label} armed`, this.activeArrowType === 'fire' ? 'warning' : 'gold');
    this.emitHud();
  }

  public setPatina(patina: OutfitPatina): void {
    this.save = { ...this.save, patina };
    this.character.applyPatina(patina);
    persistSaveData(this.save);
    this.savePulseId++;
    this.onSaveUpdate(this.save);
    this.sound.playUiChime();
    this.emitHud();
  }

  public setScarfFinish(scarfFinish: ScarfFinishId): void {
    this.save = { ...this.save, scarfFinish };
    this.character.applyScarfFinish(scarfFinish);
    persistSaveData(this.save);
    this.savePulseId++;
    this.onSaveUpdate(this.save);
    this.sound.playUiChime();
    this.emitHud();
  }

  public resupplyAtCampfire(): void {
    this.combat.refillAll();
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.sound.playChime(523.25);
    this.showToast('Health, ammo & bandages restocked.', 'gold');
    this.emitHud();
  }

  public setCustomWaypoint(wp: { x: number; z: number } | null): void {
    this.customWaypoint = wp;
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
    this.currentInteractAction?.();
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
    this.cameraRig.getAimForward(_camDir);
    const tx = this.traversal.position.x + _camDir.x * 11;
    const tz = this.traversal.position.z + _camDir.z * 11;
    this.particles.spawnBurst(tx, this.traversal.position.y + 0.15, tz, 9, 3.6, 0xd4c29a);
    this.sound.playFootstep('sandstone', 0.9);
    this.enemies.notifySound(tx, tz, 16, this.zone);
    this.showToast('Pebble tossed — guards alerted', 'neutral');
    this.emitHud();
  }

  public setProjectionCallback(cb: ((frame: ProjectionFrame) => void) | null): void {
    this.onProjectionFrame = cb;
  }

  public touchMove(dx: number, dz: number): void {
    this.input.touchMove(dx, dz);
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
    action: 'jump' | 'dodge' | 'fire' | 'scan' | 'interact' | 'focus' | 'reload' | 'crouch' | 'heal'
  ): void {
    this.sound.markUserGesture();
    this.sound.unlock();
    if (action === 'jump') this.input.queueJump();
    if (action === 'dodge') this.input.queueDodge();
    if (action === 'fire') this.fireActiveWeapon();
    if (action === 'scan') this.triggerScanner();
    if (action === 'interact') this.triggerInteract();
    if (action === 'focus') this.toggleFocus();
    if (action === 'reload') this.triggerReload();
    if (action === 'crouch') this.input.toggleTouchCrouch();
    if (action === 'heal') this.triggerBandage();
  }

  private triggerHaptic(weak: number, strong: number, durationMs: number): void {
    if (this.save.settings.reducedMotion) return;
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i] as (Gamepad & { vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<void> } }) | null;
        if (pad?.connected && typeof pad.vibrationActuator?.playEffect === 'function') {
          void pad.vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude: weak,
            strongMagnitude: strong,
          });
          break;
        }
      }
    } catch {
      // Ignore browsers without vibrationActuator permission
    }
  }

  private showToast(text: string, tone: 'neutral' | 'gold' | 'warning' = 'neutral'): void {
    this.toast = { text, id: this.toastSeq++, tone };
    this.toastTimer = 3.6;
  }

  private showZoneBanner(zone: ZoneId): void {
    const meta = ZONE_METADATA[zone];
    this.zoneBanner = { title: meta.title, subtitle: meta.subtitle, id: this.bannerSeq++ };
    this.zoneBannerTimer = 3.4;
  }

  private showContextPrompt(text: string, key?: string): void {
    this.contextPrompt = { text, key, id: this.contextSeq++ };
    this.contextPromptTimer = 2.8;
  }

  private fireActiveWeapon(): void {
    if (this.mode !== 'playing') return;
    if (this.cinematics.isActive()) this.cinematics.skip();
    resolveWeaponFire({
      zone: this.zone,
      save: this.save,
      isAiming: this.input.isAiming(),
      camera: this.camera,
      cameraRig: this.cameraRig,
      combat: this.combat,
      character: this.character,
      traversal: this.traversal,
      particles: this.particles,
      physics: this.physics,
      world: this.world,
      enemies: this.enemies,
      puzzle: this.puzzle,
      sound: this.sound,
      showToast: (text, tone) => this.showToast(text, tone),
      triggerHaptic: (w, s, ms) => this.triggerHaptic(w, s, ms),
      onShortcutCut: () => {
        this.shortcutsCut++;
      },
      onHitPulse: (strength) => this.postFx.triggerHitPulse(strength),
      activeArrowType: this.activeArrowType,
      onArmorDebris: (x, y, z, colorHex, count) => this.debris.spawnCluster(x, y, z, count, colorHex, 6.2, 0.95),
    });
  }

  private finishRun(outcome: 'victory' | 'defeat'): void {
    const result = buildFinishRunResult({
      outcome,
      save: this.save,
      elapsedSec: this.elapsedSec,
      damageTaken: this.damageTaken,
      enemiesDefeated: this.enemiesDefeated,
      maxFocusCombo: this.combat.maxFocusCombo,
      highestZone: this.zone,
      bossHpRemainingPct: this.enemies.getBossHpPct(),
      zoneSplits: this.zoneSplits,
      silentTakedowns: this.silentTakedowns,
      trapKills: this.trapKills,
      pillarStaggers: this.pillarStaggers,
      arrowsRecovered: this.arrowsRecovered,
    });
    this.save = result.save;
    this.runStats = result.runStats;
    if (result.splitDeltaSec !== null) {
      this.splitDeltaSec = result.splitDeltaSec;
    }
    if (outcome === 'victory') {
      this.sound.playChime(783.99);
    } else if (this.save.settings.ngPlus.oneLife) {
      this.showToast('One-Life failed — descent reset to Zone 1.', 'warning');
    }
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);
    this.setMode('gameover');
  }

  private updateCollectiblesAndInteractions(dt: number, crouching: boolean): void {
    const res = updateCollectiblesAndInteractions({
      dt,
      totalTime: this.totalTime,
      crouching,
      zone: this.zone,
      hp: this.hp,
      maxHp: this.maxHp,
      save: this.save,
      camera: this.camera,
      cameraRig: this.cameraRig,
      world: this.world,
      physics: this.physics,
      traversal: this.traversal,
      puzzle: this.puzzle,
      combat: this.combat,
      enemies: this.enemies,
      checkpoints: this.checkpoints,
      particles: this.particles,
      postFx: this.postFx,
      sound: this.sound,
      persistAndNotify: (nextSave) => {
        this.save = nextSave;
        persistSaveData(this.save);
        this.savePulseId++;
        this.onSaveUpdate(this.save);
      },
      saveCheckpoint: () => this.saveCheckpoint(),
      setModeCampfire: () => this.setMode('campfire'),
      setHp: (hp) => {
        this.hp = hp;
        if (hp > this.ghostHp) this.ghostHp = hp;
      },
      setBossDorsalActive: (v) => { this.bossDorsalActive = v; },
      finishVictory: () => this.finishRun('victory'),
      showToast: (text, tone) => this.showToast(text, tone),
    });
    this.prompt = res.prompt;
    this.currentInteractAction = res.action;
    if (res.promptWorldPos && this.promptWorldPos) {
      this.promptWorldPos.copy(res.promptWorldPos);
      this.hasPromptWorldPos = true;
    } else {
      this.hasPromptWorldPos = false;
    }
  }

  private updateSentinelTethers(): void {
    if (!this.world.sentinelTethers) return;
    const boss = this.enemies.enemies.find((e) => e.kind === 'sentinel');
    const alive = boss && boss.state !== 'dead';
    for (let i = 0; i < this.world.sentinelTethers.length; i++) {
      const tm = this.world.sentinelTethers[i];
      const ringAligned = this.puzzle.zone3RingsAligned[i];
      tm.visible = Boolean(alive && !ringAligned);
      if (!tm.visible || !boss) continue;
      const [ox, oy, oz] = TETHER_ORIGINS[i] ?? [0, 8, -134];
      _tetherFrom.set(ox, oy, oz);
      _tetherTo.set(boss.position.x, boss.position.y + 3.6, boss.position.z);
      const len = Math.max(0.5, _tetherFrom.distanceTo(_tetherTo));
      tm.position.lerpVectors(_tetherFrom, _tetherTo, 0.5);
      tm.scale.set(1, len, 1);
      _tetherDir.subVectors(_tetherTo, _tetherFrom).normalize();
      tm.quaternion.setFromUnitVectors(_tetherUp, _tetherDir);
      (tm.material as THREE.MeshBasicMaterial).opacity =
        0.18 + Math.sin(this.totalTime * 6 + i * 2) * 0.08;
    }
  }

  private updateAtmosphere(dt: number): void {
    const newZone = getZoneFromZ(this.traversal.position.z);
    if (newZone !== this.zone) {
      this.zone = newZone;
      if (this.zone === 'zone2' && this.zoneSplits.zone1 === null) {
        this.zoneSplits.zone1 = this.elapsedSec;
        const prev = this.save.bestSplits.zone1;
        this.splitDeltaSec = prev !== null ? this.elapsedSec - prev : null;
        if (prev === null || this.elapsedSec < prev) {
          this.save.bestSplits.zone1 = this.elapsedSec;
        }
        this.save.highestZone = this.save.highestZone === 'zone3' ? 'zone3' : 'zone2';
        this.showZoneBanner('zone2');
        this.saveCheckpoint();
      } else if (this.zone === 'zone3' && this.zoneSplits.zone2 === null) {
        this.zoneSplits.zone2 = this.elapsedSec;
        const prev = this.save.bestSplits.zone2;
        this.splitDeltaSec = prev !== null ? this.elapsedSec - prev : null;
        if (prev === null || this.elapsedSec < prev) {
          this.save.bestSplits.zone2 = this.elapsedSec;
        }
        this.save.highestZone = 'zone3';
        this.showZoneBanner('zone3');
        this.saveCheckpoint();
      }
    }

    const underwater = this.traversal.inWater && this.traversal.waterDepth > 0.72;
    if (this.wasInWaterPostFx && !underwater) {
      this.postFx.triggerWetLens(0.85);
    }
    this.wasInWaterPostFx = underwater;
    const liveWaterY = this.physics.waterVolumes[0]?.surfaceY ?? -0.25;
    this.atmosphere.update(dt, this.totalTime, {
      zone: this.zone,
      darkness: this.save.settings.ngPlus.darknessDescent,
      underwater,
      scene: this.scene,
      renderer: this.renderer,
      camera: this.camera,
      cameraYaw: this.cameraRig.yaw,
      playerPos: this.traversal.position,
      world: this.world,
      envMaps: this.envMaps,
      astrolabeGlow: this.puzzle.zone3RingsAligned.filter(Boolean).length / 3,
      waterLevelY: liveWaterY,
      dryness: this.puzzle.zone2WaterLow ? 0.65 : 0,
      timeOfDayOverride: this.mode === 'photo' ? this.photoTimeOfDay : null,
    });

    this.particles.updateAmbientPlumes(dt, this.totalTime);
    this.updateSentinelTethers();

    this.postFx.update(dt, {
      focusActive: this.combat.focusActive,
      hp: this.hp,
      damageFlash: this.damageFlash,
      totalTime: this.totalTime,
      reducedMotion: this.save.settings.reducedMotion,
      underwater,
      photoMode: this.mode === 'photo',
      photoFilter: this.photoFilter,
      aiming: this.input.isAiming(),
      photoAperture: this.photoAperture,
      photoFocalDist: this.photoFocalDist,
      photoBokehEnabled: this.photoBokehEnabled,
      sunShafts: this.zone === 'zone1' ? 0.85 : 0,
      sunPosition: this.atmosphere.sunLight.position,
    });
  }

  private updateTrapsAndHazards(dt: number, isCrouching: boolean): void {
    runTrapsAndHazards({
      dt,
      totalTime: this.totalTime,
      zone: this.zone,
      mode: this.mode,
      isCrouching,
      hazards: this.hazards,
      vfx: this.vfx,
      world: this.world,
      physics: this.physics,
      traversal: this.traversal,
      enemies: this.enemies,
      combat: this.combat,
      cameraRig: this.cameraRig,
      particles: this.particles,
      sound: this.sound,
      showToast: (text, tone) => this.showToast(text, tone),
      onArrowRecovered: (amount) => { this.arrowsRecovered += amount; },
    });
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
    if (this.combat.focusActive || this.input.isAiming()) {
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

    const objZ = this.zone === 'zone1' ? -38 : this.zone === 'zone2' ? -96 : -156;
    const objectiveBearing = Math.atan2(0 - p.x, -(objZ - p.z));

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

    const waypointBearing = this.customWaypoint
      ? Math.atan2(this.customWaypoint.x - p.x, -(this.customWaypoint.z - p.z))
      : null;

    this.onProjectionFrame({
      cameraYaw: this.cameraRig.yaw,
      objectiveBearing,
      campfireBearing: this.cachedCampfireBearing,
      waypointBearing,
      prompt: promptProj,
      weakpoints: this.weakpointPool,
      weakpointCount,
    });
  }

  private stepSimulation(realDt: number): void {
    this.totalTime += realDt;
    this.ghostHp = THREE.MathUtils.damp(this.ghostHp, this.hp, 4.5, realDt);
    this.damageFlash = Math.max(0, this.damageFlash - realDt * 2.2);
    if (this.damageArc) {
      const nextInt = this.damageArc.intensity - realDt * 1.45;
      this.damageArc = nextInt > 0.02 ? { ...this.damageArc, intensity: nextInt } : null;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= realDt;
      if (this.toastTimer <= 0) this.toast = null;
    }
    if (this.zoneBannerTimer > 0) {
      this.zoneBannerTimer -= realDt;
      if (this.zoneBannerTimer <= 0) this.zoneBanner = null;
    }
    if (this.captionTimer > 0) {
      this.captionTimer -= realDt;
      if (this.captionTimer <= 0) this.audioCaption = null;
    }
    if (this.contextPromptTimer > 0) {
      this.contextPromptTimer -= realDt;
      if (this.contextPromptTimer <= 0) this.contextPrompt = null;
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
        photoFov: this.photoFov,
        photoRoll: this.photoRoll,
        baseFov: this.save.settings.baseFov,
        reducedMotion: this.save.settings.reducedMotion,
      });
      this.updateAtmosphere(realDt);
      return;
    }

    if (this.mode !== 'playing') return;

    this.elapsedSec += realDt;
    this.combat.update(realDt, this.save.upgrades, this.input.isAiming());
    const bowPerfectNow = this.combat.isBowPerfectDraw();
    if (bowPerfectNow && !this.prevBowPerfectDraw) {
      this.sound.playBowSweetSpotTick();
    }
    this.prevBowPerfectDraw = bowPerfectNow;
    markExplored(this.exploration, this.traversal.position.x, this.traversal.position.z, 16);

    if (this.combat.hitstopTimer > 0) {
      this.particles.updateParticles(realDt * 0.25);
      return;
    }

    const timeScale = this.combat.focusActive ? 0.3 : 1.0;
    const simDt = realDt * timeScale;
    const frameInput = this.input.consumeFrameInput(realDt);

    this.character.getLeftWristWorldPosition(_wristPos);

    this.traversal.update(
      simDt,
      {
        moveX: frameInput.moveX,
        moveZ: frameInput.moveZ,
        sprint: frameInput.sprint,
        crouch: frameInput.crouch,
        jumpPressed: frameInput.jumpPressed,
        jumpHeld: frameInput.jumpHeld,
        dodgePressed: frameInput.dodgePressed,
        aiming: frameInput.aiming,
        cameraYaw: this.cameraRig.yaw,
      },
      this.physics,
      this.save.upgrades.grappleRange * 0.14,
      _wristPos
    );

    if (frameInput.fireHeld) {
      this.fireActiveWeapon();
    }

    this.puzzle.update(simDt, this.traversal.position, this.world, this.physics);
    this.scanner.update(
      realDt,
      this.world,
      this.save.settings.puzzleDifficulty,
      this.save.settings.highContrastScanner
    );

    this.inCover = false;
    const px = this.traversal.position.x;
    const pz = this.traversal.position.z;
    for (const rc of this.world.reedCoverSpots) {
      if (Math.hypot(px - rc.x, pz - rc.z) <= rc.radius && frameInput.crouch) {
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
        crouching: frameInput.crouch,
        inCover: this.inCover,
        darkness: this.save.settings.ngPlus.darknessDescent,
        cameraPos: this.camera.position,
        destructiblePillars: this.world.destructiblePillars,
        gate1Open: this.puzzle.zone1GateOpen,
        gate2Open: this.puzzle.zone2Solved,
      }
    );
    this.stealthState = this.enemies.getStealthState(this.zone);

    const enclosure = this.physics.queryOverheadEnclosure(
      this.traversal.position.x,
      this.traversal.position.y + 1.4,
      this.traversal.position.z
    );
    const underwater = this.traversal.inWater && this.traversal.waterDepth > 0.72;
    if (underwater) {
      this.breathSec = Math.max(0, this.breathSec - realDt);
      this.breathWarnCooldown = Math.max(0, this.breathWarnCooldown - realDt);
      if (this.breathSec / this.maxBreathSec < 0.35 && this.breathWarnCooldown <= 0) {
        this.sound.playBreathWarning();
        this.breathWarnCooldown = 2.6;
      }
      if (this.breathSec <= 0) {
        this.hp = Math.max(0, this.hp - realDt * 9);
        this.damageTaken += realDt * 9;
        if (this.hp <= 0) this.finishRun('defeat');
      }
    } else {
      this.breathSec = Math.min(this.maxBreathSec, this.breathSec + realDt * 4.5);
    }

    const bossEntity = this.zone === 'zone3' ? this.enemies.getBossHud() : null;
    const bossPhase: 0 | 1 | 2 | 3 = bossEntity
      ? (Math.min(3, Math.max(1, bossEntity.phase)) as 1 | 2 | 3)
      : 0;
    this.sound.updateAtmosphere(this.zone, combatLevel, enclosure, realDt, underwater, bossPhase);
    this.sound.updateSpatialAmbience(
      this.traversal.position,
      this.zone,
      this.world.campfireOrigins,
      this.brazierOrigins,
      this.puzzle.zone2WaterLow,
      bossPhase,
      realDt
    );
    this.camera.getWorldDirection(_camDir);
    this.sound.updateListener(this.camera.position, _camDir);

    this.updateTrapsAndHazards(simDt, frameInput.crouch);
    this.updateCollectiblesAndInteractions(simDt, frameInput.crouch);
    this.particles.updateParticles(simDt);
    this.particles.updateShellCasings(realDt);
    this.particles.updateFootprints(realDt, this.traversal.inWater);
    const waterY = this.physics.waterVolumes[0]?.surfaceY ?? -0.25;
    this.debris.update(simDt, this.physics, waterY);
    this.ballistics.updateWind(this.totalTime, this.zone);
    this.ballistics.updatePreview(
      this.mode === 'playing' && this.combat.activeWeapon === 'bow' && this.input.isAiming() && this.combat.bowCharge > 0.08,
      { x: this.traversal.position.x, y: this.traversal.position.y + 1.48, z: this.traversal.position.z },
      _camDir,
      this.combat.bowCharge,
      this.activeArrowType
    );
    this.ballistics.update(simDt, this.physics);
    this.elemental.update(simDt, this.totalTime);
    this.updateAtmosphere(realDt);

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

    // Analytic Foot IK left/right ground probes (only when grounded)
    let leftFootHitY: number | null = null;
    let rightFootHitY: number | null = null;
    if (this.traversal.grounded) {
      const cosY = Math.cos(this.traversal.yaw);
      const sinY = Math.sin(this.traversal.yaw);
      const lx = this.traversal.position.x - cosY * 0.14;
      const lz = this.traversal.position.z + sinY * 0.14;
      const rx = this.traversal.position.x + cosY * 0.14;
      const rz = this.traversal.position.z - sinY * 0.14;
      const ld = this.physics.raycastWallDistance(lx, this.traversal.position.y + 0.45, lz, 0, -1, 0, 0.95);
      const rd = this.physics.raycastWallDistance(rx, this.traversal.position.y + 0.45, rz, 0, -1, 0, 0.95);
      leftFootHitY = ld < 0.95 ? this.traversal.position.y + 0.45 - ld : null;
      rightFootHitY = rd < 0.95 ? this.traversal.position.y + 0.45 - rd : null;
    }

    const hSpeed = Math.hypot(this.traversal.velocity.x, this.traversal.velocity.z);
    this.character.root.position.copy(this.traversal.position);
    this.character.root.rotation.y = this.traversal.yaw;
    this.character.update(
      simDt,
      this.totalTime,
      this.traversal.state,
      hSpeed,
      frameInput.aiming,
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
        leftFootHitY,
        rightFootHitY,
        baseGroundY: this.traversal.position.y,
        exhausted: this.traversal.staminaExhausted,
        bowCharge: this.combat.bowCharge,
        bowReserve: this.combat.weapons.bow.reserve,
        scannerCooldownPct: this.scanner.getCooldownPct(),
        slopePitch:
          leftFootHitY !== null && rightFootHitY !== null
            ? (leftFootHitY - rightFootHitY) * 0.25
            : 0,
      }
    );

    this.cameraRig.updateGameplay(this.camera, this.traversal.position, this.physics, realDt, {
      aiming: frameInput.aiming,
      sprinting: this.traversal.state === 'sprint',
      focusActive: this.combat.focusActive,
      grappling: this.traversal.state === 'grapple_swing',
      crouching: frameInput.crouch,
      photoMode: false,
      photoYawOffset: 0,
      baseFov: this.save.settings.baseFov,
      reducedMotion: this.save.settings.reducedMotion,
    });
    this.cinematics.update(realDt, this.camera, this.save.settings.reducedMotion);
  }

  private emitHud(): void {
    const weakpoints: WeakpointScreenMarker[] = [];
    if (this.mode === 'playing' && (this.combat.focusActive || this.input.isAiming())) {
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

    const grappleStrikeTarget =
      this.mode === 'playing'
        ? hasGrappleStrikeTarget(
            this.camera,
            this.cameraRig,
            this.traversal.position,
            this.enemies,
            this.zone
          )
        : false;

    this.onHudUpdate(
      buildHudSnapshot({
        mode: this.mode,
        zone: this.zone,
        hp: this.hp,
        maxHp: this.maxHp,
        ghostHp: this.ghostHp,
        combat: this.combat,
        traversal: this.traversal,
        scanner: this.scanner,
        puzzle: this.puzzle,
        enemies: this.enemies,
        checkpoints: this.checkpoints,
        save: this.save,
        aiming: this.input.isAiming(),
        pointerLocked: this.input.pointerLocked,
        elapsedSec: this.elapsedSec,
        zoneSplits: this.zoneSplits,
        prompt: this.prompt,
        toast: this.toast,
        damageFlash: this.damageFlash,
        photoFilter: this.photoFilter,
        weakpoints,
        runStats: this.runStats,
        modalOrigin: this.modalOrigin,
        zoneBanner: this.zoneBanner,
        audioCaption: this.audioCaption,
        savePulseId: this.savePulseId,
        contextPrompt: this.contextPrompt,
        stealthState: this.stealthState,
        inCover: this.inCover,
        silentTakedowns: this.silentTakedowns,
        trapKills: this.trapKills,
        pillarStaggers: this.pillarStaggers,
        breathSec: this.breathSec,
        maxBreathSec: this.maxBreathSec,
        damageArc: this.damageArc,
        cameraYaw: this.cameraRig.yaw,
        splitDeltaSec: this.splitDeltaSec,
        shortcutsCut: this.shortcutsCut,
        grappleStrikeTarget,
        cinematicActive: this.cinematics.isActive(),
        activeArrowType: this.activeArrowType,
        waypointBearingRad: computeCustomWaypointBearing(
          this.traversal.position,
          this.cameraRig.yaw,
          this.customWaypoint
        ),
      })
    );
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
    const decision = computeModalFrameDecision(
      this.mode,
      this.modalNeedsRender,
      (now - this.lastTimestamp) / 1000
    );
    const rawDt = decision.clampedDt;
    this.lastTimestamp = now;
    this.modalNeedsRender = decision.nextModalNeedsRender;

    if (!this.contextLost) {
      if (decision.shouldSimulate) {
        this.simAccum += rawDt;
        while (this.simAccum >= FIXED_DT) {
          this.stepSimulation(FIXED_DT);
          this.simAccum -= FIXED_DT;
        }
      }

      if (decision.shouldRender) {
        this.postFx.render();
        if (decision.shouldSimulate) {
          this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + rawDt * 1000 * 0.1;
          this.postFx.recordFrameMs(rawDt * 1000);
          this.emitProjectionFrame();
        }
      }
    }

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
    this.postFx.resize(w, h);
    this.modalNeedsRender = true;
    if (!this.disposed) {
      this.postFx.render();
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimerId) clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.input.dispose();
    this.vfx.dispose();

    this.particles.dispose();
    this.debris.dispose();
    this.ballistics.dispose();
    this.elemental.dispose();
    this.ballistics.dispose();
    this.elemental.dispose();
    this.traversal.dispose();
    this.scanner.dispose();
    this.enemies.dispose();
    this.character.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.postFx.dispose();
    if (this.envMaps) {
      const uniqueTargets = new Set<THREE.WebGLRenderTarget>([
        this.envMaps.zone1,
        this.envMaps.zone2,
        this.envMaps.zone3,
      ]);
      for (const rt of uniqueTargets) rt.dispose();
      this.envMaps = null;
    }
    this.pmrem.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
