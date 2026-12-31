import * as THREE from 'three';
import {
  computeConductionRadius,
  resolveElementalInteraction,
} from './rules/systemsMath';
import type { ElementalZoneKind, SluiceTier, Vec3Like } from '../types';

export interface ActiveElementalZone {
  kind: ElementalZoneKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  damagePerSec: number;
  sightObscure: number;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

/**
 * Manages active elemental surface chemistry zones:
 * - Fire spreading across reeds/oil
 * - EMP arcs conducting across flooded cistern water
 * - Steam clouds obscuring AI line-of-sight when fire meets water
 */
export class ElementalChemistry {
  private readonly maxZones = 10;
  private readonly zones: ActiveElementalZone[] = [];
  private readonly group = new THREE.Group();
  private readonly discGeo = new THREE.CylinderGeometry(1, 1.15, 0.24, 14);
  private readonly steamGeo = new THREE.SphereGeometry(1, 10, 8);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  public trigger(
    trigger: 'fire' | 'emp' | 'steam',
    target: 'reeds' | 'oil' | 'water' | 'fire' | 'stone' | 'bronze',
    pos: Vec3Like,
    waterTier: SluiceTier = 'high'
  ): ElementalZoneKind | null {
    const res = resolveElementalInteraction(trigger, target);
    if (!res.spawnKind) return null;

    if (this.zones.length >= this.maxZones) {
      const old = this.zones.shift();
      if (old) {
        old.mesh.removeFromParent();
        (old.mesh.material as THREE.Material).dispose();
      }
    }

    const radius =
      res.spawnKind === 'electric_water'
        ? computeConductionRadius(waterTier, res.spreadRadius)
        : res.spreadRadius;

    const color =
      res.spawnKind === 'fire'
        ? 0xff6e18
        : res.spawnKind === 'electric_water'
        ? 0x4ae8ff
        : 0xdce4e6;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: res.spawnKind === 'steam' ? 0.34 : 0.42,
      depthWrite: false,
      blending: res.spawnKind === 'steam' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(res.spawnKind === 'steam' ? this.steamGeo : this.discGeo, mat);
    mesh.position.set(pos.x, pos.y + (res.spawnKind === 'steam' ? 1.15 : 0.14), pos.z);
    mesh.scale.set(radius * 0.45, res.spawnKind === 'steam' ? radius * 0.42 : 0.45, radius * 0.45);
    this.group.add(mesh);

    this.zones.push({
      kind: res.spawnKind,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      radius,
      damagePerSec: res.damagePerSec,
      sightObscure: res.sightObscure,
      life: res.durationSec,
      maxLife: res.durationSec,
      mesh,
    });
    return res.spawnKind;
  }

  public getActiveKinds(): ElementalZoneKind[] {
    const seen = new Set<ElementalZoneKind>();
    for (const z of this.zones) seen.add(z.kind);
    return Array.from(seen);
  }

  public getSightObscureAt(x: number, z: number): number {
    let best = 0;
    for (const zObj of this.zones) {
      if (zObj.sightObscure <= 0) continue;
      if (Math.hypot(x - zObj.x, z - zObj.z) <= zObj.radius) {
        best = Math.max(best, zObj.sightObscure);
      }
    }
    return best;
  }

  public update(
    dt: number,
    totalTime: number,
    onDamageCheck?: (kind: ElementalZoneKind, x: number, z: number, radius: number, dpsDt: number) => void
  ): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zObj = this.zones[i];
      zObj.life -= dt;
      if (zObj.life <= 0) {
        zObj.mesh.removeFromParent();
        (zObj.mesh.material as THREE.Material).dispose();
        this.zones.splice(i, 1);
        continue;
      }
      const age01 = 1 - zObj.life / zObj.maxLife;
      const growth = Math.min(1, age01 * 4.5);
      const fade = zObj.life < 1.2 ? zObj.life / 1.2 : 1;
      const pulse =
        zObj.kind === 'electric_water'
          ? 0.72 + Math.sin(totalTime * 28 + i) * 0.28
          : zObj.kind === 'fire'
          ? 0.85 + Math.sin(totalTime * 14 + i * 2) * 0.15
          : 1.0;
      const r = zObj.radius * (0.4 + 0.6 * growth);
      zObj.mesh.scale.set(
        r,
        zObj.kind === 'steam' ? r * (0.55 + age01 * 0.45) : 0.42,
        r
      );
      if (zObj.kind === 'steam') {
        zObj.mesh.position.y = zObj.y + 1.05 + age01 * 1.1;
      }
      (zObj.mesh.material as THREE.MeshBasicMaterial).opacity =
        (zObj.kind === 'steam' ? 0.34 : 0.42) * fade * pulse;
      if (onDamageCheck && zObj.damagePerSec > 0) {
        onDamageCheck(zObj.kind, zObj.x, zObj.z, r, zObj.damagePerSec * dt);
      }
    }
  }

  public reset(): void {
    for (const zObj of this.zones) {
      zObj.mesh.removeFromParent();
      (zObj.mesh.material as THREE.Material).dispose();
    }
    this.zones.length = 0;
  }

  public dispose(): void {
    this.reset();
    this.discGeo.dispose();
    this.steamGeo.dispose();
    this.group.removeFromParent();
  }
}
