export type GameMode =
  | 'title'
  | 'playing'
  | 'paused'
  | 'campfire'
  | 'settings'
  | 'relics'
  | 'map'
  | 'photo'
  | 'gameover';

export type ZoneId = 'zone1' | 'zone2' | 'zone3';

export type TraversalState =
  | 'idle'
  | 'walk'
  | 'jog'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'fall'
  | 'dodge'
  | 'backflip'
  | 'ledge_hang'
  | 'mantle'
  | 'grapple_swing'
  | 'swim'
  | 'hurt'
  | 'dead';

export type WeaponId = 'pistols' | 'bow' | 'scattergun';
export type ArrowType = 'standard' | 'fire' | 'emp';
export type OutfitPatina = 'classic' | 'slate' | 'obsidian';
export type ScarfFinishId = 'crimson' | 'gilded' | 'cerulean';
export type ChallengeShrineId = 'canyon_gale' | 'cistern_current';
export type SluiceTier = 'high' | 'mid' | 'drained';
export type ElementalZoneKind = 'fire' | 'steam' | 'electric_water' | 'oil';
export type SquadTacticState =
  | 'UNAWARE'
  | 'SUSPICIOUS'
  | 'SEARCHING'
  | 'ENGAGED'
  | 'FLANKING'
  | 'SUPPRESSING';

export type SurfaceType = 'sandstone' | 'basalt' | 'water' | 'bronze' | 'wood';

export type CombatDifficulty = 'explorer' | 'raider' | 'apex';
export type PuzzleDifficulty = 'guided' | 'standard' | 'purist';
export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';
export type InputTriggerMode = 'hold' | 'toggle';
export type ColorblindMode = 'default' | 'deuteranopia' | 'protanopia' | 'tritanopia';
export type KeybindAction =
  | 'interact'
  | 'scanner'
  | 'focus'
  | 'reload'
  | 'bandage'
  | 'distraction'
  | 'shoulderSwap';

export type MasteryMedal = 'none' | 'bronze' | 'silver' | 'gold' | 'obsidian';

export interface NgPlusModifiers {
  oneLife: boolean;
  darknessDescent: boolean;
  glassCannon: boolean;
}

export interface GameSettings {
  combatDifficulty: CombatDifficulty;
  puzzleDifficulty: PuzzleDifficulty;
  graphicsQuality: GraphicsQuality;
  showSpeedrunTimer: boolean;
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  mouseSensitivity: number;
  invertY: boolean;
  aimMode: InputTriggerMode;
  crouchMode: InputTriggerMode;
  sprintMode: InputTriggerMode;
  baseFov: number;
  reducedMotion: boolean;
  audioCaptions: boolean;
  highContrastScanner: boolean;
  colorblindMode: ColorblindMode;
  keybinds: Record<KeybindAction, string>;
  ngPlus: NgPlusModifiers;
}

export interface CheckpointState {
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  zone1GateOpen: boolean;
  zone2WaterLow: boolean;
  zone2Solved: boolean;
  zone3RingsAligned: [boolean, boolean, boolean];
  savedAt: number;
}

export type UpgradeId =
  | 'grappleRange'
  | 'recoilControl'
  | 'focusDuration'
  | 'scannerRadius'
  | 'bowDrawSpeed';

export interface UpgradeLevels {
  grappleRange: number;
  recoilControl: number;
  focusDuration: number;
  scannerRadius: number;
  bowDrawSpeed: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
  statLabel: (level: number) => string;
}

export interface ChronicleRelicDef {
  id: string;
  name: string;
  zone: ZoneId;
  era: string;
  inscription: string;
  position: { x: number; y: number; z: number };
}

export interface OrreryShardDef {
  id: string;
  zone: ZoneId;
  position: { x: number; y: number; z: number };
}

export interface SaveData {
  version: number;
  discoveredRelics: string[];
  collectedShards: string[];
  spentShards: number;
  upgrades: UpgradeLevels;
  bestClearTimeSec: number | null;
  bestSplits: { zone1: number | null; zone2: number | null; zone3: number | null };
  bestMedal: MasteryMedal;
  hasCompletedOnce: boolean;
  highestZone: ZoneId;
  checkpoint?: CheckpointState | null;
  patina?: OutfitPatina;
  scarfFinish?: ScarfFinishId;
  shrineBadges?: ChallengeShrineId[];
  settings: GameSettings;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  surface: SurfaceType;
  climbable?: boolean;
  isGate?: boolean;
  gateId?: string;
}

export interface WaterVolume {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  baseSurfaceY: number;
  surfaceY: number;
  minY: number;
}

export interface GrappleAnchor {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  radius: number;
  label: string;
  requiresWaterLow?: boolean;
  bossPlateId?: string;
  active: boolean;
}

export interface MirrorContraption {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  yaw: number;
  targetYaw: number;
  locked: boolean;
  receivesBeam: boolean;
  emitsToId: string | null;
  label: string;
}

export interface PressurePlate {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  radius: number;
  pressed: boolean;
  weighted: boolean;
}

export interface LeverSwitch {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  activated: boolean;
  label: string;
  type: 'hydraulic_gate' | 'sluice_wheel' | 'astrolabe_ring' | 'puzzle_reset' | 'campfire';
  targetId?: string;
}

export interface CampfireSpot {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  lit: boolean;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  role: string;
  key: '1' | '2' | '3';
  magSize: number;
  damage: number;
  fireRate: number;
  reloadTime: number;
  range: number;
  spread: number;
  pellets: number;
  stagger: number;
  silent: boolean;
}

export interface WeaponRuntime {
  id: WeaponId;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadTimer: number;
  fireCooldown: number;
  unlocked: boolean;
}

export type EnemyKind = 'wolf' | 'scout' | 'breacher' | 'sniper' | 'sentinel';
export type EnemyAIState =
  | 'patrol'
  | 'investigate'
  | 'alert'
  | 'chase'
  | 'windup'
  | 'attack'
  | 'charge'
  | 'slam'
  | 'sweep'
  | 'stagger'
  | 'dead';
export type StealthState = 'clear' | 'caution' | 'combat';

export interface CrumblingLedgeDef {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  size: Vec3Like;
  colliderIndex: number;
  state: 'solid' | 'shaking' | 'fallen';
  timer: number;
}

export interface PendulumTrapDef {
  id: string;
  zone: ZoneId;
  pivot: Vec3Like;
  length: number;
  phase: number;
  speed: number;
  maxAngle: number;
  hitCooldown: number;
}

export interface DartTrapDef {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  dirX: number;
  dirZ: number;
  halfWidth: number;
  length: number;
  state: 'armed' | 'telegraph' | 'firing' | 'cooldown';
  timer: number;
}

export interface SteamVentDef {
  id: string;
  zone: ZoneId;
  position: Vec3Like;
  radius: number;
  cyclePeriod: number;
  phaseOffset: number;
  active: boolean;
  hitCooldown: number;
}

export interface CounterweightBlockDef {
  id: string;
  zone: ZoneId;
  homePosition: Vec3Like;
  position: Vec3Like;
  size: number;
  colliderIndex: number;
  latchedPlateId: string | null;
}

export interface DestructiblePillarDef {
  id: string;
  position: Vec3Like;
  colliderIndex: number;
  broken: boolean;
}

export interface ShootableShortcutDef {
  id: string;
  zone: ZoneId;
  ropeTarget: Vec3Like;
  platformRestY: number;
  platformDroppedY: number;
  colliderIndex: number;
  triggered: boolean;
  label: string;
}

export interface EnemyHudState {
  name: string;
  hp: number;
  maxHp: number;
  staggered: boolean;
  phase: number;
  exposedVents: boolean;
  finisherReady?: boolean;
  armorBreaks?: number;
  detachedPlates?: string[];
  limping?: boolean;
}

export interface ScannerTarget {
  id: string;
  position: Vec3Like;
  kind: 'grapple' | 'relic' | 'shard' | 'mirror' | 'plate' | 'lever' | 'weakpoint' | 'inscription';
  label: string;
}

export interface InteractionPrompt {
  key: string;
  label: string;
  sublabel?: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface WeakpointScreenMarker {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  critical: boolean;
}

export interface RunStats {
  outcome: 'victory' | 'defeat';
  clearTimeSec: number;
  relicsFound: number;
  totalRelics: number;
  shardsFound: number;
  damageTaken: number;
  enemiesDefeated: number;
  maxFocusCombo: number;
  highestZone: ZoneId;
  bossHpRemainingPct: number;
  medal: MasteryMedal;
  isNewBestTime: boolean;
  combatDifficulty: CombatDifficulty;
  puzzleDifficulty: PuzzleDifficulty;
  zoneSplits?: { zone1: number | null; zone2: number | null; zone3: number | null };
  silentTakedowns?: number;
  trapKills?: number;
  pillarStaggers?: number;
  arrowsRecovered?: number;
}

export interface HudSnapshot {
  mode: GameMode;
  zone: ZoneId;
  zoneTitle: string;
  zoneSubtitle: string;
  hp: number;
  maxHp: number;
  ghostHp: number;
  focus: number;
  maxFocus: number;
  focusActive: boolean;
  focusCombo: number;
  stamina: number;
  staminaExhausted: boolean;
  traversal: TraversalState;
  activeWeapon: WeaponId;
  weapons: Record<WeaponId, WeaponRuntime>;
  reloadProgress: number;
  weaponDrawTimer: number;
  aiming: boolean;
  pointerLocked: boolean;
  scannerActive: boolean;
  scannerCooldownPct: number;
  elapsedSec: number;
  zoneSplits: { zone1: number | null; zone2: number | null; zone3: number | null };
  relicsFound: number;
  totalRelics: number;
  shardsAvailable: number;
  shardsTotal: number;
  mirrorsAligned: number;
  mirrorsTotal: number;
  astrolabeProgress: number;
  prompt: InteractionPrompt | null;
  boss: EnemyHudState | null;
  toast: { text: string; id: number; tone: 'neutral' | 'gold' | 'warning' } | null;
  hitMarker: number;
  critMarker: number;
  damageFlash: number;
  photoFilter: 'natural' | 'golden' | 'monochrome' | 'indigo';
  weakpoints: WeakpointScreenMarker[];
  zone1GateOpen: boolean;
  zone2WaterLow: boolean;
  zone2Solved: boolean;
  zone3RingsAligned: number;
  runStats: RunStats | null;
  hasCompletedOnce: boolean;
  modalOrigin?: 'title' | 'paused' | 'playing';
  zoneBanner?: { title: string; subtitle: string; id: number } | null;
  audioCaption?: { text: string; id: number; tone?: 'neutral' | 'alert' | 'puzzle' } | null;
  savePulseId?: number;
  checkpointActive?: boolean;
  contextPrompt?: { text: string; key?: string; id: number } | null;
  breathPct?: number;
  damageArc?: { angleRad: number; intensity: number; id: number } | null;
  threatPips?: { id: string; angleRad: number; kind: 'enemy' | 'sniper' | 'boss' }[];
  splitDeltaSec?: number | null;
  shortcutsCut?: number;
  bandages?: number;
  maxBandages?: number;
  bandageProgress?: number;
  stealthState?: StealthState;
  inCover?: boolean;
  distractionCooldownPct?: number;
  silentTakedowns?: number;
  trapKills?: number;
  pillarStaggers?: number;
  bowDrawPct?: number;
  bowSweetSpot?: boolean;
  grappleStrikeTarget?: boolean;
  cinematicActive?: boolean;
  colorblindMode?: ColorblindMode;
  activeArrowType?: ArrowType;
  waypointBearingRad?: number | null;
  sluiceTier?: SluiceTier;
  windStrength?: number;
  windAngleRad?: number;
  elementalEffects?: ElementalZoneKind[];
  parryActive?: boolean;
  scannerEchoes?: { x: number; z: number; agePct: number }[];
  shrineTimerSec?: number | null;
  activeShrineName?: string | null;
  shrineBadges?: ChallengeShrineId[];
  photoFocalDist?: number;
  photoTimeOfDay?: number;
  photoBokehEnabled?: boolean;
}
