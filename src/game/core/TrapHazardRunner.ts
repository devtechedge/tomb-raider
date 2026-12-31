import * as THREE from 'three';
import type { SoundEngine } from '../audio/SoundEngine';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { CombatSystem } from '../systems/CombatSystem';
import type { EnemyManager } from '../systems/EnemyAI';
import type { HazardSystem } from '../systems/HazardSystem';
import type { TraversalSystem } from '../systems/TraversalSystem';
import type { VfxManager } from '../systems/VfxManager';
import type { GameMode, ZoneId } from '../types';
import type { CameraRig } from './CameraRig';
import type { ParticlePool } from './ParticlePool';
import type { PhysicsWorld } from './Physics';

const _hurtSrc = new THREE.Vector3();

export interface TrapHazardContext {
  dt: number;
  totalTime: number;
  zone: ZoneId;
  mode: GameMode;
  isCrouching: boolean;
  hazards: HazardSystem;
  vfx: VfxManager;
  world: WorldRefs;
  physics: PhysicsWorld;
  traversal: TraversalSystem;
  enemies: EnemyManager;
  combat: CombatSystem;
  cameraRig: CameraRig;
  particles: ParticlePool;
  sound: SoundEngine;
  showToast: (text: string, tone?: 'neutral' | 'gold' | 'warning') => void;
  onArrowRecovered: (amount: number) => void;
}

/**
 * Runs world traps (dart lanes, pendulums, steam vents, crumbling ledges)
 * and transient VFX hazards (shockwaves, falling debris, ammo pickups).
 * Also allows wolves & soldiers lured into active Zone 2 steam vents to take trap damage.
 */
export function runTrapsAndHazards(ctx: TrapHazardContext): void {
  const { dt, totalTime, zone, mode, isCrouching, hazards, vfx, world, physics, traversal, enemies, combat, cameraRig, particles, sound } = ctx;
  const p = traversal.position;
  const hurtPlayer = (dmg: number, sx: number, sy: number, sz: number) => {
    if (traversal.invulnTimer > 0 || mode !== 'playing') return;
    _hurtSrc.set(sx, sy, sz);
    enemies.onPlayerHit?.(dmg, _hurtSrc);
  };

  hazards.update(
    dt,
    totalTime,
    zone,
    p,
    traversal.grounded,
    isCrouching || traversal.state === 'dodge',
    world,
    physics,
    {
      onPlayerHurt: hurtPlayer,
      onStoneTrigger: () => sound.playMechanismStone(),
      onBurst: (x, y, z, count, speed, colorHex) => particles.spawnBurst(x, y, z, count, speed, colorHex),
      onEnemyDartHit: (x, _y, z, dirX, dirZ, length, halfWidth) => {
        for (const e of enemies.enemies) {
          if (e.state === 'dead' || e.zone !== zone) continue;
          const rx = e.position.x - x;
          const rz = e.position.z - z;
          const along = rx * dirX + rz * dirZ;
          const side = Math.abs(rx * -dirZ + rz * dirX);
          if (along > -0.5 && along < length && side < halfWidth + e.radius) {
            enemies.applyDamage(e, e.kind === 'wolf' ? 38 : 26, 24, 'trap', false);
            particles.spawnBurst(e.position.x, e.position.y + 0.9, e.position.z, 8, 4.2, 0xffaa44);
          }
        }
      },
    }
  );

  // Wolves and ground enemies lured over active thermal steam vents suffer stagger + burn damage
  for (const vent of world.steamVents) {
    if (!vent.active || vent.zone !== zone) continue;
    for (const e of enemies.enemies) {
      if (e.state === 'dead' || e.kind === 'sentinel' || e.zone !== zone) continue;
      if (Math.hypot(e.position.x - vent.position.x, e.position.z - vent.position.z) <= vent.radius + e.radius * 0.6) {
        if (e.flashTimer <= 0.01) {
          enemies.applyDamage(e, e.kind === 'wolf' ? 18 : 12, 20, 'trap', false);
          particles.spawnBurst(e.position.x, e.position.y + 0.7, e.position.z, 6, 3.0, 0xe6f0ef);
        }
      }
    }
  }

  vfx.update(
    dt,
    totalTime,
    p,
    (x, _y, z) => {
      particles.spawnBurst(x, -1.6, z, 18, 6.2, 0xc49c6e);
      cameraRig.addShake(0.35);
      sound.playMechanismStone();
      if (zone === 'zone3' && Math.hypot(p.x - x, p.z - z) < 2.4) {
        hurtPlayer(20, x, -1.5, z);
      }
    },
    (weapon, amount) => {
      combat.addAmmoPickup(weapon, amount);
      if (weapon === 'bow') ctx.onArrowRecovered(amount);
      sound.playReloadClick();
      ctx.showToast(
        weapon === 'pistols'
          ? `+${amount} 9mm Rounds`
          : weapon === 'bow'
          ? `+${amount} Arrows`
          : `+${amount} Shells`,
        'neutral'
      );
    },
    (damage, sx, sy, sz) => hurtPlayer(damage, sx, sy, sz)
  );
}
