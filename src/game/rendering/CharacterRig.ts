import * as THREE from 'three';
import type { TraversalState, WeaponId } from '../types';
import type { ProceduralTextureSet } from './TextureFactory';

/**
 * Dr. Nadia Reyes — ~1.72m articulated expedition archaeologist.
 * Composite hierarchy with varied PBR roughness/metalness, leather bracers,
 * Kinetix-IV grapple gauntlet, Ocular Pulse scanner ring, swaying braid chain,
 * dual thigh holsters, and active weapon meshes.
 */
export class CharacterRig {
  public readonly root = new THREE.Group();
  public readonly contactShadow: THREE.Mesh;
  public readonly pelvis = new THREE.Group();
  public readonly spine = new THREE.Group();
  public readonly head = new THREE.Group();
  public readonly braidSegments: THREE.Group[] = [];

  public readonly leftArm = new THREE.Group();
  public readonly rightArm = new THREE.Group();
  public readonly leftForearm = new THREE.Group();
  public readonly rightForearm = new THREE.Group();

  public readonly leftLeg = new THREE.Group();
  public readonly rightLeg = new THREE.Group();
  public readonly leftShin = new THREE.Group();
  public readonly rightShin = new THREE.Group();

  private readonly leftPistol = new THREE.Group();
  private readonly rightPistol = new THREE.Group();
  private readonly bowGroup = new THREE.Group();
  private readonly scattergunGroup = new THREE.Group();
  private readonly grappleEmitterMat: THREE.MeshStandardMaterial;
  private readonly scannerRingMat: THREE.MeshStandardMaterial;
  private readonly bootMat: THREE.MeshStandardMaterial;
  private readonly trouserMat: THREE.MeshStandardMaterial;
  private readonly muzzleFlash: THREE.Mesh;
  private muzzleTimer = 0;

  private gaitPhase = 0;
  private wetness = 0;
  private braidVelX = 0;
  private braidVelZ = 0;
  private lastWeapon: WeaponId = 'pistols';

  constructor(textures: ProceduralTextureSet) {
    this.root.name = 'DrNadiaReyes';

    // Materials with calibrated PBR contrast (>= 0.25 roughness spread across neighbors)
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xb98261,
      roughness: 0.62,
      metalness: 0.0,
    });
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0xd9cdb8,
      roughness: 0.92,
      metalness: 0.0,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0x3a4036,
      map: textures.fabric.map,
      roughness: 0.85,
      metalness: 0.04,
    });
    this.trouserMat = new THREE.MeshStandardMaterial({
      color: 0x564c3e,
      roughness: 0.88,
      metalness: 0.02,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x452d1d,
      roughness: 0.56,
      metalness: 0.05,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: 0x2a2018,
      roughness: 0.72,
      metalness: 0.06,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x1a1412,
      roughness: 0.44,
      metalness: 0.08,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x2c3238,
      roughness: 0.3,
      metalness: 0.86,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd6b272,
      roughness: 0.24,
      metalness: 0.92,
    });
    this.grappleEmitterMat = new THREE.MeshStandardMaterial({
      color: 0x8f7443,
      emissive: 0xd6a44e,
      emissiveIntensity: 0.15,
      roughness: 0.28,
      metalness: 0.88,
    });
    this.scannerRingMat = new THREE.MeshStandardMaterial({
      color: 0x509ea0,
      emissive: 0x52c7c2,
      emissiveIntensity: 0.12,
      roughness: 0.22,
      metalness: 0.78,
    });

    // Contact shadow grounded right under boots
    const shadowGeo = new THREE.CircleGeometry(0.62, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.015;
    this.root.add(this.contactShadow);

    // Pelvis at ~0.94m height
    this.pelvis.position.set(0, 0.94, 0);
    this.root.add(this.pelvis);

    const hipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.2), this.trouserMat);
    hipMesh.castShadow = true;
    this.pelvis.add(hipMesh);

    // Utility belt + brass buckle
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.22), leatherMat);
    belt.position.y = 0.05;
    this.pelvis.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.03), brassMat);
    buckle.position.set(0, 0.05, -0.115);
    this.pelvis.add(buckle);

    // Field satchel on lower back
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.09), leatherMat);
    satchel.position.set(0.09, 0.02, 0.13);
    this.pelvis.add(satchel);

    // Spine / torso
    this.spine.position.set(0, 0.08, 0);
    this.pelvis.add(this.spine);

    const torsoTank = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.4, 0.175), tankMat);
    torsoTank.position.y = 0.22;
    torsoTank.castShadow = true;
    this.spine.add(torsoTank);

    // Tactical charcoal-olive vest panels
    const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.34, 0.06), vestMat);
    vestBack.position.set(0, 0.24, 0.08);
    vestBack.castShadow = true;
    this.spine.add(vestBack);

    const vestLeft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.205), vestMat);
    vestLeft.position.set(-0.095, 0.24, 0.0);
    vestLeft.castShadow = true;
    this.spine.add(vestLeft);

    const vestRight = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.205), vestMat);
    vestRight.position.set(0.095, 0.24, 0.0);
    vestRight.castShadow = true;
    this.spine.add(vestRight);

    // Cross-body leather strap & brass carabiner
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.215), leatherMat);
    strap.position.set(0, 0.25, 0);
    strap.rotation.z = 0.56;
    this.spine.add(strap);

    // Neck & head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 10), skinMat);
    neck.position.set(0, 0.46, 0);
    this.spine.add(neck);

    this.head.position.set(0, 0.56, 0);
    this.spine.add(this.head);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinMat);
    cranium.scale.set(0.92, 1.06, 0.96);
    cranium.castShadow = true;
    this.head.add(cranium);

    // Hair cap + bangs framing face
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.set(0, 0.015, 0.018);
    this.head.add(hairCap);

    // Articulated dark braid chain (secondary sway physics)
    let parentObj: THREE.Object3D = this.head;
    for (let i = 0; i < 4; i++) {
      const segGroup = new THREE.Group();
      segGroup.position.set(0, i === 0 ? -0.02 : -0.105, i === 0 ? 0.11 : 0.01);
      const radius = 0.036 - i * 0.0055;
      const bead = new THREE.Mesh(new THREE.CapsuleGeometry(radius, 0.065, 5, 8), hairMat);
      bead.position.y = -0.04;
      segGroup.add(bead);
      if (i === 0 || i === 3) {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, 0.007, 6, 12), brassMat);
        tie.rotation.x = Math.PI / 2;
        tie.position.y = -0.01;
        segGroup.add(tie);
      }
      parentObj.add(segGroup);
      this.braidSegments.push(segGroup);
      parentObj = segGroup;
    }

    // Left Arm (houses Kinetix-IV magnetic piton grapple bracer)
    this.leftArm.position.set(-0.2, 0.37, 0);
    this.spine.add(this.leftArm);
    const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.22, 5, 8), skinMat);
    lUpper.position.y = -0.14;
    lUpper.castShadow = true;
    this.leftArm.add(lUpper);

    this.leftForearm.position.set(0, -0.27, 0);
    this.leftArm.add(this.leftForearm);
    const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.2, 5, 8), skinMat);
    lFore.position.y = -0.12;
    this.leftForearm.add(lFore);
    const lBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.15, 10), leatherMat);
    lBracer.position.y = -0.14;
    this.leftForearm.add(lBracer);
    const grappleHousing = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.06), this.grappleEmitterMat);
    grappleHousing.position.set(-0.025, -0.16, -0.035);
    this.leftForearm.add(grappleHousing);

    // Right Arm (houses Ocular Pulse archaeological scanner wrist ring)
    this.rightArm.position.set(0.2, 0.37, 0);
    this.spine.add(this.rightArm);
    const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.22, 5, 8), skinMat);
    rUpper.position.y = -0.14;
    rUpper.castShadow = true;
    this.rightArm.add(rUpper);

    this.rightForearm.position.set(0, -0.27, 0);
    this.rightArm.add(this.rightForearm);
    const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.2, 5, 8), skinMat);
    rFore.position.y = -0.12;
    this.rightForearm.add(rFore);
    const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.15, 10), leatherMat);
    rBracer.position.y = -0.14;
    this.rightForearm.add(rBracer);
    const scannerBand = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 6, 14), this.scannerRingMat);
    scannerBand.rotation.x = Math.PI / 2;
    scannerBand.position.y = -0.18;
    this.rightForearm.add(scannerBand);

    // Weapons attached to forearms
    const makePistol = () => {
      const g = new THREE.Group();
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.042, 0.19), gunmetalMat);
      slide.position.set(0, 0, -0.07);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.095, 0.042), leatherMat);
      grip.position.set(0, -0.05, 0.0);
      grip.rotation.x = 0.22;
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.02), brassMat);
      sight.position.set(0, 0.025, -0.14);
      g.add(slide, grip, sight);
      g.position.set(0, -0.24, -0.02);
      g.rotation.x = Math.PI / 2;
      return g;
    };
    this.leftPistol.add(makePistol());
    this.rightPistol.add(makePistol());
    this.leftForearm.add(this.leftPistol);
    this.rightForearm.add(this.rightPistol);

    // Expedition Recurve Bow
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.045), brassMat);
    const upperLimb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.03), leatherMat);
    upperLimb.position.set(0, 0.3, 0.06);
    upperLimb.rotation.x = 0.28;
    const lowerLimb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.03), leatherMat);
    lowerLimb.position.set(0, -0.3, 0.06);
    lowerLimb.rotation.x = -0.28;
    this.bowGroup.add(riser, upperLimb, lowerLimb);
    this.bowGroup.position.set(0, -0.25, -0.06);
    this.bowGroup.visible = false;
    this.leftForearm.add(this.bowGroup);

    // Trench Scattergun
    const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), gunmetalMat);
    sgBarrel.rotation.x = Math.PI / 2;
    sgBarrel.position.set(0, 0, -0.22);
    const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.08, 0.32), leatherMat);
    sgStock.position.set(0, -0.025, 0.04);
    const sgPump = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8), brassMat);
    sgPump.rotation.x = Math.PI / 2;
    sgPump.position.set(0, -0.02, -0.26);
    this.scattergunGroup.add(sgBarrel, sgStock, sgPump);
    this.scattergunGroup.position.set(0, -0.24, -0.04);
    this.scattergunGroup.rotation.x = Math.PI / 2;
    this.scattergunGroup.visible = false;
    this.rightForearm.add(this.scattergunGroup);

    // Muzzle flash billboard cone
    const flashGeo = new THREE.OctahedronGeometry(0.11, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd584,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlash.position.set(0, -0.24, -0.34);
    this.muzzleFlash.visible = false;
    this.rightForearm.add(this.muzzleFlash);

    // Legs + dual thigh holsters + hiking boots
    const buildLeg = (side: number, legGroup: THREE.Group, shinGroup: THREE.Group) => {
      legGroup.position.set(side * 0.105, -0.04, 0);
      this.pelvis.add(legGroup);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.33, 5, 8), this.trouserMat);
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      legGroup.add(thigh);

      // Dual thigh holster & strap
      const holsterStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.071, 0.045, 10), leatherMat);
      holsterStrap.position.y = -0.2;
      legGroup.add(holsterStrap);
      const holsterBox = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.15, 0.095), leatherMat);
      holsterBox.position.set(side * 0.082, -0.2, 0.01);
      legGroup.add(holsterBox);

      shinGroup.position.set(0, -0.44, 0);
      legGroup.add(shinGroup);

      const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 5, 8), this.trouserMat);
      calf.position.y = -0.17;
      calf.castShadow = true;
      shinGroup.add(calf);

      const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.14, 10), this.bootMat);
      bootUpper.position.y = -0.36;
      shinGroup.add(bootUpper);

      const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.075, 0.22), this.bootMat);
      bootFoot.position.set(0, -0.43, -0.05);
      bootFoot.castShadow = true;
      shinGroup.add(bootFoot);
    };

    buildLeg(-1, this.leftLeg, this.leftShin);
    buildLeg(1, this.rightLeg, this.rightShin);
  }

  public triggerMuzzleFlash(): void {
    this.muzzleTimer = 0.065;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.5);
  }

  public setWeaponVisible(weapon: WeaponId): void {
    if (weapon === this.lastWeapon) return;
    this.lastWeapon = weapon;
    this.leftPistol.visible = weapon === 'pistols';
    this.rightPistol.visible = weapon === 'pistols';
    this.bowGroup.visible = weapon === 'bow';
    this.scattergunGroup.visible = weapon === 'scattergun';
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
    weapon: WeaponId
  ): void {
    this.setWeaponVisible(weapon);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleFlash.visible = false;
    }

    // Wetness buildup on boots & lower trousers
    const targetWet = inWater ? 1 : 0;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, inWater ? 4.0 : 0.25, dt);
    this.bootMat.roughness = THREE.MathUtils.lerp(0.72, 0.22, this.wetness);
    this.trouserMat.roughness = THREE.MathUtils.lerp(0.88, 0.45, this.wetness * 0.7);

    // Subtle diegetic emissive cues on wrist gear
    this.grappleEmitterMat.emissiveIntensity = state === 'grapple_swing' ? 1.4 : 0.14;
    this.scannerRingMat.emissiveIntensity = scannerActive ? 1.8 : 0.12;

    // Distance-synced gait phase so boots never skate
    const strideFreq = state === 'sprint' ? 1.55 : state === 'crouch' ? 2.1 : 1.75;
    if (speed > 0.25 && (state === 'walk' || state === 'jog' || state === 'sprint' || state === 'crouch' || state === 'swim')) {
      this.gaitPhase += dt * speed * strideFreq;
    }

    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const blend = Math.min(1, speed / 4.5);

    // Target pose variables
    let pelvisY = 0.94;
    let spineRotX = 0;
    let lLegX = 0;
    let rLegX = 0;
    let lShinX = 0;
    let rShinX = 0;
    let lArmX = 0;
    let rArmX = 0;
    let lForeX = -0.18;
    let rForeX = -0.18;
    let rootSpinX = 0;

    if (state === 'idle') {
      pelvisY = 0.94 + Math.sin(time * 2.1) * 0.012;
      spineRotX = Math.sin(time * 2.1) * 0.025;
      lArmX = 0.05;
      rArmX = 0.05;
    } else if (state === 'walk' || state === 'jog' || state === 'sprint') {
      const amp = state === 'sprint' ? 0.92 : 0.62 * blend;
      pelvisY = 0.93 + Math.abs(c) * (state === 'sprint' ? 0.065 : 0.035) * blend;
      spineRotX = state === 'sprint' ? 0.26 : 0.1 * blend;
      lLegX = s * amp;
      rLegX = -s * amp;
      lShinX = Math.max(0, -c) * amp * 0.95;
      rShinX = Math.max(0, c) * amp * 0.95;
      lArmX = -s * amp * 0.72;
      rArmX = s * amp * 0.72;
      lForeX = -0.45 - Math.abs(s) * 0.25;
      rForeX = -0.45 - Math.abs(s) * 0.25;
    } else if (state === 'crouch') {
      pelvisY = 0.62;
      spineRotX = 0.34;
      lLegX = 0.52 + s * 0.32 * blend;
      rLegX = 0.52 - s * 0.32 * blend;
      lShinX = 0.85;
      rShinX = 0.85;
      lArmX = -0.2;
      rArmX = -0.2;
    } else if (state === 'jump' || state === 'fall') {
      pelvisY = 0.96;
      spineRotX = 0.14;
      lLegX = 0.38;
      rLegX = -0.28;
      lShinX = 0.52;
      rShinX = 0.34;
      lArmX = -0.75;
      rArmX = -0.55;
    } else if (state === 'dodge') {
      pelvisY = 0.62;
      rootSpinX = -0.65;
      spineRotX = 0.55;
      lLegX = 0.9;
      rLegX = 0.7;
      lShinX = 1.1;
      rShinX = 1.1;
    } else if (state === 'backflip') {
      pelvisY = 0.9;
      rootSpinX = time * 11;
      lLegX = 0.8;
      rLegX = 0.8;
      lShinX = 1.2;
      rShinX = 1.2;
    } else if (state === 'grapple_swing') {
      pelvisY = 0.94;
      spineRotX = -0.18;
      lArmX = -2.45;
      lForeX = -0.1;
      rArmX = 0.35;
      lLegX = -0.35;
      rLegX = 0.4;
      lShinX = 0.45;
      rShinX = 0.75;
    } else if (state === 'ledge_hang') {
      pelvisY = 0.82;
      lArmX = -2.85;
      rArmX = -2.85;
      lForeX = -0.25;
      rForeX = -0.25;
      lLegX = -0.1;
      rLegX = -0.25;
      lShinX = 0.4;
      rShinX = 0.65;
    } else if (state === 'swim') {
      pelvisY = 0.78 + Math.sin(time * 2.8) * 0.04;
      spineRotX = 0.62;
      lLegX = s * 0.45;
      rLegX = -s * 0.45;
      lArmX = -1.2 + c * 0.65;
      rArmX = -1.2 - c * 0.65;
    } else if (state === 'dead') {
      pelvisY = 0.25;
      rootSpinX = -Math.PI / 2;
    }

    // Override arms & torso when aiming
    if (aiming && state !== 'dead') {
      const pitchClamp = THREE.MathUtils.clamp(aimPitch, -0.75, 0.75);
      rArmX = -Math.PI / 2 + pitchClamp;
      rForeX = -0.04;
      if (weapon === 'pistols') {
        lArmX = -Math.PI / 2 + pitchClamp;
        lForeX = -0.04;
      } else {
        lArmX = -Math.PI / 2 + pitchClamp + 0.08;
        lForeX = -0.25;
      }
      spineRotX = 0.06;
    }

    const dampK = 14;
    this.pelvis.position.y = THREE.MathUtils.damp(this.pelvis.position.y, pelvisY, dampK, dt);
    this.pelvis.rotation.x = THREE.MathUtils.damp(this.pelvis.rotation.x, rootSpinX, 12, dt);
    this.spine.rotation.x = THREE.MathUtils.damp(this.spine.rotation.x, spineRotX, dampK, dt);
    this.leftLeg.rotation.x = THREE.MathUtils.damp(this.leftLeg.rotation.x, lLegX, dampK, dt);
    this.rightLeg.rotation.x = THREE.MathUtils.damp(this.rightLeg.rotation.x, rLegX, dampK, dt);
    this.leftShin.rotation.x = THREE.MathUtils.damp(this.leftShin.rotation.x, lShinX, dampK, dt);
    this.rightShin.rotation.x = THREE.MathUtils.damp(this.rightShin.rotation.x, rShinX, dampK, dt);
    this.leftArm.rotation.x = THREE.MathUtils.damp(this.leftArm.rotation.x, lArmX, 18, dt);
    this.rightArm.rotation.x = THREE.MathUtils.damp(this.rightArm.rotation.x, rArmX, 18, dt);
    this.leftForearm.rotation.x = THREE.MathUtils.damp(this.leftForearm.rotation.x, lForeX, 18, dt);
    this.rightForearm.rotation.x = THREE.MathUtils.damp(this.rightForearm.rotation.x, rForeX, 18, dt);

    // Secondary braid chain sway
    const targetBraidX = 0.16 + Math.min(0.65, speed * 0.08) + Math.sin(time * 2.5) * 0.04;
    const targetBraidZ = Math.sin(this.gaitPhase) * 0.06 * blend;
    this.braidVelX = THREE.MathUtils.damp(this.braidVelX, targetBraidX, 8, dt);
    this.braidVelZ = THREE.MathUtils.damp(this.braidVelZ, targetBraidZ, 8, dt);
    for (let i = 0; i < this.braidSegments.length; i++) {
      this.braidSegments[i].rotation.x = this.braidVelX * (i === 0 ? 1 : 0.4);
      this.braidSegments[i].rotation.z = this.braidVelZ * (0.6 + i * 0.25);
    }
  }
}
