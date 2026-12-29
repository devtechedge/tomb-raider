import * as THREE from 'three';
import {
  isSteamVentActive,
  stepCrumblingLedgeState,
  stepDartTrapState,
} from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { ZoneId } from '../types';

export interface HazardCallbacks {
  onPlayerHurt: (damage: number, sx: number, sy: number, sz: number) => void;
  onStoneTrigger: () => void;
  onBurst: (x: number, y: number, z: number, count: number, speed: number, colorHex: number) => void;
  onEnemyDartHit: (
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    length: number,
    halfWidth: number
  ) => void;
}

/**
 * Coordinates crumbling ledges, swinging bronze pendulums, pressure-triggered dart traps,
 * thermal steam vents, and shootable pulley shortcuts using pure tested rules helpers.
 */
export class HazardSystem {
  public update(
    dt: number,
    totalTime: number,
    zone: ZoneId,
    playerPos: THREE.Vector3,
    grounded: boolean,
    isCrouching: boolean,
    world: WorldRefs,
    physics: PhysicsWorld,
    cb: HazardCallbacks
  ): void {
    // 1. Crumbling ledges
    for (const l of world.crumblingLedges) {
      const mesh = world.crumblingMeshes.get(l.id);
      const standing =
        l.state === 'solid' &&
        grounded &&
        Math.abs(playerPos.x - l.position.x) < l.size.x * 0.55 &&
        Math.abs(playerPos.z - l.position.z) < l.size.z * 0.55 &&
        Math.abs(playerPos.y - (l.position.y + l.size.y * 0.5)) < 0.35;
      const step = stepCrumblingLedgeState(l.state, l.timer, standing, dt);
      l.state = step.state;
      l.timer = step.timer;
      if (step.justShook) {
        cb.onStoneTrigger();
      }
      if (l.state === 'shaking' && mesh) {
        mesh.position.x = l.position.x + Math.sin(totalTime * 48) * 0.06;
        mesh.position.y = l.position.y - (1.15 - l.timer) * 0.08;
      }
      if (step.justFell) {
        if (mesh) mesh.visible = false;
        const col = physics.colliders[l.colliderIndex];
        if (col) {
          col.minY = -999;
          col.maxY = -998;
          physics.markDirty();
        }
        cb.onBurst(l.position.x, l.position.y, l.position.z, 12, 5.0, 0xbfa27a);
      }
    }

    // 2. Swinging bronze pendulums
    for (const pd of world.pendulums) {
      pd.hitCooldown = Math.max(0, pd.hitCooldown - dt);
      const angle = Math.sin(totalTime * pd.speed + pd.phase) * pd.maxAngle;
      const pm = world.pendulumMeshes.get(pd.id);
      if (pm) pm.rotation.z = angle;
      if (zone === pd.zone && pd.hitCooldown <= 0) {
        const bx = pd.pivot.x + Math.sin(angle) * pd.length;
        const by = pd.pivot.y - Math.cos(angle) * pd.length;
        const bz = pd.pivot.z;
        if (Math.hypot(playerPos.x - bx, playerPos.z - bz) < 1.3 && Math.abs(playerPos.y + 0.85 - by) < 1.45) {
          pd.hitCooldown = 1.1;
          cb.onPlayerHurt(22, bx, by, bz);
        }
      }
    }

    // 3. Pressure-triggered dart traps
    for (const dtDef of world.dartTraps) {
      const dm = world.dartMeshes.get(dtDef.id);
      const mat = dm?.material as THREE.MeshStandardMaterial | undefined;
      const tripped =
        dtDef.state === 'armed' &&
        zone === dtDef.zone &&
        Math.abs(playerPos.x - dtDef.position.x) < dtDef.halfWidth &&
        Math.abs(playerPos.z - dtDef.position.z) < dtDef.halfWidth &&
        Math.abs(playerPos.y - dtDef.position.y) < 0.7;

      const step = stepDartTrapState(dtDef.state, dtDef.timer, tripped, dt);
      if (dtDef.state === 'armed' && step.state === 'telegraph') {
        cb.onStoneTrigger();
      }
      dtDef.state = step.state;
      dtDef.timer = step.timer;

      if (dtDef.state === 'telegraph' && mat) {
        mat.emissive.setHex(0xe69f4c);
        mat.emissiveIntensity = 0.65 + Math.sin(totalTime * 28) * 0.45;
      } else if (dtDef.state === 'cooldown' && mat) {
        mat.emissiveIntensity = 0.08;
      }

      if (step.didFire) {
        cb.onBurst(
          dtDef.position.x + dtDef.dirX * 3.5,
          dtDef.position.y + 0.85,
          dtDef.position.z + dtDef.dirZ * 3.5,
          10,
          7.0,
          0xf4d38c
        );
        if (!isCrouching) {
          const rx = playerPos.x - dtDef.position.x;
          const rz = playerPos.z - dtDef.position.z;
          const along = rx * dtDef.dirX + rz * dtDef.dirZ;
          const side = Math.abs(rx * -dtDef.dirZ + rz * dtDef.dirX);
          if (along > -0.5 && along < dtDef.length && side < dtDef.halfWidth + 0.5) {
            cb.onPlayerHurt(18, dtDef.position.x, dtDef.position.y + 0.8, dtDef.position.z);
          }
        }
        cb.onEnemyDartHit(
          dtDef.position.x,
          dtDef.position.y + 0.8,
          dtDef.position.z,
          dtDef.dirX,
          dtDef.dirZ,
          dtDef.length,
          dtDef.halfWidth
        );
      }
    }

    // 4. Thermal steam vents
    for (const v of world.steamVents) {
      v.hitCooldown = Math.max(0, v.hitCooldown - dt);
      v.active = isSteamVentActive(totalTime, v.cyclePeriod, v.phaseOffset);
      const plumes = world.steamVentMeshes.get(v.id);
      if (plumes) {
        for (let i = 0; i < plumes.length; i++) {
          const pm = plumes[i];
          pm.visible = v.active;
          if (v.active) {
            pm.position.y = v.position.y + 0.5 + ((totalTime * 3.4 + i * 0.7) % 2.8);
            pm.scale.setScalar(0.75 + i * 0.25 + Math.sin(totalTime * 9 + i) * 0.12);
          }
        }
      }
      if (zone === v.zone && v.active && v.hitCooldown <= 0) {
        if (Math.hypot(playerPos.x - v.position.x, playerPos.z - v.position.z) < v.radius) {
          v.hitCooldown = 0.85;
          cb.onPlayerHurt(12, v.position.x, v.position.y + 0.5, v.position.z);
        }
      }
    }
  }
}
