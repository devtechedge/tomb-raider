import * as THREE from 'three';
import type { SoundEngine } from '../audio/SoundEngine';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { CombatSystem } from '../systems/CombatSystem';
import type { EnemyManager } from '../systems/EnemyAI';
import type { PuzzleSystem } from '../systems/PuzzleSystem';
import type { TraversalSystem } from '../systems/TraversalSystem';
import type { InteractionPrompt, SaveData, ZoneId } from '../types';
import type { CameraRig } from './CameraRig';
import type { CheckpointManager } from './CheckpointManager';
import type { ParticlePool } from './ParticlePool';
import type { PhysicsWorld } from './Physics';
import type { PostFXPipeline } from './PostFXPipeline';
import { CHRONICLE_RELICS, getCombatMultipliers, ORRERY_SHARDS } from './rules';

const _proj = new THREE.Vector3();
const _camDir = new THREE.Vector3();

export interface InteractionContext {
  dt: number;
  totalTime: number;
  crouching: boolean;
  zone: ZoneId;
  hp: number;
  maxHp: number;
  save: SaveData;
  camera: THREE.PerspectiveCamera;
  cameraRig: CameraRig;
  world: WorldRefs;
  physics: PhysicsWorld;
  traversal: TraversalSystem;
  puzzle: PuzzleSystem;
  combat: CombatSystem;
  enemies: EnemyManager;
  checkpoints: CheckpointManager;
  particles: ParticlePool;
  postFx: PostFXPipeline;
  sound: SoundEngine;
  persistAndNotify: (nextSave: SaveData) => void;
  saveCheckpoint: () => void;
  setModeCampfire: () => void;
  setHp: (hp: number) => void;
  setBossDorsalActive: (v: boolean) => void;
  finishVictory: () => void;
  showToast: (text: string, tone?: 'neutral' | 'gold' | 'warning') => void;
}

export interface InteractionResult {
  prompt: InteractionPrompt | null;
  promptWorldPos: THREE.Vector3 | null;
  action: (() => void) | null;
}

const _promptWorldOut = new THREE.Vector3();

/**
 * Evaluates world collectibles (relics & orrery shards) and selects the highest-priority
 * contextual `[E]` interaction prompt with screen-space projection.
 */
export function updateCollectiblesAndInteractions(ctx: InteractionContext): InteractionResult {
  const { dt, totalTime, crouching, zone, save, camera, cameraRig, world, physics, traversal, puzzle, combat, enemies, checkpoints, particles, postFx, sound } = ctx;
  const p = traversal.position;

  for (const r of CHRONICLE_RELICS) {
    const m = world.relicMeshes.get(r.id);
    if (!m || !m.visible) continue;
    m.rotation.y += dt * 1.4;
    m.position.y = r.position.y + Math.sin(totalTime * 2.2 + r.position.x) * 0.14;
    if (r.id === 'relic_cistern_urn' && !puzzle.zone2WaterLow) continue;
    if (Math.hypot(p.x - r.position.x, p.z - r.position.z) < 1.9 && Math.abs(p.y - r.position.y) < 2.2) {
      m.visible = false;
      if (!save.discoveredRelics.includes(r.id)) {
        ctx.persistAndNotify({ ...save, discoveredRelics: [...save.discoveredRelics, r.id] });
      }
      sound.playChime(659.25);
      particles.spawnBurst(r.position.x, r.position.y, r.position.z, 12, 4.2, 0xf4cf78);
      ctx.showToast(`Relic Found: ${r.name}`, 'gold');
    }
  }

  for (const s of ORRERY_SHARDS) {
    const m = world.shardMeshes.get(s.id);
    if (!m || !m.visible) continue;
    m.rotation.y += dt * 2.0;
    m.position.y = s.position.y + Math.sin(totalTime * 2.8 + s.position.z) * 0.12;
    if (Math.hypot(p.x - s.position.x, p.z - s.position.z) < 1.9 && Math.abs(p.y - s.position.y) < 2.2) {
      m.visible = false;
      if (!save.collectedShards.includes(s.id)) {
        ctx.persistAndNotify({ ...save, collectedShards: [...save.collectedShards, s.id] });
      }
      sound.playChime(880);
      particles.spawnBurst(s.position.x, s.position.y, s.position.z, 10, 4.0, 0x6ce0d6);
      ctx.showToast('Orrery Shard collected — spend at Campfire', 'gold');
    }
  }

  ctx.setBossDorsalActive(false);

  const projectToScreen = (x: number, y: number, z: number) => {
    _promptWorldOut.set(x, y, z);
    _proj.set(x, y, z).project(camera);
    if (_proj.z < -1 || _proj.z > 1) return { sx: 0.5, sy: 0.5, visible: false };
    return { sx: (_proj.x + 1) * 0.5, sy: (1 - _proj.y) * 0.5, visible: true };
  };

  for (const cf of world.campfires) {
    if (Math.hypot(p.x - cf.position.x, p.z - cf.position.z) < 7.5) {
      if (checkpoints.markCampfireDiscovered(cf.id)) {
        ctx.showToast('Campfire discovered · Fast travel unlocked', 'gold');
      }
    }
    if (Math.hypot(p.x - cf.position.x, p.z - cf.position.z) < 3.4) {
      const sc = projectToScreen(cf.position.x, cf.position.y + 1.8, cf.position.z);
      return {
        promptWorldPos: _promptWorldOut,
        prompt: { key: 'E', label: 'Rest at Campfire', sublabel: 'Heal · Refill · Upgrades', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
        action: () => {
          checkpoints.markCampfireDiscovered(cf.id);
          ctx.setHp(ctx.maxHp);
          combat.refillAll();
          ctx.saveCheckpoint();
          sound.playChime(523.25);
          ctx.showToast('Vitals restored, ammo refilled & checkpoint saved.', 'gold');
          ctx.setModeCampfire();
        },
      };
    }
  }

  const bossAlive = enemies.enemies.some((e) => e.kind === 'sentinel' && e.state !== 'dead');
  if (Math.hypot(p.x, p.z - -156) < 4.5 && !bossAlive) {
    const sc = projectToScreen(0, 0.5, -156);
    return {
      promptWorldPos: _promptWorldOut,
      prompt: { key: 'E', label: 'Claim Crown of Vespera', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
      action: () => ctx.finishVictory(),
    };
  }

  for (const m of world.mirrors) {
    if (Math.hypot(p.x - m.position.x, p.z - m.position.z) < 3.8 && Math.abs(p.y - m.position.y) < 2.5) {
      const sc = projectToScreen(m.position.x, m.position.y + 2.4, m.position.z);
      return {
        promptWorldPos: _promptWorldOut,
        prompt: { key: 'E', label: m.label, sublabel: m.locked ? 'Locked' : 'Rotate', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
        action: () => puzzle.rotateMirror(world, m.id, save.settings.puzzleDifficulty, physics),
      };
    }
  }

  for (const l of world.levers) {
    if (l.activated && l.type !== 'sluice_wheel' && l.type !== 'puzzle_reset') continue;
    if (Math.hypot(p.x - l.position.x, p.z - l.position.z) < 3.2 && Math.abs(p.y - l.position.y) < 2.5) {
      const sc = projectToScreen(l.position.x, l.position.y + 1.5, l.position.z);
      return {
        promptWorldPos: _promptWorldOut,
        prompt: { key: 'E', label: l.label, screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
        action: () => puzzle.activateLever(world, physics, l.id, save.settings.puzzleDifficulty),
      };
    }
  }

  const td = enemies.findTakedownTarget(p, crouching, !traversal.grounded);
  if (td) {
    const sc = projectToScreen(td.enemy.position.x, td.enemy.position.y + td.enemy.height * 0.82, td.enemy.position.z);
    return {
      promptWorldPos: _promptWorldOut,
      prompt: {
        key: 'E',
        label: td.finisher ? 'Grapple-Strike Finisher' : td.aerial ? 'Aerial Takedown' : 'Silent Takedown',
        sublabel: td.finisher ? '+Focus · +HP' : 'Stealth',
        screenX: sc.sx,
        screenY: sc.sy,
        visible: sc.visible,
      },
      action: () => {
        if (enemies.executeTakedown(td.enemy, td.finisher ? 'combat' : 'stealth')) {
          cameraRig.addShake(td.finisher ? 0.38 : 0.24);
          particles.spawnBurst(td.enemy.position.x, td.enemy.position.y + 1.1, td.enemy.position.z, td.finisher ? 18 : 12, td.finisher ? 6.2 : 4.5, 0xffd27a);
          if (td.finisher) {
            const mult = getCombatMultipliers(save.settings.combatDifficulty, save.settings.ngPlus.glassCannon);
            ctx.setHp(combat.applyFinisherBonus(save.upgrades.focusDuration, mult.focusGain, ctx.hp, ctx.maxHp));
            combat.hitstopTimer = Math.max(combat.hitstopTimer, 0.055);
            postFx.triggerHitPulse(0.85);
            sound.playImpact(true, true, td.enemy.position);
            ctx.showToast('Grapple-Strike Finisher! +Focus · +12 HP', 'gold');
          }
        }
      },
    };
  }

  for (const blk of world.counterweightBlocks) {
    if (blk.latchedPlateId || blk.zone !== zone) continue;
    if (Math.hypot(p.x - blk.position.x, p.z - blk.position.z) < 2.85 && Math.abs(p.y - (blk.position.y - 0.625)) < 1.5) {
      const sc = projectToScreen(blk.position.x, blk.position.y + 1.1, blk.position.z);
      return {
        promptWorldPos: _promptWorldOut,
        prompt: { key: 'E', label: 'Push Counterweight', sublabel: 'Slide onto plate', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
        action: () => {
          const dx = blk.position.x - p.x;
          const dz = blk.position.z - p.z;
          const len = Math.hypot(dx, dz) || 1;
          puzzle.nudgeCounterweightBlock(world, physics, blk.id, dx / len, dz / len);
        },
      };
    }
  }

  if (zone === 'zone3') {
    const dorsal = enemies.getBossDorsalAnchor();
    if (dorsal && dorsal.grappleable) {
      const dist = dorsal.position.distanceTo(p);
      if (dorsal.finisherReady && dist <= 16.0) {
        const sc = projectToScreen(dorsal.position.x, dorsal.position.y, dorsal.position.z);
        return {
          promptWorldPos: _promptWorldOut,
          prompt: { key: 'E', label: 'Core Overdrive Takedown', sublabel: 'Finish Sentinel', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
          action: () => {
            if (enemies.executeBossFinisher()) {
              cameraRig.addShake(0.75);
              postFx.triggerHitPulse(1.0);
              particles.spawnBurst(0, 2.5, -138, 30, 9.5, 0xffd27a);
            }
          },
        };
      }
      if (dist <= 14.0 && dist >= 2.2) {
        const sc = projectToScreen(dorsal.position.x, dorsal.position.y, dorsal.position.z);
        return {
          promptWorldPos: _promptWorldOut,
          prompt: { key: 'E', label: 'Rip Dorsal Plate', sublabel: 'Stagger Sentinel', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
          action: () => {
            ctx.setBossDorsalActive(true);
            traversal.startGrapple({
              id: 'boss_dorsal',
              zone: 'zone3',
              position: { x: dorsal.position.x, y: dorsal.position.y, z: dorsal.position.z },
              radius: 14,
              label: 'Dorsal Anchor',
              active: true,
            });
          },
        };
      }
    }
  }

  const maxGrappleRange = 20 + save.upgrades.grappleRange * 4;
  camera.getWorldDirection(_camDir);
  const anchor = traversal.findBestAnchor(world.grappleAnchors, maxGrappleRange, camera.position, _camDir, puzzle.zone2WaterLow);
  if (anchor) {
    const sc = projectToScreen(anchor.position.x, anchor.position.y, anchor.position.z);
    return {
      promptWorldPos: _promptWorldOut,
      prompt: { key: 'E', label: anchor.label, sublabel: 'Kinetix-IV', screenX: sc.sx, screenY: sc.sy, visible: sc.visible },
      action: () => traversal.startGrapple(anchor),
    };
  }

  return { prompt: null, promptWorldPos: null, action: null };
}
