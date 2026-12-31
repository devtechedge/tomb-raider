import * as THREE from 'three';
import type { SoundEngine } from '../audio/SoundEngine';
import type { CharacterRig } from '../rendering/CharacterRig';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { CombatSystem } from '../systems/CombatSystem';
import type { EnemyEntity, EnemyManager } from '../systems/EnemyAI';
import type { PuzzleSystem } from '../systems/PuzzleSystem';
import type { TraversalSystem } from '../systems/TraversalSystem';
import type { SaveData, ZoneId } from '../types';
import type { CameraRig } from './CameraRig';
import type { ParticlePool } from './ParticlePool';
import type { PhysicsWorld } from './Physics';
import { getCombatMultipliers, raySphereIntersect } from './rules';

const _aimDir = new THREE.Vector3();
const _shotOrigin = new THREE.Vector3();
const _wpPos = new THREE.Vector3();
const _toEnemy = new THREE.Vector3();

export interface FireWeaponContext {
  zone: ZoneId;
  save: SaveData;
  isAiming: boolean;
  camera: THREE.PerspectiveCamera;
  cameraRig: CameraRig;
  combat: CombatSystem;
  character: CharacterRig;
  traversal: TraversalSystem;
  particles: ParticlePool;
  physics: PhysicsWorld;
  world: WorldRefs;
  enemies: EnemyManager;
  puzzle: PuzzleSystem;
  sound: SoundEngine;
  showToast: (text: string, tone?: 'neutral' | 'gold' | 'warning') => void;
  triggerHaptic: (weak: number, strong: number, durationMs: number) => void;
  onShortcutCut: () => void;
  onHitPulse?: (strength: number) => void;
}

/**
 * Resolves a single player weapon fire action with zero per-frame allocations:
 * handles bow perfect-draw sweet spots, scattergun pellets, rope shortcuts,
 * Breacher shield stagger multipliers, and enemy/world impact feedback.
 */
export function resolveWeaponFire(ctx: FireWeaponContext): boolean {
  const shot = ctx.combat.tryFire(ctx.save.upgrades, ctx.isAiming);
  if (!shot.fired) return false;

  ctx.character.triggerMuzzleFlash(shot.weapon, shot.barrelIndex);
  if (shot.weapon === 'pistols' || shot.weapon === 'scattergun') {
    ctx.particles.ejectShellCasing(
      ctx.traversal.position,
      ctx.traversal.yaw,
      shot.weapon,
      shot.barrelIndex
    );
    ctx.enemies.notifySound(ctx.traversal.position.x, ctx.traversal.position.z, 24, ctx.zone);
  } else if (shot.perfectDraw) {
    ctx.showToast('Perfect Draw · Critical Shot', 'gold');
  }

  ctx.sound.playWeaponFire(shot.weapon, ctx.combat.focusActive);
  ctx.cameraRig.addRecoil(
    shot.weapon === 'scattergun' ? 0.032 : 0.011,
    (Math.random() - 0.5) * 0.012
  );
  ctx.cameraRig.addShake(shot.weapon === 'scattergun' ? 0.28 : 0.07);

  ctx.cameraRig.getAimForward(_aimDir);
  _shotOrigin.copy(ctx.camera.position);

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

    const wallHit = ctx.physics.raycastWallHit(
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
    for (const sc of ctx.world.shortcuts) {
      if (sc.triggered || sc.zone !== ctx.zone) continue;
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
        ctx.onShortcutCut();
        const meshes = ctx.world.shortcutMeshes.get(sc.id);
        if (meshes) {
          meshes.platform.position.y = sc.platformDroppedY;
          meshes.rope.visible = false;
          meshes.knot.visible = false;
        }
        const col = ctx.physics.colliders[sc.colliderIndex];
        if (col) {
          const halfH = (col.maxY - col.minY) * 0.5;
          col.minY = sc.platformDroppedY - halfH;
          col.maxY = sc.platformDroppedY + halfH;
          ctx.physics.markDirty();
        }
        ctx.particles.spawnBurst(sc.ropeTarget.x, sc.ropeTarget.y, sc.ropeTarget.z, 12, 5.2, 0xd9b282);
        ctx.sound.playMechanismStone();
        ctx.sound.playChime(659.25);
        ctx.triggerHaptic(0.25, 0.5, 110);
        ctx.showToast(`${sc.label} — shortcut lowered!`, 'gold');
        break;
      }
    }
    if (hitShortcut) continue;

    let bestEnemy: EnemyEntity | null = null;
    let bestDist = wallHit.dist;
    let isCrit = false;

    for (const e of ctx.enemies.enemies) {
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

      if (!isCrit && ctx.enemies.checkShieldBlock(bestEnemy, _shotOrigin)) {
        if (shot.shieldStaggerMult > 1.1) {
          bestEnemy.stagger += shot.stagger * shot.shieldStaggerMult * 0.45;
          bestEnemy.flashTimer = 0.09;
        }
        shieldBlocked = true;
        ctx.particles.spawnBurst(hitX, hitY, hitZ, 9, 6.2, 0xffd27a);
        ctx.sound.playShieldClang(bestEnemy.position);
        continue;
      }

      hitAny = true;
      if (isCrit || shot.perfectDraw) critAny = true;
      let dmg = ctx.combat.computeShotDamage(
        shot.weapon,
        isCrit || shot.perfectDraw,
        ctx.save.upgrades,
        shot.perfectDraw
      );
      if (bestEnemy.kind === 'sentinel') {
        dmg = Math.max(1, Math.round(dmg * ctx.puzzle.getBossShieldMultiplier()));
      }
      const killed = ctx.enemies.applyDamage(
        bestEnemy,
        dmg,
        shot.stagger * (isCrit ? 1.5 : 1),
        'combat',
        shot.weapon === 'bow'
      );
      if (killed) killedAny = true;
      if (isCrit || shot.perfectDraw) {
        const mult = getCombatMultipliers(
          ctx.save.settings.combatDifficulty,
          ctx.save.settings.ngPlus.glassCannon
        );
        ctx.combat.addFocus('crit', ctx.save.upgrades.focusDuration, mult.focusGain);
      }
      ctx.particles.spawnBurst(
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
      ctx.particles.spawnBurst(
        _shotOrigin.x + nx * wallHit.dist,
        _shotOrigin.y + ny * wallHit.dist,
        _shotOrigin.z + nz * wallHit.dist,
        wallHit.surface === 'bronze' ? 7 : 4,
        wallHit.surface === 'bronze' ? 4.8 : 3.4,
        color
      );
      if (p === 0) {
        ctx.sound.playSurfaceImpact(wallHit.surface, {
          x: _shotOrigin.x + nx * wallHit.dist,
          y: _shotOrigin.y + ny * wallHit.dist,
          z: _shotOrigin.z + nz * wallHit.dist,
        });
      }
    }
  }

  if (hitAny) {
    ctx.combat.triggerHitFeedback(critAny, killedAny);
    const tunedHitstop =
      shot.weapon === 'bow' && critAny
        ? 0.045
        : shot.weapon === 'scattergun'
        ? 0.032
        : 0.012;
    ctx.combat.hitstopTimer = Math.max(ctx.combat.hitstopTimer, tunedHitstop);
    if (critAny || killedAny || shot.weapon === 'scattergun') {
      ctx.onHitPulse?.(killedAny ? 0.72 : critAny ? 0.58 : 0.34);
    }
    ctx.sound.playImpact(critAny, hitAny && !critAny);
  } else if (shieldBlocked) {
    ctx.showToast('Shield blocked — flank or aim for weakpoint!', 'warning');
  }

  return true;
}

/**
 * Checks whether the player camera reticle is currently aligned with a staggered
 * enemy eligible for a Grapple-Strike Finisher within grapple range.
 */
export function hasGrappleStrikeTarget(
  camera: THREE.PerspectiveCamera,
  cameraRig: CameraRig,
  playerPos: THREE.Vector3,
  enemies: EnemyManager,
  zone: ZoneId
): boolean {
  cameraRig.getAimForward(_aimDir);
  _shotOrigin.copy(camera.position);
  for (const e of enemies.enemies) {
    if (e.state === 'dead' || e.zone !== zone) continue;
    if (e.state !== 'stagger' && !(e.kind === 'sentinel' && e.exposedVents)) continue;
    const dist = Math.hypot(e.position.x - playerPos.x, e.position.z - playerPos.z);
    if (dist > 18 || dist < 1.5) continue;
    _toEnemy.set(
      e.position.x - _shotOrigin.x,
      e.position.y + e.height * 0.55 - _shotOrigin.y,
      e.position.z - _shotOrigin.z
    );
    const proj = _toEnemy.dot(_aimDir);
    if (proj <= 0) continue;
    const perpSq = _toEnemy.lengthSq() - proj * proj;
    if (perpSq <= Math.max(1.2, e.radius * 1.65) ** 2) return true;
  }
  return false;
}
