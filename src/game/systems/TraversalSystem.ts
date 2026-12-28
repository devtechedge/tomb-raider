import * as THREE from 'three';
import { COYOTE_TIME, JUMP_BUFFER_TIME, PLAYER_CROUCH_HEIGHT, PLAYER_HEIGHT, PLAYER_RADIUS } from '../core/rules';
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

export class TraversalSystem {
  public readonly position = new THREE.Vector3(0, 0, 2.2);
  public readonly velocity = new THREE.Vector3();
  public yaw = 0; // facing -Z
  public state: TraversalState = 'idle';
  public grounded = true;
  public surface: SurfaceType = 'sandstone';
  public inWater = false;
  public stamina = 100;
  public coyoteTimer = 0;
  public jumpBufferTimer = 0;
  public dodgeTimer = 0;
  public dodgeCooldown = 0;
  public ledgeTimer = 0;
  public invulnTimer = 0;

  // Grapple state
  public activeAnchor: GrappleAnchor | null = null;
  public grappleTimer = 0;
  public grappleRopeLine: THREE.Line;
  private readonly ropePositions = new Float32Array(6);

  private dodgeDir = new THREE.Vector3(0, 0, -1);
  private stepAccum = 0;
  private wasGrounded = true;

  public onFootstep?: (surface: SurfaceType, intensity: number) => void;
  public onLand?: (impactSpeed: number, surface: SurfaceType) => void;
  public onDodge?: (isBackflip: boolean) => void;
  public onGrappleStart?: () => void;

  constructor(scene: THREE.Scene) {
    const ropeGeo = new THREE.BufferGeometry();
    ropeGeo.setAttribute('position', new THREE.BufferAttribute(this.ropePositions, 3));
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xd6b272 });
    this.grappleRopeLine = new THREE.Line(ropeGeo, ropeMat);
    this.grappleRopeLine.visible = false;
    this.grappleRopeLine.frustumCulled = false;
    scene.add(this.grappleRopeLine);
  }

  public reset(): void {
    this.position.set(0, 0, 2.2);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.state = 'idle';
    this.grounded = true;
    this.wasGrounded = true;
    this.inWater = false;
    this.stamina = 100;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.ledgeTimer = 0;
    this.invulnTimer = 0;
    this.activeAnchor = null;
    this.grappleTimer = 0;
    this.grappleRopeLine.visible = false;
  }

  public startGrapple(anchor: GrappleAnchor): boolean {
    if (this.activeAnchor) return false;
    this.activeAnchor = anchor;
    this.grappleTimer = 0.58;
    this.state = 'grapple_swing';
    this.grounded = false;
    this.invulnTimer = 0.45;
    this.grappleRopeLine.visible = true;
    this.onGrappleStart?.();
    return true;
  }

  public findBestAnchor(anchors: GrappleAnchor[], maxRange: number): GrappleAnchor | null {
    let best: GrappleAnchor | null = null;
    let bestScore = Infinity;
    for (const a of anchors) {
      if (!a.active) continue;
      const dx = a.position.x - this.position.x;
      const dy = a.position.y - (this.position.y + 1.2);
      const dz = a.position.z - this.position.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist <= Math.min(maxRange, a.radius) && dist >= 2.2) {
        if (dist < bestScore) {
          bestScore = dist;
          best = a;
        }
      }
    }
    return best;
  }

  public update(dt: number, input: TraversalInput, physics: PhysicsWorld, grappleSpeedBonus = 0): void {
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    if (input.jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Active grapple swing & winch pull
    if (this.activeAnchor) {
      this.grappleTimer -= dt;
      const ax = this.activeAnchor.position.x;
      const ay = this.activeAnchor.position.y;
      const az = this.activeAnchor.position.z;
      const dx = ax - this.position.x;
      const dy = ay - 1.2 - this.position.y;
      const dz = az - this.position.z;
      const dist = Math.max(0.1, Math.sqrt(dx * dx + dy * dy + dz * dz));

      const pullSpeed = 16.5 * (1 + grappleSpeedBonus);
      this.velocity.x = (dx / dist) * pullSpeed;
      this.velocity.y = (dy / dist) * pullSpeed * 0.72 + 2.4;
      this.velocity.z = (dz / dist) * pullSpeed;

      this.position.addScaledVector(this.velocity, dt);
      this.yaw = Math.atan2(-dx, -dz);

      // Update rope visual line
      this.ropePositions[0] = this.position.x;
      this.ropePositions[1] = this.position.y + 1.35;
      this.ropePositions[2] = this.position.z;
      this.ropePositions[3] = ax;
      this.ropePositions[4] = ay;
      this.ropePositions[5] = az;
      (this.grappleRopeLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      if (this.grappleTimer <= 0 || dist < 2.2) {
        // Vault arc release at top of swing
        this.velocity.y = 6.2;
        this.activeAnchor = null;
        this.grappleRopeLine.visible = false;
        this.state = 'jump';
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

    // Dodge roll / acrobatic backflip
    if (input.dodgePressed && this.dodgeCooldown <= 0 && this.stamina >= 18) {
      this.stamina = Math.max(0, this.stamina - 18);
      this.dodgeTimer = 0.36;
      this.dodgeCooldown = 0.62;
      this.invulnTimer = 0.34;
      const isBackflip = input.aiming && input.moveZ < -0.2;
      this.state = isBackflip ? 'backflip' : 'dodge';
      if (moveLen > 0.1) {
        this.dodgeDir.set(moveWX, 0, moveWZ);
      } else {
        this.dodgeDir.set(forwardX, 0, forwardZ).multiplyScalar(isBackflip ? -1 : 1);
      }
      if (isBackflip && this.grounded) {
        this.velocity.y = 6.8;
        this.grounded = false;
      }
      this.onDodge?.(isBackflip);
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      const dodgeSpeed = this.state === 'backflip' ? 8.2 : 10.6;
      this.velocity.x = this.dodgeDir.x * dodgeSpeed;
      this.velocity.z = this.dodgeDir.z * dodgeSpeed;
    } else if (this.ledgeTimer > 0) {
      this.ledgeTimer -= dt;
      this.velocity.set(0, 0, 0);
      if (this.jumpBufferTimer > 0) {
        this.position.y += 0.95;
        this.position.x -= Math.sin(this.yaw) * 0.65;
        this.position.z -= Math.cos(this.yaw) * 0.65;
        this.velocity.y = 3.2;
        this.ledgeTimer = 0;
        this.jumpBufferTimer = 0;
      }
    } else {
      const targetSpeed = input.crouch
        ? 2.8
        : this.inWater
        ? 3.8
        : input.aiming
        ? 4.1
        : input.sprint && moveLen > 0.1
        ? 8.2
        : 5.5;

      const accel = this.grounded ? 18 : 7.5;
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, moveWX * targetSpeed * Math.min(1, moveLen), accel, dt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, moveWZ * targetSpeed * Math.min(1, moveLen), accel, dt);

      if (input.aiming) {
        this.yaw = input.cameraYaw;
      } else if (moveLen > 0.15) {
        const targetYaw = Math.atan2(-moveWX, -moveWZ);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 12);
      }

      // Stamina recovery/drain
      if (input.sprint && moveLen > 0.1 && this.grounded) {
        this.stamina = Math.max(0, this.stamina - dt * 12);
      } else {
        this.stamina = Math.min(100, this.stamina + dt * 22);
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
      this.velocity.y = this.inWater ? 6.4 : 8.4;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.state = 'jump';
      this.onFootstep?.(this.surface, 1.2);
    }

    if (!input.jumpHeld && this.velocity.y > 2.0 && this.state === 'jump') {
      this.velocity.y *= Math.pow(0.45, dt * 12);
    }

    // Gravity or water buoyancy
    if (this.inWater && this.position.y < -2.6) {
      this.velocity.y += (8.5 - this.velocity.y * 4.0) * dt;
    } else {
      this.velocity.y -= 21.5 * dt;
    }

    const prevVy = this.velocity.y;
    this.position.addScaledVector(this.velocity, dt);

    const colHeight = input.crouch ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
    const res = physics.resolveActor(
      this.position,
      PLAYER_RADIUS,
      colHeight,
      -Math.sin(this.yaw),
      -Math.cos(this.yaw),
      !this.grounded
    );

    this.grounded = res.grounded;
    this.surface = res.surface;
    this.inWater = res.inWater && res.waterDepth > 0.38;

    if (this.grounded) {
      if (!this.wasGrounded && prevVy < -3.5) {
        this.onLand?.(Math.abs(prevVy), this.surface);
      }
      if (this.velocity.y < 0) this.velocity.y = 0;
    }

    // Ledge grab check
    if (res.ledgeCandidate && this.velocity.y <= 1.2 && !this.grounded && input.jumpHeld) {
      this.position.y = res.ledgeCandidate.y - PLAYER_HEIGHT * 0.72;
      this.velocity.y = 0;
      this.ledgeTimer = 0.28;
      this.state = 'ledge_hang';
    }

    this.wasGrounded = this.grounded;

    // Resolve traversal animation state
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.dodgeTimer > 0) {
      // keep dodge or backflip
    } else if (this.ledgeTimer > 0) {
      this.state = 'ledge_hang';
    } else if (this.inWater) {
      this.state = 'swim';
    } else if (!this.grounded) {
      this.state = this.velocity.y > 0.5 ? 'jump' : 'fall';
    } else if (input.crouch) {
      this.state = 'crouch';
    } else if (hSpeed < 0.3) {
      this.state = 'idle';
    } else if (input.sprint && hSpeed > 6.6) {
      this.state = 'sprint';
    } else if (hSpeed > 3.8) {
      this.state = 'jog';
    } else {
      this.state = 'walk';
    }

    // Footstep cadence tied to distance traveled
    if (this.grounded && hSpeed > 0.5 && this.dodgeTimer <= 0) {
      this.stepAccum += hSpeed * dt;
      const strideLen = this.state === 'sprint' ? 2.45 : this.state === 'crouch' ? 1.35 : 1.9;
      if (this.stepAccum >= strideLen) {
        this.stepAccum = 0;
        this.onFootstep?.(this.surface, this.state === 'sprint' ? 1.15 : this.state === 'crouch' ? 0.45 : 0.85);
      }
    }
  }

  public dispose(): void {
    this.grappleRopeLine.geometry.dispose();
    (this.grappleRopeLine.material as THREE.Material).dispose();
  }
}
