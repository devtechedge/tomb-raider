import * as THREE from 'three';
import { getScannerEchoDuration, getScannerRange } from '../core/rules';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { PuzzleDifficulty } from '../types';

export type ScanCategory = 'grapple' | 'puzzle' | 'enemy' | 'relic';

interface ClonedTargetEntry {
  mesh: THREE.Mesh;
  clonedMat: THREE.MeshStandardMaterial;
  origEmissive: THREE.Color;
  origIntensity: number;
  baseEmissive: number;
  category: ScanCategory;
}

const _worldPos = new THREE.Vector3();
const _scanGold = new THREE.Color(0xf0b84e); // Grapple & climbable
const _scanTeal = new THREE.Color(0x4fd1c5); // Puzzle / mirror / lever / plate
const _scanCrimson = new THREE.Color(0xe85a3a); // Enemy / shield / weakpoint
const _scanIvory = new THREE.Color(0xf4ead2); // Relics / shards / inscriptions
const _hiGold = new THREE.Color(0xffdf33);
const _hiTeal = new THREE.Color(0x28fff2);
const _hiCrimson = new THREE.Color(0xff3b2f);
const _hiIvory = new THREE.Color(0xffffff);

function inferCategory(obj: THREE.Object3D): ScanCategory {
  const n = (obj.name || '').toLowerCase();
  const cat = obj.userData?.scanCategory as ScanCategory | undefined;
  if (cat === 'grapple' || cat === 'puzzle' || cat === 'enemy' || cat === 'relic') return cat;
  if (n.includes('anchor') || n.includes('grapple') || n.includes('climb') || n.includes('ledge')) {
    return 'grapple';
  }
  if (n.includes('relic') || n.includes('shard') || n.includes('crown') || n.includes('inscription')) {
    return 'relic';
  }
  if (n.includes('enemy') || n.includes('sentinel') || n.includes('shield') || n.includes('weak')) {
    return 'enemy';
  }
  return 'puzzle';
}

export class ScannerSystem {
  public active = false;
  public cooldown = 0;
  public duration = 0;
  private pulseOrigin = new THREE.Vector3();
  private pulseRing: THREE.Mesh;
  private pulseMat: THREE.MeshBasicMaterial;
  private innerRing: THREE.Mesh;
  private innerMat: THREE.MeshBasicMaterial;
  private maxRadius = getScannerRange(0);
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

    const relicSet = new Set<THREE.Object3D>();
    world.relicMeshes.forEach((m) => relicSet.add(m));
    world.shardMeshes.forEach((m) => relicSet.add(m));

    for (const item of world.scannableMeshes) {
      const cat: ScanCategory = relicSet.has(item.obj) ? 'relic' : inferCategory(item.obj);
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
            category: cat,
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
    this.maxRadius = getScannerRange(upgradeLevel);
    this.duration = puzzleDifficulty === 'purist' ? 1.5 : getScannerEchoDuration(upgradeLevel);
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

  private getCategoryColor(category: ScanCategory, highContrast: boolean): THREE.Color {
    if (highContrast) {
      if (category === 'grapple') return _hiGold;
      if (category === 'puzzle') return _hiTeal;
      if (category === 'enemy') return _hiCrimson;
      return _hiIvory;
    }
    if (category === 'grapple') return _scanGold;
    if (category === 'puzzle') return _scanTeal;
    if (category === 'enemy') return _scanCrimson;
    return _scanIvory;
  }

  public update(
    dt: number,
    world: WorldRefs,
    puzzleDifficulty: PuzzleDifficulty,
    highContrast = false
  ): void {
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

    // Distance-gated category-coded highlight on cloned materials only (suppressed in Purist mode)
    if (puzzleDifficulty !== 'purist') {
      const peakIntensity = highContrast ? 2.15 : 1.4;
      for (const entry of this.clonedTargets) {
        entry.mesh.getWorldPosition(_worldPos);
        const dist = _worldPos.distanceTo(this.pulseOrigin);
        if (dist <= this.currentRadius && dist <= this.maxRadius) {
          const behindWave = this.currentRadius - dist;
          const crest = behindWave < 4.5 ? 1 - behindWave / 4.5 : 0;
          const strength = Math.min(1, (0.5 + crest * 0.5) * globalFade);
          const color = this.getCategoryColor(entry.category, highContrast);
          entry.clonedMat.emissive.copy(entry.origEmissive).lerp(color, strength * (highContrast ? 1.0 : 0.88));
          entry.clonedMat.emissiveIntensity = Math.max(
            entry.origIntensity,
            THREE.MathUtils.lerp(entry.origIntensity, peakIntensity + crest * 0.8, strength)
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
