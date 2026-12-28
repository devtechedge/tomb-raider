import * as THREE from 'three';
import type { EnemyAIState, EnemyHudState, EnemyKind, ZoneId } from '../types';

export interface EnemyEntity {
  id: string;
  name: string;
  kind: EnemyKind;
  zone: ZoneId;
  mesh: THREE.Group;
  weakpointMesh: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  stagger: number;
  state: EnemyAIState;
  stateTimer: number;
  attackCooldown: number;
  flashTimer: number;
  deathTimer: number;
  phase: number;
  patrolAngle: number;
  radius: number;
  height: number;
  weakpointRadius: number;
  exposedVents: boolean;
}

function buildWolfMesh(): { group: THREE.Group; weakpoint: THREE.Mesh } {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b221c, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf4a238, emissive: 0xd67c22, emissiveIntensity: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 1.05), furMat);
  body.position.y = 0.56;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.46), darkMat);
  head.position.set(0, 0.72, -0.62);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.25), furMat);
  snout.position.set(0, 0.67, -0.88);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
  eyeL.position.set(-0.1, 0.76, -0.82);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;

  for (const [lx, lz] of [[-0.18, -0.35], [0.18, -0.35], [-0.18, 0.35], [0.18, 0.35]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.45, 0.11), darkMat);
    leg.position.set(lx, 0.22, lz);
    g.add(leg);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.45), furMat);
  tail.position.set(0, 0.64, 0.68);
  tail.rotation.x = 0.3;
  g.add(body, head, snout, eyeL, eyeR, tail);
  return { group: g, weakpoint: head };
}

function buildHumanMercMesh(kind: EnemyKind): { group: THREE.Group; weakpoint: THREE.Mesh } {
  const g = new THREE.Group();
  const suitColor = kind === 'breacher' ? 0x262d36 : kind === 'sniper' ? 0x3b352c : 0x2e2a29;
  const accentColor = kind === 'breacher' ? 0x8b4a33 : kind === 'sniper' ? 0xb08b46 : 0x725941;
  const suitMat = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.78, metalness: 0.18 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55, metalness: 0.35 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0xe68b3e, emissive: 0xc96920, emissiveIntensity: 0.75, roughness: 0.2 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.26), suitMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  const armor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.3), accentMat);
  armor.position.y = 1.24;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), suitMat);
  head.position.y = 1.62;
  head.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.04), visorMat);
  visor.position.set(0, 1.64, -0.125);

  const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.84, 0.16), suitMat);
  lLeg.position.set(-0.12, 0.42, 0);
  const rLeg = lLeg.clone();
  rLeg.position.x = 0.12;

  const gunMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, metalness: 0.82, roughness: 0.3 });
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, kind === 'sniper' ? 0.95 : 0.62), gunMat);
  rifle.position.set(0.26, 1.15, -0.35);

  g.add(torso, armor, head, visor, lLeg, rLeg, rifle);

  if (kind === 'breacher') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.15, 0.08), accentMat);
    shield.position.set(-0.28, 1.0, -0.28);
    g.add(shield);
  }
  return { group: g, weakpoint: head };
}

function buildBronzeSentinelMesh(): { group: THREE.Group; weakpoint: THREE.Mesh } {
  const g = new THREE.Group();
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x6f5a38, roughness: 0.42, metalness: 0.82 });
  const verdigrisMat = new THREE.MeshStandardMaterial({ color: 0x3b695e, roughness: 0.68, metalness: 0.45 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xff7b1f,
    emissiveIntensity: 1.6,
    roughness: 0.18,
    metalness: 0.35,
  });

  // Heavy articulated legs
  for (const sx of [-0.95, 0.95]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.7, 0.8), bronzeMat);
    thigh.position.set(sx, 2.0, 0);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 1.05), verdigrisMat);
    shin.position.set(sx, 0.7, 0.05);
    g.add(thigh, shin);
  }

  // Monumental hydraulic chest chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.35, 1.85), bronzeMat);
  chassis.position.set(0, 3.8, 0);
  chassis.castShadow = true;
  const pauldronsL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 1.45), verdigrisMat);
  pauldronsL.position.set(-1.8, 4.45, 0);
  const pauldronsR = pauldronsL.clone();
  pauldronsR.position.x = 1.8;

  // Astrolabe halo crown behind sentinel shoulders
  const crown = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.14, 10, 32), bronzeMat);
  crown.position.set(0, 5.2, 0.55);

  // Massive hydraulic arms
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.55, 0.86), bronzeMat);
  armL.position.set(-1.85, 2.75, -0.35);
  armL.castShadow = true;
  const armR = armL.clone();
  armR.position.x = 1.85;

  // Glowing thermal core weakpoint
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), coreMat);
  core.position.set(0, 3.9, -0.95);
  core.name = 'sentinelCore';

  g.add(chassis, pauldronsL, pauldronsR, crown, armL, armR, core);
  return { group: g, weakpoint: core };
}

export class EnemyManager {
  public enemies: EnemyEntity[] = [];
  private group = new THREE.Group();
  private activeAttackTokens = 0;
  private readonly maxAttackTokens = 3;

  public onPlayerHit?: (damage: number) => void;
  public onBossTelegraph?: () => void;
  public onEnemyDefeated?: (enemy: EnemyEntity) => void;

  constructor(scene: THREE.Scene) {
    this.group.name = 'EnemiesGroup';
    scene.add(this.group);
  }

  public spawnAll(enemyHpMult: number): void {
    this.clear();

    const makeRing = (radius: number, color: number) => {
      const geo = new THREE.RingGeometry(radius * 0.78, radius, 24);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      return new THREE.Mesh(geo, mat);
    };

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
      const built =
        kind === 'wolf'
          ? buildWolfMesh()
          : kind === 'sentinel'
          ? buildBronzeSentinelMesh()
          : buildHumanMercMesh(kind);

      const radius = kind === 'sentinel' ? 1.9 : kind === 'wolf' ? 0.55 : 0.45;
      const height = kind === 'sentinel' ? 5.6 : kind === 'wolf' ? 1.0 : 1.78;
      const wpRadius = kind === 'sentinel' ? 0.92 : kind === 'wolf' ? 0.34 : 0.28;
      const ring = makeRing(kind === 'sentinel' ? 4.2 : 1.1, kind === 'sentinel' ? 0xff5a2a : 0xff9a3c);
      ring.position.y = 0.06;
      built.group.add(ring);
      built.group.position.set(x, y, z);
      this.group.add(built.group);

      const maxHp = Math.round(baseHp * enemyHpMult);
      this.enemies.push({
        id,
        name,
        kind,
        zone,
        mesh: built.group,
        weakpointMesh: built.weakpoint,
        telegraphRing: ring,
        position: new THREE.Vector3(x, y, z),
        homePos: new THREE.Vector3(x, y, z),
        yaw: 0,
        hp: maxHp,
        maxHp,
        stagger: 0,
        state: 'patrol',
        stateTimer: 0,
        attackCooldown: 1.0 + Math.random() * 1.2,
        flashTimer: 0,
        deathTimer: 0,
        phase: 1,
        patrolAngle: Math.random() * Math.PI * 2,
        radius,
        height,
        weakpointRadius: wpRadius,
        exposedVents: false,
      });
    };

    // Zone 1 — two Obsidian Charter Scouts patrolling north courtyard
    addEnemy('scout_z1_1', 'Charter Scout', 'scout', 'zone1', -5.2, 0, -29.5, 68);
    addEnemy('scout_z1_2', 'Charter Scout', 'scout', 'zone1', 5.2, 0, -32.5, 68);

    // Zone 2 — Canyon Stalker Wolf + Armored Breacher + Sniper
    addEnemy('wolf_z2_1', 'Canyon Stalker', 'wolf', 'zone2', -12.5, -2.0, -72, 54);
    addEnemy('wolf_z2_2', 'Canyon Stalker', 'wolf', 'zone2', 12.5, -2.0, -70, 54);
    addEnemy('breacher_z2_1', 'Charter Breacher', 'breacher', 'zone2', 0, -2.0, -90, 118);
    addEnemy('sniper_z2_1', 'Charter Marksman', 'sniper', 'zone2', 13.5, -2.0, -88, 62);

    // Zone 3 — Boss: The Bronze Sentinel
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
    };
  }

  public getBossHpPct(): number {
    const boss = this.enemies.find((e) => e.kind === 'sentinel');
    if (!boss || boss.state === 'dead') return 0;
    return Math.round((Math.max(0, boss.hp) / boss.maxHp) * 100);
  }

  public applyDamage(enemy: EnemyEntity, dmg: number, staggerAmt: number): boolean {
    if (enemy.state === 'dead') return false;
    enemy.hp -= dmg;
    enemy.flashTimer = 0.08;
    enemy.stagger += staggerAmt;

    const staggerThreshold = enemy.kind === 'sentinel' ? 115 : enemy.kind === 'breacher' ? 58 : 34;
    if (enemy.stagger >= staggerThreshold && enemy.state !== 'stagger') {
      enemy.stagger = 0;
      enemy.state = 'stagger';
      enemy.stateTimer = enemy.kind === 'sentinel' ? 3.2 : 1.1;
      enemy.exposedVents = true;
    }

    if (enemy.kind === 'sentinel' && enemy.hp < enemy.maxHp * 0.5 && enemy.phase === 1) {
      enemy.phase = 2;
      enemy.exposedVents = true;
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.state = 'dead';
      enemy.deathTimer = 0.55;
      this.onEnemyDefeated?.(enemy);
      return true;
    }
    if (enemy.state === 'patrol') enemy.state = 'chase';
    return false;
  }

  public staggerBossFromGrapple(): void {
    const boss = this.enemies.find((e) => e.kind === 'sentinel' && e.state !== 'dead');
    if (!boss) return;
    boss.state = 'stagger';
    boss.stateTimer = 3.8;
    boss.exposedVents = true;
    boss.hp = Math.max(1, boss.hp - 48);
    boss.flashTimer = 0.14;
  }

  public update(dt: number, playerPos: THREE.Vector3, playerInvuln: boolean, enemyDmgMult: number, currentZone: ZoneId): number {
    let combatLevel = 0;
    this.activeAttackTokens = 0;
    for (const e of this.enemies) {
      if (e.state === 'windup' || e.state === 'attack') this.activeAttackTokens++;
    }

    for (const e of this.enemies) {
      if (e.state === 'dead') {
        if (e.deathTimer > 0) {
          e.deathTimer -= dt;
          const t = Math.max(0, 1 - e.deathTimer / 0.55);
          e.mesh.rotation.x = t * 1.45;
          e.mesh.position.y = e.homePos.y - t * 0.25;
        } else {
          e.mesh.visible = false;
        }
        continue;
      }

      // Flash decay on damage
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        e.mesh.scale.setScalar(1.04);
      } else {
        e.mesh.scale.setScalar(1.0);
      }

      // Only actively simulate enemies in the player's zone
      if (e.zone !== currentZone) continue;

      const dx = playerPos.x - e.position.x;
      const dz = playerPos.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const detectRange = e.kind === 'sentinel' ? 32 : e.kind === 'sniper' ? 28 : 19;

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const ringMat = e.telegraphRing.material as THREE.MeshBasicMaterial;

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        e.mesh.rotation.x = Math.sin(e.stateTimer * 10) * 0.08;
        ringMat.opacity = 0.45;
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
        e.position.x = THREE.MathUtils.damp(e.position.x, tx, 2.2, dt);
        e.position.z = THREE.MathUtils.damp(e.position.z, tz, 2.2, dt);
        ringMat.opacity = 0;
        if (dist < detectRange) {
          e.state = 'chase';
        }
      } else if (e.state === 'chase') {
        combatLevel = Math.max(combatLevel, e.kind === 'sentinel' ? 1.0 : 0.72);
        const targetYaw = Math.atan2(-dx, -dz);
        e.yaw = targetYaw;
        e.mesh.rotation.y = targetYaw;
        ringMat.opacity = 0;

        const preferredRange = e.kind === 'sniper' ? 15 : e.kind === 'scout' ? 8.5 : e.kind === 'sentinel' ? 6.5 : 2.2;
        const moveSpeed = e.kind === 'wolf' ? 5.6 : e.kind === 'sentinel' ? (e.phase === 2 ? 4.4 : 3.2) : 2.8;

        if (dist > preferredRange) {
          e.position.x += (dx / Math.max(0.1, dist)) * moveSpeed * dt;
          e.position.z += (dz / Math.max(0.1, dist)) * moveSpeed * dt;
        } else if (e.kind === 'sniper' && dist < 8) {
          // Kiter retreat policy
          e.position.x -= (dx / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
          e.position.z -= (dz / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
        } else if (e.kind === 'scout') {
          // Orbit flank policy
          e.position.x += (-dz / Math.max(0.1, dist)) * 1.7 * dt;
          e.position.z += (dx / Math.max(0.1, dist)) * 1.7 * dt;
        }

        const attackRange = e.kind === 'sniper' ? 24 : e.kind === 'scout' ? 15 : e.kind === 'sentinel' ? 9.5 : 3.4;
        if (dist <= attackRange && e.attackCooldown <= 0 && this.activeAttackTokens < this.maxAttackTokens) {
          e.state = 'windup';
          e.stateTimer = e.kind === 'sentinel' ? 0.72 : e.kind === 'sniper' ? 0.65 : 0.45;
          this.activeAttackTokens++;
          if (e.kind === 'sentinel') this.onBossTelegraph?.();
        }
      } else if (e.state === 'windup') {
        combatLevel = 1.0;
        e.stateTimer -= dt;
        e.yaw = Math.atan2(-dx, -dz);
        e.mesh.rotation.y = e.yaw;
        ringMat.opacity = 0.75;
        e.telegraphRing.scale.setScalar(0.85 + Math.sin(e.stateTimer * 22) * 0.12);
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.18;
          if (!playerInvuln) {
            const hitRange = e.kind === 'sentinel' ? 10.5 : e.kind === 'sniper' ? 28 : e.kind === 'scout' ? 17 : 3.6;
            if (dist <= hitRange) {
              const rawDmg = e.kind === 'sentinel' ? 24 : e.kind === 'sniper' ? 18 : e.kind === 'breacher' ? 16 : 12;
              this.onPlayerHit?.(Math.round(rawDmg * enemyDmgMult));
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        ringMat.opacity = 0.18;
        if (e.stateTimer <= 0) {
          e.state = 'chase';
          e.attackCooldown = e.kind === 'sentinel' ? (e.phase === 2 ? 1.65 : 2.3) : e.kind === 'wolf' ? 1.3 : 1.9;
        }
      }

      e.mesh.position.copy(e.position);
    }

    return combatLevel;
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
