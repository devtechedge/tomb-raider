import * as THREE from 'three';
import type { PhysicsWorld } from '../core/Physics';
import type { ProceduralTextureSet } from '../rendering/TextureFactory';
import { computeStealthFillRate, getBossPhase, getSentinelArmorBreakCount, isBossFinisherReady } from '../core/rules';
import type {
  DestructiblePillarDef,
  EnemyHudState,
  EnemyKind,
  StealthState,
  WeaponId,
  ZoneId,
} from '../types';
import { AttackTokenScheduler } from './ai/AttackTokenScheduler';
import {
  buildHumanMercMesh,
  buildWolfMesh,
  type EnemyEntity,
  type EnemyRigRefs,
} from './ai/Archetypes';
import {
  buildBronzeSentinelMesh,
  stepSentinelSpecialState,
  updateSentinelVisuals,
} from './ai/SentinelBoss';

export type { EnemyEntity, EnemyRigRefs };

const _dorsalWorldPos = new THREE.Vector3();

export class EnemyManager {
  public enemies: EnemyEntity[] = [];
  private group = new THREE.Group();
  private tokens = new AttackTokenScheduler(2, 1, 2);
  private textures?: ProceduralTextureSet;

  public onPlayerHit?: (damage: number, sourcePos: THREE.Vector3) => void;
  public onBossTelegraph?: () => void;
  public onBossPhaseChange?: (phase: 1 | 2 | 3) => void;
  public onBossArmorBreak?: (breaks: number, pos: THREE.Vector3) => void;
  public onSniperGlint?: (pos: THREE.Vector3) => void;
  public onScoutAlert?: (pos: THREE.Vector3) => void;
  public onEnemyDefeated?: (enemy: EnemyEntity, source?: 'combat' | 'stealth' | 'trap') => void;
  public onSpawnAmmoPickup?: (pos: THREE.Vector3, weapon: WeaponId, amount: number) => void;
  public onPillarShatter?: (pillarIndex: number, pos: THREE.Vector3) => void;
  public onCeilingDebris?: (zone: ZoneId, x: number, z: number) => void;
  public onShockwave?: (pos: THREE.Vector3, radius: number, damage: number) => void;

  constructor(scene: THREE.Scene, textures?: ProceduralTextureSet) {
    this.textures = textures;
    this.group.name = 'EnemiesGroup';
    scene.add(this.group);
  }

  public spawnAll(enemyHpMult: number): void {
    this.clear();

    const makeRing = (radius: number, color: number) => {
      const geo = new THREE.RingGeometry(radius * 0.78, radius, 28);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      return new THREE.Mesh(geo, mat);
    };

    let spawnCount = 0;
    const addEnemy = (
      id: string,
      name: string,
      kind: EnemyKind,
      zone: ZoneId,
      x: number,
      y: number,
      z: number,
      baseHp: number
    ) => {
      const variantIdx = spawnCount++;
      const built =
        kind === 'wolf'
          ? buildWolfMesh(variantIdx, this.textures)
          : kind === 'sentinel'
          ? buildBronzeSentinelMesh(this.textures)
          : buildHumanMercMesh(kind, variantIdx, this.textures);

      const radius = kind === 'sentinel' ? 1.9 : kind === 'wolf' ? 0.55 : 0.45;
      const height = kind === 'sentinel' ? 5.8 : kind === 'wolf' ? 1.0 : 1.78;
      const wpRadius = kind === 'sentinel' ? 0.92 : kind === 'wolf' ? 0.34 : 0.28;
      const ring = makeRing(kind === 'sentinel' ? 4.4 : 1.15, kind === 'sentinel' ? 0xff5a2a : 0xff9a3c);
      ring.position.y = 0.06;
      ring.visible = false;
      built.group.add(ring);

      const arcGeo = new THREE.RingGeometry(0.14, 0.22, 16, 1, 0, Math.PI);
      const arcMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const suspicionArc = new THREE.Mesh(arcGeo, arcMat);
      suspicionArc.position.y = height + 0.36;
      suspicionArc.visible = false;
      built.group.add(suspicionArc);

      let sniperLaser: THREE.Mesh | undefined;
      if (kind === 'sniper') {
        const laserGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
        laserGeo.rotateX(Math.PI / 2);
        laserGeo.translate(0, 0, -0.5);
        const laserMat = new THREE.MeshBasicMaterial({
          color: 0xff2b24,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        sniperLaser = new THREE.Mesh(laserGeo, laserMat);
        sniperLaser.position.set(0, 1.38, -0.3);
        sniperLaser.visible = false;
        built.group.add(sniperLaser);
      }

      built.group.position.set(x, y, z);
      this.group.add(built.group);

      const maxHp = Math.round(baseHp * enemyHpMult);
      this.enemies.push({
        id,
        name,
        kind,
        zone,
        mesh: built.group,
        rig: built.rig,
        weakpointMesh: built.weakpoint,
        telegraphRing: ring,
        suspicionArc,
        sniperLaser,
        position: new THREE.Vector3(x, y, z),
        homePos: new THREE.Vector3(x, y, z),
        investigatePos: null,
        chargeDirX: 0,
        chargeDirZ: 1,
        yaw: 0,
        hp: maxHp,
        maxHp,
        stagger: 0,
        suspicion: 0,
        state: 'patrol',
        stateTimer: 0,
        attackCooldown: 1.0 + Math.random() * 1.2,
        flashTimer: 0,
        deathTimer: 0,
        phase: 1,
        patrolAngle: Math.random() * Math.PI * 2,
        animPhase: Math.random() * Math.PI * 2,
        alerted: false,
        flankSide: variantIdx % 2 === 0 ? 1 : -1,
        radius,
        height,
        weakpointRadius: wpRadius,
        exposedVents: false,
        arrowRecoverable: false,
      });
    };

    addEnemy('scout_z1_1', 'Charter Scout', 'scout', 'zone1', -5.2, 0, -29.5, 68);
    addEnemy('scout_z1_2', 'Charter Scout', 'scout', 'zone1', 5.2, 0, -32.5, 68);
    addEnemy('wolf_z2_1', 'Canyon Stalker', 'wolf', 'zone2', -12.5, -2.0, -72, 54);
    addEnemy('wolf_z2_2', 'Canyon Stalker', 'wolf', 'zone2', 12.5, -2.0, -70, 54);
    addEnemy('breacher_z2_1', 'Charter Breacher', 'breacher', 'zone2', 0, -2.0, -90, 118);
    addEnemy('sniper_z2_1', 'Charter Marksman', 'sniper', 'zone2', 13.5, -2.0, -88, 62);
    addEnemy('boss_sentinel', 'The Bronze Sentinel', 'sentinel', 'zone3', 0, -2.0, -138, 620);
  }

  public getBossHud(): EnemyHudState | null {
    const boss = this.enemies.find((e) => e.kind === 'sentinel');
    if (!boss || boss.state === 'dead') return null;
    return {
      name: boss.name,
      hp: Math.max(0, boss.hp),
      maxHp: boss.maxHp,
      staggered: boss.state === 'stagger',
      phase: boss.phase,
      exposedVents: boss.exposedVents || boss.state === 'stagger',
      finisherReady: isBossFinisherReady(boss.hp, boss.maxHp, boss.state === 'stagger'),
      armorBreaks: boss.armorBreaks ?? 0,
    };
  }

  public getBossHpPct(): number {
    const boss = this.enemies.find((e) => e.kind === 'sentinel');
    if (!boss || boss.state === 'dead') return 0;
    return Math.round((Math.max(0, boss.hp) / boss.maxHp) * 100);
  }

  public getBossPhase(): 1 | 2 | 3 {
    const boss = this.enemies.find((e) => e.kind === 'sentinel' && e.state !== 'dead');
    return boss?.phase ?? 1;
  }

  public getStealthState(zone: ZoneId): StealthState {
    let anyCaution = false;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.zone !== zone) continue;
      if (
        e.state === 'chase' ||
        e.state === 'windup' ||
        e.state === 'attack' ||
        e.state === 'charge' ||
        e.state === 'slam' ||
        e.state === 'sweep'
      ) {
        return 'combat';
      }
      if (e.state === 'investigate' || e.suspicion > 0.15) anyCaution = true;
    }
    return anyCaution ? 'caution' : 'clear';
  }

  public notifySound(x: number, z: number, radius: number, currentZone: ZoneId): void {
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.zone !== currentZone || e.kind === 'sentinel') continue;
      const d = Math.hypot(e.position.x - x, e.position.z - z);
      if (d <= radius && (e.state === 'patrol' || e.state === 'investigate')) {
        if (e.investigatePos) e.investigatePos.set(x, e.position.y, z);
        else e.investigatePos = new THREE.Vector3(x, e.position.y, z);
        e.state = 'investigate';
        e.stateTimer = 5.5;
        e.suspicion = Math.max(e.suspicion, 0.55);
      }
    }
  }

  public findTakedownTarget(
    playerPos: THREE.Vector3,
    isCrouching: boolean,
    isAirborne: boolean
  ): { enemy: EnemyEntity; aerial: boolean; finisher?: boolean } | null {
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.kind === 'sentinel') continue;
      const dx = e.position.x - playerPos.x;
      const dz = e.position.z - playerPos.z;
      const hDist = Math.hypot(dx, dz);
      const dy = playerPos.y - e.position.y;
      // Context-sensitive Grapple-Strike / Finisher on staggered targets!
      if (e.state === 'stagger' && hDist <= (isAirborne ? 4.2 : 3.4) && Math.abs(dy) < 5.5) {
        return { enemy: e, aerial: isAirborne, finisher: true };
      }
      if (e.alerted && e.state !== 'investigate' && !isAirborne) continue;
      if (isAirborne && dy >= 1.4 && dy <= 5.5 && hDist <= 2.9) {
        return { enemy: e, aerial: true };
      }
      if ((isCrouching || !e.alerted) && hDist <= 2.45 && Math.abs(dy) < 1.2) {
        return { enemy: e, aerial: false };
      }
    }
    return null;
  }

  public executeTakedown(enemy: EnemyEntity, source: 'stealth' | 'combat' = 'stealth'): boolean {
    if (enemy.state === 'dead') return false;
    enemy.hp = 0;
    enemy.state = 'dead';
    enemy.deathTimer = 0.65;
    enemy.suspicion = 0;
    this.onEnemyDefeated?.(enemy, source);
    if (source !== 'stealth') {
      this.notifySound(enemy.position.x, enemy.position.z, 13, enemy.zone);
    }
    if (enemy.arrowRecoverable) {
      this.onSpawnAmmoPickup?.(enemy.position, 'bow', 1);
      enemy.arrowRecoverable = false;
    }
    if (enemy.kind === 'scout') this.onSpawnAmmoPickup?.(enemy.position, 'pistols', 18);
    else if (enemy.kind === 'sniper') this.onSpawnAmmoPickup?.(enemy.position, 'bow', 3);
    else if (enemy.kind === 'breacher') this.onSpawnAmmoPickup?.(enemy.position, 'scattergun', 4);
    return true;
  }

  public executeBossFinisher(): boolean {
    const boss = this.enemies.find((e) => e.kind === 'sentinel' && e.state !== 'dead');
    if (!boss || !isBossFinisherReady(boss.hp, boss.maxHp, boss.state === 'stagger')) return false;
    boss.hp = 0;
    boss.state = 'dead';
    boss.deathTimer = 1.2;
    this.onEnemyDefeated?.(boss, 'combat');
    return true;
  }

  public pulseRingStun(zone: ZoneId): void {
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.zone !== zone) continue;
      e.state = 'stagger';
      e.stateTimer = e.kind === 'sentinel' ? 4.2 : 2.6;
      e.exposedVents = true;
      e.flashTimer = 0.16;
    }
  }

  public getBossDorsalAnchor(): {
    position: THREE.Vector3;
    grappleable: boolean;
    finisherReady: boolean;
  } | null {
    const boss = this.enemies.find((e) => e.kind === 'sentinel' && e.state !== 'dead');
    if (!boss || !boss.rig.dorsalAnchor) return null;
    boss.rig.dorsalAnchor.getWorldPosition(_dorsalWorldPos);
    const finisherReady = isBossFinisherReady(boss.hp, boss.maxHp, boss.state === 'stagger');
    const grappleable =
      finisherReady ||
      boss.exposedVents ||
      boss.state === 'windup' ||
      boss.state === 'attack' ||
      boss.phase >= 2;
    return { position: _dorsalWorldPos, grappleable, finisherReady };
  }

  public checkShieldBlock(enemy: EnemyEntity, shotOrigin: THREE.Vector3): boolean {
    if (enemy.kind !== 'breacher' || enemy.state === 'stagger' || enemy.state === 'dead') return false;
    const toShooterX = shotOrigin.x - enemy.position.x;
    const toShooterZ = shotOrigin.z - enemy.position.z;
    const len = Math.hypot(toShooterX, toShooterZ);
    if (len < 0.01) return false;
    const fwdX = -Math.sin(enemy.yaw);
    const fwdZ = -Math.cos(enemy.yaw);
    return (toShooterX * fwdX + toShooterZ * fwdZ) / len > 0.52;
  }

  public applyDamage(
    enemy: EnemyEntity,
    dmg: number,
    staggerAmt: number,
    source: 'combat' | 'trap' = 'combat',
    fromBow = false
  ): boolean {
    if (enemy.state === 'dead') return false;
    enemy.hp -= dmg;
    enemy.flashTimer = 0.08;
    enemy.stagger += staggerAmt;
    enemy.alerted = true;
    enemy.suspicion = 1;
    if (fromBow && enemy.kind !== 'sentinel') enemy.arrowRecoverable = true;

    const staggerThreshold = enemy.kind === 'sentinel' ? 115 : enemy.kind === 'breacher' ? 58 : 34;
    if (enemy.stagger >= staggerThreshold && enemy.state !== 'stagger') {
      enemy.stagger = 0;
      enemy.state = 'stagger';
      enemy.stateTimer = enemy.kind === 'sentinel' ? 3.6 : 1.8;
      enemy.exposedVents = true;
    }

    if (enemy.kind === 'sentinel') {
      const nextBreaks = getSentinelArmorBreakCount(enemy.hp, enemy.maxHp);
      const prevBreaks = enemy.armorBreaks ?? 0;
      if (nextBreaks > prevBreaks) {
        enemy.armorBreaks = nextBreaks;
        enemy.exposedVents = true;
        this.onBossArmorBreak?.(nextBreaks, enemy.position);
      }
      const nextPhase = getBossPhase(enemy.hp, enemy.maxHp);
      if (nextPhase > enemy.phase) {
        enemy.phase = nextPhase;
        enemy.exposedVents = true;
        enemy.state = 'stagger';
        enemy.stateTimer = 2.8;
        this.onBossPhaseChange?.(nextPhase);
      }
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.state = 'dead';
      enemy.deathTimer = 0.65;
      this.onEnemyDefeated?.(enemy, source);
      this.notifySound(enemy.position.x, enemy.position.z, 13, enemy.zone);
      if (enemy.arrowRecoverable) {
        this.onSpawnAmmoPickup?.(enemy.position, 'bow', 1);
        enemy.arrowRecoverable = false;
      }
      if (enemy.kind === 'scout') this.onSpawnAmmoPickup?.(enemy.position, 'pistols', 18);
      else if (enemy.kind === 'sniper') this.onSpawnAmmoPickup?.(enemy.position, 'bow', 3);
      else if (enemy.kind === 'breacher') this.onSpawnAmmoPickup?.(enemy.position, 'scattergun', 4);
      return true;
    }
    if (enemy.state === 'patrol' || enemy.state === 'investigate') enemy.state = 'chase';
    return false;
  }

  public staggerBossFromGrapple(): boolean {
    const boss = this.enemies.find((e) => e.kind === 'sentinel' && e.state !== 'dead');
    if (!boss) return false;
    boss.state = 'stagger';
    boss.stateTimer = 3.8;
    boss.exposedVents = true;
    boss.hp = Math.max(1, boss.hp - 48);
    boss.flashTimer = 0.14;
    return true;
  }

  private hasLineOfSight(enemy: EnemyEntity, playerPos: THREE.Vector3, physics: PhysicsWorld): boolean {
    const eyeY = enemy.position.y + (enemy.kind === 'sentinel' ? 4.2 : enemy.kind === 'wolf' ? 0.72 : 1.52);
    const tgtY = playerPos.y + 1.25;
    const dx = playerPos.x - enemy.position.x;
    const dy = tgtY - eyeY;
    const dz = playerPos.z - enemy.position.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.25) return true;
    const wallDist = physics.raycastWallDistance(
      enemy.position.x,
      eyeY,
      enemy.position.z,
      dx / dist,
      dy / dist,
      dz / dist,
      dist
    );
    return wallDist >= dist - 0.35;
  }

  private isInVisionCone(enemy: EnemyEntity, dx: number, dz: number): boolean {
    if (enemy.alerted || enemy.kind === 'sentinel') return true;
    const len = Math.hypot(dx, dz);
    if (len < 3.6) return true;
    const fwdX = -Math.sin(enemy.yaw);
    const fwdZ = -Math.cos(enemy.yaw);
    return (dx * fwdX + dz * fwdZ) / len >= Math.cos((110 * Math.PI) / 360);
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerInvuln: boolean,
    enemyDmgMult: number,
    currentZone: ZoneId,
    physics: PhysicsWorld,
    stealthCtx?: {
      crouching: boolean;
      inCover: boolean;
      darkness: boolean;
      cameraPos: THREE.Vector3;
      destructiblePillars?: DestructiblePillarDef[];
      gate1Open?: boolean;
      gate2Open?: boolean;
    }
  ): number {
    let combatLevel = 0;
    this.tokens.reset();
    for (const e of this.enemies) {
      if (
        e.state === 'windup' ||
        e.state === 'attack' ||
        e.state === 'charge' ||
        e.state === 'slam' ||
        e.state === 'sweep'
      ) {
        this.tokens.registerActive(e.kind);
      }
    }

    const nowSec = performance.now() * 0.001;

    for (const e of this.enemies) {
      if (e.state === 'dead') {
        (e.suspicionArc.material as THREE.MeshBasicMaterial).opacity = 0;
        e.suspicionArc.visible = false;
        e.telegraphRing.visible = false;
        if (e.sniperLaser) e.sniperLaser.visible = false;
        if (e.deathTimer > 0) {
          e.deathTimer -= dt;
          const t = Math.max(0, 1 - e.deathTimer / 0.65);
          const ease = t * t;
          e.mesh.rotation.x = ease * 1.48;
          e.mesh.position.y = e.position.y + ease * 0.14;
        }
        continue;
      }

      // Cull distant interior-occluded enemies behind closed Gate 1 / Gate 2
      const hideBehindGate1 = e.zone === 'zone2' && currentZone === 'zone1' && !(stealthCtx?.gate1Open ?? true);
      const hideBehindGate2 = e.zone === 'zone3' && currentZone !== 'zone3' && !(stealthCtx?.gate2Open ?? true);
      e.mesh.visible = !(hideBehindGate1 || hideBehindGate2);

      const baseSc = e.rig.baseScale ?? 1.0;
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        e.mesh.scale.setScalar(baseSc * 1.05);
        e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, -0.14, 18, dt);
        e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, (e.flankSide || 1) * 0.1, 18, dt);
      } else {
        e.mesh.scale.setScalar(baseSc);
        if (e.state !== 'stagger') {
          e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, 0, 12, dt);
          e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, 0, 12, dt);
        }
      }

      // Update Breacher shield fracture glow from accumulated stagger
      if (e.rig.shieldCrackMat) {
        const frac = e.state === 'stagger' ? 0.95 : Math.min(0.85, e.stagger / 58);
        e.rig.shieldCrackMat.opacity = frac;
      }

      // Tick burn damage-over-time from Fire Arrows
      if (e.burnTimer && e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        const dps = e.burnDps ?? 0;
        if (dps > 0) {
          e.hp -= dps * dt;
          if (Math.floor((e.burnTimer + dt) * 3) !== Math.floor(e.burnTimer * 3)) {
            e.flashTimer = Math.max(e.flashTimer, 0.05);
          }
          if (e.kind === 'sentinel') {
            const nextBreaks = getSentinelArmorBreakCount(e.hp, e.maxHp);
            const prevBreaks = e.armorBreaks ?? 0;
            if (nextBreaks > prevBreaks) {
              e.armorBreaks = nextBreaks;
              e.exposedVents = true;
              this.onBossArmorBreak?.(nextBreaks, e.position);
            }
          }
          if (e.hp <= 0) {
            this.applyDamage(e, 1, 0, 'combat');
            continue;
          }
        }
        if (e.burnTimer <= 0) e.burnDps = 0;
      }

      if (e.zone !== currentZone) {
        e.suspicionArc.visible = false;
        e.telegraphRing.visible = false;
        continue;
      }

      const dx = playerPos.x - e.position.x;
      const dz = playerPos.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const crouching = stealthCtx?.crouching ?? false;
      const inCover = stealthCtx?.inCover ?? false;
      const baseDetect = e.kind === 'sentinel' ? 32 : e.kind === 'sniper' ? 28 : 19;
      const detectRange = inCover && crouching ? baseDetect * 0.42 : crouching ? baseDetect * 0.68 : baseDetect;

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const ringMat = e.telegraphRing.material as THREE.MeshBasicMaterial;
      let movingSpeed = 0;

      if (e.kind !== 'sentinel') {
        const arcMat = e.suspicionArc.material as THREE.MeshBasicMaterial;
        if (e.suspicion > 0.05 && e.state !== 'chase' && e.state !== 'windup' && e.state !== 'attack') {
          arcMat.opacity = Math.min(0.9, e.suspicion * 1.25);
          e.suspicionArc.visible = true;
          if (e.suspicion > 0.72) arcMat.color.setHex(0xef4444);
          else if (e.suspicion > 0.35) arcMat.color.setHex(0xf59e0b);
          else arcMat.color.setHex(0xf8fafc);
          e.suspicionArc.scale.setScalar(0.85 + e.suspicion * 0.35);
          if (stealthCtx) e.suspicionArc.lookAt(stealthCtx.cameraPos);
        } else {
          arcMat.opacity = 0;
          e.suspicionArc.visible = false;
        }
      } else {
        e.suspicionArc.visible = false;
      }

      if (e.sniperLaser && e.state !== 'windup') e.sniperLaser.visible = false;
      if (e.kind === 'sentinel') updateSentinelVisuals(e, dt, nowSec);

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        e.mesh.rotation.x = Math.sin(e.stateTimer * 10) * 0.08;
        ringMat.opacity = 0.52;
        if (e.rig.leftArm) e.rig.leftArm.rotation.x = 0.55;
        if (e.rig.rightArm) e.rig.rightArm.rotation.x = -0.35;
        if (e.stateTimer <= 0) {
          e.mesh.rotation.x = 0;
          e.state = 'chase';
          if (e.kind === 'sentinel' && e.phase === 1) e.exposedVents = false;
        }
        continue;
      }

      if (e.state === 'patrol') {
        e.patrolAngle += dt * 0.55;
        const tx = e.homePos.x + Math.cos(e.patrolAngle) * 2.2;
        const tz = e.homePos.z + Math.sin(e.patrolAngle) * 1.6;
        const px = e.position.x;
        const pz = e.position.z;
        e.position.x = THREE.MathUtils.damp(e.position.x, tx, 2.2, dt);
        e.position.z = THREE.MathUtils.damp(e.position.z, tz, 2.2, dt);
        const mx = e.position.x - px;
        const mz = e.position.z - pz;
        movingSpeed = Math.hypot(mx, mz) / Math.max(0.001, dt);
        if (movingSpeed > 0.15) {
          e.yaw = Math.atan2(-mx, -mz);
          e.mesh.rotation.y = e.yaw;
        }
        ringMat.opacity = 0;

        if (dist < detectRange && this.isInVisionCone(e, dx, dz) && this.hasLineOfSight(e, playerPos, physics)) {
          if (e.kind === 'sentinel') {
            e.alerted = true;
            e.state = 'chase';
          } else {
            const fill = computeStealthFillRate({
              distance: dist,
              maxDetectRange: detectRange,
              crouching,
              inCover,
              darkness: stealthCtx?.darkness ?? false,
            });
            e.suspicion = Math.min(1, e.suspicion + dt * fill * 1.15);
            if (e.suspicion >= 1) {
              e.alerted = true;
              e.state = 'chase';
              this.onScoutAlert?.(e.position);
              this.notifySound(e.position.x, e.position.z, 12.0, currentZone);
            }
          }
        } else {
          e.suspicion = Math.max(0, e.suspicion - dt * 0.25);
        }
      } else if (e.state === 'investigate') {
        combatLevel = Math.max(combatLevel, 0.35);
        e.stateTimer -= dt;
        const tgt = e.investigatePos ?? e.homePos;
        const idx = tgt.x - e.position.x;
        const idz = tgt.z - e.position.z;
        const idist = Math.hypot(idx, idz);
        if (idist > 0.9) {
          const sp = 2.1;
          e.position.x += (idx / idist) * sp * dt;
          e.position.z += (idz / idist) * sp * dt;
          e.yaw = Math.atan2(-idx, -idz);
          e.mesh.rotation.y = e.yaw;
          movingSpeed = sp;
        } else {
          e.yaw += dt * 1.15;
          e.mesh.rotation.y = e.yaw;
        }
        if (dist < detectRange && this.isInVisionCone(e, dx, dz) && this.hasLineOfSight(e, playerPos, physics)) {
          e.suspicion = Math.min(1, e.suspicion + dt * 1.4);
          if (e.suspicion >= 1) {
            e.alerted = true;
            e.state = 'chase';
            this.onScoutAlert?.(e.position);
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.investigatePos = null;
          e.suspicion = 0;
        }
      } else if ((e.state === 'charge' || e.state === 'slam') && e.kind === 'sentinel') {
        combatLevel = 1.0;
        movingSpeed = stepSentinelSpecialState(
          e,
          dt,
          playerPos,
          playerInvuln,
          enemyDmgMult,
          currentZone,
          dist,
          stealthCtx?.destructiblePillars,
          {
            onPlayerHit: this.onPlayerHit,
            onPillarShatter: this.onPillarShatter,
            onCeilingDebris: this.onCeilingDebris,
            onShockwave: this.onShockwave,
          }
        );
      } else if (e.state === 'chase') {
        const canSee = this.hasLineOfSight(e, playerPos, physics);
        combatLevel = Math.max(combatLevel, e.kind === 'sentinel' ? 1.0 : 0.72);
        const targetYaw = Math.atan2(-dx, -dz);
        e.yaw = targetYaw;
        e.mesh.rotation.y = targetYaw;
        ringMat.opacity = 0;

        const preferredRange = e.kind === 'sniper' ? 15 : e.kind === 'scout' ? 8.5 : e.kind === 'sentinel' ? 6.5 : 2.2;
        const moveSpeed =
          e.kind === 'wolf' ? 5.8 : e.kind === 'sentinel' ? (e.phase === 3 ? 5.0 : e.phase === 2 ? 4.3 : 3.2) : 2.9;

        if (dist > preferredRange || !canSee) {
          e.position.x += (dx / Math.max(0.1, dist)) * moveSpeed * dt;
          e.position.z += (dz / Math.max(0.1, dist)) * moveSpeed * dt;
          movingSpeed = moveSpeed;
        } else if (e.kind === 'sniper' && dist < 8) {
          e.position.x -= (dx / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
          e.position.z -= (dz / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
          movingSpeed = moveSpeed * 0.8;
        } else if (e.kind === 'scout' || e.kind === 'wolf') {
          const strafe = e.kind === 'wolf' ? 2.8 : 2.1;
          e.position.x += (-dz / Math.max(0.1, dist)) * e.flankSide * strafe * dt;
          e.position.z += (dx / Math.max(0.1, dist)) * e.flankSide * strafe * dt;
          movingSpeed = strafe;
        }

        const attackRange = e.kind === 'sniper' ? 25 : e.kind === 'scout' ? 16 : e.kind === 'sentinel' ? 14.5 : 3.6;
        if (canSee && dist <= attackRange && e.attackCooldown <= 0 && this.tokens.canAcquire(e.kind)) {
          if (e.kind === 'sentinel') {
            this.onBossTelegraph?.();
            if (dist > 8.5) {
              e.state = 'charge';
              e.stateTimer = 1.15;
              const inv = 1 / Math.max(0.1, dist);
              e.chargeDirX = dx * inv;
              e.chargeDirZ = dz * inv;
            } else if (Math.random() < (e.phase === 3 ? 0.6 : 0.48)) {
              e.state = 'slam';
              e.stateTimer = 0.65;
            } else {
              e.state = 'windup';
              e.stateTimer = e.phase === 3 ? 0.55 : 0.72;
            }
          } else {
            e.state = 'windup';
            e.stateTimer = e.kind === 'sniper' ? 1.25 : 0.48;
            if (e.kind === 'sniper') this.onSniperGlint?.(e.position);
          }
          this.tokens.acquire(e.kind);
        }
      } else if (e.state === 'windup') {
        combatLevel = 1.0;
        e.stateTimer -= dt;
        e.yaw = Math.atan2(-dx, -dz);
        e.mesh.rotation.y = e.yaw;
        ringMat.opacity = 0.75;
        e.telegraphRing.scale.setScalar(0.85 + Math.sin(e.stateTimer * 22) * 0.12);
        if (e.sniperLaser) {
          e.sniperLaser.visible = true;
          e.sniperLaser.scale.z = Math.max(1, dist);
          (e.sniperLaser.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(e.stateTimer * 28) * 0.35;
        }
        if (e.kind === 'wolf' && e.rig.torso) {
          e.rig.torso.position.y = THREE.MathUtils.damp(e.rig.torso.position.y, 0.38, 12, dt);
          e.rig.torso.rotation.x = THREE.MathUtils.damp(e.rig.torso.rotation.x, -0.24, 12, dt);
        }
        if (e.rig.rightArm) e.rig.rightArm.rotation.x = THREE.MathUtils.damp(e.rig.rightArm.rotation.x, -1.25, 10, dt);
        if (e.rig.leftArm && e.kind === 'sentinel') {
          e.rig.leftArm.rotation.x = THREE.MathUtils.damp(e.rig.leftArm.rotation.x, -1.25, 10, dt);
        }

        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.22;
          if (e.sniperLaser) e.sniperLaser.visible = false;
          const canSee = this.hasLineOfSight(e, playerPos, physics);
          if (!playerInvuln && canSee) {
            const hitRange = e.kind === 'sentinel' ? 10.5 : e.kind === 'sniper' ? 28 : e.kind === 'scout' ? 17 : 3.6;
            if (dist <= hitRange) {
              const rawDmg = e.kind === 'sentinel' ? 24 : e.kind === 'sniper' ? 24 : e.kind === 'breacher' ? 16 : 12;
              this.onPlayerHit?.(Math.round(rawDmg * enemyDmgMult), e.position);
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        ringMat.opacity = 0.18;
        if (e.rig.rightArm) e.rig.rightArm.rotation.x = THREE.MathUtils.damp(e.rig.rightArm.rotation.x, 0.85, 18, dt);
        if (e.rig.leftArm && e.kind === 'sentinel') {
          e.rig.leftArm.rotation.x = THREE.MathUtils.damp(e.rig.leftArm.rotation.x, 0.85, 18, dt);
        }
        if (e.stateTimer <= 0) {
          e.state = 'chase';
          e.attackCooldown =
            e.kind === 'sentinel' ? (e.phase === 3 ? 1.15 : e.phase === 2 ? 1.55 : 2.2) : e.kind === 'wolf' ? 1.25 : 1.85;
        }
      }

      const col = physics.resolveActor(e.position, e.radius, e.height, -Math.sin(e.yaw), -Math.cos(e.yaw), false);
      e.position.y = Math.max(e.homePos.y, e.position.y);
      if (!col.grounded && e.position.y > e.homePos.y) e.position.y = e.homePos.y;

      if (movingSpeed > 0.2) {
        e.animPhase += dt * (e.kind === 'wolf' ? 12.5 : e.kind === 'sentinel' ? 3.8 : 7.5);
        const swing = Math.sin(e.animPhase) * (e.kind === 'wolf' ? 0.58 : e.kind === 'sentinel' ? 0.32 : 0.45);
        if (e.rig.leftLeg) e.rig.leftLeg.rotation.x = swing;
        if (e.rig.rightLeg) e.rig.rightLeg.rotation.x = -swing;
        if (e.rig.rearLeftLeg) e.rig.rearLeftLeg.rotation.x = -swing;
        if (e.rig.rearRightLeg) e.rig.rearRightLeg.rotation.x = swing;
        if (e.rig.tail) e.rig.tail.rotation.y = Math.sin(e.animPhase * 1.2) * 0.28;
        if (e.rig.tailTip) e.rig.tailTip.rotation.y = Math.sin(e.animPhase * 1.2 - 0.7) * 0.34;
        if (e.kind === 'wolf' && e.rig.torso) {
          e.rig.torso.rotation.x = Math.sin(e.animPhase) * 0.095;
          e.rig.torso.position.y = 0.58 + Math.abs(Math.sin(e.animPhase)) * 0.055;
        }
        if (e.rig.pistons) {
          for (const p of e.rig.pistons) {
            p.rod.position.y = p.baseY + Math.sin(e.animPhase + p.phaseOffset) * 0.22;
          }
        }
      } else {
        if (e.rig.leftLeg) e.rig.leftLeg.rotation.x *= 0.85;
        if (e.rig.rightLeg) e.rig.rightLeg.rotation.x *= 0.85;
        if (e.rig.rearLeftLeg) e.rig.rearLeftLeg.rotation.x *= 0.85;
        if (e.rig.rearRightLeg) e.rig.rearRightLeg.rotation.x *= 0.85;
        if (e.kind === 'wolf' && e.rig.torso) {
          const pant = 1 + Math.sin(nowSec * 5.2 + e.animPhase) * 0.032;
          e.rig.torso.scale.set(pant, 1, pant);
          e.rig.torso.rotation.x *= 0.85;
          e.rig.torso.position.y = THREE.MathUtils.damp(e.rig.torso.position.y, 0.58, 6, dt);
        }
      }

      if (e.kind === 'wolf' && e.rig.earL && e.rig.earR) {
        const targetEarX = e.state === 'windup' || e.state === 'attack' ? -0.92 : e.state === 'chase' ? -0.32 : 0.0;
        e.rig.earL.rotation.x = THREE.MathUtils.damp(e.rig.earL.rotation.x, targetEarX, 12, dt);
        e.rig.earR.rotation.x = THREE.MathUtils.damp(e.rig.earR.rotation.x, targetEarX, 12, dt);
      }

      e.telegraphRing.visible = ringMat.opacity > 0.01;
      e.mesh.position.copy(e.position);
    }

    return combatLevel;
  }

  public getThreatPips(
    playerPos: THREE.Vector3,
    cameraYaw: number,
    zone: ZoneId
  ): { id: string; angleRad: number; kind: 'enemy' | 'sniper' | 'boss' }[] {
    const out: { id: string; angleRad: number; kind: 'enemy' | 'sniper' | 'boss' }[] = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.state === 'dead' || e.zone !== zone) continue;
      if (e.kind !== 'sentinel' && e.suspicion < 0.35 && e.state !== 'chase' && e.state !== 'windup' && e.state !== 'attack') {
        continue;
      }
      const dx = e.position.x - playerPos.x;
      const dz = e.position.z - playerPos.z;
      let rel = Math.atan2(-dx, -dz) - cameraYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) < 0.62) continue;
      out.push({
        id: e.id,
        angleRad: rel,
        kind: e.kind === 'sentinel' ? 'boss' : e.kind === 'sniper' ? 'sniper' : 'enemy',
      });
      if (out.length >= 4) break;
    }
    return out;
  }

  public clear(): void {
    for (const e of this.enemies) {
      this.group.remove(e.mesh);
      e.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      });
    }
    this.enemies = [];
  }

  public dispose(): void {
    this.clear();
  }
}
