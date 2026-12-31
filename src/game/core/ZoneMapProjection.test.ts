import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeHeadingDeg,
  createExplorationState,
  getCellRectInMap,
  getExploredIndices,
  getExploredPercent,
  isPositionDiscovered,
  MAP_GRID_COLS,
  MAP_GRID_ROWS,
  markExplored,
  projectWorldToMap,
  resetExplorationState,
  unprojectMapToWorld,
} from './ZoneMapProjection.ts';

test('projectWorldToMap maps origin and north/south extremes predictably', () => {
  const start = projectWorldToMap(0, 10);
  assert.equal(start.x, 120);
  assert.equal(start.y, 420);

  const north = projectWorldToMap(0, -136);
  assert.equal(north.x, 120);
  assert.ok(north.y < start.y, 'North should project higher (smaller SVG Y)');

  const east = projectWorldToMap(10, 0);
  const west = projectWorldToMap(-10, 0);
  assert.ok(east.x > west.x, 'East should have larger X than west');
});

test('computeHeadingDeg normalizes yaw radians into [0, 360)', () => {
  assert.equal(computeHeadingDeg(0), 0);
  assert.equal(Math.round(computeHeadingDeg(-Math.PI / 2)), 90);
  assert.equal(Math.round(computeHeadingDeg(Math.PI / 2)), 270);
  assert.equal(Math.round(computeHeadingDeg(Math.PI * 2)), 0);
});

test('fog-of-war exploration reveals cells within radius and resets cleanly', () => {
  const state = createExplorationState();
  assert.equal(state.cells.length, MAP_GRID_COLS * MAP_GRID_ROWS);
  assert.equal(getExploredPercent(state), 0);
  assert.equal(isPositionDiscovered(state, 0, 0), false);

  const revealedFirst = markExplored(state, 0, 0, 14);
  assert.equal(revealedFirst, true);
  assert.equal(isPositionDiscovered(state, 0, 0), true);
  assert.equal(isPositionDiscovered(state, 0, -140), false);
  assert.ok(getExploredIndices(state).length > 0);
  assert.ok(getExploredPercent(state) > 0 && getExploredPercent(state) < 100);

  // Calling again at same spot reveals nothing new
  assert.equal(markExplored(state, 0, 0, 14), false);

  resetExplorationState(state);
  assert.equal(getExploredPercent(state), 0);
  assert.equal(isPositionDiscovered(state, 0, 0), false);
});

test('getCellRectInMap returns positive dimensions inside SVG viewport bounds', () => {
  const rect = getCellRectInMap(6, 14);
  assert.ok(rect.width > 0);
  assert.ok(rect.height > 0);
  assert.ok(rect.x >= 0 && rect.x <= 240);
  assert.ok(rect.y >= 0 && rect.y <= 450);
});

test('unprojectMapToWorld inverts projectWorldToMap and clamps to world bounds', () => {
  const pt = projectWorldToMap(-6.5, -74.2);
  const back = unprojectMapToWorld(pt.x, pt.y);
  assert.ok(Math.abs(back.x + 6.5) < 1e-5);
  assert.ok(Math.abs(back.z + 74.2) < 1e-5);

  const clamped = unprojectMapToWorld(-999, 9999);
  assert.equal(clamped.x, -28);
  assert.equal(clamped.z, 18);
});

