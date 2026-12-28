import type { AABB, SurfaceType, Vec3Like, WaterVolume } from '../types';
import { resolveCylinderAABB } from './rules';

export interface PhysicsStepResult {
  grounded: boolean;
  surface: SurfaceType;
  inWater: boolean;
  waterDepth: number;
  hitWall: boolean;
  ledgeCandidate: {
    x: number;
    y: number;
    z: number;
    normalX: number;
    normalZ: number;
  } | null;
}

export class PhysicsWorld {
  public colliders: AABB[] = [];
  public waterVolumes: WaterVolume[] = [];
  public gateState: Map<string, boolean> = new Map();

  public setGateOpen(gateId: string, open: boolean): void {
    this.gateState.set(gateId, open);
  }

  public isColliderActive(box: AABB): boolean {
    if (box.isGate && box.gateId && this.gateState.get(box.gateId)) {
      return false;
    }
    return true;
  }

  public queryGroundHeight(x: number, z: number, maxFootY: number): { y: number; surface: SurfaceType } | null {
    let bestY = -Infinity;
    let bestSurface: SurfaceType = 'basalt';
    for (let i = 0; i < this.colliders.length; i++) {
      const box = this.colliders[i];
      if (!this.isColliderActive(box)) continue;
      if (x >= box.minX - 0.12 && x <= box.maxX + 0.12 && z >= box.minZ - 0.12 && z <= box.maxZ + 0.12) {
        if (box.maxY <= maxFootY + 0.45 && box.maxY > bestY) {
          bestY = box.maxY;
          bestSurface = box.surface;
        }
      }
    }
    if (bestY === -Infinity) return null;
    return { y: bestY, surface: bestSurface };
  }

  public queryWater(x: number, y: number, z: number): { inWater: boolean; depth: number; surfaceY: number } {
    for (let i = 0; i < this.waterVolumes.length; i++) {
      const w = this.waterVolumes[i];
      if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ && y >= w.minY && y <= w.surfaceY) {
        return {
          inWater: true,
          depth: Math.max(0, w.surfaceY - y),
          surfaceY: w.surfaceY,
        };
      }
    }
    return { inWater: false, depth: 0, surfaceY: -999 };
  }

  public resolveActor(
    pos: Vec3Like,
    radius: number,
    height: number,
    forwardX: number,
    forwardZ: number,
    isAirborne: boolean
  ): PhysicsStepResult {
    let grounded = false;
    let surface: SurfaceType = 'sandstone';
    let hitWall = false;
    let ledgeCandidate: PhysicsStepResult['ledgeCandidate'] = null;

    // Two solver iterations for tight corner stability
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < this.colliders.length; i++) {
        const box = this.colliders[i];
        if (!this.isColliderActive(box)) continue;

        const res = resolveCylinderAABB(pos, radius, height, box);
        pos.x = res.x;
        pos.y = res.y;
        pos.z = res.z;

        if (res.grounded) {
          grounded = true;
          surface = box.surface;
        }
        if (res.hitWall) {
          hitWall = true;
          // Detect climbable ledge lip when airborne near the top edge
          if (isAirborne && box.climbable) {
            const lipDiff = box.maxY - (pos.y + height * 0.72);
            if (lipDiff >= -0.35 && lipDiff <= 0.75) {
              const facingDot = -(res.normalX * forwardX + res.normalZ * forwardZ);
              if (facingDot > 0.35) {
                ledgeCandidate = {
                  x: pos.x,
                  y: box.maxY,
                  z: pos.z,
                  normalX: res.normalX,
                  normalZ: res.normalZ,
                };
              }
            }
          }
        }
      }
    }

    // Clamp to outer canyon safety bounds so player never falls into infinity
    if (pos.y < -12) {
      pos.y = -12;
      grounded = true;
    }

    const water = this.queryWater(pos.x, pos.y + 0.15, pos.z);
    if (water.inWater && water.depth < 0.75 && grounded) {
      surface = 'water';
    }

    return {
      grounded,
      surface,
      inWater: water.inWater,
      waterDepth: water.depth,
      hitWall,
      ledgeCandidate,
    };
  }

  public raycastWallDistance(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): number {
    let closest = maxDist;
    const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (!this.isColliderActive(b)) continue;
      // Ignore very thin ground slabs for camera pull-in unless directly hitting
      if (b.maxY - b.minY < 0.45 && oy > b.maxY) continue;

      const t1 = (b.minX - ox) * invX;
      const t2 = (b.maxX - ox) * invX;
      const t3 = (b.minY - oy) * invY;
      const t4 = (b.maxY - oy) * invY;
      const t5 = (b.minZ - oz) * invZ;
      const t6 = (b.maxZ - oz) * invZ;

      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

      if (tmax >= 0 && tmin <= tmax && tmin > 0.15 && tmin < closest) {
        closest = tmin;
      }
    }
    return closest;
  }
}
