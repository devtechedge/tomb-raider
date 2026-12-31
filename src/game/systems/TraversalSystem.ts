import * as THREE from 'three';
import {
  COYOTE_TIME,
  JUMP_BUFFER_TIME,
  PLAYER_CROUCH_HEIGHT,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
} from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
import type { GrappleAnchor, SurfaceType, TraversalState } from '../types';

export interface TraversalInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  crouch: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dodgePressed: boolean;
  aiming: boolean;
  cameraYaw: number;
}

const ROPE_SEGMENTS = 12;
const UP = new THREE.Vector3(0, 1, 0);
const _prevPos = { x: 0, y: 0, z: 0 };

// Module-level scratch objects to avoid GC pressure
const _segStart = new THREE.Vector3();
const _segEnd = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _segMid = new THREE.Vector3();
const _ropeStart = new THREE.Vector3();
const _ropeEnd = new THREE.Vector3();
const _anchorPos = new THREE.Vector3();

export class TraversalSystem {
  public readonly position = new THREE.Vector3(0, 0, 2.2);
  public readonly velocity = new THREE.Vector3();
  public yaw = 0; // facing -Z
  public state: TraversalState = 'idle';
  public grounded = true;
  public surface: SurfaceType = 'sandstone';
  public inWater = false;
  public waterDepth = 0;
  public stamina = 100;
  public staminaExhausted = false;
  public coyoteTimer = 0;
  public jumpBufferTimer = 0;
  public dodgeTimer = 0;
  public dodgeDuration = 0.36;
  public dodgeCooldown = 0;
  public slideTimer = 0;
  public slideCooldown = 0;
  public ledgeTimer = 0;
  public invulnTimer = 0;
  public hurtTimer = 0;
  public backflipProgress = 0;

  // Mantle interpolation state
  public mantleTimer = 0;
  private mantleDuration = 0.32;
  private readonly mantleStart = new THREE.Vector3();
  private readonly mantleEnd = new THREE.Vector3();

  // Pendulum grapple state
  public activeAnchor: GrappleAnchor | null = null;
  public grappleTimer = 0;
  private ropeLength = 6.0;
  private grappleMinReleaseTimer = 0;
  private readonly grappleRopeGroup = new THREE.Group();
  private readonly ropeSegMeshes: THREE.Mesh[] = [];
  private readonly ropeSegGeo: THREE.CylinderGeometry;
  private readonly ropeSegMat: THREE.MeshStandardMaterial;
  private readonly pitonMesh: THREE.Mesh;
  private readonly pitonGeo: THREE.ConeGeometry;
  private readonly pitonMat: THREE.MeshStandardMaterial;
  private readonly wristWorldFallback = new THREE.Vector3();

  private dodgeDir = new THREE.Vector3(0, 0, -1);
  private slideDir = new THREE.Vector3(0, 0, -1);
  private prevCrouchHeld = false;
  private stepAccum = 0;
  private wasGrounded = true;
  private wasInWater = false;

  public onFootstep?: (surface: SurfaceType, intensity: number) => void;
  public onLand?: (impactSpeed: number, surface: SurfaceType) => void;
  public onDodge?: (isBackflip: boolean) => void;
  public onJump?: (fromWater: boolean) => void;
  public onLedgeGrab?: () => void;
  public onGrappleStart?: () => void;
  public onGrappleRelease?: () => void;
  public onWaterSplash?: (intensity: number) => void;
  public onSwimWake?: (intensity: number) => void;
  public onExhausted?: () => void;
  public onFatalFall?: () => void;
  private swimWakeAccum = 0;

  constructor(scene: THREE.Scene) {
    this.ropeSegGeo = new THREE.CylinderGeometry(0.017, 0.017, 1, 6);
    this.ropeSegMat = new THREE.MeshStandardMaterial({
      color: 0xc29f64,
      roughness: 0.88,
      metalness: 0.08,
    });
    for (let i = 0; i < ROPE_SEGMENTS; i++) {
      const m = new THREE.Mesh(this.ropeSegGeo, this.ropeSegMat);
      m.castShadow = false;
      m.receiveShadow = false;
      this.ropeSegMeshes.push(m);
      this.grappleRopeGroup.add(m);
    }

    this.pitonGeo = new THREE.ConeGeometry(0.075, 0.24, 6);
    this.pitonMat = new THREE.MeshStandardMaterial({
      color: 0x7c858e,
      roughness: 0.35,
      metalness: 0.85,
    });
    this.pitonMesh = new THREE.Mesh(this.pitonGeo, this.pitonMat);
    this.grappleRopeGroup.add(this.pitonMesh);

    this.grappleRopeGroup.visible = false;
    scene.add(this.grappleRopeGroup);
  }

  public reset(): void {
    this.position.set(0, 0, 2.2);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.state = 'idle';
    this.grounded = true;
    this.wasGrounded = true;
    this.inWater = false;
    this.wasInWater = false;
    this.waterDepth = 0;
    this.stamina = 100;
    this.staminaExhausted = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.prevCrouchHeld = false;
    this.ledgeTimer = 0;
    this.invulnTimer = 0;
    this.hurtTimer = 0;
    this.backflipProgress = 0;
    this.mantleTimer = 0;
    this.activeAnchor = null;
    this.grappleTimer = 0;
    this.grappleMinReleaseTimer = 0;
    this.grappleRopeGroup.visible = false;
  }

  public triggerHurt(knockbackX = 0, knockbackZ = 0): void {
    this.hurtTimer = 0.28;
    if (this.activeAnchor) {
      this.releaseGrapple(false);
    }
    this.velocity.x += knockbackX;
    this.velocity.z += knockbackZ;
  }

  public startGrapple(anchor: GrappleAnchor): boolean {
    if (this.activeAnchor) return false;
    this.activeAnchor = anchor;
    const dx = anchor.position.x - this.position.x;
    const dy = anchor.position.y - (this.position.y + 1.3);
    const dz = anchor.position.z - this.position.z;
    const dist = Math.hypot(dx, dy, dz);
    this.ropeLength = Math.max(3.2, Math.min(anchor.radius + 1.0, dist * 0.96));
    this.grappleTimer = 1.65;
    this.grappleMinReleaseTimer = 0.22;
    this.state = 'grapple_swing';
    this.grounded = false;
    this.ledgeTimer = 0;
    this.mantleTimer = 0;
    this.invulnTimer = 0.35;

    // Initial swing impulse toward anchor so launching from standstill feels dynamic
    const hLen = Math.max(0.1, Math.hypot(dx, dz));
    this.velocity.x = (dx / hLen) * Math.max(8.5, Math.hypot(this.velocity.x, this.velocity.z));
    this.velocity.z = (dz / hLen) * Math.max(8.5, Math.hypot(this.velocity.x, this.velocity.z));
    this.velocity.y = Math.max(this.velocity.y, 4.2);

    this.grappleRopeGroup.visible = true;
    this.onGrappleStart?.();
    return true;
  }

  public releaseGrapple(boost = true): void {
    if (!this.activeAnchor) return;
    if (boost) {
      const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const ax = this.activeAnchor.position.x - this.position.x;
      const az = this.activeAnchor.position.z - this.position.z;
      const aLen = Math.max(0.1, Math.hypot(ax, az));
      const launchSpeed = Math.max(7.6, Math.min(13.5, hSpeed * 1.15));
      this.velocity.x = hSpeed > 1.5 ? (this.velocity.x / hSpeed) * launchSpeed : (ax / aLen) * launchSpeed;
      this.velocity.z = hSpeed > 1.5 ? (this.velocity.z / hSpeed) * launchSpeed : (az / aLen) * launchSpeed;
      this.velocity.y = Math.max(6.8, this.velocity.y + 3.2);
    }
    this.activeAnchor = null;
    this.grappleRopeGroup.visible = false;
    this.state = 'jump';
    this.onGrappleRelease?.();
  }

  /**
   * Finds best grapple anchor weighted by both distance and camera look cone.
   */
  public findBestAnchor(
    anchors: GrappleAnchor[],
    maxRange: number,
    camOrigin?: THREE.Vector3,
    camDir?: THREE.Vector3,
    waterLow = true
  ): GrappleAnchor | null {
    let best: GrappleAnchor | null = null;
    let bestScore = Infinity;

    for (const a of anchors) {
      if (!a.active) continue;
      if (a.requiresWaterLow && !waterLow) continue;

      const dx = a.position.x - this.position.x;
      const dy = a.position.y - (this.position.y + 1.25);
      const dz = a.position.z - this.position.z;
      const dist = Math.hypot(dx, dy, dz);
      const effRange = Math.min(maxRange, a.radius);
      if (dist > effRange || dist < 2.2) continue;

      let score = dist / effRange; // 0..1
      if (camOrigin && camDir) {
        const cx = a.position.x - camOrigin.x;
        const cy = a.position.y - camOrigin.y;
        const cz = a.position.z - camOrigin.z;
        const cLen = Math.max(0.001, Math.hypot(cx, cy, cz));
        const dot = (cx * camDir.x + cy * camDir.y + cz * camDir.z) / cLen;
        if (dot < 0.18) continue; // generous forward magnetism while ignoring behind-camera anchors
        // Extra grapple-aim magnetism bonus when anchor is close to crosshair center
        const magBonus = dot > 0.88 ? -0.35 : 0;
        score += (1 - dot) * 1.35 + magBonus;
      }

      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  private updateRopeVisual(start: THREE.Vector3, end: THREE.Vector3, slack: number): void {
    _ropeStart.copy(start);
    _ropeEnd.copy(end);
    for (let i = 0; i < ROPE_SEGMENTS; i++) {
      const t0 = i / ROPE_SEGMENTS;
      const t1 = (i + 1) / ROPE_SEGMENTS;
      const sag0 = Math.sin(t0 * Math.PI) * slack;
      const sag1 = Math.sin(t1 * Math.PI) * slack;
      _segStart.lerpVectors(_ropeStart, _ropeEnd, t0);
      _segEnd.lerpVectors(_ropeStart, _ropeEnd, t1);
      _segStart.y -= sag0;
      _segEnd.y -= sag1;

      _segMid.addVectors(_segStart, _segEnd).multiplyScalar(0.5);
      _segDir.subVectors(_segEnd, _segStart);
      const len = Math.max(0.001, _segDir.length());
      _segDir.divideScalar(len);

      const segMesh = this.ropeSegMeshes[i];
      segMesh.position.copy(_segMid);
      segMesh.scale.set(1, len, 1);
      segMesh.quaternion.setFromUnitVectors(UP, _segDir);
    }

    this.pitonMesh.position.copy(_ropeEnd);
    _segDir.subVectors(_ropeEnd, _ropeStart).normalize();
    this.pitonMesh.quaternion.setFromUnitVectors(UP, _segDir);
  }

  public update(
    dt: number,
    input: TraversalInput,
    physics: PhysicsWorld,
    grappleSpeedBonus = 0,
    wristWorldPos?: THREE.Vector3
  ): void {
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);

    if (input.jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Active mantle animation curve
    if (this.mantleTimer > 0) {
      this.mantleTimer = Math.max(0, this.mantleTimer - dt);
      const t = 1 - this.mantleTimer / this.mantleDuration;
      // Smooth ease-out climb: rise sharply first, then step forward onto lip
      const riseT = Math.min(1, t * 1.45);
      const stepT = Math.max(0, (t - 0.32) / 0.68);
      const easeRise = 1 - Math.pow(1 - riseT, 3);
      const easeStep = stepT * stepT * (3 - 2 * stepT);
      this.position.x = THREE.MathUtils.lerp(this.mantleStart.x, this.mantleEnd.x, easeStep);
      this.position.z = THREE.MathUtils.lerp(this.mantleStart.z, this.mantleEnd.z, easeStep);
      this.position.y = THREE.MathUtils.lerp(this.mantleStart.y, this.mantleEnd.y, easeRise);
      this.velocity.set(0, 0, 0);
      this.state = 'mantle';
      if (this.mantleTimer <= 0) {
        this.grounded = true;
        this.state = 'idle';
        this.onFootstep?.(this.surface, 0.7);
      }
      return;
    }

    // Compute world-space movement vector from camera yaw
    const sinY = Math.sin(input.cameraYaw);
    const cosY = Math.cos(input.cameraYaw);
    const forwardX = -sinY;
    const forwardZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    let moveWX = rightX * input.moveX + forwardX * input.moveZ;
    let moveWZ = rightZ * input.moveX + forwardZ * input.moveZ;
    const moveLen = Math.hypot(moveWX, moveWZ);
    if (moveLen > 0.001) {
      moveWX /= moveLen;
      moveWZ /= moveLen;
    }

    // Active pendulum grapple swing
    if (this.activeAnchor) {
      this.grappleTimer -= dt;
      this.grappleMinReleaseTimer = Math.max(0, this.grappleMinReleaseTimer - dt);

      const ax = this.activeAnchor.position.x;
      const ay = this.activeAnchor.position.y;
      const az = this.activeAnchor.position.z;

      // Gravity + player swing pump
      this.velocity.y -= 20.0 * dt;
      this.velocity.x += moveWX * 13.5 * dt;
      this.velocity.z += moveWZ * 13.5 * dt;

      // Gently reel rope inward toward anchor while allowing pendulum arc
      const dxToA = ax - this.position.x;
      const dyToA = ay - (this.position.y + 1.35);
      const dzToA = az - this.position.z;
      const curDist = Math.max(0.1, Math.hypot(dxToA, dyToA, dzToA));
      const reelRate = 5.4 * (1 + grappleSpeedBonus);
      this.ropeLength = Math.max(2.5, Math.min(this.ropeLength, curDist) - dt * reelRate);

      // Pull along rope direction gently so player arcs across chasms
      const nx = dxToA / curDist;
      const ny = dyToA / curDist;
      const nz = dzToA / curDist;
      this.velocity.x += nx * 11.0 * dt;
      this.velocity.y += ny * 11.5 * dt + 3.2 * dt;
      this.velocity.z += nz * 11.0 * dt;

      // Integrate position with swept wall resolution
      const prevX = this.position.x;
      const prevY = this.position.y;
      const prevZ = this.position.z;
      this.position.addScaledVector(this.velocity, dt);

      // Enforce rope length constraint (pendulum tension)
      const rx = this.position.x - ax;
      const ry = this.position.y + 1.35 - ay;
      const rz = this.position.z - az;
      const rDist = Math.max(0.01, Math.hypot(rx, ry, rz));
      if (rDist > this.ropeLength) {
        const pull = rDist - this.ropeLength;
        const rnx = rx / rDist;
        const rny = ry / rDist;
        const rnz = rz / rDist;
        this.position.x -= rnx * pull;
        this.position.y -= rny * pull;
        this.position.z -= rnz * pull;
        // Remove outward radial velocity component
        const vDot = this.velocity.x * rnx + this.velocity.y * rny + this.velocity.z * rnz;
        if (vDot > 0) {
          this.velocity.x -= rnx * vDot;
          this.velocity.y -= rny * vDot;
          this.velocity.z -= rnz * vDot;
        }
      }

      _prevPos.x = prevX;
      _prevPos.y = prevY;
      _prevPos.z = prevZ;
      const swingRes = physics.resolveActorSwept(
        this.position,
        _prevPos,
        PLAYER_RADIUS,
        PLAYER_HEIGHT,
        -Math.sin(this.yaw),
        -Math.cos(this.yaw),
        false
      );

      this.yaw = Math.atan2(-dxToA, -dzToA);
      this.state = 'grapple_swing';

      // Update braided catenary rope attached to left wrist
      if (wristWorldPos) {
        this.wristWorldFallback.copy(wristWorldPos);
      } else {
        this.wristWorldFallback.set(this.position.x, this.position.y + 1.35, this.position.z);
      }
      const tensionSlack = rDist >= this.ropeLength * 0.96 ? 0.06 : 0.28;
      _anchorPos.set(ax, ay, az);
      this.updateRopeVisual(this.wristWorldFallback, _anchorPos, tensionSlack);

      // Apex release boost when vaulting out of swing near the top of the arc
      const jumpRelease = this.jumpBufferTimer > 0 && this.grappleMinReleaseTimer <= 0;
      if (
        jumpRelease ||
        this.grappleTimer <= 0 ||
        curDist < 2.65 ||
        (swingRes.grounded && this.grappleMinReleaseTimer <= 0 && this.velocity.y < 0)
      ) {
        const apexBoost = jumpRelease && this.velocity.y > -2.5;
        this.jumpBufferTimer = 0;
        this.releaseGrapple(curDist >= 2.65 || !swingRes.grounded);
        if (apexBoost) {
          this.velocity.y = Math.max(this.velocity.y, 8.6);
          this.velocity.x *= 1.12;
          this.velocity.z *= 1.12;
        }
      }
      if (swingRes.hitCeiling && this.velocity.y > 0) {
        this.velocity.y = 0;
      }
      return;
    }

    // Stamina exhaustion hysteresis (recovers above 20% before sprinting again)
    if (this.stamina <= 0 && !this.staminaExhausted) {
      this.staminaExhausted = true;
      this.onExhausted?.();
    } else if (this.staminaExhausted && this.stamina >= 20) {
      this.staminaExhausted = false;
    }

    const canSprint = input.sprint && !this.staminaExhausted && !input.crouch && !input.aiming;

    // Dodge roll / acrobatic backflip
    if (
      input.dodgePressed &&
      this.dodgeCooldown <= 0 &&
      !this.staminaExhausted &&
      this.stamina >= 18 &&
      this.ledgeTimer <= 0
    ) {
      this.stamina = Math.max(0, this.stamina - 18);
      if (this.stamina <= 0) this.staminaExhausted = true;
      const isBackflip = input.aiming && input.moveZ < -0.2;
      this.dodgeDuration = isBackflip ? 0.44 : 0.36;
      this.dodgeTimer = this.dodgeDuration;
      this.dodgeCooldown = 0.62;
      this.invulnTimer = 0.34;
      this.backflipProgress = 0;
      this.state = isBackflip ? 'backflip' : 'dodge';
      if (moveLen > 0.1) {
        this.dodgeDir.set(moveWX, 0, moveWZ);
      } else {
        this.dodgeDir.set(forwardX, 0, forwardZ).multiplyScalar(isBackflip ? -1 : 1);
      }
      if (isBackflip && this.grounded) {
        this.velocity.y = 6.9;
        this.grounded = false;
      }
      this.onDodge?.(isBackflip);
    }

    const crouchJustPressed = input.crouch && !this.prevCrouchHeld;
    this.prevCrouchHeld = input.crouch;
    const hSpeedNow = Math.hypot(this.velocity.x, this.velocity.z);
    if (
      crouchJustPressed &&
      input.sprint &&
      this.grounded &&
      !this.inWater &&
      hSpeedNow > 5.8 &&
      this.dodgeTimer <= 0 &&
      this.slideTimer <= 0 &&
      this.slideCooldown <= 0 &&
      !this.staminaExhausted &&
      this.stamina >= 12
    ) {
      this.stamina = Math.max(0, this.stamina - 12);
      if (this.stamina <= 0) this.staminaExhausted = true;
      this.slideTimer = 0.42;
      this.slideCooldown = 0.72;
      this.invulnTimer = Math.max(this.invulnTimer, 0.2);
      this.slideDir.set(this.velocity.x / hSpeedNow, 0, this.velocity.z / hSpeedNow);
      this.onDodge?.(false);
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.backflipProgress = 1 - this.dodgeTimer / this.dodgeDuration;
      const dodgeSpeed = this.state === 'backflip' ? 8.2 : 10.6;
      this.velocity.x = this.dodgeDir.x * dodgeSpeed;
      this.velocity.z = this.dodgeDir.z * dodgeSpeed;
    } else if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
      const slideT = this.slideTimer / 0.42;
      const slideSpeed = 4.2 + slideT * 6.8;
      this.velocity.x = this.slideDir.x * slideSpeed;
      this.velocity.z = this.slideDir.z * slideSpeed;
    } else if (this.ledgeTimer > 0) {
      this.ledgeTimer -= dt;
      this.velocity.set(0, 0, 0);
      this.backflipProgress = 0;
      if (this.jumpBufferTimer > 0) {
        this.mantleStart.copy(this.position);
        this.mantleEnd.set(
          this.position.x - Math.sin(this.yaw) * 0.72,
          this.position.y + PLAYER_HEIGHT * 0.72 + 0.04,
          this.position.z - Math.cos(this.yaw) * 0.72
        );
        this.mantleTimer = this.mantleDuration;
        this.ledgeTimer = 0;
        this.jumpBufferTimer = 0;
        this.state = 'mantle';
        return;
      }
    } else {
      this.backflipProgress = 0;
      const targetSpeed = input.crouch
        ? 2.8
        : this.inWater
        ? 3.8
        : input.aiming
        ? 4.1
        : canSprint && moveLen > 0.1
        ? 8.4
        : 5.5;

      const accel = this.grounded ? 18 : 7.5;
      this.velocity.x = THREE.MathUtils.damp(
        this.velocity.x,
        moveWX * targetSpeed * Math.min(1, moveLen),
        accel,
        dt
      );
      this.velocity.z = THREE.MathUtils.damp(
        this.velocity.z,
        moveWZ * targetSpeed * Math.min(1, moveLen),
        accel,
        dt
      );

      if (input.aiming) {
        this.yaw = input.cameraYaw;
      } else if (moveLen > 0.15) {
        const targetYaw = Math.atan2(-moveWX, -moveWZ);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 12);
      }

      // Stamina drain while sprinting, regen otherwise
      if (canSprint && moveLen > 0.1 && this.grounded) {
        this.stamina = Math.max(0, this.stamina - dt * 16);
      } else {
        this.stamina = Math.min(100, this.stamina + dt * (this.staminaExhausted ? 18 : 24));
      }
    }

    // Coyote time tracking
    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Buffered jump with variable jump cut
    if (this.jumpBufferTimer > 0 && (this.coyoteTimer > 0 || this.inWater)) {
      this.velocity.y = this.inWater ? 6.5 : 8.5;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.state = 'jump';
      this.onJump?.(this.inWater);
    }

    if (!input.jumpHeld && this.velocity.y > 2.0 && this.state === 'jump') {
      this.velocity.y *= Math.pow(0.45, dt * 12);
    }

    // Gravity or water buoyancy
    if (this.inWater && this.waterDepth > 0.85) {
      const targetBuoy = 6.5 + this.waterDepth * 3.0;
      this.velocity.y += (targetBuoy - this.velocity.y * 4.5) * dt;
    } else {
      this.velocity.y -= 21.5 * dt;
    }

    const prevX = this.position.x;
    const prevY = this.position.y;
    const prevZ = this.position.z;
    const prevVy = this.velocity.y;
    this.position.addScaledVector(this.velocity, dt);

    const colHeight = input.crouch ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
    _prevPos.x = prevX;
    _prevPos.y = prevY;
    _prevPos.z = prevZ;
    const res = physics.resolveActorSwept(
      this.position,
      _prevPos,
      PLAYER_RADIUS,
      colHeight,
      -Math.sin(this.yaw),
      -Math.cos(this.yaw),
      !this.grounded
    );

    this.grounded = res.grounded;
    this.surface = res.surface;
    this.waterDepth = res.waterDepth;
    this.inWater = res.inWater && res.waterDepth > 0.38;

    // Ceiling collision velocity clamp prevents sticking under low arches/overhangs
    if (res.hitCeiling && this.velocity.y > 0) {
      this.velocity.y = 0;
    }

    // Controlled wall-slide damping when brushing vertical stone while falling
    if (res.hitWall && !this.grounded && !this.inWater && this.velocity.y < -3.0) {
      this.velocity.y = Math.max(-7.5, this.velocity.y * Math.pow(0.65, dt * 8));
    }

    // Water splash & periodic swim wake ripples
    if (this.inWater && !this.wasInWater) {
      this.onWaterSplash?.(Math.min(1.5, Math.abs(prevVy) * 0.14 + 0.45));
    }
    if (this.inWater && Math.hypot(this.velocity.x, this.velocity.z) > 0.8) {
      this.swimWakeAccum += dt;
      if (this.swimWakeAccum >= 0.42) {
        this.swimWakeAccum = 0;
        this.onSwimWake?.(Math.min(1.0, Math.hypot(this.velocity.x, this.velocity.z) / 4.2));
      }
    } else {
      this.swimWakeAccum = 0;
    }
    this.wasInWater = this.inWater;

    if (this.grounded) {
      if (!this.wasGrounded && prevVy < -3.5) {
        this.onLand?.(Math.abs(prevVy), this.surface);
      }
      if (this.velocity.y < 0) this.velocity.y = 0;
    }

    // Fatal chasm fall check
    if (res.fatalFall) {
      this.onFatalFall?.();
    }

    // Ledge grab check with micro-ledge snap correction when overhead clearance is unobstructed
    if (
      res.ledgeCandidate &&
      res.ledgeCandidate.clearanceOk &&
      this.velocity.y <= 1.6 &&
      !this.grounded &&
      (input.jumpHeld || res.ledgeCandidate.y - (this.position.y + PLAYER_HEIGHT * 0.65) < 0.28)
    ) {
      this.position.y = res.ledgeCandidate.y - PLAYER_HEIGHT * 0.72;
      this.velocity.y = 0;
      this.ledgeTimer = 0.55;
      this.state = 'ledge_hang';
      this.onLedgeGrab?.();
    }

    this.wasGrounded = this.grounded;

    // Resolve traversal animation state
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.hurtTimer > 0 && this.dodgeTimer <= 0) {
      this.state = 'hurt';
    } else if (this.dodgeTimer > 0) {
      // keep dodge or backflip
    } else if (this.ledgeTimer > 0) {
      this.state = 'ledge_hang';
    } else if (this.inWater) {
      this.state = 'swim';
    } else if (!this.grounded) {
      this.state = this.velocity.y > 0.5 ? 'jump' : 'fall';
    } else if (this.slideTimer > 0) {
      this.state = 'crouch';
    } else if (input.crouch) {
      this.state = 'crouch';
    } else if (hSpeed < 0.3) {
      this.state = 'idle';
    } else if (canSprint && hSpeed > 6.6) {
      this.state = 'sprint';
    } else if (hSpeed > 3.8) {
      this.state = 'jog';
    } else {
      this.state = 'walk';
    }

    // Footstep cadence tied to distance traveled
    if (this.grounded && hSpeed > 0.5 && this.dodgeTimer <= 0) {
      this.stepAccum += hSpeed * dt;
      const strideLen =
        this.state === 'sprint' ? 2.45 : this.state === 'crouch' ? 1.35 : 1.9;
      if (this.stepAccum >= strideLen) {
        this.stepAccum = 0;
        this.onFootstep?.(
          this.inWater ? 'water' : this.surface,
          this.state === 'sprint' ? 1.15 : this.state === 'crouch' ? 0.45 : 0.85
        );
      }
    }
  }

  public dispose(): void {
    this.ropeSegGeo.dispose();
    this.ropeSegMat.dispose();
    this.pitonGeo.dispose();
    this.pitonMat.dispose();
  }
}
