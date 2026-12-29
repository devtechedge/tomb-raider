import * as THREE from 'three';
import type { PhysicsWorld } from '../core/Physics';
import type { ProceduralTextureSet } from '../rendering/TextureFactory';
import type { EnemyAIState, EnemyHudState, EnemyKind, WeaponId, ZoneId } from '../types';

export interface EnemyRigRefs {
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  rearLeftLeg?: THREE.Object3D;
  rearRightLeg?: THREE.Object3D;
  tail?: THREE.Object3D;
  dorsalAnchor?: THREE.Object3D;
  coreMat?: THREE.MeshStandardMaterial;
}

export interface EnemyEntity {
  id: string;
  name: string;
  kind: EnemyKind;
  zone: ZoneId;
  mesh: THREE.Group;
  rig: EnemyRigRefs;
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
  animPhase: number;
  alerted: boolean;
  radius: number;
  height: number;
  weakpointRadius: number;
  exposedVents: boolean;
}

const _dorsalWorldPos = new THREE.Vector3();

function addContactShadow(
  parent: THREE.Group,
  tex: THREE.Texture | undefined,
  radius: number,
  opacity = 0.58
): void {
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

function buildWolfMesh(textures?: ProceduralTextureSet): {
  group: THREE.Group;
  weakpoint: THREE.Mesh;
  rig: EnemyRigRefs;
} {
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

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.62, 6, 10), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.58, 0.02);
  torso.castShadow = true;

  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), darkFurMat);
  ruff.scale.set(1.05, 0.95, 0.9);
  ruff.position.set(0, 0.66, -0.34);
  ruff.castShadow = true;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.34, 8), furMat);
  neck.rotation.x = 0.68;
  neck.position.set(0, 0.71, -0.46);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.36), darkFurMat);
  head.position.set(0, 0.78, -0.66);
  head.castShadow = true;
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), furMat);
  snout.rotation.x = -Math.PI / 2;
  snout.position.set(0, 0.74, -0.94);
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.25 })
  );
  nose.position.set(0, 0.74, -1.1);

  for (const sx of [-0.095, 0.095]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), darkFurMat);
    ear.position.set(sx, 0.95, -0.62);
    ear.rotation.z = sx > 0 ? -0.18 : 0.18;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eye.position.set(sx * 0.95, 0.82, -0.82);
    g.add(ear, eye);
  }

  const makeLeg = (lx: number, lz: number, isRear: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.52, lz);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(isRear ? 0.075 : 0.06, 0.22, 4, 8),
      furMat
    );
    upper.position.set(0, -0.1, 0);
    upper.rotation.x = isRear ? -0.22 : 0.1;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.28, 7), darkFurMat);
    lower.position.set(0, -0.34, isRear ? 0.06 : -0.02);
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.12), darkFurMat);
    paw.position.set(0, -0.49, isRear ? 0.03 : -0.05);
    pivot.add(upper, lower, paw);
    g.add(pivot);
    return pivot;
  };

  const leftLeg = makeLeg(-0.17, -0.34, false);
  const rightLeg = makeLeg(0.17, -0.34, false);
  const rearLeftLeg = makeLeg(-0.18, 0.34, true);
  const rearRightLeg = makeLeg(0.18, 0.34, true);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.56, 7), darkFurMat);
  tail.rotation.x = Math.PI * 0.66;
  tail.position.set(0, 0.64, 0.72);

  g.add(torso, ruff, neck, head, snout, nose, tail);
  return {
    group: g,
    weakpoint: head,
    rig: { leftLeg, rightLeg, rearLeftLeg, rearRightLeg, tail },
  };
}

function buildHumanMercMesh(
  kind: EnemyKind,
  textures?: ProceduralTextureSet
): { group: THREE.Group; weakpoint: THREE.Mesh; rig: EnemyRigRefs } {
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

  const makeLeg = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.88, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.56, 4, 8), suitMat);
    leg.position.set(0, -0.4, 0);
    leg.castShadow = true;
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.06), gearMat);
    knee.position.set(0, -0.42, -0.09);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.24), gearMat);
    boot.position.set(0, -0.82, -0.04);
    pivot.add(leg, knee, boot);
    g.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);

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

  const makeArm = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.38, 0);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), plateMat);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.36, 4, 8), suitMat);
    arm.position.set(0, -0.24, sx > 0 ? -0.1 : -0.04);
    arm.rotation.x = sx > 0 ? 0.85 : 0.45;
    pivot.add(pauldron, arm);
    g.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.26);
  const rightArm = makeArm(0.26);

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

  // Rifle mounted in rightArm pivot so it moves naturally during recoil/aim
  const rifleLen = kind === 'sniper' ? 1.05 : 0.66;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.095, rifleLen), gearMat);
  rifle.position.set(0, -0.23, -0.36);
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, rifleLen * 0.65, 6),
    gearMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.21, -0.36 - rifleLen * 0.55);
  rightArm.add(rifle, barrel);

  if (kind === 'sniper') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.26, 8), gearMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, -0.14, -0.38);
    rightArm.add(scope);
  }

  if (kind === 'breacher') {
    // Ballistic shield anchored to left arm facing forward (-Z)
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.24, 0.08), plateMat);
    shield.position.set(-0.04, -0.34, -0.32);
    shield.castShadow = true;
    const shieldFrame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.28, 0.05), gearMat);
    shieldFrame.position.set(-0.04, -0.34, -0.3);
    const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.11), visorMat);
    viewport.position.set(-0.04, 0.04, -0.33);
    leftArm.add(shield, shieldFrame, viewport);
  }

  g.add(torso, carrier, pack, belt, head, helmetRim, visor, antenna);
  return { group: g, weakpoint: head, rig: { leftLeg, rightLeg, leftArm, rightArm } };
}

function buildBronzeSentinelMesh(textures?: ProceduralTextureSet): {
  group: THREE.Group;
  weakpoint: THREE.Mesh;
  rig: EnemyRigRefs;
} {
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
    emissiveIntensity: 1.5,
    roughness: 0.16,
    metalness: 0.3,
  });

  const makeLeg = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 2.9, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.65, 0.86), bronzeMat);
    thigh.position.set(0, -0.52, 0);
    thigh.castShadow = true;
    const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.96, 8), brassMat);
    kneeCap.rotation.z = Math.PI / 2;
    kneeCap.position.set(0, -1.15, -0.15);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.45, 1.04), bronzeMat);
    shin.position.set(0, -1.88, 0.04);
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 1.48), ironMat);
    foot.position.set(0, -2.72, -0.06);
    foot.castShadow = true;
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 8), ironMat);
    piston.position.set(sx > 0 ? 0.15 : -0.15, -1.1, 0.48);
    pivot.add(thigh, kneeCap, shin, foot, piston);
    g.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.98);
  const rightLeg = makeLeg(0.98);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.72, 10), ironMat);
  waist.position.set(0, 3.05, 0);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.35, 1.9), bronzeMat);
  chassis.position.set(0, 4.15, 0);
  chassis.castShadow = true;

  const breastTrim = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.28, 2.04), brassMat);
  breastTrim.position.set(0, 5.15, 0);
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.95, 0.75), ironMat);
  backPack.position.set(0, 4.35, 1.1);

  // Dorsal magnetic grapple anchor ring mounted directly on back housing!
  const dorsalAnchor = new THREE.Group();
  dorsalAnchor.position.set(0, 5.55, 1.45);
  const dRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.085, 8, 20),
    new THREE.MeshStandardMaterial({
      color: 0xffd066,
      emissive: 0xff9224,
      emissiveIntensity: 0.9,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  dorsalAnchor.add(dRing);
  g.add(dorsalAnchor);

  for (const sx of [-0.72, 0.72]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.45, 8), ironMat);
    stack.position.set(sx, 5.65, 1.12);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 12), brassMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(sx, 6.38, 1.12);
    g.add(stack, lip);
  }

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

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.72, 8), ironMat);
  head.position.set(0, 5.65, -0.2);
  const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.25), coreMat);
  eyeSlit.position.set(0, 5.68, -0.58);

  const makeArm = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 4.65, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.25, 0.88), bronzeMat);
    arm.position.set(0, -1.4, -0.25);
    arm.castShadow = true;
    const fist = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 1.12), brassMat);
    fist.position.set(0, -2.8, -0.42);
    fist.castShadow = true;
    pivot.add(arm, fist);
    g.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1.92);
  const rightArm = makeArm(1.92);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1), coreMat);
  core.position.set(0, 4.18, -1.02);
  core.name = 'sentinelCore';
  const coreFrame = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.11, 8, 20), brassMat);
  coreFrame.position.set(0, 4.18, -0.96);

  g.add(waist, chassis, breastTrim, backPack, crownOuter, crownInner, head, eyeSlit, core, coreFrame);
  return {
    group: g,
    weakpoint: core,
    rig: { leftLeg, rightLeg, leftArm, rightArm, dorsalAnchor, coreMat },
  };
}

export class EnemyManager {
  public enemies: EnemyEntity[] = [];
  private group = new THREE.Group();
  private activeAttackTokens = 0;
  private readonly maxAttackTokens = 3;
  private textures?: ProceduralTextureSet;

  public onPlayerHit?: (damage: number, sourcePos: THREE.Vector3) => void;
  public onBossTelegraph?: () => void;
  public onEnemyDefeated?: (enemy: EnemyEntity) => void;
  public onSpawnAmmoPickup?: (pos: THREE.Vector3, weapon: WeaponId, amount: number) => void;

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
      const ring = makeRing(
        kind === 'sentinel' ? 4.4 : 1.15,
        kind === 'sentinel' ? 0xff5a2a : 0xff9a3c
      );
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
        rig: built.rig,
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
        animPhase: Math.random() * Math.PI * 2,
        alerted: false,
        radius,
        height,
        weakpointRadius: wpRadius,
        exposedVents: false,
      });
    };

    // Zone 1 — Obsidian Charter Scouts patrolling north courtyard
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

  public getBossDorsalAnchor(): {
    position: THREE.Vector3;
    grappleable: boolean;
  } | null {
    const boss = this.enemies.find((e) => e.kind === 'sentinel' && e.state !== 'dead');
    if (!boss || !boss.rig.dorsalAnchor) return null;
    boss.rig.dorsalAnchor.getWorldPosition(_dorsalWorldPos);
    const grappleable =
      boss.exposedVents ||
      boss.state === 'windup' ||
      boss.state === 'attack' ||
      boss.phase === 2;
    return { position: _dorsalWorldPos.clone(), grappleable };
  }

  /**
   * Returns true if a live, non-staggered Breacher blocks a shot from `shotOrigin` with his ballistic shield.
   */
  public checkShieldBlock(enemy: EnemyEntity, shotOrigin: THREE.Vector3): boolean {
    if (enemy.kind !== 'breacher' || enemy.state === 'stagger' || enemy.state === 'dead') {
      return false;
    }
    const toShooterX = shotOrigin.x - enemy.position.x;
    const toShooterZ = shotOrigin.z - enemy.position.z;
    const len = Math.hypot(toShooterX, toShooterZ);
    if (len < 0.01) return false;
    const fwdX = -Math.sin(enemy.yaw);
    const fwdZ = -Math.cos(enemy.yaw);
    const dot = (toShooterX * fwdX + toShooterZ * fwdZ) / len;
    return dot > 0.52; // ~117° frontal ballistic shield coverage
  }

  public applyDamage(enemy: EnemyEntity, dmg: number, staggerAmt: number): boolean {
    if (enemy.state === 'dead') return false;
    enemy.hp -= dmg;
    enemy.flashTimer = 0.08;
    enemy.stagger += staggerAmt;
    enemy.alerted = true;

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
      enemy.deathTimer = 0.65;
      this.onEnemyDefeated?.(enemy);

      // Mercenaries drop useful reserve ammo pickups / arrow quivers
      if (enemy.kind === 'scout') {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'pistols', 24);
      } else if (enemy.kind === 'sniper') {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'bow', 6);
      } else if (enemy.kind === 'breacher') {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'scattergun', 6);
      }
      return true;
    }
    if (enemy.state === 'patrol') enemy.state = 'chase';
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

  private hasLineOfSight(
    enemy: EnemyEntity,
    playerPos: THREE.Vector3,
    physics: PhysicsWorld
  ): boolean {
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
    if (len < 3.6) return true; // hearing proximity
    const fwdX = -Math.sin(enemy.yaw);
    const fwdZ = -Math.cos(enemy.yaw);
    const dot = (dx * fwdX + dz * fwdZ) / len;
    return dot >= Math.cos((110 * Math.PI) / 360); // ~110° horizontal cone
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerInvuln: boolean,
    enemyDmgMult: number,
    currentZone: ZoneId,
    physics: PhysicsWorld
  ): number {
    let combatLevel = 0;
    this.activeAttackTokens = 0;
    for (const e of this.enemies) {
      if (e.state === 'windup' || e.state === 'attack') this.activeAttackTokens++;
    }

    for (const e of this.enemies) {
      if (e.state === 'dead') {
        if (e.deathTimer > 0) {
          e.deathTimer -= dt;
          const t = Math.max(0, 1 - e.deathTimer / 0.65);
          const ease = t * t;
          e.mesh.rotation.x = ease * 1.48;
          e.mesh.position.y = e.position.y + ease * 0.14;
        }
        continue;
      }

      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        e.mesh.scale.setScalar(1.04);
      } else {
        e.mesh.scale.setScalar(1.0);
      }

      if (e.zone !== currentZone) continue;

      const dx = playerPos.x - e.position.x;
      const dz = playerPos.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const detectRange = e.kind === 'sentinel' ? 32 : e.kind === 'sniper' ? 28 : 19;

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const ringMat = e.telegraphRing.material as THREE.MeshBasicMaterial;
      let movingSpeed = 0;

      // Pulse boss thermal core glow when vents exposed
      if (e.kind === 'sentinel' && e.rig.coreMat) {
        const pulse = e.exposedVents || e.state === 'stagger' ? 2.4 + Math.sin(performance.now() * 0.015) * 0.8 : 0.6;
        e.rig.coreMat.emissiveIntensity = pulse;
      }

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        e.mesh.rotation.x = Math.sin(e.stateTimer * 10) * 0.08;
        ringMat.opacity = 0.45;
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

        if (
          dist < detectRange &&
          this.isInVisionCone(e, dx, dz) &&
          this.hasLineOfSight(e, playerPos, physics)
        ) {
          e.alerted = true;
          e.state = 'chase';
        }
      } else if (e.state === 'chase') {
        const canSee = this.hasLineOfSight(e, playerPos, physics);
        combatLevel = Math.max(combatLevel, e.kind === 'sentinel' ? 1.0 : 0.72);
        const targetYaw = Math.atan2(-dx, -dz);
        e.yaw = targetYaw;
        e.mesh.rotation.y = targetYaw;
        ringMat.opacity = 0;

        const preferredRange =
          e.kind === 'sniper' ? 15 : e.kind === 'scout' ? 8.5 : e.kind === 'sentinel' ? 6.5 : 2.2;
        const moveSpeed =
          e.kind === 'wolf' ? 5.6 : e.kind === 'sentinel' ? (e.phase === 2 ? 4.4 : 3.2) : 2.8;

        if (dist > preferredRange || !canSee) {
          e.position.x += (dx / Math.max(0.1, dist)) * moveSpeed * dt;
          e.position.z += (dz / Math.max(0.1, dist)) * moveSpeed * dt;
          movingSpeed = moveSpeed;
        } else if (e.kind === 'sniper' && dist < 8) {
          e.position.x -= (dx / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
          e.position.z -= (dz / Math.max(0.1, dist)) * moveSpeed * 0.8 * dt;
          movingSpeed = moveSpeed * 0.8;
        } else if (e.kind === 'scout') {
          e.position.x += (-dz / Math.max(0.1, dist)) * 1.7 * dt;
          e.position.z += (dx / Math.max(0.1, dist)) * 1.7 * dt;
          movingSpeed = 1.7;
        }

        const attackRange =
          e.kind === 'sniper' ? 24 : e.kind === 'scout' ? 15 : e.kind === 'sentinel' ? 9.5 : 3.4;
        if (
          canSee &&
          dist <= attackRange &&
          e.attackCooldown <= 0 &&
          this.activeAttackTokens < this.maxAttackTokens
        ) {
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
        if (e.rig.rightArm) e.rig.rightArm.rotation.x = THREE.MathUtils.damp(e.rig.rightArm.rotation.x, -1.25, 10, dt);
        if (e.rig.leftArm && e.kind === 'sentinel') {
          e.rig.leftArm.rotation.x = THREE.MathUtils.damp(e.rig.leftArm.rotation.x, -1.25, 10, dt);
        }

        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.22;
          const canSee = this.hasLineOfSight(e, playerPos, physics);
          if (!playerInvuln && canSee) {
            const hitRange =
              e.kind === 'sentinel' ? 10.5 : e.kind === 'sniper' ? 28 : e.kind === 'scout' ? 17 : 3.6;
            if (dist <= hitRange) {
              const rawDmg =
                e.kind === 'sentinel' ? 24 : e.kind === 'sniper' ? 18 : e.kind === 'breacher' ? 16 : 12;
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
            e.kind === 'sentinel' ? (e.phase === 2 ? 1.65 : 2.3) : e.kind === 'wolf' ? 1.3 : 1.9;
        }
      }

      // Enforce PhysicsWorld collision so enemies & boss cannot walk through walls, closed gates, or pillars
      const col = physics.resolveActor(
        e.position,
        e.radius,
        e.height,
        -Math.sin(e.yaw),
        -Math.cos(e.yaw),
        false
      );
      e.position.y = Math.max(e.homePos.y, e.position.y);
      if (!col.grounded && e.position.y > e.homePos.y) {
        e.position.y = e.homePos.y;
      }

      // Articulated walk/lunge limb cycle
      if (movingSpeed > 0.2) {
        e.animPhase += dt * (e.kind === 'wolf' ? 12.5 : e.kind === 'sentinel' ? 3.8 : 7.5);
        const swing = Math.sin(e.animPhase) * (e.kind === 'wolf' ? 0.55 : e.kind === 'sentinel' ? 0.32 : 0.45);
        if (e.rig.leftLeg) e.rig.leftLeg.rotation.x = swing;
        if (e.rig.rightLeg) e.rig.rightLeg.rotation.x = -swing;
        if (e.rig.rearLeftLeg) e.rig.rearLeftLeg.rotation.x = -swing;
        if (e.rig.rearRightLeg) e.rig.rearRightLeg.rotation.x = swing;
        if (e.rig.tail) e.rig.tail.rotation.z = Math.sin(e.animPhase * 1.3) * 0.25;
      } else {
        if (e.rig.leftLeg) e.rig.leftLeg.rotation.x *= 0.85;
        if (e.rig.rightLeg) e.rig.rightLeg.rotation.x *= 0.85;
        if (e.rig.rearLeftLeg) e.rig.rearLeftLeg.rotation.x *= 0.85;
        if (e.rig.rearRightLeg) e.rig.rearRightLeg.rotation.x *= 0.85;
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
