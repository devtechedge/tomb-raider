import * as THREE from 'three';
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
import { AtmosphereDirector } from './AtmosphereDirector';
import { CameraRig } from './CameraRig';
import { CheckpointManager } from './CheckpointManager';
import { CinematicDirector } from './CinematicDirector';
import { InputController } from './InputController';
import { ParticlePool } from './ParticlePool';
import { PhysicsWorld } from './Physics';
import { PostFXPipeline, resolveGraphicsTier } from './PostFXPipeline';
import {
  createExplorationState,
  getExploredIndices,
  getExploredPercent,
  isPositionDiscovered,
  markExplored,
  resetExplorationState,
  type ZoneMapSnapshot,
} from './ZoneMapProjection';
import {
  BANDAGE_HEAL_AMOUNT,
  calculateMasteryMedal,
  canAffordUpgrade,
  CHRONICLE_RELICS,
  createDefaultSaveData,
  FIXED_DT,
  getCombatMultipliers,
  getUpgradeCost,
  getZoneEnvConfig,
  getZoneFromZ,
  medalRank,
  ORRERY_SHARDS,
  raySphereIntersect,
  TOTAL_RELICS,
  TOTAL_SHARDS,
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
  prompt: { sx: number; sy: number; visible: boolean } | null;
  weakpoints: WeakpointScreenMarker[];
  weakpointCount: number;
}

// Zero-GC module-level scratch objects
const _aimDir = new THREE.Vector3();
const _shotOrigin = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _wpPos = new THREE.Vector3();
const _wristPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _tetherFrom = new THREE.Vector3();
const _tetherTo = new THREE.Vector3();
const _tetherDir = new THREE.Vector3();
const _tetherUp = new THREE.Vector3(0, 1, 0);
const _hurtSrc = new THREE.Vector3();

const TETHER_ORIGINS: [number, number, number][] = [
  [-12.5, 5.5, -134],
  [12.5, 5.5, -134],
  [0, 10.5, -144],
];

const _cinGateCam = new THREE.Vector3(6.5, 5.2, -32);
const _cinGateLook = new THREE.Vector3(0, 3.2, -43);
const _cinDrainCam = new THREE.Vector3(14, 4.8, -56);
const _cinDrainLook = new THREE.Vector3(0, -1.8, -76);
const _cinAstroCam = new THREE.Vector3(18, 9.5, -118);
const _cinAstroLook = new THREE.Vector3(0, 3.8, -140);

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
  private prompt: InteractionPrompt | null = null;
  private currentInteractAction: (() => void) | null = null;
  private bossDorsalActive = false;
  private contextLost = false;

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
    this.sound.onCaption = (text, tone) => {
      if (!this.save.settings.audioCaptions) return;
      this.audioCaption = { text, id: this.captionSeq++, tone };
      this.captionTimer = 2.6;
    };

    this.traversal.onFootstep = (surface, intensity) => {
      this.sound.playFootstep(surface, intensity);
      const p = this.traversal.position;
      if (surface === 'water') {
        this.particles.spawnBurst(p.x, p.y + 0.15, p.z, 5, 3.2, 0xa6e8eb);
      } else if (this.traversal.state === 'sprint') {
        this.particles.spawnBurst(p.x, p.y + 0.08, p.z, 3, 2.2, surface === 'basalt' ? 0x6f675f : 0xcab084);
        this.enemies.notifySound(p.x, p.z, 11.5, this.zone);
      }
      if (this.particles.hasWetBoots() && !this.traversal.inWater && this.traversal.grounded) {
        this.particles.spawnWetFootprint(p.x, p.y + 0.025, p.z, this.traversal.yaw);
      }
    };
    this.traversal.onLand = (impactSpeed, surface) => {
      this.sound.playFootstep(surface, Math.min(1.5, impactSpeed / 6));
      this.cameraRig.triggerLandingDip(Math.min(0.4, impactSpeed * 0.032));
      this.particles.spawnBurst(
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
    this.traversal.onLedgeGrab = () => {
      this.sound.playLedgeGrab();
      this.showContextPrompt('Press Space to mantle ledge', 'Space');
    };
    this.traversal.onExhausted = () => {
      this.sound.playExhaustionBreath();
    };
    this.traversal.onWaterSplash = (intensity) => {
      this.sound.playWaterSplash(intensity);
      const u = this.world.waterMat.uniforms;
      u.uSplashPos.value.set(this.traversal.position.x, this.traversal.position.z);
      u.uSplashTime.value = 0;
    };
    this.traversal.onSwimWake = (intensity) => {
      const p = this.traversal.position;
      this.particles.spawnBurst(p.x, p.y + 0.25, p.z, 3, 1.8 * intensity, 0x9de6ec);
    };
    this.traversal.onFatalFall = () => {
      if (this.mode !== 'playing') return;
      this.sound.playPlayerHurt();
      if (this.checkpoints.canReload(this.save.settings.ngPlus.oneLife)) {
        this.respawnAtCheckpoint();
        return;
      }
      this.hp = 0;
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

    this.puzzle.onMechanismTrigger = (text, tone) => {
      this.showToast(text, tone);
      if (tone === 'gold') this.saveCheckpoint();
    };
    this.puzzle.onPlayStone = () => {
      this.sound.playMechanismStone();
      this.cameraRig.addShake(0.28);
    };
    this.puzzle.onPlayChime = (pitch) => this.sound.playChime(pitch);
    this.puzzle.onMirrorHum = () => this.sound.playMirrorHum();
    this.puzzle.onMirrorApproach = (closeness) => this.sound.playMirrorApproachChime(closeness);
    this.puzzle.onGate1Open = () => {
      this.cinematics.playBeat({
        id: 'zone1_gate',
        camPos: _cinGateCam,
        lookAt: _cinGateLook,
        duration: 2.3,
        label: 'Hydraulic Gate Opening',
      });
    };
    this.puzzle.onWaterDrain = () => {
      this.sound.playWaterDrainRumble();
      this.cinematics.playBeat({
        id: 'zone2_drain',
        camPos: _cinDrainCam,
        lookAt: _cinDrainLook,
        duration: 2.5,
        label: 'Aquifer Draining',
      });
    };
    this.puzzle.onRingAlignmentPulse = (ringIdx) => {
      this.enemies.pulseRingStun(this.zone);
      this.cameraRig.addShake(0.35);
      this.particles.spawnBurst(0, 2.5, -138, 22, 8.0, 0xffd27a);
      this.sound.playRingLockBell(ringIdx);
      if (this.puzzle.zone3RingsAligned.filter(Boolean).length >= 3) {
        this.cinematics.playBeat({
          id: 'zone3_awakening',
          camPos: _cinAstroCam,
          lookAt: _cinAstroLook,
          duration: 2.8,
          label: 'Astrolabe Awakened',
        });
      }
    };

    this.enemies.onPlayerHit = (dmg, srcPos) => {
      if (this.mode !== 'playing' || this.hp <= 0) return;
      this.combat.cancelBandage();
      this.hp = Math.max(0, this.hp - dmg);
      this.damageTaken += dmg;
      this.damageFlash = 0.72;
      const ddx = srcPos.x - this.traversal.position.x;
      const ddz = srcPos.z - this.traversal.position.z;
      let relAngle = Math.atan2(-ddx, -ddz) - this.cameraRig.yaw;
      while (relAngle > Math.PI) relAngle -= Math.PI * 2;
      while (relAngle < -Math.PI) relAngle += Math.PI * 2;
      this.damageArc = { angleRad: relAngle, intensity: 1.0, id: this.damageArcSeq++ };
      this.cameraRig.addShake(0.45);
      this.triggerHaptic(0.45, 0.85, 160);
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
    this.enemies.onBossPhaseChange = (phase) => {
      this.cameraRig.addShake(phase === 3 ? 0.65 : 0.45);
      this.sound.playRingLockBell(phase - 1);
      this.showToast(
        phase === 3
          ? 'Sentinel Phase III — Overdrive!'
          : 'Sentinel Phase II — Vent seals broken!',
        phase === 3 ? 'warning' : 'gold'
      );
    };
    this.enemies.onSniperGlint = (pos) => {
      this.sound.playSniperGlint(pos);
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
      this.particles.spawnBurst(enemy.position.x, enemy.position.y + 1.2, enemy.position.z, 18, 6.2, 0xffaa44);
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
      this.triggerHaptic(0.3, 0.65, 140);
      this.sound.playMechanismStone();
      this.particles.spawnBurst(pos.x, pos.y + 2.0, pos.z, 24, 7.5, 0xb89c78);
      this.showToast('Pillar shattered — Sentinel exposed!', 'gold');
    };
    this.enemies.onShockwave = (pos, maxRadius, damage) => {
      this.vfx.spawnShockwave(pos.x, pos.y, pos.z, maxRadius, damage);
      this.cameraRig.addShake(0.32);
    };
    this.enemies.onCeilingDebris = (_zone, x, z) => {
      this.vfx.spawnDebrisTelegraph(x, -1.92, z, 1.15);
    };
    this.enemies.onSpawnAmmoPickup = (pos, weapon, amount) => {
      this.vfx.spawnAmmoPickup(pos.x, pos.y, pos.z, weapon, amount);
    };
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
    this.prompt = null;
    this.currentInteractAction = null;
    this.bossDorsalActive = false;
    this.checkpoints.clear();
    this.cinematics.reset();
    resetExplorationState(this.exploration);
    markExplored(this.exploration, this.traversal.position.x, this.traversal.position.z, 18);
    if (this.world.campfires[0]) {
      this.checkpoints.markCampfireDiscovered(this.world.campfires[0].id);
    }

    for (const sc of this.world.shortcuts) {
      sc.triggered = false;
      const meshes = this.world.shortcutMeshes.get(sc.id);
      if (meshes) {
        meshes.platform.position.y = sc.platformRestY;
        meshes.rope.visible = true;
        meshes.knot.visible = true;
      }
      const col = this.physics.colliders[sc.colliderIndex];
      if (col) {
        const halfH = (col.maxY - col.minY) * 0.5;
        col.minY = sc.platformRestY - halfH;
        col.maxY = sc.platformRestY + halfH;
      }
    }
    this.physics.markDirty();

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
    const waterState = this.puzzle.getWaterState(this.world.waterMesh.position.y);
    return {
      zone: this.zone,
      playerX: this.traversal.position.x,
      playerZ: this.traversal.position.z,
      playerYaw: this.traversal.yaw,
      inCombat: this.stealthState === 'combat',
      scannerActive: this.scanner.active,
      waterState,
      waterLevelY: this.world.waterMesh.position.y,
      zone1GateOpen: this.puzzle.zone1GateOpen,
      zone2Solved: this.puzzle.zone2Solved,
      zone3RingsAligned: [
        this.puzzle.zone3RingsAligned[0],
        this.puzzle.zone3RingsAligned[1],
        this.puzzle.zone3RingsAligned[2],
      ],
      exploredCells: getExploredIndices(this.exploration),
      exploredPct: getExploredPercent(this.exploration),
      campfires: this.world.campfires.map((cf) => ({
        id: cf.id,
        x: cf.position.x,
        z: cf.position.z,
        zone: cf.zone,
        discovered: this.checkpoints.isCampfireDiscovered(cf.id),
        label: ZONE_METADATA[cf.zone].subtitle,
      })),
      relics: CHRONICLE_RELICS.map((r) => ({
        id: r.id,
        x: r.position.x,
        z: r.position.z,
        zone: r.zone,
        discovered: this.save.discoveredRelics.includes(r.id),
        inFog: !isPositionDiscovered(this.exploration, r.position.x, r.position.z),
      })),
      shards: ORRERY_SHARDS.map((s) => ({
        id: s.id,
        x: s.position.x,
        z: s.position.z,
        zone: s.zone,
        collected: this.save.collectedShards.includes(s.id),
        inFog: !isPositionDiscovered(this.exploration, s.position.x, s.position.z),
      })),
      plates: this.world.plates.map((pl) => ({
        id: pl.id,
        x: pl.position.x,
        z: pl.position.z,
        zone: pl.zone,
        pressed: pl.pressed,
        weighted: pl.weighted,
      })),
      mirrors: this.world.mirrors.map((m) => ({
        id: m.id,
        x: m.position.x,
        z: m.position.z,
        yaw: m.yaw,
        locked: m.locked,
        receivesBeam: m.receivesBeam,
      })),
      shortcutsCut: this.shortcutsCut,
      shortcutsTotal: this.world.shortcuts.length,
    };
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
    this.cameraRig.getAimForward(_aimDir);
    const tx = this.traversal.position.x + _aimDir.x * 11;
    const tz = this.traversal.position.z + _aimDir.z * 11;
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
    const isAiming = this.input.isAiming();
    const shot = this.combat.tryFire(this.save.upgrades, isAiming);
    if (!shot.fired) return;

    this.character.triggerMuzzleFlash(shot.weapon, shot.barrelIndex);
    if (shot.weapon === 'pistols' || shot.weapon === 'scattergun') {
      this.particles.ejectShellCasing(
        this.traversal.position,
        this.traversal.yaw,
        shot.weapon,
        shot.barrelIndex
      );
      this.enemies.notifySound(this.traversal.position.x, this.traversal.position.z, 24, this.zone);
    } else if (shot.perfectDraw) {
      this.showToast('Perfect Draw · Critical Shot', 'gold');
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

      const wallHit = this.physics.raycastWallHit(
        _shotOrigin.x,
        _shotOrigin.y,
        _shotOrigin.z,
        nx,
        ny,
        nz,
        shot.range
      );

      // Shootable rope/pulley shortcuts
      let hitShortcut = false;
      for (const sc of this.world.shortcuts) {
        if (sc.triggered || sc.zone !== this.zone) continue;
        const hitDist = raySphereIntersect(
          _shotOrigin.x,
          _shotOrigin.y,
          _shotOrigin.z,
          nx,
          ny,
          nz,
          sc.ropeTarget.x,
          sc.ropeTarget.y,
          sc.ropeTarget.z,
          0.9,
          wallHit.dist
        );
        if (hitDist !== null) {
          sc.triggered = true;
          hitShortcut = true;
          this.shortcutsCut++;
          const meshes = this.world.shortcutMeshes.get(sc.id);
          if (meshes) {
            meshes.platform.position.y = sc.platformDroppedY;
            meshes.rope.visible = false;
            meshes.knot.visible = false;
          }
          const col = this.physics.colliders[sc.colliderIndex];
          if (col) {
            const halfH = (col.maxY - col.minY) * 0.5;
            col.minY = sc.platformDroppedY - halfH;
            col.maxY = sc.platformDroppedY + halfH;
            this.physics.markDirty();
          }
          this.particles.spawnBurst(sc.ropeTarget.x, sc.ropeTarget.y, sc.ropeTarget.z, 12, 5.2, 0xd9b282);
          this.sound.playMechanismStone();
          this.sound.playChime(659.25);
          this.triggerHaptic(0.25, 0.5, 110);
          this.showToast(`${sc.label} — shortcut lowered!`, 'gold');
          break;
        }
      }
      if (hitShortcut) continue;

      let bestEnemy = null;
      let bestDist = wallHit.dist;
      let isCrit = false;

      for (const e of this.enemies.enemies) {
        if (e.state === 'dead') continue;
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

        if (!isCrit && this.enemies.checkShieldBlock(bestEnemy, _shotOrigin)) {
          // Scattergun & perfect-draw arrows rattle Breacher shields hard!
          if (shot.shieldStaggerMult > 1.1) {
            bestEnemy.stagger += shot.stagger * shot.shieldStaggerMult * 0.45;
            bestEnemy.flashTimer = 0.09;
          }
          shieldBlocked = true;
          this.particles.spawnBurst(hitX, hitY, hitZ, 9, 6.2, 0xffd27a);
          this.sound.playShieldClang(bestEnemy.position);
          continue;
        }

        hitAny = true;
        if (isCrit || shot.perfectDraw) critAny = true;
        let dmg = this.combat.computeShotDamage(
          shot.weapon,
          isCrit || shot.perfectDraw,
          this.save.upgrades,
          shot.perfectDraw
        );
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
        if (isCrit || shot.perfectDraw) {
          const mult = getCombatMultipliers(
            this.save.settings.combatDifficulty,
            this.save.settings.ngPlus.glassCannon
          );
          this.combat.addFocus('crit', this.save.upgrades.focusDuration, mult.focusGain);
        }
        this.particles.spawnBurst(
          hitX,
          hitY,
          hitZ,
          isCrit ? 10 : 5,
          isCrit ? 5.5 : 3.2,
          isCrit ? 0xffc64b : bestEnemy.kind === 'sentinel' ? 0xf4a042 : 0xd9b282
        );
      } else if (wallHit.hit) {
        const color =
          wallHit.surface === 'bronze'
            ? 0xffd27a
            : wallHit.surface === 'water'
            ? 0x99e8ed
            : wallHit.surface === 'wood'
            ? 0x9c7248
            : 0xcab596;
        this.particles.spawnBurst(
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
      this.showToast('Shield blocked — flank or aim for weakpoint!', 'warning');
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
      const prevZ3 = this.save.bestSplits.zone3;
      if (prevZ3 === null || this.elapsedSec < prevZ3) {
        if (prevZ3 !== null) this.splitDeltaSec = this.elapsedSec - prevZ3;
        this.save.bestSplits.zone3 = this.elapsedSec;
      }
      if (this.save.bestClearTimeSec === null || this.elapsedSec < this.save.bestClearTimeSec) {
        this.save.bestClearTimeSec = this.elapsedSec;
        isNewBestTime = true;
      }
      if (medalRank(medal) > medalRank(this.save.bestMedal)) {
        this.save.bestMedal = medal;
      }
      this.save.hasCompletedOnce = true;
      this.save.checkpoint = null;
      this.sound.playChime(783.99);
    } else if (this.save.settings.ngPlus.oneLife) {
      this.save.highestZone = 'zone1';
      this.save.checkpoint = null;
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

  private updateCollectiblesAndInteractions(dt: number, crouching: boolean): void {
    const p = this.traversal.position;

    for (const r of CHRONICLE_RELICS) {
      const m = this.world.relicMeshes.get(r.id);
      if (!m || !m.visible) continue;
      m.rotation.y += dt * 1.4;
      m.position.y = r.position.y + Math.sin(this.totalTime * 2.2 + r.position.x) * 0.14;
      if (r.id === 'relic_cistern_urn' && !this.puzzle.zone2WaterLow) continue;
      if (Math.hypot(p.x - r.position.x, p.z - r.position.z) < 1.9 && Math.abs(p.y - r.position.y) < 2.2) {
        m.visible = false;
        if (!this.save.discoveredRelics.includes(r.id)) {
          this.save = { ...this.save, discoveredRelics: [...this.save.discoveredRelics, r.id] };
          persistSaveData(this.save);
          this.savePulseId++;
          this.onSaveUpdate(this.save);
        }
        this.sound.playChime(659.25);
        this.particles.spawnBurst(r.position.x, r.position.y, r.position.z, 12, 4.2, 0xf4cf78);
        this.showToast(`Relic Found: ${r.name}`, 'gold');
      }
    }

    for (const s of ORRERY_SHARDS) {
      const m = this.world.shardMeshes.get(s.id);
      if (!m || !m.visible) continue;
      m.rotation.y += dt * 2.0;
      m.position.y = s.position.y + Math.sin(this.totalTime * 2.8 + s.position.z) * 0.12;
      if (Math.hypot(p.x - s.position.x, p.z - s.position.z) < 1.9 && Math.abs(p.y - s.position.y) < 2.2) {
        m.visible = false;
        if (!this.save.collectedShards.includes(s.id)) {
          this.save = { ...this.save, collectedShards: [...this.save.collectedShards, s.id] };
          persistSaveData(this.save);
          this.savePulseId++;
          this.onSaveUpdate(this.save);
        }
        this.sound.playChime(880);
        this.particles.spawnBurst(s.position.x, s.position.y, s.position.z, 10, 4.0, 0x6ce0d6);
        this.showToast('Orrery Shard collected — spend at Campfire', 'gold');
      }
    }

    this.prompt = null;
    this.hasPromptWorldPos = false;
    this.currentInteractAction = null;
    this.bossDorsalActive = false;

    const projectToScreen = (x: number, y: number, z: number) => {
      if (this.promptWorldPos) {
        this.promptWorldPos.set(x, y, z);
        this.hasPromptWorldPos = true;
      }
      _proj.set(x, y, z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) return { sx: 0.5, sy: 0.5, visible: false };
      return { sx: (_proj.x + 1) * 0.5, sy: (1 - _proj.y) * 0.5, visible: true };
    };

    for (const cf of this.world.campfires) {
      if (Math.hypot(p.x - cf.position.x, p.z - cf.position.z) < 7.5) {
        if (this.checkpoints.markCampfireDiscovered(cf.id)) {
          this.showToast(`Campfire discovered · Fast travel unlocked`, 'gold');
        }
      }
      if (Math.hypot(p.x - cf.position.x, p.z - cf.position.z) < 3.4) {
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
          this.checkpoints.markCampfireDiscovered(cf.id);
          this.hp = this.maxHp;
          this.ghostHp = this.maxHp;
          this.combat.refillAll();
          this.saveCheckpoint();
          this.sound.playChime(523.25);
          this.showToast('Vitals restored, ammo refilled & checkpoint saved.', 'gold');
          this.setMode('campfire');
        };
        return;
      }
    }

    const bossAlive = this.enemies.enemies.some((e) => e.kind === 'sentinel' && e.state !== 'dead');
    if (Math.hypot(p.x, p.z - -156) < 4.5 && !bossAlive) {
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

    for (const m of this.world.mirrors) {
      if (Math.hypot(p.x - m.position.x, p.z - m.position.z) < 3.8 && Math.abs(p.y - m.position.y) < 2.5) {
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
          this.puzzle.rotateMirror(this.world, m.id, this.save.settings.puzzleDifficulty, this.physics);
        return;
      }
    }

    for (const l of this.world.levers) {
      if (l.activated && l.type !== 'sluice_wheel' && l.type !== 'puzzle_reset') continue;
      if (Math.hypot(p.x - l.position.x, p.z - l.position.z) < 3.2 && Math.abs(p.y - l.position.y) < 2.5) {
        const sc = projectToScreen(l.position.x, l.position.y + 1.5, l.position.z);
        this.prompt = {
          key: 'E',
          label: l.label,
          screenX: sc.sx,
          screenY: sc.sy,
          visible: sc.visible,
        };
        this.currentInteractAction = () =>
          this.puzzle.activateLever(this.world, this.physics, l.id, this.save.settings.puzzleDifficulty);
        return;
      }
    }

    const td = this.enemies.findTakedownTarget(p, crouching, !this.traversal.grounded);
    if (td) {
      const sc = projectToScreen(
        td.enemy.position.x,
        td.enemy.position.y + td.enemy.height * 0.82,
        td.enemy.position.z
      );
      this.prompt = {
        key: 'E',
        label: td.finisher
          ? 'Grapple-Strike Finisher'
          : td.aerial
          ? 'Aerial Takedown'
          : 'Silent Takedown',
        sublabel: td.finisher ? '+Focus · +HP' : 'Stealth',
        screenX: sc.sx,
        screenY: sc.sy,
        visible: sc.visible,
      };
      this.currentInteractAction = () => {
        const src = td.finisher ? 'combat' : 'stealth';
        if (this.enemies.executeTakedown(td.enemy, src)) {
          this.cameraRig.addShake(td.finisher ? 0.38 : 0.24);
          this.particles.spawnBurst(
            td.enemy.position.x,
            td.enemy.position.y + 1.1,
            td.enemy.position.z,
            td.finisher ? 18 : 12,
            td.finisher ? 6.2 : 4.5,
            0xffd27a
          );
          if (td.finisher) {
            const mult = getCombatMultipliers(
              this.save.settings.combatDifficulty,
              this.save.settings.ngPlus.glassCannon
            );
            this.hp = this.combat.applyFinisherBonus(
              this.save.upgrades.focusDuration,
              mult.focusGain,
              this.hp,
              this.maxHp
            );
            this.sound.playImpact(true, true, td.enemy.position);
            this.showToast('Grapple-Strike Finisher! +Focus · +12 HP', 'gold');
          }
        }
      };
      return;
    }

    for (const blk of this.world.counterweightBlocks) {
      if (blk.latchedPlateId || blk.zone !== this.zone) continue;
      if (Math.hypot(p.x - blk.position.x, p.z - blk.position.z) < 2.85 && Math.abs(p.y - (blk.position.y - 0.625)) < 1.5) {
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
          this.puzzle.nudgeCounterweightBlock(this.world, this.physics, blk.id, dx / len, dz / len);
        };
        return;
      }
    }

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
              this.particles.spawnBurst(0, 2.5, -138, 30, 9.5, 0xffd27a);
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
              position: { x: dorsal.position.x, y: dorsal.position.y, z: dorsal.position.z },
              radius: 14,
              label: 'Dorsal Anchor',
              active: true,
            });
          };
          return;
        }
      }
    }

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
    });
  }

  private updateTrapsAndHazards(dt: number, isCrouching: boolean): void {
    const p = this.traversal.position;
    const hurtPlayer = (dmg: number, sx: number, sy: number, sz: number) => {
      if (this.traversal.invulnTimer > 0 || this.mode !== 'playing') return;
      _hurtSrc.set(sx, sy, sz);
      this.enemies.onPlayerHit?.(dmg, _hurtSrc);
    };

    this.hazards.update(
      dt,
      this.totalTime,
      this.zone,
      p,
      this.traversal.grounded,
      isCrouching || this.traversal.state === 'dodge',
      this.world,
      this.physics,
      {
        onPlayerHurt: hurtPlayer,
        onStoneTrigger: () => this.sound.playMechanismStone(),
        onBurst: (x, y, z, count, speed, colorHex) =>
          this.particles.spawnBurst(x, y, z, count, speed, colorHex),
        onEnemyDartHit: (x, y, z, dirX, dirZ, length, halfWidth) => {
          for (const e of this.enemies.enemies) {
            if (e.state === 'dead' || e.zone !== this.zone) continue;
            const rx = e.position.x - x;
            const rz = e.position.z - z;
            const along = rx * dirX + rz * dirZ;
            const side = Math.abs(rx * -dirZ + rz * dirX);
            if (along > -0.5 && along < length && side < halfWidth + e.radius) {
              this.enemies.applyDamage(e, 26, 20, 'trap', false);
            }
          }
        },
      }
    );

    this.vfx.update(
      dt,
      this.totalTime,
      p,
      (x, _y, z) => {
        this.particles.spawnBurst(x, -1.6, z, 18, 6.2, 0xc49c6e);
        this.cameraRig.addShake(0.35);
        this.sound.playMechanismStone();
        if (this.zone === 'zone3' && Math.hypot(p.x - x, p.z - z) < 2.4) {
          hurtPlayer(20, x, -1.5, z);
        }
      },
      (weapon, amount) => {
        this.combat.addAmmoPickup(weapon, amount);
        if (weapon === 'bow') this.arrowsRecovered += amount;
        this.sound.playReloadClick();
        const label =
          weapon === 'pistols'
            ? `+${amount} 9mm Rounds`
            : weapon === 'bow'
            ? `+${amount} Arrows`
            : `+${amount} Shells`;
        this.showToast(label, 'neutral');
      },
      (damage, sx, sy, sz) => hurtPlayer(damage, sx, sy, sz)
    );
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
        baseFov: this.save.settings.baseFov,
        reducedMotion: this.save.settings.reducedMotion,
      });
      this.updateAtmosphere(realDt);
      return;
    }

    if (this.mode !== 'playing') return;

    this.elapsedSec += realDt;
    this.combat.update(realDt, this.save.upgrades, this.input.isAiming());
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
    this.camera.getWorldDirection(_camDir);
    this.sound.updateListener(this.camera.position, _camDir);

    this.updateTrapsAndHazards(simDt, frameInput.crouch);
    this.updateCollectiblesAndInteractions(simDt, frameInput.crouch);
    this.particles.updateParticles(simDt);
    this.particles.updateShellCasings(realDt);
    this.particles.updateFootprints(realDt, this.traversal.inWater);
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

    const meta = ZONE_METADATA[this.zone];
    this.onHudUpdate({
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
      aiming: this.input.isAiming(),
      pointerLocked: this.input.pointerLocked,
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
      modalOrigin: this.modalOrigin,
      zoneBanner: this.zoneBanner,
      audioCaption: this.audioCaption,
      savePulseId: this.savePulseId,
      checkpointActive: Boolean(this.checkpoints.lastCheckpoint),
      contextPrompt: this.contextPrompt,
      bandages: this.combat.bandages,
      maxBandages: this.combat.maxBandages,
      bandageProgress: this.combat.getBandageProgress(),
      stealthState: this.stealthState,
      inCover: this.inCover,
      distractionCooldownPct: this.combat.getDistractionCooldownPct(),
      silentTakedowns: this.silentTakedowns,
      trapKills: this.trapKills,
      pillarStaggers: this.pillarStaggers,
      breathPct: Math.round((this.breathSec / this.maxBreathSec) * 100),
      damageArc: this.damageArc,
      threatPips:
        this.mode === 'playing'
          ? this.enemies.getThreatPips(this.traversal.position, this.cameraRig.yaw, this.zone)
          : [],
      splitDeltaSec: this.splitDeltaSec,
      shortcutsCut: this.shortcutsCut,
    });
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

    if (!this.contextLost) {
      this.simAccum += rawDt;
      while (this.simAccum >= FIXED_DT) {
        this.stepSimulation(FIXED_DT);
        this.simAccum -= FIXED_DT;
      }

      this.postFx.render();
      this.smoothedFrameMs = this.smoothedFrameMs * 0.9 + rawDt * 1000 * 0.1;
      this.postFx.recordFrameMs(rawDt * 1000);
      this.emitProjectionFrame();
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
    this.traversal.dispose();
    this.scanner.dispose();
    this.enemies.dispose();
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
