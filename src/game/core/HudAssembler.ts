import type { WorldRefs } from '../rendering/WorldBuilder';
import type { CombatSystem } from '../systems/CombatSystem';
import type { EnemyManager } from '../systems/EnemyAI';
import type { PuzzleSystem } from '../systems/PuzzleSystem';
import type { ScannerSystem } from '../systems/ScannerSystem';
import type { TraversalSystem } from '../systems/TraversalSystem';
import type {
  ArrowType,
  GameMode,
  HudSnapshot,
  InteractionPrompt,
  RunStats,
  SaveData,
  StealthState,
  WeakpointScreenMarker,
  ZoneId,
} from '../types';
import type { CheckpointManager } from './CheckpointManager';
import {
  CHRONICLE_RELICS,
  ORRERY_SHARDS,
  TOTAL_RELICS,
  TOTAL_SHARDS,
  ZONE_METADATA,
} from './rules';
import {
  getExploredIndices,
  getExploredPercent,
  isPositionDiscovered,
  type ExplorationState,
  type ZoneMapSnapshot,
} from './ZoneMapProjection';

export const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  zone: 'zone1',
  zoneTitle: ZONE_METADATA.zone1.title,
  zoneSubtitle: ZONE_METADATA.zone1.subtitle,
  hp: 100,
  maxHp: 100,
  ghostHp: 100,
  focus: 55,
  maxFocus: 100,
  focusActive: false,
  focusCombo: 0,
  stamina: 100,
  staminaExhausted: false,
  traversal: 'idle',
  activeWeapon: 'pistols',
  weapons: {
    pistols: { id: 'pistols', ammo: 18, reserve: 90, reloading: false, reloadTimer: 0, fireCooldown: 0, unlocked: true },
    bow: { id: 'bow', ammo: 1, reserve: 14, reloading: false, reloadTimer: 0, fireCooldown: 0, unlocked: true },
    scattergun: { id: 'scattergun', ammo: 6, reserve: 16, reloading: false, reloadTimer: 0, fireCooldown: 0, unlocked: true },
  },
  reloadProgress: 0,
  weaponDrawTimer: 0,
  aiming: false,
  pointerLocked: false,
  scannerActive: false,
  scannerCooldownPct: 1,
  elapsedSec: 0,
  zoneSplits: { zone1: null, zone2: null, zone3: null },
  relicsFound: 0,
  totalRelics: TOTAL_RELICS,
  shardsAvailable: 0,
  shardsTotal: TOTAL_SHARDS,
  mirrorsAligned: 0,
  mirrorsTotal: 3,
  astrolabeProgress: 0,
  prompt: null,
  boss: null,
  toast: null,
  hitMarker: 0,
  critMarker: 0,
  damageFlash: 0,
  photoFilter: 'natural',
  weakpoints: [],
  zone1GateOpen: false,
  zone2WaterLow: false,
  zone2Solved: false,
  zone3RingsAligned: 0,
  runStats: null,
  hasCompletedOnce: false,
  checkpointActive: false,
  bandages: 3,
  maxBandages: 4,
  bandageProgress: 0,
  stealthState: 'clear',
  inCover: false,
  distractionCooldownPct: 1,
  bowDrawPct: 0,
  bowSweetSpot: false,
  grappleStrikeTarget: false,
  cinematicActive: false,
  colorblindMode: 'default',
  activeArrowType: 'standard',
  waypointBearingRad: null,
};

export interface HudBuildInput {
  mode: GameMode;
  zone: ZoneId;
  hp: number;
  maxHp: number;
  ghostHp: number;
  combat: CombatSystem;
  traversal: TraversalSystem;
  scanner: ScannerSystem;
  puzzle: PuzzleSystem;
  enemies: EnemyManager;
  checkpoints: CheckpointManager;
  save: SaveData;
  aiming: boolean;
  pointerLocked: boolean;
  elapsedSec: number;
  zoneSplits: { zone1: number | null; zone2: number | null; zone3: number | null };
  prompt: InteractionPrompt | null;
  toast: HudSnapshot['toast'];
  damageFlash: number;
  photoFilter: HudSnapshot['photoFilter'];
  weakpoints: WeakpointScreenMarker[];
  runStats: RunStats | null;
  modalOrigin: 'title' | 'paused' | 'playing';
  zoneBanner: HudSnapshot['zoneBanner'];
  audioCaption: HudSnapshot['audioCaption'];
  savePulseId: number;
  contextPrompt: HudSnapshot['contextPrompt'];
  stealthState: StealthState;
  inCover: boolean;
  silentTakedowns: number;
  trapKills: number;
  pillarStaggers: number;
  breathSec: number;
  maxBreathSec: number;
  damageArc: HudSnapshot['damageArc'];
  cameraYaw: number;
  splitDeltaSec: number | null;
  shortcutsCut: number;
  grappleStrikeTarget: boolean;
  cinematicActive: boolean;
  activeArrowType?: ArrowType;
  waypointBearingRad?: number | null;
}

export function buildHudSnapshot(input: HudBuildInput): HudSnapshot {
  const meta = ZONE_METADATA[input.zone];
  const ringsAligned = input.puzzle.zone3RingsAligned.filter(Boolean).length;
  return {
    mode: input.mode,
    zone: input.zone,
    zoneTitle: meta.title,
    zoneSubtitle: meta.subtitle,
    hp: Math.round(input.hp),
    maxHp: input.maxHp,
    ghostHp: Math.round(input.ghostHp),
    focus: Math.round(input.combat.focus),
    maxFocus: Math.round(input.combat.maxFocus),
    focusActive: input.combat.focusActive,
    focusCombo: input.combat.focusCombo,
    stamina: Math.round(input.traversal.stamina),
    staminaExhausted: input.traversal.staminaExhausted,
    traversal: input.traversal.state,
    activeWeapon: input.combat.activeWeapon,
    weapons: {
      pistols: { ...input.combat.weapons.pistols },
      bow: { ...input.combat.weapons.bow },
      scattergun: { ...input.combat.weapons.scattergun },
    },
    reloadProgress: input.combat.getReloadProgress(),
    weaponDrawTimer: input.combat.drawTimer,
    aiming: input.aiming,
    pointerLocked: input.pointerLocked,
    scannerActive: input.scanner.active,
    scannerCooldownPct: input.scanner.getCooldownPct(),
    elapsedSec: input.elapsedSec,
    zoneSplits: { ...input.zoneSplits },
    relicsFound: input.save.discoveredRelics.length,
    totalRelics: TOTAL_RELICS,
    shardsAvailable: Math.max(0, input.save.collectedShards.length - input.save.spentShards),
    shardsTotal: TOTAL_SHARDS,
    mirrorsAligned: input.puzzle.mirrorsAlignedCount,
    mirrorsTotal: 3,
    astrolabeProgress: ringsAligned,
    prompt: input.prompt,
    boss: input.zone === 'zone3' ? input.enemies.getBossHud() : null,
    toast: input.toast,
    hitMarker: input.combat.hitMarkerTimer,
    critMarker: input.combat.critMarkerTimer,
    damageFlash: input.damageFlash,
    photoFilter: input.photoFilter,
    weakpoints: input.weakpoints,
    zone1GateOpen: input.puzzle.zone1GateOpen,
    zone2WaterLow: input.puzzle.zone2WaterLow,
    zone2Solved: input.puzzle.zone2Solved,
    zone3RingsAligned: ringsAligned,
    runStats: input.runStats,
    hasCompletedOnce: input.save.hasCompletedOnce,
    modalOrigin: input.modalOrigin,
    zoneBanner: input.zoneBanner,
    audioCaption: input.audioCaption,
    savePulseId: input.savePulseId,
    checkpointActive: Boolean(input.checkpoints.lastCheckpoint),
    contextPrompt: input.contextPrompt,
    bandages: input.combat.bandages,
    maxBandages: input.combat.maxBandages,
    bandageProgress: input.combat.getBandageProgress(),
    stealthState: input.stealthState,
    inCover: input.inCover,
    distractionCooldownPct: input.combat.getDistractionCooldownPct(),
    silentTakedowns: input.silentTakedowns,
    trapKills: input.trapKills,
    pillarStaggers: input.pillarStaggers,
    breathPct: Math.round((input.breathSec / input.maxBreathSec) * 100),
    damageArc: input.damageArc,
    threatPips:
      input.mode === 'playing'
        ? input.enemies.getThreatPips(input.traversal.position, input.cameraYaw, input.zone)
        : [],
    splitDeltaSec: input.splitDeltaSec,
    shortcutsCut: input.shortcutsCut,
    bowDrawPct: input.combat.activeWeapon === 'bow' ? Math.max(0, Math.min(1, input.combat.bowCharge)) : 0,
    bowSweetSpot: input.combat.isBowPerfectDraw(),
    grappleStrikeTarget: input.grappleStrikeTarget,
    cinematicActive: input.cinematicActive,
    colorblindMode: input.save.settings.colorblindMode,
    activeArrowType: input.activeArrowType ?? 'standard',
    waypointBearingRad: input.waypointBearingRad ?? null,
  };
}

export interface ZoneMapBuildInput {
  zone: ZoneId;
  traversal: TraversalSystem;
  stealthState: StealthState;
  scanner: ScannerSystem;
  puzzle: PuzzleSystem;
  world: WorldRefs;
  exploration: ExplorationState;
  checkpoints: CheckpointManager;
  save: SaveData;
  shortcutsCut: number;
}

export function buildZoneMapSnapshot(input: ZoneMapBuildInput): ZoneMapSnapshot {
  const waterState = input.puzzle.getWaterState(input.world.waterMesh.position.y);
  return {
    zone: input.zone,
    playerX: input.traversal.position.x,
    playerZ: input.traversal.position.z,
    playerYaw: input.traversal.yaw,
    inCombat: input.stealthState === 'combat',
    scannerActive: input.scanner.active,
    waterState,
    waterLevelY: input.world.waterMesh.position.y,
    zone1GateOpen: input.puzzle.zone1GateOpen,
    zone2Solved: input.puzzle.zone2Solved,
    zone3RingsAligned: [
      input.puzzle.zone3RingsAligned[0],
      input.puzzle.zone3RingsAligned[1],
      input.puzzle.zone3RingsAligned[2],
    ],
    exploredCells: getExploredIndices(input.exploration),
    exploredPct: getExploredPercent(input.exploration),
    campfires: input.world.campfires.map((cf) => ({
      id: cf.id,
      x: cf.position.x,
      z: cf.position.z,
      zone: cf.zone,
      discovered: input.checkpoints.isCampfireDiscovered(cf.id),
      label: ZONE_METADATA[cf.zone].subtitle,
    })),
    relics: CHRONICLE_RELICS.map((r) => ({
      id: r.id,
      x: r.position.x,
      z: r.position.z,
      zone: r.zone,
      discovered: input.save.discoveredRelics.includes(r.id),
      inFog: !isPositionDiscovered(input.exploration, r.position.x, r.position.z),
    })),
    shards: ORRERY_SHARDS.map((s) => ({
      id: s.id,
      x: s.position.x,
      z: s.position.z,
      zone: s.zone,
      collected: input.save.collectedShards.includes(s.id),
      inFog: !isPositionDiscovered(input.exploration, s.position.x, s.position.z),
    })),
    plates: input.world.plates.map((pl) => ({
      id: pl.id,
      x: pl.position.x,
      z: pl.position.z,
      zone: pl.zone,
      pressed: pl.pressed,
      weighted: pl.weighted,
    })),
    mirrors: input.world.mirrors.map((m) => ({
      id: m.id,
      x: m.position.x,
      z: m.position.z,
      yaw: m.yaw,
      locked: m.locked,
      receivesBeam: m.receivesBeam,
    })),
    shortcutsCut: input.shortcutsCut,
    shortcutsTotal: input.world.shortcuts.length,
  };
}
