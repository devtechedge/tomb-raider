import * as THREE from 'three';
import type { PhysicsWorld } from './Physics';
import { stepBuoyantCrate } from './rules/systemsMath';
import { stepBuoyantCrate } from './rules/systemsMath';
import { stepBuoyantCrate } from './rules/systemsMath';

interface DebrisBody {
  active: boolean;
  sleeping: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  life: number;
  maxLife: number;
  bounces: number;
  color: number;
  buoyant?: boolean;
}

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

export interface DebrisStepSummary {
  activeCount: number;
  bouncedThisStep: number;
}

/**
 * Pure rigid-body step helper exported for deterministic unit testing.
 */
export function stepDebrisBody(
  body: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    scale: number;
    bounces: number;
    sleeping: boolean;
  },
  floorY: number,
  dt: number,
  restitution = 0.42
): boolean {
  if (body.sleeping) return false;
  body.vy -= 18.5 * dt;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.z += body.vz * dt;
  const radius = Math.max(0.08, body.scale * 0.16);
  if (body.y - radius < floorY) {
    body.y = floorY + radius;
    if (Math.abs(body.vy) > 1.3 && body.bounces < 4) {
      body.vy = -body.vy * restitution;
      body.vx *= 0.72;
      body.vz *= 0.72;
      body.bounces++;
      return true;
    }
    body.vy = 0;
    body.vx *= 0.65;
    body.vz *= 0.65;
    if (body.vx * body.vx + body.vz * body.vz < 0.04) {
      body.sleeping = true;
    }
  }
  return false;
}

/**
 * Pooled GPU-instanced rigid-body debris shards (stone pillar chunks, bronze armor plates,
 * urn shards) that tumble, bounce off the spatial physics grid, and sleep cleanly (zero-GC).
 */
export class DebrisRigidBodySystem {
  private readonly maxCount = 64;
  private readonly mesh: THREE.InstancedMesh;
  private readonly bodies: DebrisBody[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      metalness: 0.25,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;

    for (let i = 0; i < this.maxCount; i++) {
      this.bodies.push({
        active: false,
        sleeping: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
        bounces: 0,
        color: 0xb69e7c,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      _col.setHex(0xb69e7c);
      this.mesh.setColorAt(i, _col);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public spawnCluster(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 5.5,
    baseScale = 1.0
  ): void {
    let colorDirty = false;
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.maxCount;
      const b = this.bodies[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      b.active = true;
      b.sleeping = false;
      b.x = x + (Math.random() - 0.5) * 0.5;
      b.y = y + Math.random() * 0.45;
      b.z = z + (Math.random() - 0.5) * 0.5;
      b.vx = Math.cos(ang) * spd;
      b.vy = 2.6 + Math.random() * (speed * 0.75);
      b.vz = Math.sin(ang) * spd;
      b.rx = Math.random() * Math.PI;
      b.ry = Math.random() * Math.PI;
      b.rz = Math.random() * Math.PI;
      b.vrx = (Math.random() - 0.5) * 11;
      b.vry = (Math.random() - 0.5) * 11;
      b.vrz = (Math.random() - 0.5) * 11;
      b.scale = baseScale * (0.65 + Math.random() * 0.9);
      b.maxLife = 6.5 + Math.random() * 3.5;
      b.life = b.maxLife;
      b.bounces = 0;
      b.color = colorHex;
      _col.setHex(colorHex);
      this.mesh.setColorAt(idx, _col);
      colorDirty = true;
    }
    if (colorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnBuoyantShard(x: number, y: number, z: number, colorHex = 0x8b6239, scale = 1.65): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxCount;
    const b = this.bodies[idx];
    b.active = true;
    b.sleeping = false;
    b.buoyant = true;
    b.x = x;
    b.y = y;
    b.z = z;
    b.vx = (Math.random() - 0.5) * 1.4;
    b.vy = 1.2;
    b.vz = (Math.random() - 0.5) * 1.4;
    b.rx = 0;
    b.ry = Math.random() * Math.PI * 2;
    b.rz = 0;
    b.vrx = 0.25;
    b.vry = 0.18;
    b.vrz = 0.2;
    b.scale = scale;
    b.maxLife = 45;
    b.life = 45;
    b.bounces = 0;
    b.color = colorHex;
    _col.setHex(colorHex);
    this.mesh.setColorAt(idx, _col);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number, physics: PhysicsWorld, waterLevelY?: number): DebrisStepSummary {
    let activeCount = 0;
    let bouncedThisStep = 0;
    let dirty = false;

    for (let i = 0; i < this.maxCount; i++) {
      const b = this.bodies[i];
      if (!b.active) continue;
      activeCount++;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        dirty = true;
        continue;
      }

      if (!b.sleeping) {
        const hit = physics.queryGroundHeight(b.x, b.z, b.y + 0.6);
        const floorY = hit ? hit.y : -4.0;
        if (b.buoyant && typeof waterLevelY === 'number' && b.z < -48 && b.z > -104) {
          const state = {
            y: b.y,
            vy: b.vy,
            halfHeight: Math.max(0.14, b.scale * 0.14),
            density: 0.58,
            tiltX: b.rx,
            tiltZ: b.rz,
          };
          const inW = stepBuoyantCrate(
            state,
            waterLevelY,
            18.5,
            Math.sin(b.life * 2.1 + b.x) * 0.22,
            Math.cos(b.life * 1.7 + b.z) * 0.22,
            dt
          );
          b.y = Math.max(floorY + state.halfHeight, state.y);
          b.vy = state.vy;
          b.rx = state.tiltX;
          b.rz = state.tiltZ;
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.vx *= Math.max(0, 1 - (inW ? 1.8 : 0.4) * dt);
          b.vz *= Math.max(0, 1 - (inW ? 1.8 : 0.4) * dt);
        } else {
          if (stepDebrisBody(b, floorY, dt)) {
            bouncedThisStep++;
          }
          b.rx += b.vrx * dt;
          b.ry += b.vry * dt;
          b.rz += b.vrz * dt;
          if (b.bounces >= 2) {
            b.vrx *= 0.88;
            b.vry *= 0.88;
            b.vrz *= 0.88;
          }
        }
      }

      const fade = b.life < 1.0 ? b.life : 1.0;
      _dummy.position.set(b.x, b.y, b.z);
      _dummy.rotation.set(b.rx, b.ry, b.rz);
      _dummy.scale.setScalar(b.scale * fade);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      dirty = true;
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    return { activeCount, bouncedThisStep };
  }

  public reset(): void {
    for (let i = 0; i < this.maxCount; i++) {
      this.bodies[i].active = false;
      this.bodies[i].sleeping = false;
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
