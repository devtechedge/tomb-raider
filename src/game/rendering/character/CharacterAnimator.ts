import * as THREE from 'three';
import { computeFootIkAdjustment, createVerletChain, stepVerletChain } from '../../core/rules';
import type { TraversalState, WeaponId } from '../../types';
import type { BuiltCharacterRig } from './CharacterMeshBuilder';

export interface CharacterUpdateOptions {
  backflipProgress?: number;
  reloading?: boolean;
  groundHeightAbove?: number;
  yaw?: number;
  cameraYaw?: number;
  windX?: number;
  windZ?: number;
  bandaging?: boolean;
  leftFootHitY?: number | null;
  rightFootHitY?: number | null;
  baseGroundY?: number;
  exhausted?: boolean;
  slopePitch?: number;
  bowCharge?: number;
  scannerCooldownPct?: number;
  bowReserve?: number;
}

/**
 * Procedural skeletal animation state machine for Dr. Nadia Reyes.
 * Handles gait cycles, foot IK, landing crouch absorption, breathing, blinking,
 * spring-damper braid with impulse kicks on dodge/grapple/land, barrel heat tint,
 * diegetic wrist scanner cooldown arc, and recurve bow limb flex.
 */
export class CharacterAnimator {
  private muzzleTimer = 0;
  private slideKickL = 0;
  private slideKickR = 0;
  private barrelHeat = 0;
  private sgPumpTimer = 0;
  private bowDraw = 0;
  private bowVibe = 0;
  private blinkTimer = 2.6;
  private blinkPhase = 0;
  private wasAirborne = false;
  private prevState: TraversalState = 'idle';
  private landDip = 0;
  private gaitPhase = 0;
  private wetness = 0;
  private dustLevel = 0;
  private braidAngleX = 0.16;
  private braidVelX = 0;
  private braidAngleZ = 0;
  private braidVelZ = 0;
  private bankAngle = 0;
  private prevYaw = 0;
  private readonly scarfChain = createVerletChain({ x: 0, y: 0, z: 0 }, 4, 0.24, 0.92);
  private readonly scarfAnchor = { x: 0, y: 0, z: 0 };
  private readonly scarfWind = { x: 0, y: 0, z: 0 };

  public getWetness(): number {
    return this.wetness;
  }

  public triggerMuzzleFlash(rig: BuiltCharacterRig, weapon: WeaponId, barrelIndex: 0 | 1): void {
    if (weapon === 'bow') {
      this.bowVibe = 1.0;
      return;
    }
    this.muzzleTimer = 0.062;
    rig.muzzleFlashL.visible = false;
    rig.muzzleFlashR.visible = false;
    rig.muzzleFlashSG.visible = false;
    if (weapon === 'scattergun') {
      rig.muzzleFlashSG.visible = true;
      rig.muzzleFlashSG.rotation.z = Math.random() * Math.PI * 2;
      rig.muzzleFlashSG.scale.setScalar(0.9 + Math.random() * 0.45);
      this.sgPumpTimer = 0.42;
    } else {
      const target = barrelIndex === 0 ? rig.muzzleFlashL : rig.muzzleFlashR;
      if (barrelIndex === 0) this.slideKickL = 0.048;
      else this.slideKickR = 0.048;
      this.barrelHeat = Math.min(1, this.barrelHeat + 0.24);
      target.visible = true;
      target.rotation.z = Math.random() * Math.PI * 2;
      target.scale.setScalar(0.82 + Math.random() * 0.42);
    }
  }

  public update(
    rig: BuiltCharacterRig,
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
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        rig.muzzleFlashL.visible = false;
        rig.muzzleFlashR.visible = false;
        rig.muzzleFlashSG.visible = false;
      }
    }

    // Contact shadow height fade
    const heightAbove = Math.max(0, options?.groundHeightAbove ?? 0);
    rig.contactShadow.position.y = -heightAbove + 0.02;
    rig.contactShadow.scale.setScalar(1 + heightAbove * 0.22);
    rig.contactShadowMat.opacity = 0.56 * Math.max(0, 1 - heightAbove / 4.5);

    // Wetness & dust wear
    this.wetness = THREE.MathUtils.damp(this.wetness, inWater ? 1 : 0, inWater ? 4.0 : 0.22, dt);
    if (!inWater && speed > 1.2) this.dustLevel = Math.min(1, this.dustLevel + dt * 0.015);
    else if (inWater) this.dustLevel = Math.max(0, this.dustLevel - dt * 0.5);
    rig.bootMat.roughness = THREE.MathUtils.lerp(0.68 + this.dustLevel * 0.16, 0.18, this.wetness);
    rig.trouserMat.roughness = THREE.MathUtils.lerp(0.88, 0.38, this.wetness * 0.72);
    rig.tankMat.roughness = THREE.MathUtils.lerp(0.92, 0.56, this.wetness * 0.58);
    rig.vestMat.roughness = THREE.MathUtils.lerp(0.9, 0.48, this.wetness * 0.65);
    const darken = 1 - this.wetness * 0.28;
    const clothDarken = 1 - this.wetness * 0.22;
    rig.trouserMat.color.setRGB(0.65 * darken, 0.58 * darken, 0.47 * darken);
    rig.tankMat.color.setRGB(0.87 * clothDarken, 0.83 * clothDarken, 0.74 * clothDarken);
    rig.vestMat.color.setRGB(0.6 * clothDarken, 0.64 * clothDarken, 0.56 * clothDarken);

    // Diegetic bracer glow & Ocular Pulse cooldown arc
    rig.grappleEmitterMat.emissiveIntensity = state === 'grapple_swing' ? 1.45 : 0.16;
    rig.scannerRingMat.emissiveIntensity = scannerActive ? 1.85 : 0.16;
    const scanReady = THREE.MathUtils.clamp(options?.scannerCooldownPct ?? 1, 0.05, 1);
    rig.scannerArcMesh.scale.set(scanReady, 1, scanReady);
    const arcMat = rig.scannerArcMesh.material as THREE.MeshBasicMaterial;
    arcMat.opacity = scannerActive ? 1.0 : scanReady >= 0.99 ? 0.85 : 0.35 + scanReady * 0.4;
    arcMat.color.setHex(scannerActive || scanReady >= 0.99 ? 0x52c7c2 : 0xd6b272);

    // Pistol slide blowback + fading thermal barrel heat tint + scattergun pump
    this.slideKickL = THREE.MathUtils.damp(this.slideKickL, 0, 26, dt);
    this.slideKickR = THREE.MathUtils.damp(this.slideKickR, 0, 26, dt);
    this.barrelHeat = THREE.MathUtils.damp(this.barrelHeat, 0, 1.4, dt);
    rig.pistolSlideL.position.z = -0.075 + this.slideKickL;
    rig.pistolSlideR.position.z = -0.075 + this.slideKickR;
    rig.pistolBarrelMat.emissiveIntensity = this.barrelHeat * 1.1;
    if (this.sgPumpTimer > 0) {
      this.sgPumpTimer = Math.max(0, this.sgPumpTimer - dt);
      rig.sgPump.position.z = -0.26 + Math.sin((1 - this.sgPumpTimer / 0.42) * Math.PI) * 0.11;
    } else {
      rig.sgPump.position.z = -0.26;
    }

    // Blinking & brows
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && this.blinkPhase <= 0) {
      this.blinkPhase = 0.16;
      this.blinkTimer = 3.0 + Math.random() * 3.2;
    }
    let blinkClose = 0;
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt);
      blinkClose = Math.sin((this.blinkPhase / 0.16) * Math.PI);
    }
    for (let i = 0; i < rig.eyelids.length; i++) {
      rig.eyelids[i].rotation.x = -Math.PI * 0.42 + blinkClose * Math.PI * 0.48;
      if (rig.brows[i]) rig.brows[i].rotation.z = (i === 0 ? -1 : 1) * (aiming ? -0.18 : state === 'hurt' ? 0.14 : -0.08);
    }

    // Flexing recurve bow limbs coupled directly to bowCharge / aiming
    if (weapon === 'bow') {
      const targetDraw = aiming && !options?.reloading ? Math.max(0.45, options?.bowCharge ?? 1.0) : 0.0;
      this.bowDraw = THREE.MathUtils.damp(this.bowDraw, targetDraw, 9, dt);
      this.bowVibe = THREE.MathUtils.damp(this.bowVibe, 0, 8, dt);
      const flex = this.bowDraw * 0.28;
      rig.bowUpperLimb.rotation.x = 0.24 + flex;
      rig.bowLowerLimb.rotation.x = -0.24 - flex;
      const pullZ = 0.12 + this.bowDraw * 0.26 + this.bowDraw * Math.sin(time * 2.2) * 0.008 + this.bowVibe * Math.sin(time * 48) * 0.018;
      const tipY = 0.56 - this.bowDraw * 0.07;
      const tipZ = 0.12 + this.bowDraw * 0.09;
      const dz = pullZ - tipZ;
      const segLen = Math.hypot(tipY, dz);
      const segAng = Math.atan2(dz, tipY);
      rig.bowStrTop.scale.y = segLen / 0.56;
      rig.bowStrTop.position.set(0, tipY * 0.5, tipZ + dz * 0.5);
      rig.bowStrTop.rotation.x = segAng;
      rig.bowStrBot.scale.y = segLen / 0.56;
      rig.bowStrBot.position.set(0, -tipY * 0.5, tipZ + dz * 0.5);
      rig.bowStrBot.rotation.x = -segAng;
      rig.nockedArrow.position.z = pullZ - 0.12;
      rig.nockedArrow.visible = !options?.reloading;
    }

    // Braid inertia impulses on dodge, grapple launch, backflip, and landing
    const airborne = state === 'jump' || state === 'fall';
    if (!airborne && this.wasAirborne) {
      this.landDip = Math.min(0.18, 0.08 + heightAbove * 0.03);
      this.braidVelX += 4.2 + Math.min(3.5, heightAbove * 0.9);
    }
    if (state !== this.prevState) {
      if (state === 'dodge') this.braidVelX += 5.4;
      else if (state === 'backflip') this.braidVelX -= 6.5;
      else if (state === 'grapple_swing') this.braidVelX += 4.8;
      this.prevState = state;
    }
    this.wasAirborne = airborne;
    this.landDip = THREE.MathUtils.damp(this.landDip, 0, 10, dt);

    const strideFreq = state === 'sprint' ? 1.55 : state === 'crouch' ? 2.1 : 1.75;
    if (speed > 0.25 && (state === 'walk' || state === 'jog' || state === 'sprint' || state === 'crouch' || state === 'swim')) {
      this.gaitPhase += dt * speed * strideFreq;
    }
    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const blend = Math.min(1, speed / 4.5);

    let pelvisY = 0.94, spineRotX = 0, spineRotY = 0, headRotX = 0, headRotY = 0, pelvisRotY = 0;
    let lLegX = 0, rLegX = 0, lShinX = 0, rShinX = 0, lArmX = 0, rArmX = 0, lForeX = -0.18, rForeX = -0.18, rootSpinX = 0;

    if (state === 'idle') {
      pelvisY = 0.94 + Math.sin(time * 1.9) * 0.011;
      spineRotX = Math.sin(time * 1.9) * 0.026;
      pelvisRotY = Math.sin(time * 0.65) * 0.045;
      spineRotY = -pelvisRotY * 0.65;
      headRotY = Math.sin(time * 0.5) * 0.06;
      lArmX = 0.05 + Math.sin(time * 1.9) * 0.024;
      rArmX = 0.05 - Math.sin(time * 1.9) * 0.024;
    } else if (state === 'walk' || state === 'jog' || state === 'sprint') {
      const amp = state === 'sprint' ? 0.92 : 0.62 * blend;
      pelvisY = 0.93 + Math.abs(c) * (state === 'sprint' ? 0.068 : 0.036) * blend;
      spineRotX = state === 'sprint' ? 0.25 : 0.09 * blend;
      pelvisRotY = s * (state === 'sprint' ? 0.16 : 0.09) * blend;
      spineRotY = -pelvisRotY * 1.25;
      lLegX = s * amp; rLegX = -s * amp;
      lShinX = Math.max(0, -c) * amp * 0.98; rShinX = Math.max(0, c) * amp * 0.98;
      lArmX = -s * amp * 0.72; rArmX = s * amp * 0.72;
      lForeX = -0.45 - Math.abs(s) * 0.25; rForeX = -0.45 - Math.abs(s) * 0.25;
    } else if (state === 'crouch') {
      pelvisY = 0.62; spineRotX = 0.34;
      lLegX = 0.52 + s * 0.32 * blend; rLegX = 0.52 - s * 0.32 * blend;
      lShinX = 0.85; rShinX = 0.85;
    } else if (state === 'jump' || state === 'fall') {
      pelvisY = 0.96; spineRotX = 0.14;
      lLegX = 0.38; rLegX = -0.28; lShinX = 0.52; rShinX = 0.34; lArmX = -0.75; rArmX = -0.55;
    } else if (state === 'dodge') {
      pelvisY = 0.56; rootSpinX = -0.72; spineRotX = 0.58;
      lLegX = 0.95; rLegX = 0.68; lShinX = 1.15; rShinX = 1.05;
    } else if (state === 'backflip') {
      pelvisY = 0.9; rootSpinX = (options?.backflipProgress ?? 0.5) * Math.PI * 2;
      lLegX = 0.85; rLegX = 0.85; lShinX = 1.25; rShinX = 1.25;
    } else if (state === 'grapple_swing') {
      pelvisY = 0.94; spineRotX = -0.18; lArmX = -2.45; lForeX = -0.1; rArmX = 0.35;
      lLegX = -0.35; rLegX = 0.4; lShinX = 0.45; rShinX = 0.75;
    } else if (state === 'ledge_hang') {
      pelvisY = 0.82; lArmX = -2.85; rArmX = -2.85; lForeX = -0.25; rForeX = -0.25;
      lLegX = -0.1; rLegX = -0.25; lShinX = 0.4; rShinX = 0.65;
    } else if (state === 'mantle') {
      pelvisY = 0.88; spineRotX = 0.42; lArmX = -1.6; rArmX = -1.6; lForeX = -0.8; rForeX = -0.8;
      lLegX = 0.95; rLegX = -0.25; lShinX = 1.15;
    } else if (state === 'hurt') {
      pelvisY = 0.9; spineRotX = -0.28; spineRotY = 0.16; lArmX = -0.3; rArmX = -0.45;
    } else if (state === 'swim') {
      pelvisY = 0.78 + Math.sin(time * 2.8) * 0.04; spineRotX = 0.62;
      lLegX = s * 0.45; rLegX = -s * 0.45; lArmX = -1.2 + c * 0.65; rArmX = -1.2 - c * 0.65;
    } else if (state === 'dead') {
      pelvisY = 0.25; rootSpinX = -Math.PI / 2;
    }

    pelvisY -= this.landDip; spineRotX += this.landDip * 1.1; lShinX += this.landDip * 2.2; rShinX += this.landDip * 2.2;

    if (options?.bandaging && state !== 'dead') {
      const wp = Math.sin(time * 9.5) * 0.12;
      spineRotX = 0.18; headRotX = 0.28; lArmX = -0.82; rArmX = -0.86; lForeX = -1.15 + wp; rForeX = -1.12 - wp;
    } else if (options?.reloading && state !== 'dead') {
      const md = Math.sin(time * 12) * 0.14;
      spineRotX = 0.08; headRotX = 0.2; rArmX = -0.68 + md * 0.4; rForeX = -0.88; lArmX = -0.78 - md; lForeX = -0.95 + md * 0.7;
    } else if (aiming && state !== 'dead') {
      const pc = THREE.MathUtils.clamp(aimPitch, -0.78, 0.78);
      spineRotX = 0.05 + pc * 0.35; headRotX = pc * 0.25;
      rArmX = -Math.PI / 2 + pc * 0.65; rForeX = -0.04;
      if (weapon === 'pistols') {
        lArmX = -Math.PI / 2 + pc * 0.65; lForeX = -0.04;
      } else if (weapon === 'bow') {
        spineRotY = -0.34; headRotY = 0.3;
        lArmX = -Math.PI / 2 + pc * 0.62; lForeX = -0.04;
        rArmX = -Math.PI / 2 + pc * 0.56 - 0.16; rForeX = -1.28;
      } else {
        lArmX = -Math.PI / 2 + pc * 0.62 + 0.08; lForeX = -0.25;
      }
    }

    const curYaw = options?.yaw ?? rig.root.rotation.y;
    let yawDelta = curYaw - this.prevYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevYaw = curYaw;
    const targetBank = state === 'dead' ? 0 : THREE.MathUtils.clamp((dt > 0.0005 ? yawDelta / dt : 0) * Math.min(1, speed / 5.5) * 0.045, -0.18, 0.18);
    this.bankAngle = THREE.MathUtils.damp(this.bankAngle, targetBank, 10, dt);

    if (!aiming && state !== 'dead' && options?.cameraYaw !== undefined) {
      let ld = options.cameraYaw - curYaw;
      while (ld > Math.PI) ld -= Math.PI * 2;
      while (ld < -Math.PI) ld += Math.PI * 2;
      headRotY += THREE.MathUtils.clamp(ld * 0.35, -0.45, 0.45);
    }

    let ikDrop = 0, ikLL = 0, ikRL = 0, ikLS = 0, ikRS = 0;
    if (state !== 'dead' && state !== 'jump' && state !== 'fall' && options?.baseGroundY !== undefined && (options.leftFootHitY !== undefined || options.rightFootHitY !== undefined)) {
      const ik = computeFootIkAdjustment(options.baseGroundY, options.leftFootHitY ?? null, options.rightFootHitY ?? null);
      ikDrop = ik.pelvisDrop;
      if (ik.leftOffset > 0.02) { ikLL = ik.leftOffset * 1.45; ikLS = ik.leftOffset * 1.85; }
      if (ik.rightOffset > 0.02) { ikRL = ik.rightOffset * 1.45; ikRS = ik.rightOffset * 1.85; }
    }

    const hipRoll = (state === 'walk' || state === 'jog' || state === 'sprint') ? Math.cos(this.gaitPhase) * 0.035 * blend : 0;
    const isExhausted = Boolean(options?.exhausted) && state !== 'dead';
    const breathFreq = isExhausted ? 5.6 : 1.95;
    const breathScale = 1 + Math.sin(time * breathFreq) * (isExhausted ? 0.044 : state === 'sprint' ? 0.022 : 0.014);
    if (isExhausted && state === 'idle') {
      spineRotX += 0.14 + Math.sin(time * breathFreq) * 0.045; headRotX += 0.12; lArmX += 0.08; rArmX += 0.08;
    }

    const k = 14;
    rig.root.rotation.x = THREE.MathUtils.damp(rig.root.rotation.x, THREE.MathUtils.clamp(options?.slopePitch ?? 0, -0.22, 0.22), 10, dt);
    rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, pelvisY + ikDrop, k, dt);
    rig.pelvis.rotation.y = THREE.MathUtils.damp(rig.pelvis.rotation.y, pelvisRotY, k, dt);
    rig.pelvis.rotation.z = THREE.MathUtils.damp(rig.pelvis.rotation.z, this.bankAngle * 0.6 + hipRoll, k, dt);
    rig.pelvis.rotation.x = state === 'backflip' ? rootSpinX : THREE.MathUtils.damp(rig.pelvis.rotation.x, rootSpinX, 12, dt);
    rig.spine.scale.set(breathScale, 1 + (breathScale - 1) * 0.4, breathScale);
    rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, spineRotX, k, dt);
    rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, spineRotY, k, dt);
    rig.spine.rotation.z = THREE.MathUtils.damp(rig.spine.rotation.z, this.bankAngle - hipRoll * 0.7, k, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headRotX, k, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headRotY, k, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, lLegX + ikLL, k, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rLegX + ikRL, k, dt);
    rig.leftShin.rotation.x = THREE.MathUtils.damp(rig.leftShin.rotation.x, lShinX + ikLS, k, dt);
    rig.rightShin.rotation.x = THREE.MathUtils.damp(rig.rightShin.rotation.x, rShinX + ikRS, k, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, lArmX, 18, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rArmX, 18, dt);
    rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, lForeX, 18, dt);
    rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, rForeX, 18, dt);

    // Braid spring-damper & hair card sway
    const windX = options?.windX ?? 0.78, windZ = options?.windZ ?? -0.62;
    const cosY = Math.cos(-curYaw), sinY = Math.sin(-curYaw);
    const localWindX = windX * cosY - windZ * sinY;
    const localWindZ = windX * sinY + windZ * cosY;
    const gust = 0.75 + Math.sin(time * 2.1) * 0.25;
    const targetBX = 0.16 + Math.min(0.75, speed * 0.09) + Math.max(0, localWindZ) * 0.09 * gust + Math.sin(time * 2.5) * 0.04;
    const targetBZ = Math.sin(this.gaitPhase) * 0.08 * blend + localWindX * 0.11 * gust - this.bankAngle * 0.85;
    this.braidVelX += ((targetBX - this.braidAngleX) * 64 - this.braidVelX * 8.5) * dt;
    this.braidAngleX += this.braidVelX * dt;
    this.braidVelZ += ((targetBZ - this.braidAngleZ) * 64 - this.braidVelZ * 8.5) * dt;
    this.braidAngleZ += this.braidVelZ * dt;
    for (let i = 0; i < rig.braidSegments.length; i++) {
      rig.braidSegments[i].rotation.x = this.braidAngleX * (i === 0 ? 1 : 0.34);
      rig.braidSegments[i].rotation.z = this.braidAngleZ * (0.45 + i * 0.24);
    }
    for (let i = 0; i < rig.looseHairCards.length; i++) {
      const card = rig.looseHairCards[i];
      const flutter = Math.sin(time * 5.2 + i * 1.4) * (0.04 + speed * 0.016);
      card.rotation.x = ((card.userData.baseRx as number) ?? 0) + flutter + Math.min(0.22, speed * 0.025);
      card.rotation.z = ((card.userData.baseRz as number) ?? 0) + localWindX * 0.08 * gust + flutter * 0.65;
    }

    // 4-link Verlet cloth scarf solver (dampened underwater, whipped on sprints/slides/gusts)
    const scarfDrag = inWater ? 0.35 : 1.0;
    this.scarfWind.x = localWindX * 7.5 * gust * scarfDrag;
    this.scarfWind.y = (Math.sin(time * 4.2) * 1.15 - (inWater ? -2.2 : 0)) * scarfDrag;
    this.scarfWind.z = (localWindZ * 6.5 * gust + speed * 4.4 + (state === 'dodge' ? 12 : 0)) * scarfDrag;
    stepVerletChain(this.scarfChain, this.scarfAnchor, this.scarfWind, inWater ? 2.4 : 11.2, Math.min(dt, 0.05), 3);
    const n0 = this.scarfChain.nodes[0];
    const n1 = this.scarfChain.nodes[1];
    const n2 = this.scarfChain.nodes[2];
    const n3 = this.scarfChain.nodes[3];
    const pitch0 = Math.atan2(n1.z - n0.z, Math.max(0.08, n0.y - n1.y)) * 0.55 - 0.12;
    const roll0 = Math.atan2(n1.x - n0.x, Math.max(0.08, n0.y - n1.y)) * 0.55;
    const pitch1 = Math.atan2(n3.z - n2.z, Math.max(0.08, n2.y - n3.y)) * 0.45 - 0.08;
    const roll1 = Math.atan2(n3.x - n2.x, Math.max(0.08, n2.y - n3.y)) * 0.45;
    for (let i = 0; i < rig.scarfSegments.length; i++) {
      const seg = rig.scarfSegments[i];
      const tx = i === 0 ? THREE.MathUtils.clamp(pitch0, -0.25, 0.85) : THREE.MathUtils.clamp(pitch1, -0.25, 0.75);
      const tz = i === 0 ? THREE.MathUtils.clamp(roll0, -0.45, 0.45) : THREE.MathUtils.clamp(roll1, -0.45, 0.45);
      seg.rotation.x = THREE.MathUtils.damp(seg.rotation.x, tx, 14, dt);
      seg.rotation.z = THREE.MathUtils.damp(seg.rotation.z, tz, 14, dt);
    }

    // Live quiver arrow depletion matching reserve bow arrows
    if (options?.bowReserve !== undefined) {
      const arrows = Math.max(0, options.bowReserve);
      for (let i = 0; i < rig.quiverArrows.length; i++) {
        rig.quiverArrows[i].visible = arrows > i * 2;
      }
    }

    // Secondary prop sway
    const eq = Math.sin(this.gaitPhase) * 0.09 * blend + this.landDip * 0.9;
    rig.hipSatchel.rotation.x = THREE.MathUtils.damp(rig.hipSatchel.rotation.x, eq * 0.85, 10, dt);
    rig.hipSatchel.rotation.z = THREE.MathUtils.damp(rig.hipSatchel.rotation.z, -this.bankAngle * 0.5, 10, dt);
    rig.packCanteen.rotation.z = THREE.MathUtils.damp(rig.packCanteen.rotation.z, Math.cos(this.gaitPhase) * 0.11 * blend + this.bankAngle * 0.7, 9, dt);
    rig.packRope.rotation.z = THREE.MathUtils.damp(rig.packRope.rotation.z, -eq * 0.65, 9, dt);
  }
}
