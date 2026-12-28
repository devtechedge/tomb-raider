import * as THREE from 'three';
import type { PhysicsWorld } from './Physics';

const _targetPos = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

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
  private initialized = false;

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
    this.initialized = false;
  }

  public updateTitleOrbit(camera: THREE.PerspectiveCamera, time: number, playerPos: THREE.Vector3): void {
    const orbitX = playerPos.x + 2.8 + Math.sin(time * 0.18) * 1.4;
    const orbitY = playerPos.y + 2.15 + Math.sin(time * 0.25) * 0.28;
    const orbitZ = playerPos.z + 5.6 + Math.cos(time * 0.16) * 0.65;
    camera.position.set(orbitX, orbitY, orbitZ);
    // Keep calm negative space on the left third for the VESPERA title lockup
    _lookAt.set(playerPos.x - 1.5, playerPos.y + 2.2, playerPos.z - 14);
    camera.lookAt(_lookAt);
    camera.fov = 54;
    camera.updateProjectionMatrix();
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
    }
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const pivotHeight = options.crouching ? 1.15 : 1.55;
    _targetPos.set(playerPos.x, playerPos.y + pivotHeight - this.landingDip, playerPos.z);

    // Decay transient camera effects
    this.trauma = Math.max(0, this.trauma - clampedDt * 2.2);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 10, clampedDt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, clampedDt);
    this.recoilRoll = THREE.MathUtils.damp(this.recoilRoll, 0, 12, clampedDt);

    const effYaw = this.yaw + (options.photoMode ? options.photoYawOffset : 0);
    const effPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.12, 0.85);

    const targetShoulder = (options.aiming ? 0.82 : 0.48) * this.shoulderSide;
    this.smoothedShoulder = THREE.MathUtils.damp(this.smoothedShoulder, targetShoulder, 10, clampedDt);

    const dist = options.aiming ? 2.55 : options.photoMode ? 3.8 : options.grappling ? 5.6 : 4.55;

    // Forward vector on look direction
    const cosPitch = Math.cos(effPitch);
    _dir.set(
      -Math.sin(effYaw) * cosPitch,
      Math.sin(effPitch),
      -Math.cos(effYaw) * cosPitch
    ).normalize();

    _right.set(Math.cos(effYaw), 0, -Math.sin(effYaw));

    // Desired camera behind player + shoulder offset
    _desiredCamPos
      .copy(_targetPos)
      .addScaledVector(_dir, -dist)
      .addScaledVector(_right, this.smoothedShoulder);
    _desiredCamPos.y += options.aiming ? 0.14 : 0.45;

    // Wall collision pull-in
    const toCamX = _desiredCamPos.x - _targetPos.x;
    const toCamY = _desiredCamPos.y - _targetPos.y;
    const toCamZ = _desiredCamPos.z - _targetPos.z;
    const desiredLen = Math.sqrt(toCamX * toCamX + toCamY * toCamY + toCamZ * toCamZ);
    if (desiredLen > 0.01) {
      const hitDist = physics.raycastWallDistance(
        _targetPos.x,
        _targetPos.y,
        _targetPos.z,
        toCamX / desiredLen,
        toCamY / desiredLen,
        toCamZ / desiredLen,
        desiredLen
      );
      if (hitDist < desiredLen) {
        const pull = Math.max(0.65, hitDist - 0.25) / desiredLen;
        _desiredCamPos.set(
          _targetPos.x + toCamX * pull,
          _targetPos.y + toCamY * pull,
          _targetPos.z + toCamZ * pull
        );
      }
    }

    // Desired look point far ahead along aim ray
    _lookAt.copy(_targetPos).addScaledVector(_dir, 18).addScaledVector(_right, this.smoothedShoulder * 0.45);

    if (!this.initialized) {
      this.smoothedPos.copy(_desiredCamPos);
      this.smoothedLook.copy(_lookAt);
      this.initialized = true;
    } else {
      const posLambda = options.aiming ? 22 : 14;
      const lookLambda = options.aiming ? 26 : 18;
      this.smoothedPos.x = THREE.MathUtils.damp(this.smoothedPos.x, _desiredCamPos.x, posLambda, clampedDt);
      this.smoothedPos.y = THREE.MathUtils.damp(this.smoothedPos.y, _desiredCamPos.y, posLambda, clampedDt);
      this.smoothedPos.z = THREE.MathUtils.damp(this.smoothedPos.z, _desiredCamPos.z, posLambda, clampedDt);

      this.smoothedLook.x = THREE.MathUtils.damp(this.smoothedLook.x, _lookAt.x, lookLambda, clampedDt);
      this.smoothedLook.y = THREE.MathUtils.damp(this.smoothedLook.y, _lookAt.y, lookLambda, clampedDt);
      this.smoothedLook.z = THREE.MathUtils.damp(this.smoothedLook.z, _lookAt.z, lookLambda, clampedDt);
    }

    // Apply trauma shake (squared falloff)
    const shake = this.trauma * this.trauma;
    const shakeX = (Math.random() * 2 - 1) * 0.24 * shake;
    const shakeY = (Math.random() * 2 - 1) * 0.24 * shake;

    camera.position.set(
      this.smoothedPos.x + shakeX,
      this.smoothedPos.y + shakeY,
      this.smoothedPos.z
    );
    camera.lookAt(this.smoothedLook);
    if (Math.abs(this.recoilRoll) > 0.0005 || shake > 0.001) {
      camera.rotateZ(this.recoilRoll + (Math.random() * 2 - 1) * 0.025 * shake);
    }

    // Dynamic FOV kick
    const targetFov = options.focusActive
      ? 46
      : options.aiming
      ? 42
      : options.grappling
      ? 68
      : options.sprinting
      ? 64
      : 58;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 10, clampedDt);
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }
  }

  public getAimForward(out: THREE.Vector3): THREE.Vector3 {
    const cosPitch = Math.cos(this.pitch);
    return out
      .set(-Math.sin(this.yaw) * cosPitch, Math.sin(this.pitch), -Math.cos(this.yaw) * cosPitch)
      .normalize();
  }
}
