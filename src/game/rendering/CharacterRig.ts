import * as THREE from 'three';
import { OUTFIT_PATINAS, SCARF_FINISHES } from '../core/rules';
import type { OutfitPatina, ScarfFinishId, TraversalState, WeaponId } from '../types';
import type { ProceduralTextureSet } from './TextureFactory';
import { CharacterAnimator, type CharacterUpdateOptions } from './character/CharacterAnimator';
import { buildCharacterRig, type BuiltCharacterRig } from './character/CharacterMeshBuilder';

const _wristScratch = new THREE.Vector3();

/**
 * Dr. Nadia Reyes — ~1.72m articulated expedition archaeologist.
 * Thin facade over CharacterMeshBuilder and CharacterAnimator with leak-free disposal.
 */
export class CharacterRig {
  private readonly rig: BuiltCharacterRig;
  private readonly animator = new CharacterAnimator();
  private lastWeapon: WeaponId = 'pistols';

  public readonly root: THREE.Group;
  public readonly pelvis: THREE.Group;
  public readonly spine: THREE.Group;
  public readonly head: THREE.Group;
  public readonly braidSegments: THREE.Group[];
  public readonly leftArm: THREE.Group;
  public readonly rightArm: THREE.Group;
  public readonly leftForearm: THREE.Group;
  public readonly rightForearm: THREE.Group;
  public readonly leftLeg: THREE.Group;
  public readonly rightLeg: THREE.Group;
  public readonly leftShin: THREE.Group;
  public readonly rightShin: THREE.Group;

  constructor(textures: ProceduralTextureSet) {
    this.rig = buildCharacterRig(textures);
    this.root = this.rig.root;
    this.pelvis = this.rig.pelvis;
    this.spine = this.rig.spine;
    this.head = this.rig.head;
    this.braidSegments = this.rig.braidSegments;
    this.leftArm = this.rig.leftArm;
    this.rightArm = this.rig.rightArm;
    this.leftForearm = this.rig.leftForearm;
    this.rightForearm = this.rig.rightForearm;
    this.leftLeg = this.rig.leftLeg;
    this.rightLeg = this.rig.rightLeg;
    this.leftShin = this.rig.leftShin;
    this.rightShin = this.rig.rightShin;
  }

  public getLeftWristWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.rig.leftWristSocket.getWorldPosition(_wristScratch);
    return out.copy(_wristScratch);
  }

  public triggerMuzzleFlash(weapon: WeaponId, barrelIndex: 0 | 1 = 0): void {
    this.animator.triggerMuzzleFlash(this.rig, weapon, barrelIndex);
  }

  public getWetness(): number {
    return this.animator.getWetness();
  }

  public applyPatina(patina: OutfitPatina): void {
    const def = OUTFIT_PATINAS.find((p) => p.id === patina) ?? OUTFIT_PATINAS[0];
    this.rig.tankMat.color.setHex(def.tankHex);
    this.rig.vestMat.color.setHex(def.vestHex);
    this.rig.trouserMat.color.setHex(def.trouserHex);
    this.rig.scarfMat.color.setHex(def.scarfHex);
  }

  public applyScarfFinish(scarfId: ScarfFinishId): void {
    const def = SCARF_FINISHES.find((s) => s.id === scarfId) ?? SCARF_FINISHES[0];
    this.rig.scarfMat.color.set(def.colorHex);
    this.rig.scarfMat.emissive.set(def.emissiveHex);
    this.rig.scarfMat.emissiveIntensity = scarfId === 'crimson' ? 0.08 : 0.24;
  }

  public applyScarfFinish(scarfId: ScarfFinishId): void {
    const def = SCARF_FINISHES.find((s) => s.id === scarfId) ?? SCARF_FINISHES[0];
    this.rig.scarfMat.color.set(def.colorHex);
    this.rig.scarfMat.emissive.set(def.emissiveHex);
    this.rig.scarfMat.emissiveIntensity = scarfId === 'crimson' ? 0.08 : 0.24;
  }

  public setWeaponVisible(weapon: WeaponId): void {
    if (weapon === this.lastWeapon) return;
    this.lastWeapon = weapon;
    this.rig.leftPistol.visible = weapon === 'pistols';
    this.rig.rightPistol.visible = weapon === 'pistols';
    this.rig.bowGroup.visible = weapon === 'bow';
    this.rig.scattergunGroup.visible = weapon === 'scattergun';
    this.rig.stowedBow.visible = weapon !== 'bow';
    this.rig.stowedScattergun.visible = weapon !== 'scattergun';
    for (const gp of this.rig.stowedPistols) {
      gp.visible = weapon !== 'pistols';
    }
  }

  public update(
    dt: number,
    time: number,
    state: TraversalState,
    speed: number,
    aiming: boolean,
    aimPitch: number,
    inWater: boolean,
    scannerActive: boolean,
    weapon: WeaponId,
    options?: CharacterUpdateOptions
  ): void {
    this.setWeaponVisible(weapon);
    this.animator.update(
      this.rig,
      dt,
      time,
      state,
      speed,
      aiming,
      aimPitch,
      inWater,
      scannerActive,
      weapon,
      options
    );
  }

  public dispose(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (!geos.has(obj.geometry)) {
          geos.add(obj.geometry);
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) {
            if (!mats.has(m)) {
              mats.add(m);
              m.dispose();
            }
          }
        } else if (!mats.has(obj.material)) {
          mats.add(obj.material);
          obj.material.dispose();
        }
      }
    });
    this.root.removeFromParent();
  }
}
