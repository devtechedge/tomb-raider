import * as THREE from 'three';
import { raySphereIntersect, reflectDirection } from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { PuzzleDifficulty } from '../types';

const _beamFrom = new THREE.Vector3();
const _beamTo = new THREE.Vector3();
const _beamMid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _receptorPos = new THREE.Vector3(0, 0.08, -103.65);

const DEFAULT_MIRROR_YAWS = [
  Math.PI / 8, // 3 clicks to PI/2 (+X toward mirror_2)
  -Math.PI, // 2 clicks to -3*PI/4 (reflects +X to -Z toward mirror_3)
  Math.atan2(-0.864, 0.504) - Math.PI / 4, // 2 clicks to exact bounce toward receptor
];

export class PuzzleSystem {
  public zone1GateOpen = false;
  public zone2WaterLow = false;
  public zone2Solved = false;
  public zone3RingsAligned = [false, false, false];
  public mirrorsAlignedCount = 0;

  private gate1Progress = 0;
  private gate1CollisionCleared = false;
  private gate2Progress = 0;
  private gate2CollisionCleared = false;
  private targetWaterY = -2.35;

  public onMechanismTrigger?: (message: string, tone?: 'neutral' | 'gold' | 'warning') => void;
  public onPlayStone?: () => void;
  public onPlayChime?: (pitch?: number) => void;
  public onMirrorHum?: () => void;
  public onMirrorApproach?: (closeness: number) => void;
  public onWaterDrain?: () => void;
  public onGate1Open?: () => void;
  public onRingAlignmentPulse?: (ringIndex: number) => void;

  public getWaterState(currentWaterY: number): 'flooded' | 'draining' | 'drained' {
    if (Math.abs(currentWaterY - this.targetWaterY) > 0.08) return 'draining';
    return this.zone2WaterLow ? 'drained' : 'flooded';
  }

  public reset(world: WorldRefs, physics: PhysicsWorld): void {
    this.zone1GateOpen = false;
    this.zone2WaterLow = false;
    this.zone2Solved = false;
    this.zone3RingsAligned = [false, false, false];
    this.mirrorsAlignedCount = 0;
    this.gate1Progress = 0;
    this.gate1CollisionCleared = false;
    this.gate2Progress = 0;
    this.gate2CollisionCleared = false;
    this.targetWaterY = -2.35;

    world.gate1Mesh.position.y = 0;
    world.gate2Mesh.position.y = 0;
    physics.setGateOpen('gate_1', false);
    physics.setGateOpen('gate_2', false);

    if (physics.waterVolumes[0]) {
      physics.waterVolumes[0].surfaceY = -2.35;
    }
    world.waterMesh.position.y = -2.35;
    this.syncRaftHeight(world, physics);

    // Restore counterweight blocks
    for (const blk of world.counterweightBlocks) {
      blk.position.x = blk.homePosition.x;
      blk.position.y = blk.homePosition.y;
      blk.position.z = blk.homePosition.z;
      blk.latchedPlateId = null;
      const bm = world.counterweightMeshes.get(blk.id);
      if (bm) bm.position.set(blk.position.x, blk.position.y, blk.position.z);
      const col = physics.colliders[blk.colliderIndex];
      if (col) {
        const half = blk.size * 0.5;
        col.minX = blk.position.x - half;
        col.maxX = blk.position.x + half;
        col.minZ = blk.position.z - half;
        col.maxZ = blk.position.z + half;
      }
    }

    // Restore crumbling ledges
    for (const l of world.crumblingLedges) {
      l.state = 'solid';
      l.timer = 0;
      const m = world.crumblingMeshes.get(l.id);
      if (m) {
        m.visible = true;
        m.position.set(l.position.x, l.position.y, l.position.z);
      }
      const col = physics.colliders[l.colliderIndex];
      if (col) {
        col.minY = l.position.y - l.size.y * 0.5;
        col.maxY = l.position.y + l.size.y * 0.5;
      }
    }

    // Restore destructible Zone 3 pillars
    for (let i = 0; i < world.destructiblePillars.length; i++) {
      const dp = world.destructiblePillars[i];
      dp.broken = false;
      const pm = world.coverPillars[i];
      if (pm) pm.visible = true;
      const col = physics.colliders[dp.colliderIndex];
      if (col) {
        col.minY = -2.0;
        col.maxY = 5.2;
      }
    }
    physics.markDirty();

    for (const p of world.plates) {
      p.pressed = false;
      p.weighted = false;
      const pm = world.plateMeshes.get(p.id);
      if (pm) pm.position.y = p.position.y + 0.11;
    }
    for (const l of world.levers) {
      l.activated = false;
      const arm = world.leverMeshes.get(l.id)?.getObjectByName('leverArm');
      if (arm) arm.rotation.x = -0.45;
    }

    world.mirrors.forEach((m, i) => {
      m.yaw = DEFAULT_MIRROR_YAWS[i] ?? 0;
      m.locked = false;
      m.receivesBeam = i === 0;
      const head = world.mirrorMeshes.get(m.id)?.getObjectByName('mirrorHead');
      if (head) head.rotation.y = m.yaw;
    });
    world.mirrorBeams.forEach((b) => {
      b.visible = false;
    });

    if (world.crownBeam) {
      const mat = world.crownBeam.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.08;
      world.crownBeam.scale.set(0.6, 0.35, 0.6);
    }

    this.evaluateMirrors(world, 'standard', physics, true);
  }

  private syncRaftHeight(world: WorldRefs, physics: PhysicsWorld): void {
    const surfaceY = world.waterMesh.position.y;
    const raftY = surfaceY + 0.14;
    world.buoyantRaft.position.y = raftY;
    const col = physics.colliders[world.buoyantRaftColliderIndex];
    if (col) {
      col.minY = raftY - 0.3;
      col.maxY = raftY + 0.18;
    }
  }

  public nudgeCounterweightBlock(
    world: WorldRefs,
    physics: PhysicsWorld,
    blockId: string,
    dirX: number,
    dirZ: number,
    amount = 1.65
  ): boolean {
    const blk = world.counterweightBlocks.find((b) => b.id === blockId);
    if (!blk || blk.latchedPlateId) return false;
    const nx = THREE.MathUtils.clamp(blk.position.x + dirX * amount, -12, 12);
    const nz = THREE.MathUtils.clamp(blk.position.z + dirZ * amount, -42, -26);
    blk.position.x = nx;
    blk.position.z = nz;
    const bm = world.counterweightMeshes.get(blk.id);
    if (bm) bm.position.set(nx, blk.position.y, nz);
    const col = physics.colliders[blk.colliderIndex];
    if (col) {
      const half = blk.size * 0.5;
      col.minX = nx - half;
      col.maxX = nx + half;
      col.minZ = nz - half;
      col.maxZ = nz + half;
      physics.markDirty();
    }
    this.onPlayStone?.();
    // Auto-latch if moved close to a Zone 1 plate
    for (const p of world.plates) {
      if (p.zone !== blk.zone || p.weighted) continue;
      if (Math.hypot(nx - p.position.x, nz - p.position.z) <= p.radius + 0.85) {
        blk.position.x = p.position.x;
        blk.position.z = p.position.z;
        blk.latchedPlateId = p.id;
        if (bm) bm.position.set(p.position.x, blk.position.y - 0.08, p.position.z);
        p.pressed = true;
        p.weighted = true;
        this.onPlayChime?.(440);
        const pressedCount = world.plates.filter((pl) => pl.zone === p.zone && pl.weighted).length;
        const total = world.plates.filter((pl) => pl.zone === p.zone).length;
        this.onMechanismTrigger?.(
          pressedCount >= total
            ? `Both counterweights locked (${pressedCount}/${total}) — gate lever unlocked!`
            : `Counterweight block locked (${pressedCount}/${total})`,
          'gold'
        );
        break;
      }
    }
    return true;
  }

  public getBossShieldMultiplier(): number {
    const aligned = this.zone3RingsAligned.filter(Boolean).length;
    if (aligned === 0) return 0.35;
    if (aligned === 1) return 0.55;
    if (aligned === 2) return 0.78;
    return 1.0;
  }

  public rotateMirror(
    world: WorldRefs,
    mirrorId: string,
    difficulty: PuzzleDifficulty,
    physics?: PhysicsWorld
  ): void {
    const mirror = world.mirrors.find((m) => m.id === mirrorId);
    if (!mirror) return;
    if (mirror.locked) {
      this.onMechanismTrigger?.('Prism locked on target — pull Reset Lever to unlock.', 'warning');
      return;
    }
    mirror.yaw += Math.PI / 8;
    const head = world.mirrorMeshes.get(mirrorId)?.getObjectByName('mirrorHead');
    if (head) {
      head.rotation.y = mirror.yaw;
    }
    this.onPlayStone?.();
    this.evaluateMirrors(world, difficulty, physics, false);
  }

  public resetMirrors(world: WorldRefs, difficulty: PuzzleDifficulty, physics?: PhysicsWorld): void {
    world.mirrors.forEach((m, i) => {
      m.yaw = DEFAULT_MIRROR_YAWS[i] ?? 0;
      m.locked = false;
      const head = world.mirrorMeshes.get(m.id)?.getObjectByName('mirrorHead');
      if (head) head.rotation.y = m.yaw;
    });
    this.zone2Solved = false;
    this.onPlayStone?.();
    this.evaluateMirrors(world, difficulty, physics, true);
    this.onMechanismTrigger?.('Prism mirrors reset to default azimuth.');
  }

  /**
   * True 3D raycast optical chain:
   * - mirror_1 catches vertical oculus beam and emits horizontally along (sin(yaw), 0, cos(yaw))
   * - mirror_2 & mirror_3 reflect incoming direction off horizontal normal (sin(yaw), 0, cos(yaw))
   */
  public evaluateMirrors(
    world: WorldRefs,
    difficulty: PuzzleDifficulty,
    physics?: PhysicsWorld,
    silent = false
  ): void {
    const hitRadius = difficulty === 'guided' ? 1.85 : difficulty === 'standard' ? 1.45 : 1.05;
    let aligned = 0;

    // Reset receivesBeam flag
    for (let i = 0; i < world.mirrors.length; i++) {
      world.mirrors[i].receivesBeam = i === 0;
      const b = world.mirrorBeams[i];
      if (b) b.visible = false;
    }

    let inDx = 0;
    let inDy = -1;
    let inDz = 0;
    let currentLit = true;

    for (let i = 0; i < world.mirrors.length; i++) {
      const m = world.mirrors[i];
      const beam = world.mirrorBeams[i];
      const glass = world.mirrorMeshes
        .get(m.id)
        ?.getObjectByName('mirrorGlass') as THREE.Mesh | undefined;

      if (!currentLit) {
        m.locked = false;
        if (glass && glass.material instanceof THREE.MeshStandardMaterial) {
          glass.material.emissiveIntensity = 0.04;
        }
        continue;
      }

      m.receivesBeam = true;
      _beamFrom.set(m.position.x, m.position.y + 2.08, m.position.z);

      // Compute outgoing ray direction
      if (i === 0) {
        // Primary sun-collector prism steers vertical sunlight horizontally
        _dir.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)).normalize();
      } else {
        // Secondary flat mirrors obey true law of reflection: R = D - 2(D·N)N
        const nx = Math.sin(m.yaw);
        const nz = Math.cos(m.yaw);
        const r = reflectDirection(inDx, inDy, inDz, nx, 0, nz);
        _dir.set(r.x, 0, r.z);
        if (_dir.lengthSq() < 1e-6) {
          _dir.set(nx, 0, nz);
        }
        _dir.normalize();
      }

      // Check maximum ray distance against walls
      const maxRange = 36;
      let hitDist = physics
        ? physics.raycastWallDistance(
            _beamFrom.x,
            _beamFrom.y,
            _beamFrom.z,
            _dir.x,
            _dir.y,
            _dir.z,
            maxRange
          )
        : maxRange;

      let hitTarget = false;
      const nextMirror = world.mirrors[i + 1];

      if (nextMirror) {
        const tMirror = raySphereIntersect(
          _beamFrom.x,
          _beamFrom.y,
          _beamFrom.z,
          _dir.x,
          _dir.y,
          _dir.z,
          nextMirror.position.x,
          nextMirror.position.y + 2.08,
          nextMirror.position.z,
          hitRadius,
          hitDist + 0.5
        );
        if (tMirror !== null) {
          hitDist = tMirror;
          hitTarget = true;
          _beamTo.set(
            nextMirror.position.x,
            nextMirror.position.y + 2.08,
            nextMirror.position.z
          );
        } else {
          _beamTo.copy(_beamFrom).addScaledVector(_dir, hitDist);
        }
      } else {
        // Final bounce aims at Zone 2 Vault Receptor sphere
        const tRec = raySphereIntersect(
          _beamFrom.x,
          _beamFrom.y,
          _beamFrom.z,
          _dir.x,
          _dir.y,
          _dir.z,
          _receptorPos.x,
          _receptorPos.y,
          _receptorPos.z,
          hitRadius + 0.35,
          hitDist + 0.8
        );
        if (tRec !== null) {
          hitDist = tRec;
          hitTarget = true;
          _beamTo.copy(_receptorPos);
        } else {
          _beamTo.copy(_beamFrom).addScaledVector(_dir, hitDist);
        }
      }

      // Position & orient physical beam cylinder from mirror to exact hit point
      if (beam) {
        _beamMid.addVectors(_beamFrom, _beamTo).multiplyScalar(0.5);
        const len = Math.max(0.1, _beamFrom.distanceTo(_beamTo));
        beam.position.copy(_beamMid);
        beam.scale.set(hitTarget ? 1.15 : 0.72, len, hitTarget ? 1.15 : 0.72);
        beam.lookAt(_beamTo);
        beam.rotateX(Math.PI / 2);
        beam.visible = true;
      }

      if (glass && glass.material instanceof THREE.MeshStandardMaterial) {
        glass.material.emissiveIntensity = hitTarget ? 1.15 : 0.32;
      }

      if (hitTarget) {
        aligned++;
        m.locked = true;
        inDx = _dir.x;
        inDy = _dir.y;
        inDz = _dir.z;
        currentLit = true;
      } else {
        m.locked = false;
        currentLit = false;
      }
    }

    const prev = this.mirrorsAlignedCount;
    this.mirrorsAlignedCount = aligned;
    if (!silent && aligned > prev && aligned < 3) {
      this.onPlayChime?.(523.25 + aligned * 120);
      this.onMechanismTrigger?.(`Sunlight beam locked (${aligned}/3)`, 'gold');
    }

    if (aligned === 3 && !this.zone2Solved) {
      this.zone2Solved = true;
      if (!silent) {
        this.onPlayChime?.(783.99);
        this.onPlayStone?.();
        this.onMechanismTrigger?.('Vault receptor energized — Astrolabe passage open!', 'gold');
      }
    } else if (!silent && aligned === prev) {
      // Gentle harmonic hum + rising approach chime when near target receptor tolerance
      const activeIdx = Math.min(world.mirrors.length - 1, aligned);
      const activeMirror = world.mirrors[activeIdx];
      const nextTarget = world.mirrors[activeIdx + 1]?.position ?? _receptorPos;
      if (activeMirror) {
        const dx = nextTarget.x - activeMirror.position.x;
        const dz = nextTarget.z - activeMirror.position.z;
        const idealYaw = Math.atan2(dx, dz);
        let diff = Math.abs(Math.atan2(Math.sin(activeMirror.yaw - idealYaw), Math.cos(activeMirror.yaw - idealYaw)));
        if (diff > Math.PI * 0.5) diff = Math.PI - diff;
        const closeness = Math.max(0, 1 - diff / (Math.PI * 0.45));
        if (closeness > 0.45 && this.onMirrorApproach) {
          this.onMirrorApproach(closeness);
        } else {
          this.onMirrorHum?.();
        }
      } else {
        this.onMirrorHum?.();
      }
    }
  }

  public applyCheckpoint(
    world: WorldRefs,
    physics: PhysicsWorld,
    cp: {
      zone1GateOpen: boolean;
      zone2WaterLow: boolean;
      zone2Solved: boolean;
      zone3RingsAligned: [boolean, boolean, boolean];
    }
  ): void {
    if (cp.zone1GateOpen) {
      this.zone1GateOpen = true;
      this.gate1Progress = 1;
      this.gate1CollisionCleared = true;
      world.gate1Mesh.position.y = 5.8;
      physics.setGateOpen('gate_1', true);
      for (const p of world.plates) {
        if (p.zone === 'zone1') {
          p.pressed = true;
          p.weighted = true;
        }
      }
    }
    if (cp.zone2WaterLow) {
      this.zone2WaterLow = true;
      this.targetWaterY = -3.55;
      world.waterMesh.position.y = -3.55;
      if (physics.waterVolumes[0]) physics.waterVolumes[0].surfaceY = -3.55;
      this.syncRaftHeight(world, physics);
    }
    if (cp.zone2Solved) {
      this.zone2Solved = true;
      this.gate2Progress = 1;
      this.gate2CollisionCleared = true;
      world.gate2Mesh.position.y = 6.0;
      physics.setGateOpen('gate_2', true);
      this.mirrorsAlignedCount = 3;
    }
    this.zone3RingsAligned = [...cp.zone3RingsAligned];
    for (const l of world.levers) {
      if (l.type === 'hydraulic_gate' && cp.zone1GateOpen) l.activated = true;
      if (l.type === 'astrolabe_ring' && cp.zone3RingsAligned[Number(l.targetId ?? '0')]) {
        l.activated = true;
      }
    }
  }

  public activateLever(
    world: WorldRefs,
    physics: PhysicsWorld,
    leverId: string,
    difficulty: PuzzleDifficulty
  ): 'campfire' | 'activated' | 'noop' {
    const lever = world.levers.find((l) => l.id === leverId);
    if (!lever) return 'noop';

    if (lever.type === 'campfire') return 'campfire';
    if (lever.type === 'puzzle_reset') {
      this.resetMirrors(world, difficulty, physics);
      return 'activated';
    }

    if (lever.type === 'sluice_wheel') {
      this.zone2WaterLow = !this.zone2WaterLow;
      this.targetWaterY = this.zone2WaterLow ? -3.55 : -2.35;
      const arm = world.leverMeshes.get(lever.id)?.getObjectByName('leverArm');
      if (arm) arm.rotation.x = this.zone2WaterLow ? 0.45 : -0.45;
      this.onPlayStone?.();
      this.onWaterDrain?.();
      this.onMechanismTrigger?.(
        this.zone2WaterLow
          ? 'Cistern sluice opened — submerged basin draining.'
          : 'Cistern sluice closed — basin refilling.',
        'gold'
      );
      return 'activated';
    }

    if (lever.activated) return 'noop';

    if (lever.type === 'hydraulic_gate') {
      const weightedCount = world.plates.filter((p) => p.zone === 'zone1' && p.weighted).length;
      const totalZ1 = world.plates.filter((p) => p.zone === 'zone1').length;
      if (weightedCount < totalZ1) {
        this.onMechanismTrigger?.(
          `Counterweights unlatched (${weightedCount}/${totalZ1}) — step on both stone plates first.`,
          'warning'
        );
        return 'noop';
      }
      lever.activated = true;
      const arm = world.leverMeshes.get(lever.id)?.getObjectByName('leverArm');
      if (arm) arm.rotation.x = 0.55;
      this.zone1GateOpen = true;
      // Do NOT clear collision instantaneously — wait until rising gate clears y >= 2.15m
      this.onPlayStone?.();
      this.onPlayChime?.(587.33);
      this.onGate1Open?.();
      this.onMechanismTrigger?.('Hydraulic Gate rising — descend to the Cistern.', 'gold');
      return 'activated';
    }

    lever.activated = true;
    const arm = world.leverMeshes.get(lever.id)?.getObjectByName('leverArm');
    if (arm) arm.rotation.x = 0.55;

    if (lever.type === 'astrolabe_ring') {
      const idx = Number(lever.targetId ?? '0');
      this.zone3RingsAligned[idx] = true;
      this.onPlayStone?.();
      this.onPlayChime?.(659.25 + idx * 80);
      this.onRingAlignmentPulse?.(idx);
      const count = this.zone3RingsAligned.filter(Boolean).length;
      const pct = Math.round(this.getBossShieldMultiplier() * 100);
      this.onMechanismTrigger?.(
        `Solar pulse emitted! Ring locked (${count}/3) · Sentinel dmg ${pct}%`,
        'gold'
      );
      return 'activated';
    }

    return 'noop';
  }

  public update(dt: number, playerPos: THREE.Vector3, world: WorldRefs, physics: PhysicsWorld): void {
    // Check pressure plates (latch weighted once stepped on so solo play never soft-locks)
    for (const p of world.plates) {
      const d = Math.hypot(playerPos.x - p.position.x, playerPos.z - p.position.z);
      if (d <= p.radius && Math.abs(playerPos.y - p.position.y) < 1.2 && !p.weighted) {
        p.pressed = true;
        p.weighted = true;
        this.onPlayStone?.();
        this.onPlayChime?.(440);
        const pressedCount = world.plates.filter((pl) => pl.zone === p.zone && pl.weighted).length;
        const total = world.plates.filter((pl) => pl.zone === p.zone).length;
        this.onMechanismTrigger?.(
          pressedCount >= total
            ? `Both counterweights locked (${pressedCount}/${total}) — gate lever unlocked!`
            : `Counterweight locked (${pressedCount}/${total})`
        );
      }
      const pm = world.plateMeshes.get(p.id);
      if (pm) {
        const targetY = p.weighted ? p.position.y + 0.02 : p.position.y + 0.11;
        pm.position.y = THREE.MathUtils.damp(pm.position.y, targetY, 8, dt);
      }
    }

    // Animate Gate 1 opening; clear collision only once gate clears player head height (>= 2.15m)
    if (this.zone1GateOpen && this.gate1Progress < 1) {
      this.gate1Progress = Math.min(1, this.gate1Progress + dt * 0.65);
      world.gate1Mesh.position.y = this.gate1Progress * 5.8;
      const cogL = world.group.getObjectByName('gate1CogLeft');
      const cogR = world.group.getObjectByName('gate1CogRight');
      if (cogL) cogL.rotation.z += dt * 1.9;
      if (cogR) cogR.rotation.z -= dt * 1.9;
      if (!this.gate1CollisionCleared && world.gate1Mesh.position.y >= 2.15) {
        this.gate1CollisionCleared = true;
        physics.setGateOpen('gate_1', true);
      }
    }

    // Animate Gate 2 opening when Zone 2 mirrors are solved
    if (this.zone2Solved && this.gate2Progress < 1) {
      this.gate2Progress = Math.min(1, this.gate2Progress + dt * 0.65);
      world.gate2Mesh.position.y = this.gate2Progress * 6.0;
      if (!this.gate2CollisionCleared && world.gate2Mesh.position.y >= 2.15) {
        this.gate2CollisionCleared = true;
        physics.setGateOpen('gate_2', true);
      }
    }

    // Smooth cistern water level transition + buoyant raft height sync
    if (Math.abs(world.waterMesh.position.y - this.targetWaterY) > 0.005) {
      const prevY = world.waterMesh.position.y;
      world.waterMesh.position.y = THREE.MathUtils.damp(
        world.waterMesh.position.y,
        this.targetWaterY,
        2.1,
        dt
      );
      const deltaY = world.waterMesh.position.y - prevY;
      if (physics.waterVolumes[0]) {
        physics.waterVolumes[0].surfaceY = world.waterMesh.position.y;
      }
      this.syncRaftHeight(world, physics);
      // Carry Nadia seamlessly when standing on the buoyant raft
      const rCol = physics.colliders[world.buoyantRaftColliderIndex];
      if (
        rCol &&
        playerPos.x >= rCol.minX - 0.3 &&
        playerPos.x <= rCol.maxX + 0.3 &&
        playerPos.z >= rCol.minZ - 0.3 &&
        playerPos.z <= rCol.maxZ + 0.3 &&
        Math.abs(playerPos.y - rCol.maxY) < 0.7
      ) {
        playerPos.y += deltaY;
      }
    }

    // Spin colossal Astrolabe rings in Zone 3; aligned rings slow and lock harmoniously
    const alignedCount = this.zone3RingsAligned.filter(Boolean).length;
    world.astrolabeRings.forEach((ring, i) => {
      const locked = this.zone3RingsAligned[i];
      if (locked) {
        ring.rotation.x = THREE.MathUtils.damp(ring.rotation.x, 0, 2.5, dt);
        ring.rotation.y = THREE.MathUtils.damp(ring.rotation.y, 0, 2.5, dt);
      } else {
        const speed = (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.09) * (1 - alignedCount * 0.1);
        ring.rotation.y += speed * dt;
        ring.rotation.z += speed * 0.35 * dt;
      }
    });

    // Update Zone 1 glowing floor circuit channels (plates -> lever -> gate)
    if (world.zone1CircuitMats) {
      const weightedCount = world.plates.filter((p) => p.zone === 'zone1' && p.weighted).length;
      const targetIntensity = this.zone1GateOpen ? 1.8 : weightedCount >= 2 ? 1.25 : weightedCount === 1 ? 0.55 : 0.08;
      for (let i = 0; i < world.zone1CircuitMats.length; i++) {
        const cm = world.zone1CircuitMats[i];
        cm.emissiveIntensity = THREE.MathUtils.damp(cm.emissiveIntensity, targetIntensity, 4.0, dt);
      }
    }

    // Illuminate Crown Altar vertical beam proportionally to aligned rings
    if (world.crownBeam) {
      const mat = world.crownBeam.material as THREE.MeshBasicMaterial;
      const targetOpacity = 0.08 + alignedCount * 0.2;
      const targetScaleXZ = 0.55 + alignedCount * 0.28;
      const targetScaleY = 0.35 + alignedCount * 0.25;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOpacity, 3.0, dt);
      world.crownBeam.scale.x = THREE.MathUtils.damp(world.crownBeam.scale.x, targetScaleXZ, 3.0, dt);
      world.crownBeam.scale.z = THREE.MathUtils.damp(world.crownBeam.scale.z, targetScaleXZ, 3.0, dt);
      world.crownBeam.scale.y = THREE.MathUtils.damp(world.crownBeam.scale.y, targetScaleY, 3.0, dt);
    }
  }
}
