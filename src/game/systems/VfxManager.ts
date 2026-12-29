import * as THREE from 'three';
import type { WeaponId } from '../types';

export interface AmmoPickup {
  mesh: THREE.Mesh;
  weapon: WeaponId;
  amount: number;
  position: THREE.Vector3;
  active: boolean;
}

interface ShockwaveSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  maxRadius: number;
  damage: number;
  hitPlayer: boolean;
  active: boolean;
}

interface DebrisSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  delay: number;
  active: boolean;
  pos: THREE.Vector3;
}

const MAX_SHOCKWAVES = 8;
const MAX_DEBRIS = 6;
const MAX_PICKUPS = 16;

/**
 * Zero-GC pooled VFX manager for boss shockwaves, ceiling debris telegraph rings,
 * and enemy-dropped ammo pickups.
 */
export class VfxManager {
  private readonly shockwaveGeo: THREE.TorusGeometry;
  private readonly debrisRingGeo: THREE.RingGeometry;
  private readonly pickupGeo: THREE.OctahedronGeometry;
  private readonly pickupMats: Record<WeaponId, THREE.MeshStandardMaterial>;
  private readonly shockwaves: ShockwaveSlot[] = [];
  private readonly debris: DebrisSlot[] = [];
  public readonly pickups: AmmoPickup[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.shockwaveGeo = new THREE.TorusGeometry(1, 0.14, 8, 36);
    this.shockwaveGeo.rotateX(Math.PI / 2);

    this.debrisRingGeo = new THREE.RingGeometry(0.45, 2.35, 24);
    this.debrisRingGeo.rotateX(-Math.PI / 2);

    this.pickupGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.pickupMats = {
      pistols: new THREE.MeshStandardMaterial({
        color: 0xd6b272,
        emissive: 0xa07830,
        emissiveIntensity: 0.75,
        roughness: 0.3,
        metalness: 0.8,
      }),
      bow: new THREE.MeshStandardMaterial({
        color: 0x52c7c2,
        emissive: 0x268582,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.65,
      }),
      scattergun: new THREE.MeshStandardMaterial({
        color: 0xc86442,
        emissive: 0x92381c,
        emissiveIntensity: 0.8,
        roughness: 0.35,
        metalness: 0.55,
      }),
    };

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe69f4c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        age: 0,
        maxAge: 0.8,
        maxRadius: 8,
        damage: 0,
        hitPlayer: false,
        active: false,
      });
    }

    for (let i = 0; i < MAX_DEBRIS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd66838,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.debrisRingGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.debris.push({ mesh, mat, delay: 0, active: false, pos: new THREE.Vector3() });
    }

    for (let i = 0; i < MAX_PICKUPS; i++) {
      const mesh = new THREE.Mesh(this.pickupGeo, this.pickupMats.pistols);
      mesh.visible = false;
      scene.add(mesh);
      this.pickups.push({
        mesh,
        weapon: 'pistols',
        amount: 0,
        position: new THREE.Vector3(),
        active: false,
      });
    }
  }

  public spawnShockwave(x: number, y: number, z: number, maxRadius: number, damage = 0): void {
    const slot = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 0.72;
    slot.maxRadius = maxRadius;
    slot.damage = damage;
    slot.hitPlayer = false;
    slot.mesh.position.set(x, y + 0.25, z);
    slot.mesh.scale.set(0.4, 1, 0.4);
    slot.mat.opacity = 0.85;
    slot.mesh.visible = true;
  }

  public spawnDebrisTelegraph(x: number, y: number, z: number, delay = 1.05): void {
    const slot = this.debris.find((s) => !s.active) ?? this.debris[0];
    slot.active = true;
    slot.delay = delay;
    slot.pos.set(x, y, z);
    slot.mesh.position.set(x, y + 0.08, z);
    slot.mesh.scale.setScalar(1);
    slot.mat.opacity = 0.45;
    slot.mesh.visible = true;
  }

  public spawnAmmoPickup(x: number, y: number, z: number, weapon: WeaponId, amount: number): void {
    const slot = this.pickups.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.weapon = weapon;
    slot.amount = amount;
    slot.position.set(x, y + 0.55, z);
    slot.mesh.material = this.pickupMats[weapon];
    slot.mesh.position.copy(slot.position);
    slot.mesh.visible = true;
  }

  public update(
    dt: number,
    totalTime: number,
    playerPos: THREE.Vector3,
    onDebrisImpact: (x: number, y: number, z: number) => void,
    onPickupCollected: (weapon: WeaponId, amount: number) => void,
    onShockwaveHit?: (damage: number, sx: number, sy: number, sz: number) => void
  ): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      const t = sw.age / sw.maxAge;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
      } else {
        const rad = 0.4 + t * sw.maxRadius;
        sw.mesh.scale.set(rad, 1, rad);
        sw.mat.opacity = (1 - t) * 0.78;
        if (onShockwaveHit && !sw.hitPlayer && sw.damage > 0 && playerPos.y <= -1.35) {
          const dist = Math.hypot(playerPos.x - sw.mesh.position.x, playerPos.z - sw.mesh.position.z);
          if (Math.abs(dist - rad) < 0.85) {
            sw.hitPlayer = true;
            onShockwaveHit(sw.damage, sw.mesh.position.x, sw.mesh.position.y, sw.mesh.position.z);
          }
        }
      }
    }

    for (let i = 0; i < this.debris.length; i++) {
      const db = this.debris[i];
      if (!db.active) continue;
      db.delay -= dt;
      db.mat.opacity = 0.25 + 0.35 * Math.sin(totalTime * 16);
      if (db.delay <= 0) {
        db.active = false;
        db.mesh.visible = false;
        onDebrisImpact(db.pos.x, db.pos.y, db.pos.z);
      }
    }

    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (!pk.active) continue;
      pk.mesh.rotation.y += dt * 2.4;
      pk.mesh.position.y = pk.position.y + Math.sin(totalTime * 3.8 + i) * 0.1;
      const dx = playerPos.x - pk.position.x;
      const dz = playerPos.z - pk.position.z;
      const dy = playerPos.y + 0.8 - pk.position.y;
      if (dx * dx + dz * dz < 2.25 && Math.abs(dy) < 1.8) {
        pk.active = false;
        pk.mesh.visible = false;
        onPickupCollected(pk.weapon, pk.amount);
      }
    }
  }

  public clear(): void {
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    for (const db of this.debris) {
      db.active = false;
      db.mesh.visible = false;
    }
    for (const pk of this.pickups) {
      pk.active = false;
      pk.mesh.visible = false;
    }
  }

  public dispose(): void {
    this.clear();
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mat.dispose();
    }
    for (const db of this.debris) {
      this.scene.remove(db.mesh);
      db.mat.dispose();
    }
    for (const pk of this.pickups) {
      this.scene.remove(pk.mesh);
    }
    this.shockwaveGeo.dispose();
    this.debrisRingGeo.dispose();
    this.pickupGeo.dispose();
    this.pickupMats.pistols.dispose();
    this.pickupMats.bow.dispose();
    this.pickupMats.scattergun.dispose();
  }
}
