import * as THREE from 'three';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { PuzzleDifficulty } from '../types';

export class ScannerSystem {
  public active = false;
  public cooldown = 0;
  public duration = 0;
  private pulseRing: THREE.Mesh;
  private pulseMat: THREE.MeshBasicMaterial;
  private maxRadius = 34;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.RingGeometry(0.85, 1.0, 48);
    geo.rotateX(-Math.PI / 2);
    this.pulseMat = new THREE.MeshBasicMaterial({
      color: 0xe6b963,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.pulseRing = new THREE.Mesh(geo, this.pulseMat);
    this.pulseRing.visible = false;
    scene.add(this.pulseRing);
  }

  public trigger(
    origin: THREE.Vector3,
    upgradeLevel: number,
    puzzleDifficulty: PuzzleDifficulty
  ): boolean {
    if (this.cooldown > 0) return false;
    this.maxRadius = 34 + upgradeLevel * 12;
    this.duration = puzzleDifficulty === 'purist' ? 1.5 : 4.0 + upgradeLevel * 1.5;
    this.cooldown = 5.0;
    this.active = true;

    this.pulseRing.position.set(origin.x, origin.y + 0.25, origin.z);
    this.pulseRing.scale.setScalar(1);
    this.pulseRing.visible = true;
    this.pulseMat.opacity = puzzleDifficulty === 'purist' ? 0.35 : 0.72;
    return true;
  }

  public getCooldownPct(): number {
    return Math.max(0, Math.min(1, 1 - this.cooldown / 5.0));
  }

  public update(dt: number, world: WorldRefs, puzzleDifficulty: PuzzleDifficulty): void {
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.active) {
      this.duration -= dt;
      const expand = this.pulseRing.scale.x + dt * 26;
      this.pulseRing.scale.setScalar(Math.min(this.maxRadius, expand));
      this.pulseMat.opacity = Math.max(0, this.pulseMat.opacity - dt * 0.42);

      // Subtle amber diegetic glow on scannable world targets (suppressed in Purist mode)
      if (puzzleDifficulty !== 'purist') {
        for (const item of world.scannableMeshes) {
          item.obj.traverse((child) => {
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
              child.material.emissive.setHex(0xe5ad4c);
              child.material.emissiveIntensity = Math.max(item.baseEmissive, 0.9);
            }
          });
        }
      }

      if (this.duration <= 0) {
        this.active = false;
        this.pulseRing.visible = false;
        for (const item of world.scannableMeshes) {
          item.obj.traverse((child) => {
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
              child.material.emissiveIntensity = item.baseEmissive;
            }
          });
        }
      }
    }
  }

  public dispose(): void {
    this.pulseRing.geometry.dispose();
    this.pulseMat.dispose();
  }
}
