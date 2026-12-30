import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultSaveData } from '../core/rules.ts';
import { CombatSystem } from './CombatSystem.ts';

test('pistols alternate barrels and tighten spread when aimed vs hip-fire', () => {
  const combat = new CombatSystem();
  const upgrades = createDefaultSaveData().upgrades;

  const hip = combat.tryFire(upgrades, false);
  assert.equal(hip.fired, true);
  assert.equal(hip.barrelIndex, 0);

  combat.update(0.25, upgrades, true);
  const aimed = combat.tryFire(upgrades, true);
  assert.equal(aimed.fired, true);
  assert.equal(aimed.barrelIndex, 1);
  assert.ok(aimed.spread < hip.spread, 'Aimed pistol shot should be tighter than hip-fire');
});

test('recurve bow enters golden perfect-draw sweet spot and deals bonus damage with zero spread', () => {
  const combat = new CombatSystem();
  const upgrades = createDefaultSaveData().upgrades;
  combat.switchWeapon('bow');
  combat.update(0.35, upgrades, true); // finish draw timer + start bow charge

  // Charge into [0.72, 0.92]
  while (combat.bowCharge < 0.78) {
    combat.update(0.05, upgrades, true);
  }
  assert.equal(combat.isBowPerfectDraw(), true);

  const normalDmg = combat.computeShotDamage('bow', false, upgrades, false);
  const perfectDmg = combat.computeShotDamage('bow', false, upgrades, true);
  assert.ok(perfectDmg > normalDmg, 'Perfect draw must increase arrow damage');

  const shot = combat.tryFire(upgrades, true);
  assert.equal(shot.fired, true);
  assert.equal(shot.perfectDraw, true);
  assert.equal(shot.spread, 0);
  assert.ok(shot.shieldStaggerMult > 1.0);
});

test('scattergun applies strong Breacher shield stagger multiplier', () => {
  const combat = new CombatSystem();
  const upgrades = createDefaultSaveData().upgrades;
  combat.switchWeapon('scattergun');
  combat.update(0.4, upgrades, false);

  const shot = combat.tryFire(upgrades, true);
  assert.equal(shot.fired, true);
  assert.equal(shot.pellets, 6);
  assert.ok(shot.shieldStaggerMult >= 1.6);
});

test('applyFinisherBonus restores HP, grants Focus, and triggers hitstop', () => {
  const combat = new CombatSystem();
  combat.focus = 30;
  const nextHp = combat.applyFinisherBonus(0, 1.0, 60, 100);
  assert.equal(nextHp, 72);
  assert.ok(combat.focus > 30);
  assert.ok(combat.hitstopTimer > 0);
  assert.ok(combat.critMarkerTimer > 0);

  // Clamps to maxHp
  assert.equal(combat.applyFinisherBonus(0, 1.0, 95, 100), 100);
});

test('bandage heals once timer completes and respects cancel', () => {
  const combat = new CombatSystem();
  const upgrades = createDefaultSaveData().upgrades;
  let completed = 0;
  combat.onBandageComplete = () => {
    completed++;
  };

  assert.equal(combat.startBandage(100, 100), false);
  assert.equal(combat.startBandage(50, 100), true);
  combat.cancelBandage();
  combat.update(3.0, upgrades, false);
  assert.equal(completed, 0);

  assert.equal(combat.startBandage(50, 100), true);
  combat.update(3.0, upgrades, false);
  assert.equal(completed, 1);
  assert.equal(combat.bandages, 2);
});
