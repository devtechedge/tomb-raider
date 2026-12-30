import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_HUD, buildHudSnapshot } from './HudAssembler';
import {
  canContinueFromCheckpoint,
  computeModalFrameDecision,
  isOpaqueModalMode,
} from './rules';
import { CombatSystem } from '../systems/CombatSystem';
import { PuzzleSystem } from '../systems/PuzzleSystem';
import { CheckpointManager } from './CheckpointManager';
import { loadSaveData } from '../storage/Persistence';
import type { SaveData } from '../types';

test('INITIAL_HUD defines required reticle, checkpoint, and cinematic defaults', () => {
  assert.equal(INITIAL_HUD.checkpointActive, false);
  assert.equal(INITIAL_HUD.bowDrawPct, 0);
  assert.equal(INITIAL_HUD.bowSweetSpot, false);
  assert.equal(INITIAL_HUD.grappleStrikeTarget, false);
  assert.equal(INITIAL_HUD.cinematicActive, false);
});

test('canContinueFromCheckpoint respects checkpoint presence and oneLife mode', () => {
  const baseSave: SaveData = loadSaveData();
  assert.equal(canContinueFromCheckpoint(baseSave), false);

  baseSave.checkpoint = {
    zone: 'zone2',
    x: 0,
    y: 0,
    z: -62,
    hp: 90,
    bandages: 2,
    zone1Solved: true,
    zone2WaterLow: false,
    zone2Solved: false,
    astrolabeProgress: 0,
    discoveredRelics: ['relic_sluice_tablet'],
    collectedShards: ['shard_1'],
    discoveredCampfires: ['cf_1'],
  };
  assert.equal(canContinueFromCheckpoint(baseSave), true);

  baseSave.settings.ngPlus.oneLife = true;
  assert.equal(canContinueFromCheckpoint(baseSave), false);
});

test('isOpaqueModalMode and computeModalFrameDecision throttle opaque modal rendering and clamp dt on resume', () => {
  for (const modal of ['map', 'paused', 'settings', 'relics', 'campfire', 'gameover'] as const) {
    assert.equal(isOpaqueModalMode(modal), true);
    const first = computeModalFrameDecision(modal, true, 0.25);
    assert.equal(first.shouldRender, true);
    assert.equal(first.shouldSimulate, false);
    assert.equal(first.nextModalNeedsRender, false);

    const idle = computeModalFrameDecision(modal, false, 0.25);
    assert.equal(idle.shouldRender, false);
    assert.equal(idle.shouldSimulate, false);
    assert.equal(idle.nextModalNeedsRender, false);
  }

  assert.equal(isOpaqueModalMode('playing'), false);
  const resume = computeModalFrameDecision('playing', false, 2.5);
  assert.equal(resume.shouldRender, true);
  assert.equal(resume.shouldSimulate, true);
  assert.ok(resume.clampedDt <= 0.05, `expected clamped dt <= 0.05, got ${resume.clampedDt}`);
});

test('buildHudSnapshot reflects bow sweet-spot window and cinematic flag', () => {
  const combat = new CombatSystem();
  combat.switchWeapon('bow');
  combat.bowCharge = 0.82;
  const puzzle = new PuzzleSystem();
  const checkpoints = new CheckpointManager();
  const save: SaveData = loadSaveData();

  const snap = buildHudSnapshot({
    mode: 'playing',
    zone: 'zone1',
    hp: 100,
    maxHp: 100,
    ghostHp: 100,
    combat,
    traversal: {
      stamina: 100,
      staminaExhausted: false,
      distractionCooldown: 0,
      position: { x: 0, y: 0, z: 0 },
    } as never,
    scanner: { active: false, getCooldownPct: () => 1 } as never,
    puzzle,
    enemies: {
      getBossHud: () => null,
      getThreatPips: () => [],
    } as never,
    checkpoints,
    save,
    aiming: true,
    pointerLocked: true,
    elapsedSec: 12,
    zoneSplits: { zone1: null, zone2: null, zone3: null },
    prompt: null,
    toast: null,
    damageFlash: 0,
    photoFilter: 'natural',
    weakpoints: [],
    runStats: null,
    modalOrigin: 'playing',
    zoneBanner: null,
    audioCaption: null,
    savePulseId: 0,
    contextPrompt: null,
    stealthState: 'clear',
    inCover: false,
    silentTakedowns: 0,
    trapKills: 0,
    pillarStaggers: 0,
    breathSec: 16,
    maxBreathSec: 16,
    damageArc: null,
    cameraYaw: 0,
    splitDeltaSec: null,
    shortcutsCut: 0,
    grappleStrikeTarget: true,
    cinematicActive: true,
  });

  assert.equal(snap.bowSweetSpot, true);
  assert.ok((snap.bowDrawPct ?? 0) > 0.7 && (snap.bowDrawPct ?? 0) < 0.95);
  assert.equal(snap.grappleStrikeTarget, true);
  assert.equal(snap.cinematicActive, true);
});
