import type { WorldRefs } from '../rendering/WorldBuilder';
import type { CombatSystem } from '../systems/CombatSystem';
import type { EnemyManager } from '../systems/EnemyAI';
import type { PuzzleSystem } from '../systems/PuzzleSystem';
import type { TraversalSystem } from '../systems/TraversalSystem';
import type { RunStats, SaveData, ZoneId } from '../types';
import type { CameraRig } from './CameraRig';
import type { CheckpointManager } from './CheckpointManager';
import type { CinematicDirector } from './CinematicDirector';
import type { PhysicsWorld } from './Physics';
import {
  calculateMasteryMedal,
  CHRONICLE_RELICS,
  getCombatMultipliers,
  medalRank,
  ORRERY_SHARDS,
  TOTAL_RELICS,
} from './rules';
import { markExplored, resetExplorationState, type ExplorationState } from './ZoneMapProjection';

export function resetWorldShortcutsAndCollectibles(
  world: WorldRefs,
  physics: PhysicsWorld,
  save: SaveData
): void {
  for (const sc of world.shortcuts) {
    sc.triggered = false;
    const meshes = world.shortcutMeshes.get(sc.id);
    if (meshes) {
      meshes.platform.position.y = sc.platformRestY;
      meshes.rope.visible = true;
      meshes.knot.visible = true;
    }
    const col = physics.colliders[sc.colliderIndex];
    if (col) {
      const halfH = (col.maxY - col.minY) * 0.5;
      col.minY = sc.platformRestY - halfH;
      col.maxY = sc.platformRestY + halfH;
    }
  }
  physics.markDirty();

  for (const r of CHRONICLE_RELICS) {
    const m = world.relicMeshes.get(r.id);
    if (m) m.visible = !save.discoveredRelics.includes(r.id);
  }
  for (const s of ORRERY_SHARDS) {
    const m = world.shardMeshes.get(s.id);
    if (m) m.visible = !save.collectedShards.includes(s.id);
  }
}

export function resetRunSystems(params: {
  world: WorldRefs;
  physics: PhysicsWorld;
  traversal: TraversalSystem;
  cameraRig: CameraRig;
  puzzle: PuzzleSystem;
  combat: CombatSystem;
  enemies: EnemyManager;
  checkpoints: CheckpointManager;
  cinematics: CinematicDirector;
  exploration: ExplorationState;
  save: SaveData;
  clearEffects: () => void;
}): void {
  params.checkpoints.clear();
  params.cinematics.reset();
  resetExplorationState(params.exploration);
  markExplored(params.exploration, params.traversal.position.x, params.traversal.position.z, 18);
  if (params.world.campfires[0]) {
    params.checkpoints.markCampfireDiscovered(params.world.campfires[0].id);
  }
  resetWorldShortcutsAndCollectibles(params.world, params.physics, params.save);
  params.clearEffects();
  params.traversal.reset();
  params.cameraRig.resetBehindPlayer(0);
  params.puzzle.reset(params.world, params.physics);
  params.combat.reset(params.save.upgrades);
  const mult = getCombatMultipliers(
    params.save.settings.combatDifficulty,
    params.save.settings.ngPlus.glassCannon
  );
  params.enemies.spawnAll(mult.enemyHp);
}

export function buildFinishRunResult(params: {
  outcome: 'victory' | 'defeat';
  save: SaveData;
  elapsedSec: number;
  damageTaken: number;
  enemiesDefeated: number;
  maxFocusCombo: number;
  highestZone: ZoneId;
  bossHpRemainingPct: number;
  zoneSplits: { zone1: number | null; zone2: number | null; zone3: number | null };
  silentTakedowns: number;
  trapKills: number;
  pillarStaggers: number;
  arrowsRecovered: number;
}): {
  save: SaveData;
  runStats: RunStats;
  splitDeltaSec: number | null;
  isNewBestTime: boolean;
} {
  const nextSave: SaveData = {
    ...params.save,
    bestSplits: { ...params.save.bestSplits },
  };
  const relicsCount = nextSave.discoveredRelics.length;
  const medal = calculateMasteryMedal({
    clearTimeSec: params.elapsedSec,
    relicsFound: relicsCount,
    damageTaken: params.damageTaken,
    maxFocusCombo: params.maxFocusCombo,
    outcome: params.outcome,
  });

  let isNewBestTime = false;
  let splitDeltaSec: number | null = null;
  const splits = { ...params.zoneSplits };

  if (params.outcome === 'victory') {
    if (splits.zone3 === null) {
      splits.zone3 = params.elapsedSec;
    }
    const prevZ3 = nextSave.bestSplits.zone3;
    if (prevZ3 === null || params.elapsedSec < prevZ3) {
      if (prevZ3 !== null) splitDeltaSec = params.elapsedSec - prevZ3;
      nextSave.bestSplits.zone3 = params.elapsedSec;
    }
    if (nextSave.bestClearTimeSec === null || params.elapsedSec < nextSave.bestClearTimeSec) {
      nextSave.bestClearTimeSec = params.elapsedSec;
      isNewBestTime = true;
    }
    if (medalRank(medal) > medalRank(nextSave.bestMedal)) {
      nextSave.bestMedal = medal;
    }
    nextSave.hasCompletedOnce = true;
    nextSave.checkpoint = null;
  } else if (nextSave.settings.ngPlus.oneLife) {
    nextSave.highestZone = 'zone1';
    nextSave.checkpoint = null;
  }

  const runStats: RunStats = {
    outcome: params.outcome,
    clearTimeSec: params.elapsedSec,
    relicsFound: relicsCount,
    totalRelics: TOTAL_RELICS,
    shardsFound: nextSave.collectedShards.length,
    damageTaken: params.damageTaken,
    enemiesDefeated: params.enemiesDefeated,
    maxFocusCombo: params.maxFocusCombo,
    highestZone: params.highestZone,
    bossHpRemainingPct: params.bossHpRemainingPct,
    medal,
    isNewBestTime,
    combatDifficulty: nextSave.settings.combatDifficulty,
    puzzleDifficulty: nextSave.settings.puzzleDifficulty,
    zoneSplits: splits,
    silentTakedowns: params.silentTakedowns,
    trapKills: params.trapKills,
    pillarStaggers: params.pillarStaggers,
    arrowsRecovered: params.arrowsRecovered,
  };

  return { save: nextSave, runStats, splitDeltaSec, isNewBestTime };
}
