import assert from 'node:assert/strict';
import test from 'node:test';
import { PuzzleSystem } from './PuzzleSystem.ts';

test('getBossShieldMultiplier scales cleanly from 0.35 to 1.0 across aligned Astrolabe rings', () => {
  const puzzle = new PuzzleSystem();
  assert.equal(puzzle.getBossShieldMultiplier(), 0.35);

  puzzle.zone3RingsAligned = [true, false, false];
  assert.equal(puzzle.getBossShieldMultiplier(), 0.55);

  puzzle.zone3RingsAligned = [true, true, false];
  assert.equal(puzzle.getBossShieldMultiplier(), 0.78);

  puzzle.zone3RingsAligned = [true, true, true];
  assert.equal(puzzle.getBossShieldMultiplier(), 1.0);
});

test('getWaterState distinguishes flooded, draining, and drained basin states', () => {
  const puzzle = new PuzzleSystem();
  assert.equal(puzzle.getWaterState(-2.35), 'flooded');
  assert.equal(puzzle.getWaterState(-2.95), 'draining');

  // Simulate drained target via applyCheckpoint on minimal stub
  puzzle.zone2WaterLow = true;
  (puzzle as unknown as { targetWaterY: number }).targetWaterY = -3.55;
  assert.equal(puzzle.getWaterState(-3.55), 'drained');
  assert.equal(puzzle.getWaterState(-2.8), 'draining');
});

test('applyCheckpoint restores puzzle flags without losing ring alignment', () => {
  const puzzle = new PuzzleSystem();
  const fakeWorld = {
    gate1Mesh: { position: { y: 0 } },
    gate2Mesh: { position: { y: 0 } },
    waterMesh: { position: { y: -2.35 } },
    buoyantRaft: { position: { y: -2.21 } },
    buoyantRaftColliderIndex: -1,
    plates: [{ zone: 'zone1', pressed: false, weighted: false }],
    levers: [
      { id: 'l1', type: 'hydraulic_gate', activated: false },
      { id: 'l2', type: 'astrolabe_ring', targetId: '1', activated: false },
    ],
  };
  const gatesOpened: string[] = [];
  const fakePhysics = {
    waterVolumes: [{ surfaceY: -2.35 }],
    colliders: [],
    setGateOpen: (id: string, open: boolean) => {
      if (open) gatesOpened.push(id);
    },
  };

  puzzle.applyCheckpoint(fakeWorld as never, fakePhysics as never, {
    zone1GateOpen: true,
    zone2WaterLow: true,
    zone2Solved: true,
    zone3RingsAligned: [true, true, false],
  });

  assert.equal(puzzle.zone1GateOpen, true);
  assert.equal(puzzle.zone2WaterLow, true);
  assert.equal(puzzle.zone2Solved, true);
  assert.deepEqual(puzzle.zone3RingsAligned, [true, true, false]);
  assert.deepEqual(gatesOpened, ['gate_1', 'gate_2']);
  assert.equal(fakeWorld.plates[0].weighted, true);
  assert.equal(fakeWorld.levers[0].activated, true);
  assert.equal(fakeWorld.levers[1].activated, true);
  assert.equal(fakeWorld.waterMesh.position.y, -3.55);
});
