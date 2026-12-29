import type { AABB, SurfaceType, Vec3Like, WaterVolume } from '../types';
import { resolveCylinderAABB } from './rules';

export interface PhysicsStepResult {
  grounded: boolean;
  surface: SurfaceType;
  inWater: boolean;
  waterDepth: number;
  hitWall: boolean;
  hitCeiling: boolean;
  fatalFall: boolean;
  ledgeCandidate: {
    x: number;
    y: number;
    z: number;
    normalX: number;
    normalZ: number;
    clearanceOk: boolean;
  } | null;
}

export interface RaycastHitResult {
  dist: number;
  hit: boolean;
  surface: SurfaceType;
  nx: number;
  ny: number;
  nz: number;
}

const GRID_CELL = 8;

function cellKey(cx: number, cz: number): number {
  return ((cx + 512) << 10) ^ (cz + 512);
}

export class PhysicsWorld {
  public colliders: AABB[] = [];
  public waterVolumes: WaterVolume[] = [];
  public gateState: Map<string, boolean> = new Map();

  private grid = new Map<number, number[]>();
  private gridDirty = true;
  private indexedColliderCount = 0;
  private queryScratch: number[] = [];
  private seenStamp = 1;
  private seen = new Int32Array(256);

  public rebuildSpatialGrid(): void {
    this.grid.clear();
    if (this.seen.length < this.colliders.length + 16) {
      this.seen = new Int32Array(this.colliders.length + 64);
    }
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      const minCX = Math.floor(b.minX / GRID_CELL);
      const maxCX = Math.floor(b.maxX / GRID_CELL);
      const minCZ = Math.floor(b.minZ / GRID_CELL);
      const maxCZ = Math.floor(b.maxZ / GRID_CELL);
      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cz = minCZ; cz <= maxCZ; cz++) {
          const key = cellKey(cx, cz);
          let bucket = this.grid.get(key);
          if (!bucket) {
            bucket = [];
            this.grid.set(key, bucket);
          }
          bucket.push(i);
        }
      }
    }
    this.indexedColliderCount = this.colliders.length;
    this.gridDirty = false;
  }

  public markDirty(): void {
    this.gridDirty = true;
  }

  public setGateOpen(gateId: string, open: boolean): void {
    this.gateState.set(gateId, open);
  }

  public isColliderActive(box: AABB): boolean {
    if (box.isGate && box.gateId && this.gateState.get(box.gateId)) {
      return false;
    }
    return true;
  }

  private collectNearby(minX: number, maxX: number, minZ: number, maxZ: number): number[] {
    if (
      this.gridDirty ||
      this.colliders.length !== this.indexedColliderCount ||
      (this.colliders.length > 0 && this.grid.size === 0)
    ) {
      this.rebuildSpatialGrid();
    }
    if (this.seen.length < this.colliders.length + 4) {
      this.seen = new Int32Array(this.colliders.length + 64);
    }
    this.queryScratch.length = 0;
    this.seenStamp = (this.seenStamp + 1) & 0x3fffffff;
    if (this.seenStamp === 0) {
      this.seen.fill(0);
      this.seenStamp = 1;
    }
    const stamp = this.seenStamp;
    const minCX = Math.floor(minX / GRID_CELL);
    const maxCX = Math.floor(maxX / GRID_CELL);
    const minCZ = Math.floor(minZ / GRID_CELL);
    const maxCZ = Math.floor(maxZ / GRID_CELL);
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const bucket = this.grid.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const idx = bucket[k];
          if (this.seen[idx] !== stamp) {
            this.seen[idx] = stamp;
            this.queryScratch.push(idx);
          }
        }
      }
    }
    return this.queryScratch;
  }

  public queryGroundHeight(x: number, z: number, maxFootY: number): { y: number; surface: SurfaceType } | null {
    const candidates = this.collectNearby(x - 0.25, x + 0.25, z - 0.25, z + 0.25);
    let bestY = -Infinity;
    let bestSurface: SurfaceType = 'basalt';
    for (let c = 0; c < candidates.length; c++) {
      const box = this.colliders[candidates[c]];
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

  public queryOverheadEnclosure(x: number, y: number, z: number): number {
    const hit = this.raycastWallHit(x, y + 1.5, z, 0, 1, 0, 26);
    if (!hit.hit) return 0; // open sky
    return Math.max(0.35, Math.min(1.0, 1 - hit.dist / 28));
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

  public hasStandClearance(x: number, y: number, z: number, radius = 0.34, height = 1.65): boolean {
    const candidates = this.collectNearby(x - radius, x + radius, z - radius, z + radius);
    for (let c = 0; c < candidates.length; c++) {
      const b = this.colliders[candidates[c]];
      if (!this.isColliderActive(b)) continue;
      if (y + height <= b.minY + 0.05 || y >= b.maxY - 0.05) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      if ((x - cx) ** 2 + (z - cz) ** 2 < radius * radius * 0.9) {
        return false;
      }
    }
    return true;
  }

  /**
   * Swept displacement helper: substeps large moves to eliminate tunneling through thin walls/gates.
   */
  public resolveActorSwept(
    pos: Vec3Like,
    prevPos: Vec3Like,
    radius: number,
    height: number,
    forwardX: number,
    forwardZ: number,
    isAirborne: boolean
  ): PhysicsStepResult {
    const dx = pos.x - prevPos.x;
    const dy = pos.y - prevPos.y;
    const dz = pos.z - prevPos.z;
    const moveDist = Math.hypot(dx, dy, dz);
    const maxStep = Math.max(0.28, radius * 0.85);
    const steps = Math.max(1, Math.min(6, Math.ceil(moveDist / maxStep)));

    let result: PhysicsStepResult = {
      grounded: false,
      surface: 'sandstone',
      inWater: false,
      waterDepth: 0,
      hitWall: false,
      hitCeiling: false,
      fatalFall: false,
      ledgeCandidate: null,
    };

    const curX = pos.x;
    const curY = pos.y;
    const curZ = pos.z;

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      if (steps > 1) {
        pos.x = prevPos.x + dx * t;
        pos.y = prevPos.y + dy * t;
        pos.z = prevPos.z + dz * t;
      } else {
        pos.x = curX;
        pos.y = curY;
        pos.z = curZ;
      }
      result = this.resolveActor(pos, radius, height, forwardX, forwardZ, isAirborne);
      if (result.hitWall || result.grounded || result.hitCeiling || result.fatalFall) {
        if (s < steps && result.hitWall) break;
      }
    }
    return result;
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
    let hitCeiling = false;
    let ledgeCandidate: PhysicsStepResult['ledgeCandidate'] = null;

    const candidates = this.collectNearby(pos.x - radius - 0.5, pos.x + radius + 0.5, pos.z - radius - 0.5, pos.z + radius + 0.5);

    // Four solver iterations for rock-solid corner & pillar stability
    for (let iter = 0; iter < 4; iter++) {
      for (let c = 0; c < candidates.length; c++) {
        const box = this.colliders[candidates[c]];
        if (!this.isColliderActive(box)) continue;

        const res = resolveCylinderAABB(pos, radius, height, box);
        pos.x = res.x;
        pos.y = res.y;
        pos.z = res.z;

        if (res.grounded) {
          grounded = true;
          surface = box.surface;
        }
        if (res.hitCeiling) {
          hitCeiling = true;
        }
        if (res.hitWall) {
          hitWall = true;
          if (iter === 0 && isAirborne && box.climbable) {
            const lipDiff = box.maxY - (pos.y + height * 0.72);
            if (lipDiff >= -0.35 && lipDiff <= 0.78) {
              const facingDot = -(res.normalX * forwardX + res.normalZ * forwardZ);
              if (facingDot > 0.32) {
                const mantleX = pos.x - res.normalX * 0.68;
                const mantleZ = pos.z - res.normalZ * 0.68;
                const clearanceOk = this.hasStandClearance(mantleX, box.maxY + 0.05, mantleZ, radius * 0.85, height);
                ledgeCandidate = {
                  x: pos.x,
                  y: box.maxY,
                  z: pos.z,
                  normalX: res.normalX,
                  normalZ: res.normalZ,
                  clearanceOk,
                };
              }
            }
          }
        }
      }
    }

    const water = this.queryWater(pos.x, pos.y + 0.15, pos.z);
    if (water.inWater && water.depth < 0.75 && grounded) {
      surface = 'water';
    }

    // True fatal chasm fall check (never clamp invisibly to y = -12)
    const fatalFall = pos.y < -13.5 && !water.inWater;

    return {
      grounded,
      surface,
      inWater: water.inWater,
      waterDepth: water.depth,
      hitWall,
      hitCeiling,
      fatalFall,
      ledgeCandidate,
    };
  }

  public raycastWallHit(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): RaycastHitResult {
    const endX = ox + dx * maxDist;
    const endZ = oz + dz * maxDist;
    const candidates = this.collectNearby(
      Math.min(ox, endX) - 0.25,
      Math.max(ox, endX) + 0.25,
      Math.min(oz, endZ) - 0.25,
      Math.max(oz, endZ) + 0.25
    );

    let closest = maxDist;
    let hit = false;
    let surface: SurfaceType = 'basalt';
    let nx = 0;
    let ny = 1;
    let nz = 0;

    for (let c = 0; c < candidates.length; c++) {
      const b = this.colliders[candidates[c]];
      if (!this.isColliderActive(b)) continue;
      // Ignore thin ground slabs when ray travels above them
      if (b.maxY - b.minY < 0.35 && oy > b.maxY && dy >= -0.05) continue;

      let tmin = -Infinity;
      let tmax = Infinity;
      let hitAxis = -1; // 0 = X, 1 = Y, 2 = Z

      // X slab
      if (Math.abs(dx) < 1e-8) {
        if (ox < b.minX || ox > b.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (b.minX - ox) * inv;
        let t2 = (b.maxX - ox) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitAxis = 0;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      // Y slab
      if (Math.abs(dy) < 1e-8) {
        if (oy < b.minY || oy > b.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (b.minY - oy) * inv;
        let t2 = (b.maxY - oy) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitAxis = 1;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      // Z slab
      if (Math.abs(dz) < 1e-8) {
        if (oz < b.minZ || oz > b.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (b.minZ - oz) * inv;
        let t2 = (b.maxZ - oz) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitAxis = 2;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }

      if (tmax >= 0 && tmin > 0.12 && tmin < closest && hitAxis !== -1) {
        closest = tmin;
        hit = true;
        surface = b.surface;
        if (hitAxis === 0) {
          nx = dx > 0 ? -1 : 1;
          ny = 0;
          nz = 0;
        } else if (hitAxis === 1) {
          nx = 0;
          ny = dy > 0 ? -1 : 1;
          nz = 0;
        } else {
          nx = 0;
          ny = 0;
          nz = dz > 0 ? -1 : 1;
        }
      }
    }

    return { dist: closest, hit, surface, nx, ny, nz };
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
    return this.raycastWallHit(ox, oy, oz, dx, dy, dz, maxDist).dist;
  }
}
