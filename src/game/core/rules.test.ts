import test from 'node:test';
import assert from 'node:assert/strict';
import { PhysicsWorld } from './Physics';
import { stepDebrisBody } from './DebrisRigidBodySystem';
import {
  ARROW_TYPE_DEFS,
  calculateFocusGain,
  calculateMasteryMedal,
  canAffordUpgrade,
  computeAcousticZoneWeights,
  computeArrowTypeEffects,
  computeCustomWaypointBearing,
  computeDamage,
  computeFootIkAdjustment,
  computeStealthFillRate,
  createDefaultSaveData,
  createSeededRng,
  DEFAULT_KEYBINDS,
  ENEMY_DOSSIER,
  formatKeyCode,
  formatSplitDelta,
  formatTime,
  getBossPhase,
  getBowDrawMultiplier,
  getBowReloadSpeedMultiplier,
  getCombatMultipliers,
  getReticlePalette,
  getScannerEchoDuration,
  getScannerRange,
  getSentinelArmorBreakCount,
  getZoneEnvConfig,
  getZoneFromZ,
  isBossFinisherReady,
  isCrumblingLedgeSolid,
  isMirrorAligned,
  isSteamVentActive,
  isValidTextureSize,
  normalizeGraphicsQuality,
  OUTFIT_PATINAS,
  raySphereIntersect,
  reflectDirection,
  resolveCylinderAABB,
  sanitizeCheckpoint,
  sanitizeSaveData,
  stepCrumblingLedgeState,
  stepDartTrapState,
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

test('seeded PRNG produces deterministic normalized values and PMREM configs differ per zone', () => {
  const r1 = createSeededRng(20261229);
  const r2 = createSeededRng(20261229);
  for (let i = 0; i < 6; i++) {
    const a = r1();
    const b = r2();
    assert.equal(a, b);
    assert.ok(a >= 0 && a < 1);
  }
  const z1 = getZoneEnvConfig('zone1');
  const z2 = getZoneEnvConfig('zone2');
  const z3 = getZoneEnvConfig('zone3');
  assert.notEqual(z1.zenith, z2.zenith);
  assert.notEqual(z2.horizon, z3.horizon);
  assert.ok(z1.environmentIntensity > z2.environmentIntensity);
});

test('Foot IK clamping, split delta formatting, and texture size guard behave safely', () => {
  const ikFlat = computeFootIkAdjustment(0, 0, 0);
  assert.equal(ikFlat.pelvisDrop, 0);
  assert.equal(ikFlat.leftOffset, 0);
  assert.equal(ikFlat.rightOffset, 0);

  const ikStep = computeFootIkAdjustment(1.0, 1.24, 0.72, 0.34);
  assert.ok(ikStep.pelvisDrop < 0 && ikStep.pelvisDrop >= -0.34);
  assert.ok(ikStep.leftOffset > ikStep.rightOffset);

  const ikExtreme = computeFootIkAdjustment(0, 5.0, -5.0, 0.34);
  assert.ok(Math.abs(ikExtreme.pelvisDrop) <= 0.34);

  assert.equal(formatSplitDelta(-4.2), '-04.2s');
  assert.equal(formatSplitDelta(1.8), '+01.8s');
  assert.equal(formatSplitDelta(-65.5), '-1:05.5');
  assert.equal(formatSplitDelta(null), '');

  assert.equal(isValidTextureSize(512), true);
  assert.equal(isValidTextureSize(1024), true);
  assert.equal(isValidTextureSize(32), false);
  assert.equal(isValidTextureSize(4096), false);
  assert.equal(isValidTextureSize(256.5), false);
});

test('HazardSystem crumbling ledge and dart trap state machines transition deterministically', () => {
  const s1 = stepCrumblingLedgeState('solid', 0, false, 0.016);
  assert.equal(s1.state, 'solid');
  const s2 = stepCrumblingLedgeState('solid', 0, true, 0.016);
  assert.equal(s2.state, 'shaking');
  assert.equal(s2.justShook, true);
  const s3 = stepCrumblingLedgeState('shaking', 0.1, false, 0.2);
  assert.equal(s3.state, 'fallen');
  assert.equal(s3.justFell, true);

  const d1 = stepDartTrapState('armed', 0, false, 0.016);
  assert.equal(d1.state, 'armed');
  const d2 = stepDartTrapState('armed', 0, true, 0.016);
  assert.equal(d2.state, 'telegraph');
  const d3 = stepDartTrapState('telegraph', 0.05, false, 0.1);
  assert.equal(d3.state, 'firing');
  assert.equal(d3.didFire, true);
  const d4 = stepDartTrapState('firing', 0.05, false, 0.1);
  assert.equal(d4.state, 'cooldown');
  const d5 = stepDartTrapState('cooldown', 0.05, false, 0.1);
  assert.equal(d5.state, 'armed');
});

test('v2 to v3 save migration populates split audio sliders and personal-best splits while preserving relics', () => {
  const legacyV2 = {
    version: 2,
    discoveredRelics: ['relic_sun_tablet', 'relic_cistern_urn'],
    collectedShards: ['shard_1', 'shard_2'],
    spentShards: 1,
    hasCompletedOnce: true,
    bestClearTimeSec: 280.4,
    settings: {
      masterVolume: 0.6,
      combatDifficulty: 'raider',
      puzzleDifficulty: 'guided',
      graphicsQuality: 'high',
    },
  };
  const v3 = sanitizeSaveData(legacyV2);
  assert.equal(v3.version, 4);
  assert.equal(v3.patina, 'classic');
  assert.deepEqual(v3.discoveredRelics, ['relic_sun_tablet', 'relic_cistern_urn']);
  assert.equal(v3.settings.masterVolume, 0.6);
  assert.equal(v3.settings.musicVolume, 0.75);
  assert.equal(v3.settings.sfxVolume, 0.85);
  assert.equal(v3.settings.ambienceVolume, 0.7);
  assert.deepEqual(v3.bestSplits, { zone1: null, zone2: null, zone3: null });

  const withSplits = sanitizeSaveData({
    version: 3,
    bestSplits: { zone1: 42.5, zone2: -10, zone3: 185.2 },
    settings: { musicVolume: 1.5, sfxVolume: -0.4, ambienceVolume: 0.35 },
  });
  assert.equal(withSplits.bestSplits.zone1, 42.5);
  assert.equal(withSplits.bestSplits.zone2, null);
  assert.equal(withSplits.bestSplits.zone3, 185.2);
  assert.equal(withSplits.settings.musicVolume, 1);
  assert.equal(withSplits.settings.sfxVolume, 0);
  assert.equal(withSplits.settings.ambienceVolume, 0.35);
});

test('getReticlePalette returns distinct colorblind-safe palettes for all modes', () => {
  const def = getReticlePalette('default');
  const deut = getReticlePalette('deuteranopia');
  const trit = getReticlePalette('tritanopia');
  assert.notEqual(def.bowSweet, deut.bowSweet);
  assert.notEqual(def.danger, deut.danger);
  assert.notEqual(deut.lockPrimary, trit.lockPrimary);
  assert.equal(def.lockPrimary, '#52c7c2');
});

test('formatKeyCode formats standard keyboard codes cleanly', () => {
  assert.equal(formatKeyCode('KeyE'), 'E');
  assert.equal(formatKeyCode('Digit2'), '2');
  assert.equal(formatKeyCode('Space'), 'Space');
  assert.equal(formatKeyCode('Tab'), 'Tab');
});

test('createDefaultSaveData includes complete default keybinds', () => {
  const save = createDefaultSaveData();
  assert.deepEqual(save.settings.keybinds, DEFAULT_KEYBINDS);
  assert.equal(save.settings.colorblindMode, 'default');
  assert.equal(save.patina, 'classic');
});

test('stepDebrisBody bounces on floor and enters sleeping state cleanly', () => {
  const body = { x: 0, y: 0.25, z: 0, vx: 0.1, vy: -4.0, vz: 0, scale: 1.0, bounces: 0, sleeping: false };
  const bounced = stepDebrisBody(body, 0, 0.05, 0.42);
  assert.equal(bounced, true);
  assert.equal(body.bounces, 1);
  assert.ok(body.vy > 0);
  assert.ok(body.y >= 0.16);

  for (let i = 0; i < 80; i++) stepDebrisBody(body, 0, 0.05, 0.42);
  assert.equal(body.sleeping, true);
});

test('computeArrowTypeEffects differentiates standard, fire, and EMP arrows', () => {
  const std = computeArrowTypeEffects('standard', 'scout', false);
  assert.equal(std.damageMult, 1.0);
  assert.equal(std.burnDps, 0);
  assert.equal(std.breaksShield, false);

  const fireWolf = computeArrowTypeEffects('fire', 'wolf', false);
  assert.ok(fireWolf.damageMult > 1.3);
  assert.ok(fireWolf.burnDps > 0 && fireWolf.burnSec > 0);

  const empShield = computeArrowTypeEffects('emp', 'breacher', true);
  assert.equal(empShield.breaksShield, true);
  assert.ok(empShield.staggerMult > 2.0);

  const empBoss = computeArrowTypeEffects('emp', 'sentinel', false);
  assert.equal(empBoss.overloadsVent, true);
});

test('getSentinelArmorBreakCount advances cleanly across 20% HP thresholds', () => {
  assert.equal(getSentinelArmorBreakCount(620, 620), 0);
  assert.equal(getSentinelArmorBreakCount(480, 620), 1);
  assert.equal(getSentinelArmorBreakCount(360, 620), 2);
  assert.equal(getSentinelArmorBreakCount(240, 620), 3);
  assert.equal(getSentinelArmorBreakCount(100, 620), 4);
  assert.equal(getSentinelArmorBreakCount(0, 620), 4);
});

test('computeAcousticZoneWeights blends 4 convolution zones and sums to ~1', () => {
  const z1Open = computeAcousticZoneWeights('zone1', 0);
  assert.equal(z1Open.canyon, 1);
  assert.equal(z1Open.vault, 0);

  const z1Arch = computeAcousticZoneWeights('zone1', 0.9);
  assert.ok(z1Arch.archway > 0.5 && z1Arch.canyon > 0.2);

  const z2 = computeAcousticZoneWeights('zone2', 0.8);
  assert.ok(z2.cistern > 0.85);

  const z3 = computeAcousticZoneWeights('zone3', 0.95);
  assert.ok(z3.vault > 0.95);

  for (const w of [z1Open, z1Arch, z2, z3]) {
    const sum = w.canyon + w.archway + w.cistern + w.vault;
    assert.ok(Math.abs(sum - 1) < 1e-6);
  }
});

test('computeCustomWaypointBearing handles null, arrival, and cardinal directions', () => {
  assert.equal(computeCustomWaypointBearing({ x: 0, y: 0, z: 0 }, 0, null), null);
  assert.equal(computeCustomWaypointBearing({ x: 0, y: 0, z: 0 }, 0, { x: 0.4, z: 0.4 }), null);
  assert.ok(Math.abs(computeCustomWaypointBearing({ x: 0, y: 0, z: 0 }, 0, { x: 0, z: -20 })! - 0) < 1e-6);
  assert.ok(Math.abs(computeCustomWaypointBearing({ x: 0, y: 0, z: 0 }, 0, { x: 20, z: 0 })! + Math.PI / 2) < 1e-6);
});

test('v3 to v4 save migration sanitizes outfit patina and catalogs stay populated', () => {
  const valid = sanitizeSaveData({ version: 3, patina: 'obsidian' });
  assert.equal(valid.version, 4);
  assert.equal(valid.patina, 'obsidian');

  const invalid = sanitizeSaveData({ version: 3, patina: 'neon_pink' });
  assert.equal(invalid.patina, 'classic');

  assert.equal(OUTFIT_PATINAS.length, 3);
  assert.equal(Object.keys(ARROW_TYPE_DEFS).length, 3);
  assert.ok(ENEMY_DOSSIER.length >= 4);
});
