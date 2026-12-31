import * as THREE from 'three';
import type { PhysicsWorld } from './Physics';

const _targetPos = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _lookAt = new THREE.Vector3();
const _probeOrigin = new THREE.Vector3();

const CONE_OFFSETS = [
  [0, 0],
  [0.24, 0],
  [-0.24, 0],
  [0, 0.2],
  [0, -0.18],
];

export class CameraRig {
  public yaw = 0; // 0 looks down -Z
  public pitch = -0.14;
  public shoulderSide = 1; // 1 right, -1 left
  public trauma = 0;
  public landingDip = 0;
  public recoilPitch = 0;
  public recoilRoll = 0;
  public currentFov = 58;
  private smoothedPos = new THREE.Vector3(0, 3.2, 6.2);
  private smoothedLook = new THREE.Vector3(0, 1.4, -4);
  private smoothedShoulder = 0.55;
  private smoothedOccludedDist = 4.55;
  private initialized = false;
  private shakeTime = 0;
  private lastAppliedFov = -1;
  private lastAppliedAspect = -1;

  public addShake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public addRecoil(pitchKick: number, rollKick: number): void {
    this.recoilPitch += pitchKick;
    this.recoilRoll += rollKick;
  }

  public triggerLandingDip(strength: number): void {
    this.landingDip = Math.min(0.45, Math.max(this.landingDip, strength));
  }

  public toggleShoulder(): void {
    this.shoulderSide = -this.shoulderSide;
  }

  public resetBehindPlayer(playerYaw = 0): void {
    this.yaw = playerYaw;
    this.pitch = -0.12;
    this.recoilPitch = 0;
    this.recoilRoll = 0;
    this.trauma = 0;
    this.landingDip = 0;
    this.smoothedOccludedDist = 4.55;
    this.initialized = false;
  }

  public updateTitleOrbit(camera: THREE.PerspectiveCamera, time: number, playerPos: THREE.Vector3): void {
    const orbitX = playerPos.x + 2.8 + Math.sin(time * 0.18) * 1.4;
    const orbitY = playerPos.y + 2.15 + Math.sin(time * 0.25) * 0.28;
    const orbitZ = playerPos.z + 5.6 + Math.cos(time * 0.16) * 0.65;
    camera.position.set(orbitX, orbitY, orbitZ);
    _lookAt.set(playerPos.x - 1.5, playerPos.y + 2.2, playerPos.z - 14);
    camera.lookAt(_lookAt);
    this.applyFovIfChanged(camera, 54);
  }

  private applyFovIfChanged(camera: THREE.PerspectiveCamera, fov: number): void {
    if (Math.abs(this.lastAppliedFov - fov) > 0.05 || Math.abs(this.lastAppliedAspect - camera.aspect) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      this.lastAppliedFov = fov;
      this.lastAppliedAspect = camera.aspect;
    }
  }

  public updateGameplay(
    camera: THREE.PerspectiveCamera,
    playerPos: THREE.Vector3,
    physics: PhysicsWorld,
    dt: number,
    options: {
      aiming: boolean;
      sprinting: boolean;
      focusActive: boolean;
      grappling: boolean;
      crouching: boolean;
      photoMode: boolean;
      photoYawOffset: number;
      photoFov?: number;
      photoRoll?: number;
      baseFov?: number;
      reducedMotion?: boolean;
    }
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    this.shakeTime += clampedDt;
    const pivotHeight = options.crouching ? 1.15 : 1.55;
    _targetPos.set(playerPos.x, playerPos.y + pivotHeight - this.landingDip, playerPos.z);

    // Decay transient camera effects
    this.trauma = Math.max(0, this.trauma - clampedDt * 2.1);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 10, clampedDt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, clampedDt);
    this.recoilRoll = THREE.MathUtils.damp(this.recoilRoll, 0, 12, clampedDt);

    const effYaw = this.yaw + (options.photoMode ? options.photoYawOffset : 0);
    const effPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.12, 0.85);

    const targetShoulder = (options.aiming ? 0.82 : 0.48) * this.shoulderSide;
    this.smoothedShoulder = THREE.MathUtils.damp(this.smoothedShoulder, targetShoulder, 10, clampedDt);

    const desiredArmDist = options.aiming ? 2.55 : options.photoMode ? 3.8 : options.grappling ? 5.6 : 4.55;

    const cosPitch = Math.cos(effPitch);
    _dir.set(
      -Math.sin(effYaw) * cosPitch,
      Math.sin(effPitch),
      -Math.cos(effYaw) * cosPitch
    ).normalize();

    _right.set(Math.cos(effYaw), 0, -Math.sin(effYaw));

    _desiredCamPos
      .copy(_targetPos)
      .addScaledVector(_dir, -desiredArmDist)
      .addScaledVector(_right, this.smoothedShoulder);
    _desiredCamPos.y += options.aiming ? 0.14 : 0.45;

    // Multi-offset 5-ray sphere-cone occlusion (snaps inward immediately, eases outward smoothly)
    const toCamX = _desiredCamPos.x - _targetPos.x;
    const toCamY = _desiredCamPos.y - _targetPos.y;
    const toCamZ = _desiredCamPos.z - _targetPos.z;
    const desiredLen = Math.sqrt(toCamX * toCamX + toCamY * toCamY + toCamZ * toCamZ);
    let minHit = desiredLen;
    if (desiredLen > 0.01) {
      const rdx = toCamX / desiredLen;
      const rdy = toCamY / desiredLen;
      const rdz = toCamZ / desiredLen;
      for (let i = 0; i < CONE_OFFSETS.length; i++) {
        const [ox, oy] = CONE_OFFSETS[i];
        _probeOrigin
          .copy(_targetPos)
          .addScaledVector(_right, ox)
          .addScaledVector(_up, oy);
        const h = physics.raycastWallDistance(_probeOrigin.x, _probeOrigin.y, _probeOrigin.z, rdx, rdy, rdz, desiredLen);
        if (h < minHit) minHit = h;
      }
    }
    const clampedTargetDist = Math.max(0.6, minHit - 0.28);
    if (clampedTargetDist < this.smoothedOccludedDist) {
      // Snap inward immediately to eliminate wall clipping
      this.smoothedOccludedDist = clampedTargetDist;
    } else {
      // Ease smoothly outward once obstruction clears
      this.smoothedOccludedDist = THREE.MathUtils.damp(this.smoothedOccludedDist, clampedTargetDist, 6.5, clampedDt);
    }

    if (desiredLen > 0.01) {
      const pull = this.smoothedOccludedDist / desiredLen;
      _desiredCamPos.set(
        _targetPos.x + toCamX * pull,
        _targetPos.y + toCamY * pull,
        _targetPos.z + toCamZ * pull
      );
    }

    _lookAt.copy(_targetPos).addScaledVector(_dir, 18).addScaledVector(_right, this.smoothedShoulder * 0.45);

    if (!this.initialized) {
      this.smoothedPos.copy(_desiredCamPos);
      this.smoothedLook.copy(_lookAt);
      this.initialized = true;
    } else {
      const posLambda = options.aiming ? 24 : 16;
      const lookLambda = options.aiming ? 28 : 20;
      this.smoothedPos.x = THREE.MathUtils.damp(this.smoothedPos.x, _desiredCamPos.x, posLambda, clampedDt);
      this.smoothedPos.y = THREE.MathUtils.damp(this.smoothedPos.y, _desiredCamPos.y, posLambda, clampedDt);
      this.smoothedPos.z = THREE.MathUtils.damp(this.smoothedPos.z, _desiredCamPos.z, posLambda, clampedDt);

      this.smoothedLook.x = THREE.MathUtils.damp(this.smoothedLook.x, _lookAt.x, lookLambda, clampedDt);
      this.smoothedLook.y = THREE.MathUtils.damp(this.smoothedLook.y, _lookAt.y, lookLambda, clampedDt);
      this.smoothedLook.z = THREE.MathUtils.damp(this.smoothedLook.z, _lookAt.z, lookLambda, clampedDt);
    }

    // Smooth coherent harmonic trauma shake (scaled down when reducedMotion is enabled)
    const shakeMult = options.reducedMotion ? 0.12 : 1.0;
    const shake = this.trauma * this.trauma * shakeMult;
    const t = this.shakeTime;
    const shakeX = (Math.sin(t * 37.3) * 0.6 + Math.sin(t * 61.7 + 1.4) * 0.4) * 0.22 * shake;
    const shakeY = (Math.cos(t * 43.1 + 0.8) * 0.6 + Math.sin(t * 53.9 + 2.1) * 0.4) * 0.22 * shake;
    const shakeRoll = Math.sin(t * 29.7 + 0.3) * 0.022 * shake;

    camera.position.set(
      this.smoothedPos.x + shakeX,
      this.smoothedPos.y + shakeY,
      this.smoothedPos.z
    );
    camera.lookAt(this.smoothedLook);
    const photoRoll = options.photoMode ? (options.photoRoll ?? 0) : 0;
    if (Math.abs(this.recoilRoll) > 0.0005 || shake > 0.001 || Math.abs(photoRoll) > 0.0005) {
      camera.rotateZ(photoRoll + this.recoilRoll * (options.reducedMotion ? 0.35 : 1.0) + shakeRoll);
    }

    const base = options.baseFov ?? 58;
    const targetFov = options.photoMode && options.photoFov
      ? THREE.MathUtils.clamp(options.photoFov, 28, 95)
      : options.focusActive
      ? Math.max(38, base - 12)
      : options.aiming
      ? Math.max(34, base - 16)
      : options.grappling
      ? Math.min(86, base + (options.reducedMotion ? 4 : 10))
      : options.sprinting
      ? Math.min(84, base + (options.reducedMotion ? 2 : 6))
      : base;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 10, clampedDt);
    }
    this.applyFovIfChanged(camera, this.currentFov);
  }

  public getAimForward(out: THREE.Vector3): THREE.Vector3 {
    const effPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.12, 0.85);
    const cosPitch = Math.cos(effPitch);
    return out
      .set(-Math.sin(this.yaw) * cosPitch, Math.sin(effPitch), -Math.cos(this.yaw) * cosPitch)
      .normalize();
  }
}
