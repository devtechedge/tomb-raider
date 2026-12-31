import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { PhysicsWorld } from '../core/Physics.ts';
import { TraversalSystem, type TraversalInput } from './TraversalSystem.ts';

function baseInput(overrides: Partial<TraversalInput> = {}): TraversalInput {
  return {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    crouch: false,
    jumpPressed: false,
    jumpHeld: false,
    dodgePressed: false,
    aiming: false,
    cameraYaw: 0,
    ...overrides,
  };
}

function makeFloorPhysics(): PhysicsWorld {
  const phys = new PhysicsWorld();
  phys.colliders.push({
    minX: -40,
    minY: -1,
    minZ: -40,
    maxX: 40,
    maxY: 0,
    maxZ: 40,
    surface: 'sandstone',
  });
  phys.markDirty();
  return phys;
}

test('TraversalSystem jump launches upward and lands back on floor', () => {
  const scene = new THREE.Scene();
  const trav = new TraversalSystem(scene);
  const phys = makeFloorPhysics();

  let jumped = false;
  trav.onJump = () => {
    jumped = true;
  };
  trav.position.set(0, 0, 0);
  trav.update(1 / 60, baseInput({ jumpPressed: true, jumpHeld: true }), phys);

  assert.equal(jumped, true);
  assert.ok(trav.velocity.y > 7.5);
  assert.equal(trav.grounded, false);

  for (let i = 0; i < 90; i++) {
    trav.update(1 / 60, baseInput(), phys);
  }
  assert.equal(trav.grounded, true);
  assert.ok(Math.abs(trav.position.y) < 0.05);
  trav.dispose();
});

test('TraversalSystem triggers crouch-slide burst while sprinting and enforces cooldown', () => {
  const scene = new THREE.Scene();
  const trav = new TraversalSystem(scene);
  const phys = makeFloorPhysics();
  trav.position.set(0, 0, 0);

  // Build up sprint speed
  for (let i = 0; i < 20; i++) {
    trav.update(1 / 60, baseInput({ moveZ: 1, sprint: true }), phys);
  }
  const staminaBefore = trav.stamina;

  // Press crouch while sprinting
  trav.update(1 / 60, baseInput({ moveZ: 1, sprint: true, crouch: true }), phys);
  assert.ok(trav.slideTimer > 0.35, 'crouch-slide timer should activate');
  assert.ok(trav.stamina < staminaBefore, 'crouch-slide should spend stamina');
  assert.equal(trav.state, 'crouch');
  assert.ok(Math.hypot(trav.velocity.x, trav.velocity.z) > 9.0);

  // Trying to slide again immediately should be blocked by slideCooldown
  trav.slideTimer = 0;
  trav.update(1 / 60, baseInput({ moveZ: 1, sprint: true, crouch: false }), phys);
  trav.update(1 / 60, baseInput({ moveZ: 1, sprint: true, crouch: true }), phys);
  assert.equal(trav.slideTimer, 0);
  trav.dispose();
});

test('TraversalSystem stamina exhaustion enforces hysteresis until recovery above 20%', () => {
  const scene = new THREE.Scene();
  const trav = new TraversalSystem(scene);
  const phys = makeFloorPhysics();

  let exhaustedCalls = 0;
  trav.onExhausted = () => {
    exhaustedCalls++;
  };
  trav.stamina = 0;
  trav.update(1 / 60, baseInput({ moveZ: 1, sprint: true }), phys);
  assert.equal(trav.staminaExhausted, true);
  assert.equal(exhaustedCalls, 1);

  trav.stamina = 15;
  trav.update(1 / 60, baseInput(), phys);
  assert.equal(trav.staminaExhausted, true);

  trav.stamina = 25;
  trav.update(1 / 60, baseInput(), phys);
  assert.equal(trav.staminaExhausted, false);
  trav.dispose();
});

test('TraversalSystem grapple starts swing and release grants apex boost', () => {
  const scene = new THREE.Scene();
  const trav = new TraversalSystem(scene);
  let started = false;
  let released = false;
  trav.onGrappleStart = () => {
    started = true;
  };
  trav.onGrappleRelease = () => {
    released = true;
  };

  trav.position.set(0, 0, 0);
  const ok = trav.startGrapple({
    id: 'g1',
    zone: 'zone1',
    position: { x: 0, y: 7, z: -8 },
    radius: 16,
    label: 'Anchor',
    active: true,
  });
  assert.equal(ok, true);
  assert.equal(started, true);
  assert.equal(trav.state, 'grapple_swing');

  trav.releaseGrapple(true);
  assert.equal(released, true);
  assert.equal(trav.activeAnchor, null);
  assert.ok(trav.velocity.y >= 6.8);
  assert.equal(trav.state, 'jump');
  trav.dispose();
});

test('TraversalSystem detects water entry and triggers splash callback', () => {
  const scene = new THREE.Scene();
  const trav = new TraversalSystem(scene);
  const phys = new PhysicsWorld();
  phys.colliders.push({
    minX: -20,
    minY: -4,
    minZ: -20,
    maxX: 20,
    maxY: -3,
    maxZ: 20,
    surface: 'basalt',
  });
  phys.markDirty();
  phys.waterVolumes.push({
    minX: -10,
    maxX: 10,
    minZ: -10,
    maxZ: 10,
    baseSurfaceY: -1.0,
    surfaceY: -1.0,
    minY: -3.0,
  });

  let splashed = false;
  trav.onWaterSplash = () => {
    splashed = true;
  };
  trav.position.set(0, -1.6, 0);
  trav.update(1 / 60, baseInput(), phys);
  assert.equal(trav.inWater, true);
  assert.equal(splashed, true);
  assert.equal(trav.state, 'swim');
  trav.dispose();
});
