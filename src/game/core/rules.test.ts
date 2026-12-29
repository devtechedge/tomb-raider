import test from 'node:test';
import assert from 'node:assert/strict';
import { PhysicsWorld } from './Physics';
import {
  calculateFocusGain,
  calculateMasteryMedal,
  canAffordUpgrade,
  computeDamage,
  computeStealthFillRate,
  createDefaultSaveData,
  formatTime,
  getBossPhase,
  getBowDrawMultiplier,
  getBowReloadSpeedMultiplier,
  getCombatMultipliers,
  getScannerEchoDuration,
  getScannerRange,
  getZoneFromZ,
  isBossFinisherReady,
  isCrumblingLedgeSolid,
  isMirrorAligned,
  isSteamVentActive,
  normalizeGraphicsQuality,
  raySphereIntersect,
  reflectDirection,
  resolveCylinderAABB,
  sanitizeCheckpoint,
  sanitizeSaveData,
  UPGRADE_DEFS,
} from './rules';

test('mirror alignment respects difficulty tolerance', () => {
  const target = Math.PI / 2;
  assert.equal(isMirrorAligned(target + 0.1, target, 'purist'), true);
  assert.equal(isMirrorAligned(target + 0.18, target, 'purist'), false);
  assert.equal(isMirrorAligned(target + 0.18, target, 'standard'), true);
  assert.equal(isMirrorAligned(target + 0.3, target, 'guided'), true);
  assert.equal(isMirrorAligned(target + 0.3, target, 'standard'), false);
});

test('collision resolution lands cleanly on top of slab and pushes sideways out of wall', () => {
  const floorBox = { minX: -5, maxX: 5, minY: -2, maxY: 0, minZ: -5, maxZ: 5, surface: 'sandstone' as const };
  const topRes = resolveCylinderAABB({ x: 0, y: -0.2, z: 0 }, 0.36, 1.72, floorBox);
  assert.equal(topRes.grounded, true);
  assert.equal(topRes.y, 0);

  const wallBox = { minX: 2, maxX: 4, minY: 0, maxY: 5, minZ: -4, maxZ: 4, surface: 'basalt' as const };
  const wallRes = resolveCylinderAABB({ x: 1.8, y: 0, z: 0 }, 0.36, 1.72, wallBox);
  assert.equal(wallRes.hitWall, true);
  assert.ok(wallRes.x <= 2 - 0.36 + 0.001);
});

test('combat damage and focus multipliers scale accurately', () => {
  const stdDmg = computeDamage({
    baseDamage: 16,
    isWeakpoint: false,
    focusActive: false,
    recoilUpgrade: 0,
    bowUpgrade: 0,
    isBow: false,
  });
  const critFocusDmg = computeDamage({
    baseDamage: 16,
    isWeakpoint: true,
    focusActive: true,
    recoilUpgrade: 2,
    bowUpgrade: 0,
    isBow: false,
  });
  assert.equal(stdDmg, 16);
  assert.ok(critFocusDmg > stdDmg * 2);

  const mult = getCombatMultipliers('raider', true);
  assert.equal(mult.enemyDmg, 2.0);
  assert.equal(mult.focusGain, 2.0);
  assert.ok(calculateFocusGain('dodge', 1, mult.focusGain) > calculateFocusGain('dodge', 0, 1));
});

test('mastery medals and upgrade affordability enforce thresholds', () => {
  assert.equal(
    calculateMasteryMedal({ clearTimeSec: 250, relicsFound: 7, damageTaken: 20, maxFocusCombo: 6, outcome: 'victory' }),
    'obsidian'
  );
  assert.equal(
    calculateMasteryMedal({ clearTimeSec: 380, relicsFound: 5, damageTaken: 80, maxFocusCombo: 2, outcome: 'victory' }),
    'gold'
  );
  assert.equal(
    calculateMasteryMedal({ clearTimeSec: 500, relicsFound: 2, damageTaken: 120, maxFocusCombo: 1, outcome: 'victory' }),
    'silver'
  );
  assert.equal(
    calculateMasteryMedal({ clearTimeSec: 800, relicsFound: 0, damageTaken: 150, maxFocusCombo: 0, outcome: 'victory' }),
    'bronze'
  );
  assert.equal(
    calculateMasteryMedal({ clearTimeSec: 120, relicsFound: 9, damageTaken: 0, maxFocusCombo: 9, outcome: 'defeat' }),
    'none'
  );

  assert.equal(canAffordUpgrade(1, 'grappleRange', 0), true);
  assert.equal(canAffordUpgrade(0, 'grappleRange', 0), false);
  assert.equal(canAffordUpgrade(1, 'grappleRange', 2), false);
  assert.equal(canAffordUpgrade(2, 'grappleRange', 2), true);
});

test('save sanitization rejects invalid ids and locks NG+ before first clear', () => {
  const dirty = {
    discoveredRelics: ['relic_sun_tablet', 'fake_relic', 123],
    collectedShards: ['shard_1', 'shard_999'],
    spentShards: 99,
    hasCompletedOnce: false,
    settings: {
      combatDifficulty: 'apex',
      puzzleDifficulty: 'invalid',
      ngPlus: { oneLife: true, darknessDescent: true, glassCannon: true },
    },
  };
  const clean = sanitizeSaveData(dirty);
  assert.deepEqual(clean.discoveredRelics, ['relic_sun_tablet']);
  assert.deepEqual(clean.collectedShards, ['shard_1']);
  assert.equal(clean.spentShards, 1);
  assert.equal(clean.settings.combatDifficulty, 'apex');
  assert.equal(clean.settings.puzzleDifficulty, 'standard');
  assert.equal(clean.settings.ngPlus.oneLife, false);

  const def = createDefaultSaveData();
  assert.equal(def.bestMedal, 'none');
  assert.equal(getZoneFromZ(0), 'zone1');
  assert.equal(getZoneFromZ(-70), 'zone2');
  assert.equal(getZoneFromZ(-130), 'zone3');
  assert.equal(formatTime(75.4), '01:15.4');
});

test('3D reflection and ray-sphere intersection accurately drive Zone 2 optical mirror chain', () => {
  // Incoming ray moving -Z hitting a 45-deg mirror with normal (+1/sqrt2, 0, +1/sqrt2) should reflect +X
  const inv = Math.SQRT1_2;
  const reflected = reflectDirection(0, 0, -1, inv, 0, inv);
  assert.ok(Math.abs(reflected.x - 1) < 1e-6);
  assert.ok(Math.abs(reflected.y) < 1e-6);
  assert.ok(Math.abs(reflected.z) < 1e-6);

  // Mirror 2 (+X ray reflecting to -Z) using normal (-inv, 0, -inv)
  const bounce2 = reflectDirection(1, 0, 0, -inv, 0, -inv);
  assert.ok(Math.abs(bounce2.x) < 1e-6);
  assert.ok(Math.abs(bounce2.z + 1) < 1e-6);

  // Ray-sphere hit and miss checks
  const hit = raySphereIntersect(0, 0, 0, 1, 0, 0, 10, 0, 0, 1.0, 20);
  assert.ok(hit !== null && Math.abs(hit - 9.0) < 1e-6);

  const clampedMiss = raySphereIntersect(0, 0, 0, 1, 0, 0, 10, 0, 0, 1.0, 8);
  assert.equal(clampedMiss, null);

  const behindMiss = raySphereIntersect(0, 0, 0, -1, 0, 0, 10, 0, 0, 1.0, 20);
  assert.equal(behindMiss, null);

  const offAxisMiss = raySphereIntersect(0, 0, 0, 1, 0, 0, 10, 2.5, 0, 1.0, 20);
  assert.equal(offAxisMiss, null);
});

test('stealth detection rate reduces sharply when crouching, in cover, and in darkness', () => {
  const standingOpen = computeStealthFillRate({
    distance: 10,
    maxDetectRange: 20,
    crouching: false,
    inCover: false,
    darkness: false,
  });
  const crouchedHiddenDark = computeStealthFillRate({
    distance: 10,
    maxDetectRange: 20,
    crouching: true,
    inCover: true,
    darkness: true,
  });
  assert.ok(standingOpen > 0.8);
  assert.ok(crouchedHiddenDark < standingOpen * 0.25);
});

test('boss phases, finisher readiness, steam vent cycle, and crumbling ledges obey rules', () => {
  assert.equal(getBossPhase(620, 620), 1);
  assert.equal(getBossPhase(400, 620), 2);
  assert.equal(getBossPhase(180, 620), 3);

  assert.equal(isBossFinisherReady(50, 620, true), true);
  assert.equal(isBossFinisherReady(50, 620, false), false);
  assert.equal(isBossFinisherReady(200, 620, true), false);
  assert.equal(isBossFinisherReady(0, 620, true), false);

  assert.equal(isSteamVentActive(0, 10, 0), false);
  assert.equal(isSteamVentActive(6.5, 10, 0), true);
  assert.equal(isSteamVentActive(1.5, 10, 5), true);

  assert.equal(isCrumblingLedgeSolid('solid'), true);
  assert.equal(isCrumblingLedgeSolid('shaking'), true);
  assert.equal(isCrumblingLedgeSolid('fallen'), false);
});

test('ceiling collision clamps player head beneath low arches and overhangs without snapping on top', () => {
  const lowArch = { minX: -4, maxX: 4, minY: 2.0, maxY: 4.5, minZ: -2, maxZ: 2, surface: 'basalt' as const };
  const bonk = resolveCylinderAABB({ x: 0, y: 0.45, z: 0 }, 0.36, 1.72, lowArch);
  assert.equal(bonk.hitCeiling, true);
  assert.equal(bonk.grounded, false);
  assert.equal(bonk.hitWall, false);
  assert.ok(Math.abs(bonk.y - (2.0 - 1.72)) < 1e-6);

  // Under a tight overhang edge where vertical penetration is smaller than horizontal
  const overhang = { minX: 0, maxX: 5, minY: 1.9, maxY: 3.5, minZ: -2, maxZ: 2, surface: 'sandstone' as const };
  const edgeBonk = resolveCylinderAABB({ x: -0.05, y: 0.25, z: 0 }, 0.36, 1.72, overhang);
  assert.equal(edgeBonk.hitCeiling, true);
  assert.ok(Math.abs(edgeBonk.y - (1.9 - 1.72)) < 1e-6);
});

test('orthogonal axis-parallel raycasts and spatial grid rebuild after collider edits behave accurately', () => {
  const world = new PhysicsWorld();
  world.colliders.push({
    minX: -2,
    maxX: 2,
    minY: 0,
    maxY: 4,
    minZ: -12,
    maxZ: -10,
    surface: 'bronze',
  });
  // First query builds the spatial grid
  const hitZ = world.raycastWallHit(0, 1.5, 0, 0, 0, -1, 20);
  assert.equal(hitZ.hit, true);
  assert.equal(hitZ.surface, 'bronze');
  assert.ok(Math.abs(hitZ.dist - 10) < 1e-5);
  assert.equal(hitZ.nz, 1);

  // Parallel ray missing X slab must not produce false positive
  const missX = world.raycastWallHit(3, 1.5, 0, 0, 0, -1, 20);
  assert.equal(missX.hit, false);

  // Adding a collider AFTER grid build must trigger rebuild automatically even without markDirty()
  world.colliders.push({
    minX: -2,
    maxX: 2,
    minY: 0,
    maxY: 4,
    minZ: -5,
    maxZ: -4,
    surface: 'sandstone',
  });
  const hitNear = world.raycastWallHit(0, 1.5, 0, 0, 0, -1, 20);
  assert.equal(hitNear.hit, true);
  assert.equal(hitNear.surface, 'sandstone');
  assert.ok(Math.abs(hitNear.dist - 4) < 1e-5);
});

test('upgrade tooltips match shared runtime math helpers exactly', () => {
  const scannerDef = UPGRADE_DEFS.find((d) => d.id === 'scannerRadius')!;
  const bowDef = UPGRADE_DEFS.find((d) => d.id === 'bowDrawSpeed')!;
  assert.equal(scannerDef.statLabel(2), `${getScannerRange(2)}m wave · ${getScannerEchoDuration(2)}s echo`);
  assert.ok(bowDef.statLabel(2).includes(`-${Math.round((1 - getBowDrawMultiplier(2)) * 100)}% draw`));
  assert.ok(bowDef.statLabel(2).includes(`+${Math.round((getBowReloadSpeedMultiplier(2) - 1) * 100)}% reload`));
});

test('graphics quality migrates legacy values and checkpoints sanitize cleanly', () => {
  assert.equal(normalizeGraphicsQuality('ultra'), 'high');
  assert.equal(normalizeGraphicsQuality('balanced'), 'medium');
  assert.equal(normalizeGraphicsQuality('performance'), 'low');
  assert.equal(normalizeGraphicsQuality('auto'), 'auto');
  assert.equal(normalizeGraphicsQuality('bogus'), 'auto');

  const migrated = sanitizeSaveData({
    settings: { graphicsQuality: 'balanced', baseFov: 120, audioCaptions: true, highContrastScanner: true },
    checkpoint: {
      zone: 'zone2',
      x: 1,
      y: 0,
      z: -62,
      zone1GateOpen: true,
      zone2WaterLow: true,
      zone2Solved: false,
      zone3RingsAligned: [true, false, true],
      savedAt: 12345,
    },
  });
  assert.equal(migrated.settings.graphicsQuality, 'medium');
  assert.equal(migrated.settings.baseFov, 78);
  assert.equal(migrated.settings.audioCaptions, true);
  assert.equal(migrated.settings.highContrastScanner, true);
  assert.equal(migrated.checkpoint?.zone, 'zone2');
  assert.equal(migrated.checkpoint?.zone1GateOpen, true);
  assert.deepEqual(migrated.checkpoint?.zone3RingsAligned, [true, false, true]);
  assert.equal(sanitizeCheckpoint({ zone: 'zone1', x: Number.NaN, y: 0, z: 0 }), null);
});
