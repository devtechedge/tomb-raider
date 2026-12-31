import * as THREE from 'three';
import type { SoundEngine } from '../audio/SoundEngine';
import type { WorldRefs } from '../rendering/WorldBuilder';
import type { CombatSystem } from '../systems/CombatSystem';
import type { EnemyManager } from '../systems/EnemyAI';
import type { PuzzleSystem } from '../systems/PuzzleSystem';
import type { TraversalSystem } from '../systems/TraversalSystem';
import type { VfxManager } from '../systems/VfxManager';
import type { GameMode, SaveData, ZoneId } from '../types';
import type { CameraRig } from './CameraRig';
import type { CheckpointManager } from './CheckpointManager';
import type { CinematicDirector } from './CinematicDirector';
import type { DebrisRigidBodySystem } from './DebrisRigidBodySystem';
import type { ParticlePool } from './ParticlePool';
import type { PhysicsWorld } from './Physics';
import type { PostFXPipeline } from './PostFXPipeline';
import { BANDAGE_HEAL_AMOUNT, getCombatMultipliers } from './rules';

const _cinGateCam = new THREE.Vector3(6.5, 5.2, -32);
const _cinGateLook = new THREE.Vector3(0, 3.2, -43);
const _cinDrainCam = new THREE.Vector3(14, 4.8, -56);
const _cinDrainLook = new THREE.Vector3(0, -1.8, -76);
const _cinAstroCam = new THREE.Vector3(18, 9.5, -118);
const _cinAstroLook = new THREE.Vector3(0, 3.8, -140);

export interface EngineCallbackBridge {
  getMode: () => GameMode;
  getZone: () => ZoneId;
  getHp: () => number;
  getMaxHp: () => number;
  getSave: () => SaveData;
  getBossDorsalActive: () => boolean;
  setBossDorsalActive: (v: boolean) => void;
  setHp: (hp: number) => void;
  addDamageTaken: (dmg: number) => void;
  setDamageFlash: (v: number) => void;
  setDamageArc: (angleRad: number) => void;
  onEnemyDefeatedStat: (source: 'combat' | 'stealth' | 'trap') => void;
  onPillarStaggerStat: () => void;
  onCaption: (text: string, tone?: 'neutral' | 'alert' | 'puzzle') => void;
  showToast: (text: string, tone?: 'neutral' | 'gold' | 'warning') => void;
  showContextPrompt: (text: string, key?: string) => void;
  triggerHaptic: (w: number, s: number, ms: number) => void;
  saveCheckpoint: () => void;
  respawnAtCheckpoint: () => void;
  finishDefeat: () => void;
  sound: SoundEngine;
  traversal: TraversalSystem;
  combat: CombatSystem;
  puzzle: PuzzleSystem;
  enemies: EnemyManager;
  checkpoints: CheckpointManager;
  cinematics: CinematicDirector;
  cameraRig: CameraRig;
  particles: ParticlePool;
  debris?: DebrisRigidBodySystem;
  vfx: VfxManager;
  postFx: PostFXPipeline;
  world: WorldRefs;
  physics: PhysicsWorld;
}

/**
 * Wires cross-system event callbacks between Traversal, Combat, Puzzle, EnemyAI,
 * Audio, Cinematics, and PostFX without bloating GameEngine.
 */
export function wireEngineCallbacks(b: EngineCallbackBridge): void {
  const { sound, traversal, combat, puzzle, enemies, checkpoints, cinematics, cameraRig, particles, vfx, postFx, world, physics } = b;

  sound.onCaption = (text, tone) => {
    if (!b.getSave().settings.audioCaptions) return;
    b.onCaption(text, tone);
  };

  traversal.onFootstep = (surface, intensity) => {
    sound.playFootstep(surface, intensity);
    const p = traversal.position;
    if (surface === 'water') {
      particles.spawnBurst(p.x, p.y + 0.15, p.z, 5, 3.2, 0xa6e8eb);
    } else if (traversal.state === 'sprint') {
      particles.spawnBurst(p.x, p.y + 0.08, p.z, 3, 2.2, surface === 'basalt' ? 0x6f675f : 0xcab084);
      enemies.notifySound(p.x, p.z, 11.5, b.getZone());
    }
    if (particles.hasWetBoots() && !traversal.inWater && traversal.grounded) {
      particles.spawnWetFootprint(p.x, p.y + 0.025, p.z, traversal.yaw);
    }
  };
  traversal.onLand = (impactSpeed, surface) => {
    sound.playFootstep(surface, Math.min(1.5, impactSpeed / 6));
    cameraRig.triggerLandingDip(Math.min(0.4, impactSpeed * 0.032));
    particles.spawnBurst(traversal.position.x, traversal.position.y + 0.08, traversal.position.z, 6, 3.8, 0xc8ae84);
    if (impactSpeed > 6.5) enemies.notifySound(traversal.position.x, traversal.position.z, 12.0, b.getZone());
  };
  traversal.onJump = (fromWater) => {
    if (fromWater) sound.playWaterSplash(0.75);
    else sound.playJumpEffort();
  };
  traversal.onLedgeGrab = () => {
    sound.playLedgeGrab();
    b.showContextPrompt('Press Space to mantle ledge', 'Space');
  };
  traversal.onExhausted = () => sound.playExhaustionBreath();
  traversal.onWaterSplash = (intensity) => {
    sound.playWaterSplash(intensity);
    world.waterMat.uniforms.uSplashPos.value.set(traversal.position.x, traversal.position.z);
    world.waterMat.uniforms.uSplashTime.value = 0;
  };
  traversal.onSwimWake = (intensity) => {
    const p = traversal.position;
    particles.spawnBurst(p.x, p.y + 0.25, p.z, 3, 1.8 * intensity, 0x9de6ec);
  };
  traversal.onFatalFall = () => {
    if (b.getMode() !== 'playing') return;
    sound.playPlayerHurt();
    if (checkpoints.canReload(b.getSave().settings.ngPlus.oneLife)) {
      b.respawnAtCheckpoint();
      return;
    }
    b.setHp(0);
    b.finishDefeat();
  };
  traversal.onDodge = (isBackflip) => {
    const save = b.getSave();
    const mult = getCombatMultipliers(save.settings.combatDifficulty, save.settings.ngPlus.glassCannon);
    combat.addFocus('dodge', save.upgrades.focusDuration, mult.focusGain);
    sound.playDodgeWhoosh(isBackflip);
    if (isBackflip) b.showToast('Acrobatic Flip · +Focus', 'gold');
  };
  traversal.onGrappleStart = () => {
    sound.playGrappleFire();
    cameraRig.addShake(0.18);
    if (b.getBossDorsalActive()) {
      b.setBossDorsalActive(false);
      enemies.staggerBossFromGrapple();
      const save = b.getSave();
      const mult = getCombatMultipliers(save.settings.combatDifficulty, save.settings.ngPlus.glassCannon);
      combat.addFocus('grapple_kick', save.upgrades.focusDuration, mult.focusGain);
      b.showToast('Sentinel destabilized — strike the exposed core!', 'gold');
    }
  };

  combat.onReloadComplete = () => sound.playReloadClick();
  combat.onEmptyClick = () => sound.playEmptyClick();
  combat.onWeaponSwap = () => sound.playWeaponSwap();
  combat.onBandageComplete = () => {
    b.setHp(Math.min(b.getMaxHp(), b.getHp() + BANDAGE_HEAL_AMOUNT));
    sound.playChime(587.33);
    b.showToast(`Bandage applied · +${BANDAGE_HEAL_AMOUNT} HP`, 'gold');
  };

  puzzle.onMechanismTrigger = (text, tone) => {
    b.showToast(text, tone);
    if (tone === 'gold') b.saveCheckpoint();
  };
  puzzle.onPlayStone = () => {
    sound.playMechanismStone();
    cameraRig.addShake(0.28);
  };
  puzzle.onPlayChime = (pitch) => sound.playChime(pitch);
  puzzle.onMirrorHum = () => sound.playMirrorHum();
  puzzle.onMirrorApproach = (closeness) => sound.playMirrorApproachChime(closeness);
  puzzle.onGate1Open = () => {
    cinematics.playBeat({ id: 'zone1_gate', camPos: _cinGateCam, lookAt: _cinGateLook, duration: 2.3, label: 'Hydraulic Gate Opening' });
  };
  puzzle.onWaterDrain = () => {
    sound.playWaterDrainRumble();
    cinematics.playBeat({ id: 'zone2_drain', camPos: _cinDrainCam, lookAt: _cinDrainLook, duration: 2.5, label: 'Aquifer Draining' });
  };
  puzzle.onRingAlignmentPulse = (ringIdx) => {
    enemies.pulseRingStun(b.getZone());
    cameraRig.addShake(0.35);
    particles.spawnBurst(0, 2.5, -138, 22, 8.0, 0xffd27a);
    sound.playRingLockBell(ringIdx);
    const lockedCount = puzzle.zone3RingsAligned.filter(Boolean).length;
    if (lockedCount >= 3) {
      // 3-ring weak-point overload burst across the entire astrolabe floor
      particles.spawnBurst(0, 2.8, -134, 42, 11.5, 0xffe49c);
      postFx.triggerHitPulse(0.9);
      cinematics.playBeat({ id: 'zone3_awakening', camPos: _cinAstroCam, lookAt: _cinAstroLook, duration: 2.8, label: 'Astrolabe Awakened' });
    }
  };

  enemies.onPlayerHit = (dmg, srcPos) => {
    if (b.getMode() !== 'playing' || b.getHp() <= 0) return;
    combat.cancelBandage();
    const nextHp = Math.max(0, b.getHp() - dmg);
    b.setHp(nextHp);
    b.addDamageTaken(dmg);
    b.setDamageFlash(0.72);
    postFx.triggerHitPulse(0.65);
    const ddx = srcPos.x - traversal.position.x;
    const ddz = srcPos.z - traversal.position.z;
    let relAngle = Math.atan2(-ddx, -ddz) - cameraRig.yaw;
    while (relAngle > Math.PI) relAngle -= Math.PI * 2;
    while (relAngle < -Math.PI) relAngle += Math.PI * 2;
    b.setDamageArc(relAngle);
    cameraRig.addShake(0.45);
    b.triggerHaptic(0.45, 0.85, 160);
    sound.playPlayerHurt();
    const kbDx = traversal.position.x - srcPos.x;
    const kbDz = traversal.position.z - srcPos.z;
    const kbLen = Math.max(0.1, Math.hypot(kbDx, kbDz));
    traversal.triggerHurt((kbDx / kbLen) * 3.8, (kbDz / kbLen) * 3.8);
    if (nextHp <= 0) b.finishDefeat();
  };
  enemies.onBossTelegraph = () => {
    const boss = enemies.enemies.find((e) => e.kind === 'sentinel');
    sound.playBossTelegraph(boss?.position);
  };
  enemies.onBossPhaseChange = (phase) => {
    cameraRig.addShake(phase === 3 ? 0.65 : 0.45);
    sound.playRingLockBell(phase - 1);
    if (phase === 3) {
      postFx.triggerHitPulse(0.95);
      cinematics.playBeat({
        id: 'sentinel_phase3_roar',
        camPos: _cinAstroCam,
        lookAt: _cinAstroLook,
        duration: 1.9,
        label: 'Sentinel Overdrive',
      });
    }
    b.showToast(
      phase === 3 ? 'Sentinel Phase III — Overdrive!' : 'Sentinel Phase II — Vent seals broken!',
      phase === 3 ? 'warning' : 'gold'
    );
  };
  enemies.onBossArmorBreak = (breaks, pos) => {
    cameraRig.addShake(0.42);
    b.triggerHaptic(0.35, 0.75, 140);
    sound.playMechanismStone();
    particles.spawnBurst(pos.x, pos.y + 3.4, pos.z, 18, 7.2, 0xd9a050);
    b.debris?.spawnCluster(pos.x, pos.y + 3.4, pos.z, 16, 0xc89548, 8.2, 1.15);
    b.showToast(`Sentinel armor plate sheared (${breaks}/4)!`, 'gold');
  };
  enemies.onSniperGlint = (pos) => sound.playSniperGlint(pos);
  enemies.onScoutAlert = (pos) => sound.playAlertChirp(pos);
  enemies.onEnemyDefeated = (enemy, source) => {
    b.onEnemyDefeatedStat(source ?? 'combat');
    const save = b.getSave();
    const mult = getCombatMultipliers(save.settings.combatDifficulty, save.settings.ngPlus.glassCannon);
    combat.addFocus('kill', save.upgrades.focusDuration, mult.focusGain);
    particles.spawnBurst(enemy.position.x, enemy.position.y + 1.2, enemy.position.z, 18, 6.2, 0xffaa44);
    if (enemy.kind === 'sentinel') {
      sound.playChime(523.25);
      b.showToast('The Bronze Sentinel falls — claim the Crown of Vespera!', 'gold');
    } else if (source === 'stealth') {
      b.showToast('Silent Takedown · +Focus', 'gold');
    } else if (source === 'trap') {
      b.showToast('Thermal Trap Kill!', 'gold');
    }
  };
  enemies.onPillarShatter = (pillarIndex, pos) => {
    const pm = world.coverPillars[pillarIndex];
    if (pm) pm.visible = false;
    const dp = world.destructiblePillars[pillarIndex];
    if (dp) {
      dp.broken = true;
      const col = physics.colliders[dp.colliderIndex];
      if (col) { col.minY = -999; col.maxY = -998; physics.markDirty(); }
    }
    b.onPillarStaggerStat();
    cameraRig.addShake(0.55);
    b.triggerHaptic(0.3, 0.65, 140);
    sound.playMechanismStone();
    particles.spawnBurst(pos.x, pos.y + 2.0, pos.z, 24, 7.5, 0xb89c78);
    b.debris?.spawnCluster(pos.x, pos.y + 1.8, pos.z, 18, 0xb89c78, 7.2, 1.35);
    b.showToast('Pillar shattered — Sentinel exposed!', 'gold');
  };
  enemies.onShockwave = (pos, maxRadius, damage) => {
    vfx.spawnShockwave(pos.x, pos.y, pos.z, maxRadius, damage);
    cameraRig.addShake(0.32);
  };
  enemies.onCeilingDebris = (_zone, x, z) => vfx.spawnDebrisTelegraph(x, -1.92, z, 1.15);
  enemies.onSpawnAmmoPickup = (pos, weapon, amount) => vfx.spawnAmmoPickup(pos.x, pos.y, pos.z, weapon, amount);
}
