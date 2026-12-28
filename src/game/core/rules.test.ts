import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFocusGain,
  calculateMasteryMedal,
  canAffordUpgrade,
  computeDamage,
  createDefaultSaveData,
  formatTime,
  getCombatMultipliers,
  getZoneFromZ,
  isMirrorAligned,
  resolveCylinderAABB,
  sanitizeSaveData,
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
