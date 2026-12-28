import * as THREE from 'three';
import type { ProceduralTextureSet } from '../rendering/TextureFactory';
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

function addContactShadow(parent: THREE.Group, tex: THREE.Texture | undefined, radius: number, opacity = 0.58): void {
  if (!tex) return;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.02;
  m.renderOrder = 1;
  parent.add(m);
}

function buildWolfMesh(textures?: ProceduralTextureSet): { group: THREE.Group; weakpoint: THREE.Mesh } {
  const g = new THREE.Group();
  addContactShadow(g, textures?.contactShadow, 0.72, 0.52);

  const furMat = new THREE.MeshStandardMaterial({
    color: 0x5c4738,
    normalMap: textures?.fabric.normalMap,
    roughness: 0.92,
  });
  const darkFurMat = new THREE.MeshStandardMaterial({
    color: 0x2b221c,
    normalMap: textures?.fabric.normalMap,
    roughness: 0.94,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xf4a238,
    emissive: 0xd67c22,
    emissiveIntensity: 0.95,
  });

  // Contoured ribcage + tapered hindquarters
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.62, 6, 10), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.58, 0.02);
  torso.castShadow = true;

  // Layered shoulder ruff
  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), darkFurMat);
  ruff.scale.set(1.05, 0.95, 0.9);
  ruff.position.set(0, 0.66, -0.34);
  ruff.castShadow = true;

  // Sculpted neck, skull, tapered snout, nose & pointed ears
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.34, 8), furMat);
  neck.rotation.x = 0.68;
  neck.position.set(0, 0.71, -0.46);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.36), darkFurMat);
  head.position.set(0, 0.78, -0.66);
  head.castShadow = true;
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), furMat);
  snout.rotation.x = -Math.PI / 2;
  snout.position.set(0, 0.74, -0.94);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.25 }));
  nose.position.set(0, 0.74, -1.1);

  for (const sx of [-0.095, 0.095]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), darkFurMat);
    ear.position.set(sx, 0.95, -0.62);
    ear.rotation.z = sx > 0 ? -0.18 : 0.18;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eye.position.set(sx * 0.95, 0.82, -0.82);
    g.add(ear, eye);
  }

  // Articulated legs with upper haunches and lower paws
  for (const [lx, lz, isRear] of [
    [-0.17, -0.34, false],
    [0.17, -0.34, false],
    [-0.18, 0.34, true],
    [0.18, 0.34, true],
  ] as [number, number, boolean][]) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(isRear ? 0.075 : 0.06, 0.22, 4, 8), furMat);
    upper.position.set(lx, 0.42, lz);
    upper.rotation.x = isRear ? -0.22 : 0.1;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.28, 7), darkFurMat);
    lower.position.set(lx, 0.16, lz + (isRear ? 0.06 : -0.02));
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.12), darkFurMat);
    paw.position.set(lx, 0.025, lz + (isRear ? 0.03 : -0.05));
    g.add(upper, lower, paw);
  }

  // Bushy angled tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.56, 7), darkFurMat);
  tail.rotation.x = Math.PI * 0.66;
  tail.position.set(0, 0.64, 0.72);

  g.add(torso, ruff, neck, head, snout, nose, tail);
  return { group: g, weakpoint: head };
}

function buildHumanMercMesh(kind: EnemyKind, textures?: ProceduralTextureSet): { group: THREE.Group; weakpoint: THREE.Mesh } {
  const g = new THREE.Group();
  addContactShadow(g, textures?.contactShadow, 0.55, 0.56);

  const suitColor = kind === 'breacher' ? 0x262d36 : kind === 'sniper' ? 0x3b352c : 0x2e2a29;
  const accentColor = kind === 'breacher' ? 0x7c3e2a : kind === 'sniper' ? 0x9c793b : 0x624d38;
  const suitMat = new THREE.MeshStandardMaterial({
    color: suitColor,
    normalMap: textures?.fabric.normalMap,
    roughnessMap: textures?.fabric.roughnessMap,
    roughness: 0.86,
    metalness: 0.1,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    normalMap: textures?.leather.normalMap,
    roughness: 0.58,
    metalness: 0.32,
  });
  const gearMat = new THREE.MeshStandardMaterial({
    color: 0x1d2024,
    roughness: 0.5,
    metalness: 0.65,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xe68b3e,
    emissive: 0xc96920,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.4,
  });

  // Grounded legs, kneepads & treaded combat boots
  for (const sx of [-0.13, 0.13]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.56, 4, 8), suitMat);
    leg.position.set(sx, 0.48, 0);
    leg.castShadow = true;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.06), gearMat);
    knee.position.set(sx, 0.46, -0.09);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.24), gearMat);
    boot.position.set(sx, 0.06, -0.04);
    g.add(leg, knee, boot);
  }

  // Torso, tactical plate carrier rig, utility belt & shoulder pauldrons
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 10), suitMat);
  torso.scale.set(1.12, 1.0, 0.72);
  torso.position.y = 1.16;
  torso.castShadow = true;

  const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.28), plateMat);
  carrier.position.y = 1.22;
  carrier.castShadow = true;

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.18), gearMat);
  pack.position.set(0, 1.22, 0.2);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.29), gearMat);
  belt.position.y = 0.94;

  // Arms
  for (const sx of [-0.26, 0.26]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), plateMat);
    pauldron.position.set(sx, 1.38, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.36, 4, 8), suitMat);
    arm.position.set(sx * 1.04, 1.14, sx > 0 ? -0.1 : -0.04);
    arm.rotation.x = sx > 0 ? 0.85 : 0.45;
    g.add(pauldron, arm);
  }

  // Beveled tactical helmet, chinstrap, comms antenna & illuminated amber visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), gearMat);
  head.scale.set(0.95, 1.08, 1.02);
  head.position.y = 1.62;
  head.castShadow = true;
  const helmetRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 14), plateMat);
  helmetRim.rotation.x = Math.PI / 2;
  helmetRim.position.set(0, 1.63, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.06), visorMat);
  visor.position.set(0, 1.62, -0.13);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.28, 5), gearMat);
  antenna.position.set(-0.13, 1.78, 0.06);

  // Detailed rifle + optic scope (for sniper/scout)
  const rifleLen = kind === 'sniper' ? 1.05 : 0.66;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.095, rifleLen), gearMat);
  rifle.position.set(0.24, 1.15, -0.36);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, rifleLen * 0.65, 6), gearMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0.24, 1.17, -0.36 - rifleLen * 0.55);
  g.add(torso, carrier, pack, belt, head, helmetRim, visor, antenna, rifle, barrel);

  if (kind === 'sniper') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.26, 8), gearMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0.24, 1.24, -0.38);
    g.add(scope);
  }

  if (kind === 'breacher') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.22, 0.08), plateMat);
    shield.position.set(-0.3, 1.0, -0.3);
    shield.castShadow = true;
    const shieldFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.26, 0.05), gearMat);
    shieldFrame.position.set(-0.3, 1.0, -0.28);
    const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.11), visorMat);
    viewport.position.set(-0.3, 1.38, -0.31);
    g.add(shield, shieldFrame, viewport);
  }

  return { group: g, weakpoint: head };
}

function buildBronzeSentinelMesh(textures?: ProceduralTextureSet): { group: THREE.Group; weakpoint: THREE.Mesh } {
  const g = new THREE.Group();
  addContactShadow(g, textures?.contactShadow, 2.8, 0.68);

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: textures ? 0xffffff : 0x6f5a38,
    map: textures?.verdigrisBronze.map,
    normalMap: textures?.verdigrisBronze.normalMap,
    roughnessMap: textures?.verdigrisBronze.roughnessMap,
    roughness: 0.48,
    metalness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: textures ? 0xffffff : 0xb8944f,
    map: textures?.polishedBrass.map,
    normalMap: textures?.polishedBrass.normalMap,
    roughness: 0.28,
    metalness: 0.92,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.42,
    metalness: 0.88,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffc05e,
    emissive: 0xff6e18,
    emissiveIntensity: 1.8,
    roughness: 0.16,
    metalness: 0.3,
  });

  // Monumental hydraulic legs with ankle pistons & flared greaves
  for (const sx of [-0.98, 0.98]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 1.48), ironMat);
    foot.position.set(sx, 0.18, -0.06);
    foot.castShadow = true;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.45, 1.04), bronzeMat);
    shin.position.set(sx, 1.02, 0.04);
    shin.castShadow = true;
    const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.96, 8), brassMat);
    kneeCap.rotation.z = Math.PI / 2;
    kneeCap.position.set(sx, 1.75, -0.15);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.65, 0.86), bronzeMat);
    thigh.position.set(sx, 2.38, 0);
    thigh.castShadow = true;
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 8), ironMat);
    piston.position.set(sx * 1.15, 1.8, 0.48);
    g.add(foot, shin, kneeCap, thigh, piston);
  }

  // Pelvis waist gear housing
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.72, 10), ironMat);
  waist.position.set(0, 3.05, 0);

  // Monumental hydraulic chest chassis & riveted dorsal plates
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.35, 1.9), bronzeMat);
  chassis.position.set(0, 4.15, 0);
  chassis.castShadow = true;

  const breastTrim = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.28, 2.04), brassMat);
  breastTrim.position.set(0, 5.15, 0);
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.95, 0.75), ironMat);
  backPack.position.set(0, 4.35, 1.1);

  // Twin shoulder exhaust chimneys
  for (const sx of [-0.72, 0.72]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.45, 8), ironMat);
    stack.position.set(sx, 5.65, 1.12);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 12), brassMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(sx, 6.38, 1.12);
    g.add(stack, lip);
  }

  // Massive domed pauldrons
  for (const sx of [-1.85, 1.85]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.88, 10, 8), bronzeMat);
    pauldron.scale.set(1.05, 0.85, 1.18);
    pauldron.position.set(sx, 4.95, 0);
    pauldron.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 6, 16), brassMat);
    band.rotation.y = Math.PI / 2;
    band.position.set(sx, 4.88, 0);
    g.add(pauldron, band);
  }

  // Spoked Astrolabe halo crown behind sentinel shoulders
  const crownOuter = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.14, 10, 32), brassMat);
  crownOuter.position.set(0, 5.55, 0.65);
  const crownInner = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.08, 8, 24), bronzeMat);
  crownInner.position.set(0, 5.55, 0.65);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.08), brassMat);
    spoke.rotation.z = a;
    spoke.position.set(Math.sin(a) * 0.9, 5.55 - Math.cos(a) * 0.9, 0.65);
    g.add(spoke);
  }

  // Armored head visor turret
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.72, 8), ironMat);
  head.position.set(0, 5.65, -0.2);
  const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.25), coreMat);
  eyeSlit.position.set(0, 5.68, -0.58);

  // Twin hydraulic pile-driver arms & fists
  for (const sx of [-1.92, 1.92]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.25, 0.88), bronzeMat);
    arm.position.set(sx, 3.25, -0.25);
    arm.castShadow = true;
    const fist = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 1.12), brassMat);
    fist.position.set(sx, 1.85, -0.42);
    fist.castShadow = true;
    g.add(arm, fist);
  }

  // Glowing thermal core weakpoint framed by brass cooling louver slats
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1), coreMat);
  core.position.set(0, 4.18, -1.02);
  core.name = 'sentinelCore';
  const coreFrame = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.11, 8, 20), brassMat);
  coreFrame.position.set(0, 4.18, -0.96);

  g.add(waist, chassis, breastTrim, backPack, crownOuter, crownInner, head, eyeSlit, core, coreFrame);
  return { group: g, weakpoint: core };
}

export class EnemyManager {
  public enemies: EnemyEntity[] = [];
  private group = new THREE.Group();
  private activeAttackTokens = 0;
  private readonly maxAttackTokens = 3;
  private textures?: ProceduralTextureSet;

  public onPlayerHit?: (damage: number) => void;
  public onBossTelegraph?: () => void;
  public onEnemyDefeated?: (enemy: EnemyEntity) => void;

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
          ? buildWolfMesh(this.textures)
          : kind === 'sentinel'
          ? buildBronzeSentinelMesh(this.textures)
          : buildHumanMercMesh(kind, this.textures);

      const radius = kind === 'sentinel' ? 1.9 : kind === 'wolf' ? 0.55 : 0.45;
      const height = kind === 'sentinel' ? 5.8 : kind === 'wolf' ? 1.0 : 1.78;
      const wpRadius = kind === 'sentinel' ? 0.92 : kind === 'wolf' ? 0.34 : 0.28;
      const ring = makeRing(kind === 'sentinel' ? 4.4 : 1.15, kind === 'sentinel' ? 0xff5a2a : 0xff9a3c);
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

    // Zone 2 — Canyon Stalker Wolves + Armored Breacher + Sniper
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
          e.position.x -= (dx / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
          e.position.z -= (dz / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
        } else if (e.kind === 'scout') {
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
