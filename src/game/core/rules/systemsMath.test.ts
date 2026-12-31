import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALLISTIC_GRAVITY,
  CHALLENGE_SHRINES,
  computeBowArcPreview,
  computeConductionRadius,
  computeFlankSlotAngle,
  computeSquadRoleState,
  createDefaultSaveData,
  createVerletChain,
  deriveSluiceTierFromLowFlag,
  detectKeybindConflicts,
  getSluiceTargetY,
  MODAL_BRONZE_RATIOS,
  MODAL_URN_RATIOS,
  nextSluiceTier,
  reflectVelocity,
  resolveElementalInteraction,
  sanitizeSaveData,
  SCARF_FINISHES,
  shouldArrowRicochet,
  stepBallisticArrow,
  stepBuoyantCrate,
  stepVerletChain,
  synthesizeKarplusStrongSamples,
} from '../rules';

test('ballistic arrow applies gravity, wind drift, and drag deterministically', () => {
  const arrow = {
    x: 0,
    y: 5,
    z: 0,
    vx: 0,
    vy: 0,
    vz: -20,
    age: 0,
    active: true,
    stuck: false,
    gravityScale: 1,
    drag: 0.1,
  };
  const prev = stepBallisticArrow(arrow, { x: 2, y: 0, z: 0 }, 0.1);
  assert.equal(prev.prevY, 5);
  assert.ok(arrow.vy < -BALLISTIC_GRAVITY * 0.08);
  assert.ok(arrow.x > 0);
  assert.ok(arrow.z < -1.5);
  assert.ok(arrow.age > 0.09);
});

test('ballistic arrow remains stationary when stuck or inactive', () => {
  const arrow = {
    x: 3,
    y: 2,
    z: -4,
    vx: 10,
    vy: 5,
    vz: -10,
    age: 1,
    active: true,
    stuck: true,
    gravityScale: 1,
    drag: 0.1,
  };
  stepBallisticArrow(arrow, { x: 5, y: 0, z: 0 }, 0.1);
  assert.equal(arrow.x, 3);
  assert.equal(arrow.y, 2);
});

test('computeBowArcPreview drops further at low draw charge than full draw', () => {
  const low = computeBowArcPreview({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 0.25, { x: 0, y: 0, z: 0 });
  const high = computeBowArcPreview({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 1.0, { x: 0, y: 0, z: 0 });
  assert.equal(low.length, 12);
  assert.equal(high.length, 12);
  assert.ok(high[high.length - 1].z < low[low.length - 1].z);
});

test('computeBowArcPreview deflects laterally with crosswind', () => {
  const calm = computeBowArcPreview({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 0.8, { x: 0, y: 0, z: 0 });
  const gust = computeBowArcPreview({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 0.8, { x: 4, y: 0, z: 0 });
  assert.ok(gust[gust.length - 1].x > calm[calm.length - 1].x + 0.1);
});

test('shouldArrowRicochet triggers on grazing bronze and ignores perpendicular sandstone', () => {
  assert.equal(shouldArrowRicochet({ x: 20, y: -2, z: 0 }, { x: 0, y: 1, z: 0 }, 'bronze'), true);
  assert.equal(shouldArrowRicochet({ x: 0, y: -20, z: 0 }, { x: 0, y: 1, z: 0 }, 'bronze'), false);
  assert.equal(shouldArrowRicochet({ x: 20, y: -2, z: 0 }, { x: 0, y: 1, z: 0 }, 'sandstone'), false);
});

test('reflectVelocity mirrors vertical component with restitution', () => {
  const out = reflectVelocity({ x: 10, y: -10, z: 0 }, { x: 0, y: 1, z: 0 }, 0.5);
  assert.ok(Math.abs(out.x - 5) < 1e-5);
  assert.ok(Math.abs(out.y - 5) < 1e-5);
});

test('elemental chemistry handles fire+oil, fire+reeds, fire+water, and emp+water', () => {
  const oil = resolveElementalInteraction('fire', 'oil');
  assert.equal(oil.spawnKind, 'fire');
  assert.ok(oil.damagePerSec > 10);

  const reeds = resolveElementalInteraction('fire', 'reeds');
  assert.equal(reeds.spawnKind, 'fire');

  const steam = resolveElementalInteraction('fire', 'water');
  assert.equal(steam.spawnKind, 'steam');
  assert.ok(steam.sightObscure >= 0.8);

  const shock = resolveElementalInteraction('emp', 'water');
  assert.equal(shock.spawnKind, 'electric_water');
  assert.equal(shock.chainArc, true);

  const noop = resolveElementalInteraction('fire', 'stone');
  assert.equal(noop.spawnKind, null);
});

test('computeConductionRadius expands when cistern water tier is high', () => {
  assert.ok(computeConductionRadius('high') > computeConductionRadius('mid'));
  assert.ok(computeConductionRadius('mid') > computeConductionRadius('drained'));
});

test('stepBuoyantCrate floats low-density wood upward and drops heavy stone', () => {
  const wood = { y: -1.6, vy: 0, halfHeight: 0.3, density: 0.55, tiltX: 0, tiltZ: 0 };
  const inW = stepBuoyantCrate(wood, -0.25, 18.5, 0.2, -0.1, 0.05);
  assert.equal(inW, true);
  assert.ok(wood.vy > 0);
  assert.ok(wood.y > -1.6);

  const dry = { y: 2.0, vy: 0, halfHeight: 0.3, density: 0.55, tiltX: 0, tiltZ: 0 };
  const outW = stepBuoyantCrate(dry, -0.25, 18.5, 0, 0, 0.05);
  assert.equal(outW, false);
  assert.ok(dry.vy < 0);
});

test('stepVerletChain keeps anchor pinned and preserves segment length constraints', () => {
  const chain = createVerletChain({ x: 1, y: 2, z: 3 }, 4, 0.25, 0.92);
  for (let i = 0; i < 12; i++) {
    stepVerletChain(chain, { x: 1, y: 2, z: 3 }, { x: 3, y: 0, z: 5 }, 9.8, 0.016, 4);
  }
  assert.equal(chain.nodes[0].x, 1);
  assert.equal(chain.nodes[0].y, 2);
  assert.equal(chain.nodes[0].z, 3);
  const dx = chain.nodes[1].x - chain.nodes[0].x;
  const dy = chain.nodes[1].y - chain.nodes[0].y;
  const dz = chain.nodes[1].z - chain.nodes[0].z;
  assert.ok(Math.abs(Math.hypot(dx, dy, dz) - 0.25) < 0.02);
});

test('squad tactic state machine transitions through UNAWARE, SUSPICIOUS, SEARCHING, SUPPRESSING, FLANKING', () => {
  assert.equal(
    computeSquadRoleState({ role: 'scout', awareness: 0.05, hasLineOfSight: false, timeSinceSeenSec: 0, allySuppressing: false, distanceToPlayer: 12 }),
    'UNAWARE'
  );
  assert.equal(
    computeSquadRoleState({ role: 'scout', awareness: 0.35, hasLineOfSight: false, timeSinceSeenSec: 0, allySuppressing: false, distanceToPlayer: 12 }),
    'SUSPICIOUS'
  );
  assert.equal(
    computeSquadRoleState({ role: 'scout', awareness: 0.9, hasLineOfSight: false, timeSinceSeenSec: 4, allySuppressing: false, distanceToPlayer: 12 }),
    'SEARCHING'
  );
  assert.equal(
    computeSquadRoleState({ role: 'sniper', awareness: 0.9, hasLineOfSight: true, timeSinceSeenSec: 0, allySuppressing: false, distanceToPlayer: 18 }),
    'SUPPRESSING'
  );
  assert.equal(
    computeSquadRoleState({ role: 'breacher', awareness: 0.9, hasLineOfSight: true, timeSinceSeenSec: 0, allySuppressing: true, distanceToPlayer: 8 }),
    'FLANKING'
  );
});

test('computeFlankSlotAngle distributes multiple flankers evenly', () => {
  const a0 = computeFlankSlotAngle(0, 3, 0);
  const a1 = computeFlankSlotAngle(1, 3, 0);
  const a2 = computeFlankSlotAngle(2, 3, 0);
  assert.ok(a0 < a1 && a1 < a2);
  assert.ok(Math.abs(a1) < 1e-6);
});

test('3-tier cistern sluice cycles high -> mid -> drained -> high with descending heights', () => {
  assert.equal(nextSluiceTier('high'), 'mid');
  assert.equal(nextSluiceTier('mid'), 'drained');
  assert.equal(nextSluiceTier('drained'), 'high');
  assert.ok(getSluiceTargetY('high') > getSluiceTargetY('mid'));
  assert.ok(getSluiceTargetY('mid') > getSluiceTargetY('drained'));
  assert.equal(deriveSluiceTierFromLowFlag(true), 'drained');
  assert.equal(deriveSluiceTierFromLowFlag(false), 'high');
});

test('challenge shrines and scarf finishes catalog stay consistent', () => {
  assert.equal(CHALLENGE_SHRINES.length, 2);
  const scarfIds = new Set(SCARF_FINISHES.map((s) => s.id));
  for (const shrine of CHALLENGE_SHRINES) {
    assert.ok(scarfIds.has(shrine.rewardScarf));
  }
});

test('detectKeybindConflicts flags duplicate action bindings and passes clean maps', () => {
  const clean = createDefaultSaveData().settings.keybinds;
  assert.equal(detectKeybindConflicts(clean).length, 0);
  const dup = { ...clean, scanner: clean.interact };
  const conflicts = detectKeybindConflicts(dup);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].code, clean.interact);
  assert.ok(conflicts[0].actions.includes('interact'));
  assert.ok(conflicts[0].actions.includes('scanner'));
});

test('Karplus-Strong synthesis produces bounded decaying plucked string audio', () => {
  const buf = synthesizeKarplusStrongSamples(293.66, 22050, 0.5, 0.99, 0.5, 42);
  assert.equal(buf.length, Math.floor(22050 * 0.5));
  let peakStart = 0;
  let peakEnd = 0;
  for (let i = 0; i < 600; i++) peakStart = Math.max(peakStart, Math.abs(buf[i]));
  for (let i = buf.length - 600; i < buf.length; i++) peakEnd = Math.max(peakEnd, Math.abs(buf[i]));
  assert.ok(peakStart > 0.1 && peakStart <= 1.0);
  assert.ok(peakEnd < peakStart);
  assert.ok(MODAL_URN_RATIOS.length >= 3);
  assert.ok(MODAL_BRONZE_RATIOS.length >= 4);
});

test('v4 save migrates cleanly to v5 and locks unearned shrine scarves', () => {
  const migratedLocked = sanitizeSaveData({
    version: 4,
    scarfFinish: 'gilded',
    shrineBadges: [],
  });
  assert.equal(migratedLocked.version, 5);
  assert.equal(migratedLocked.scarfFinish, 'crimson');

  const migratedUnlocked = sanitizeSaveData({
    version: 4,
    scarfFinish: 'gilded',
    shrineBadges: ['canyon_gale'],
  });
  assert.equal(migratedUnlocked.version, 5);
  assert.equal(migratedUnlocked.scarfFinish, 'gilded');
  assert.deepEqual(migratedUnlocked.shrineBadges, ['canyon_gale']);
});

test('sanitizeSaveData preserves v5 cerulean scarf when cistern_current badge earned', () => {
  const s = sanitizeSaveData({
    version: 5,
    scarfFinish: 'cerulean',
    shrineBadges: ['cistern_current', 'cistern_current'],
  });
  assert.equal(s.scarfFinish, 'cerulean');
  assert.deepEqual(s.shrineBadges, ['cistern_current']);
});
