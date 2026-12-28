import * as THREE from 'three';
import { isMirrorAligned } from '../core/rules';
import type { PhysicsWorld } from '../core/Physics';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { PuzzleDifficulty } from '../types';

export class PuzzleSystem {
  public zone1GateOpen = false;
  public zone2WaterLow = false;
  public zone2Solved = false;
  public zone3RingsAligned = [false, false, false];
  public mirrorsAlignedCount = 0;

  private gate1Progress = 0;
  private gate2Progress = 0;
  private targetWaterY = -2.35;

  public onMechanismTrigger?: (message: string, tone?: 'neutral' | 'gold' | 'warning') => void;
  public onPlayStone?: () => void;
  public onPlayChime?: (pitch?: number) => void;

  public reset(world: WorldRefs, physics: PhysicsWorld): void {
    this.zone1GateOpen = false;
    this.zone2WaterLow = false;
    this.zone2Solved = false;
    this.zone3RingsAligned = [false, false, false];
    this.mirrorsAlignedCount = 0;
    this.gate1Progress = 0;
    this.gate2Progress = 0;
    this.targetWaterY = -2.35;

    physics.setGateOpen('gate_1', false);
    physics.setGateOpen('gate_2', false);

    if (physics.waterVolumes[0]) {
      physics.waterVolumes[0].surfaceY = -2.35;
    }
    world.waterMesh.position.y = -2.35;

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

    const defaultYaws = [0.78, -0.45, 1.15];
    world.mirrors.forEach((m, i) => {
      m.yaw = defaultYaws[i] ?? 0;
      m.locked = false;
      m.receivesBeam = i === 0;
      const head = world.mirrorMeshes.get(m.id)?.getObjectByName('mirrorHead');
      if (head) head.rotation.y = m.yaw;
    });
    world.mirrorBeams.forEach((b) => {
      b.visible = false;
    });
  }

  public rotateMirror(world: WorldRefs, mirrorId: string, difficulty: PuzzleDifficulty): void {
    const mirror = world.mirrors.find((m) => m.id === mirrorId);
    if (!mirror) return;
    mirror.yaw += Math.PI / 8;
    const head = world.mirrorMeshes.get(mirrorId)?.getObjectByName('mirrorHead');
    if (head) {
      head.rotation.y = mirror.yaw;
    }
    this.onPlayStone?.();
    this.evaluateMirrors(world, difficulty);
  }

  public resetMirrors(world: WorldRefs, difficulty: PuzzleDifficulty): void {
    const defaultYaws = [0.78, -0.45, 1.15];
    world.mirrors.forEach((m, i) => {
      m.yaw = defaultYaws[i] ?? 0;
      const head = world.mirrorMeshes.get(m.id)?.getObjectByName('mirrorHead');
      if (head) head.rotation.y = m.yaw;
    });
    this.onPlayStone?.();
    this.evaluateMirrors(world, difficulty);
    this.onMechanismTrigger?.('Prism mirrors reset to default azimuth.');
  }

  public evaluateMirrors(world: WorldRefs, difficulty: PuzzleDifficulty): void {
    let aligned = 0;
    let upstreamLit: boolean = true;
    const anchors = [
      new THREE.Vector3(0, 0.1, -78),
      new THREE.Vector3(13.5, 0.1, -78),
      new THREE.Vector3(13.5, 0.1, -96),
      new THREE.Vector3(0, 1.3, -103.8),
    ];

    for (let i = 0; i < world.mirrors.length; i++) {
      const m = world.mirrors[i];
      m.receivesBeam = upstreamLit;
      const isAligned: boolean = upstreamLit && isMirrorAligned(m.yaw, m.targetYaw, difficulty);
      m.locked = isAligned;
      if (isAligned) aligned++;

      const beam = world.mirrorBeams[i];
      if (beam) {
        if (isAligned) {
          const from = anchors[i];
          const to = anchors[i + 1];
          const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
          const len = from.distanceTo(to);
          beam.position.copy(mid);
          beam.scale.set(1, len, 1);
          beam.lookAt(to);
          beam.rotateX(Math.PI / 2);
          beam.visible = true;
        } else {
          beam.visible = false;
        }
      }

      const glass = world.mirrorMeshes.get(m.id)?.getObjectByName('mirrorGlass') as THREE.Mesh | undefined;
      if (glass && glass.material instanceof THREE.MeshStandardMaterial) {
        glass.material.emissiveIntensity = isAligned ? 0.95 : upstreamLit ? 0.25 : 0.04;
      }

      upstreamLit = isAligned;
    }

    const prev = this.mirrorsAlignedCount;
    this.mirrorsAlignedCount = aligned;
    if (aligned > prev && aligned < 3) {
      this.onPlayChime?.(523.25 + aligned * 120);
      this.onMechanismTrigger?.(`Sunlight beam aligned (${aligned}/3)`, 'gold');
    }

    if (aligned === 3 && !this.zone2Solved) {
      this.zone2Solved = true;
      this.onPlayChime?.(783.99);
      this.onPlayStone?.();
      this.onMechanismTrigger?.('Vault receptor energized — Astrolabe passage open!', 'gold');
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
      this.resetMirrors(world, difficulty);
      return 'activated';
    }

    if (lever.type === 'sluice_wheel') {
      this.zone2WaterLow = !this.zone2WaterLow;
      this.targetWaterY = this.zone2WaterLow ? -3.45 : -2.35;
      const arm = world.leverMeshes.get(lever.id)?.getObjectByName('leverArm');
      if (arm) arm.rotation.x = this.zone2WaterLow ? 0.45 : -0.45;
      this.onPlayStone?.();
      this.onMechanismTrigger?.(
        this.zone2WaterLow ? 'Cistern sluice opened — water draining.' : 'Cistern sluice closed — basin refilling.',
        'gold'
      );
      return 'activated';
    }

    if (lever.activated) return 'noop';
    lever.activated = true;
    const arm = world.leverMeshes.get(lever.id)?.getObjectByName('leverArm');
    if (arm) arm.rotation.x = 0.55;

    if (lever.type === 'hydraulic_gate') {
      this.zone1GateOpen = true;
      physics.setGateOpen('gate_1', true);
      this.onPlayStone?.();
      this.onPlayChime?.(587.33);
      this.onMechanismTrigger?.('Hydraulic Gate unlatched — descend to the Cistern.', 'gold');
      return 'activated';
    }

    if (lever.type === 'astrolabe_ring') {
      const idx = Number(lever.targetId ?? '0');
      this.zone3RingsAligned[idx] = true;
      this.onPlayStone?.();
      this.onPlayChime?.(659.25 + idx * 80);
      const count = this.zone3RingsAligned.filter(Boolean).length;
      this.onMechanismTrigger?.(`Celestial Ring locked (${count}/3)`, 'gold');
      return 'activated';
    }

    return 'noop';
  }

  public update(dt: number, playerPos: THREE.Vector3, world: WorldRefs, physics: PhysicsWorld): void {
    // Check pressure plates (stay weighted once stepped on so solo play never soft-locks)
    for (const p of world.plates) {
      const d = Math.hypot(playerPos.x - p.position.x, playerPos.z - p.position.z);
      if (d <= p.radius && Math.abs(playerPos.y - p.position.y) < 1.2 && !p.weighted) {
        p.pressed = true;
        p.weighted = true;
        this.onPlayStone?.();
        this.onPlayChime?.(440);
        const pressedCount = world.plates.filter((pl) => pl.weighted).length;
        this.onMechanismTrigger?.(`Counterweight locked (${pressedCount}/${world.plates.length})`);
      }
      const pm = world.plateMeshes.get(p.id);
      if (pm) {
        const targetY = p.weighted ? p.position.y + 0.02 : p.position.y + 0.11;
        pm.position.y = THREE.MathUtils.damp(pm.position.y, targetY, 8, dt);
      }
    }

    // Animate Gate 1 opening
    if (this.zone1GateOpen && this.gate1Progress < 1) {
      this.gate1Progress = Math.min(1, this.gate1Progress + dt * 0.72);
      world.gate1Mesh.position.y = this.gate1Progress * 5.8;
    }

    // Animate Gate 2 opening when Zone 2 mirrors are solved
    if (this.zone2Solved && this.gate2Progress < 1) {
      physics.setGateOpen('gate_2', true);
      this.gate2Progress = Math.min(1, this.gate2Progress + dt * 0.72);
      world.gate2Mesh.position.y = this.gate2Progress * 6.0;
    }

    // Smooth cistern water level transition
    if (Math.abs(world.waterMesh.position.y - this.targetWaterY) > 0.005) {
      world.waterMesh.position.y = THREE.MathUtils.damp(world.waterMesh.position.y, this.targetWaterY, 2.1, dt);
      if (physics.waterVolumes[0]) {
        physics.waterVolumes[0].surfaceY = world.waterMesh.position.y;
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
  }
}
