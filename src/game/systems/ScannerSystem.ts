import * as THREE from 'three';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { PuzzleDifficulty } from '../types';

interface ClonedTargetEntry {
  mesh: THREE.Mesh;
  clonedMat: THREE.MeshStandardMaterial;
  origEmissive: THREE.Color;
  origIntensity: number;
  baseEmissive: number;
}

const _worldPos = new THREE.Vector3();
const _scanGold = new THREE.Color(0xe5ad4c);

export class ScannerSystem {
  public active = false;
  public cooldown = 0;
  public duration = 0;
  private pulseOrigin = new THREE.Vector3();
  private pulseRing: THREE.Mesh;
  private pulseMat: THREE.MeshBasicMaterial;
  private innerRing: THREE.Mesh;
  private innerMat: THREE.MeshBasicMaterial;
  private maxRadius = 34;
  private currentRadius = 0;
  private registered = false;
  private clonedTargets: ClonedTargetEntry[] = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.RingGeometry(0.86, 1.0, 56);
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

    const innerGeo = new THREE.RingGeometry(0.42, 0.48, 48);
    innerGeo.rotateX(-Math.PI / 2);
    this.innerMat = new THREE.MeshBasicMaterial({
      color: 0xf4d898,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.innerRing = new THREE.Mesh(innerGeo, this.innerMat);
    this.innerRing.visible = false;
    scene.add(this.innerRing);
  }

  /**
   * Clones shared MeshStandardMaterials on scannable world targets once so
   * pulse highlights never corrupt shared bronze/verdigris/inscription materials.
   */
  public registerTargets(world: WorldRefs): void {
    if (this.registered) return;
    this.registered = true;
    const seen = new Set<THREE.Mesh>();

    for (const item of world.scannableMeshes) {
      item.obj.traverse((child) => {
        if (
          child instanceof THREE.Mesh &&
          !seen.has(child) &&
          child.material instanceof THREE.MeshStandardMaterial
        ) {
          seen.add(child);
          const clonedMat = child.material.clone();
          const origEmissive = clonedMat.emissive.clone();
          const origIntensity = clonedMat.emissiveIntensity;
          child.material = clonedMat;
          this.clonedTargets.push({
            mesh: child,
            clonedMat,
            origEmissive,
            origIntensity,
            baseEmissive: item.baseEmissive,
          });
        }
      });
    }
  }

  public trigger(
    origin: THREE.Vector3,
    upgradeLevel: number,
    puzzleDifficulty: PuzzleDifficulty
  ): boolean {
    if (this.cooldown > 0) return false;
    this.maxRadius = 34 + upgradeLevel * 12;
    this.duration = puzzleDifficulty === 'purist' ? 1.5 : 4.2 + upgradeLevel * 1.5;
    this.cooldown = 5.0;
    this.active = true;
    this.currentRadius = 1.0;
    this.pulseOrigin.copy(origin);

    this.pulseRing.position.set(origin.x, origin.y + 0.25, origin.z);
    this.pulseRing.scale.setScalar(1);
    this.pulseRing.visible = true;
    this.pulseMat.opacity = puzzleDifficulty === 'purist' ? 0.34 : 0.72;

    this.innerRing.position.set(origin.x, origin.y + 0.28, origin.z);
    this.innerRing.scale.setScalar(0.8);
    this.innerRing.visible = true;
    this.innerMat.opacity = puzzleDifficulty === 'purist' ? 0.2 : 0.55;
    return true;
  }

  public getCooldownPct(): number {
    return Math.max(0, Math.min(1, 1 - this.cooldown / 5.0));
  }

  private restoreAllTargets(): void {
    for (const entry of this.clonedTargets) {
      entry.clonedMat.emissive.copy(entry.origEmissive);
      entry.clonedMat.emissiveIntensity = entry.origIntensity;
    }
  }

  public update(dt: number, world: WorldRefs, puzzleDifficulty: PuzzleDifficulty): void {
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (!this.registered) {
      this.registerTargets(world);
    }

    if (!this.active) return;

    this.duration -= dt;
    this.currentRadius = Math.min(this.maxRadius, this.currentRadius + dt * 28);
    this.pulseRing.scale.setScalar(this.currentRadius);
    this.pulseMat.opacity = Math.max(0, this.pulseMat.opacity - dt * 0.36);

    const innerScale = Math.min(this.maxRadius * 0.92, this.innerRing.scale.x + dt * 19);
    this.innerRing.scale.setScalar(innerScale);
    this.innerMat.opacity = Math.max(0, this.innerMat.opacity - dt * 0.42);

    const globalFade = Math.max(0, Math.min(1, this.duration / 1.1));

    // Distance-gated wave highlight on cloned materials only (suppressed in Purist mode)
    if (puzzleDifficulty !== 'purist') {
      for (const entry of this.clonedTargets) {
        entry.mesh.getWorldPosition(_worldPos);
        const dist = _worldPos.distanceTo(this.pulseOrigin);
        if (dist <= this.currentRadius && dist <= this.maxRadius) {
          // Crest flare right as wave crosses target, settling to gentle gold ping
          const behindWave = this.currentRadius - dist;
          const crest = behindWave < 4.5 ? 1 - behindWave / 4.5 : 0;
          const strength = Math.min(1, (0.48 + crest * 0.52) * globalFade);
          entry.clonedMat.emissive.copy(entry.origEmissive).lerp(_scanGold, strength * 0.85);
          entry.clonedMat.emissiveIntensity = Math.max(
            entry.origIntensity,
            THREE.MathUtils.lerp(entry.origIntensity, 1.35 + crest * 0.75, strength)
          );
        } else {
          entry.clonedMat.emissive.copy(entry.origEmissive);
          entry.clonedMat.emissiveIntensity = entry.origIntensity;
        }
      }
    }

    if (this.duration <= 0) {
      this.active = false;
      this.pulseRing.visible = false;
      this.innerRing.visible = false;
      this.restoreAllTargets();
    }
  }

  public dispose(): void {
    this.restoreAllTargets();
    for (const entry of this.clonedTargets) {
      entry.clonedMat.dispose();
    }
    this.clonedTargets = [];
    this.pulseRing.geometry.dispose();
    this.pulseMat.dispose();
    this.innerRing.geometry.dispose();
    this.innerMat.dispose();
  }
}
