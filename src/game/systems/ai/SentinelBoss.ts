import * as THREE from 'three';
import type { ProceduralTextureSet } from '../../rendering/TextureFactory';
import type { DestructiblePillarDef, ZoneId } from '../../types';
import { batchGroupStaticMeshes } from '../../rendering/world/GeometryBatcher';
import { addEnemyContactShadow, type EnemyEntity, type EnemyRigRefs } from './Archetypes';

const _pillarPos = new THREE.Vector3();
const _shockPos = new THREE.Vector3();

export function buildBronzeSentinelMesh(textures?: ProceduralTextureSet): {
  group: THREE.Group;
  weakpoint: THREE.Mesh;
  rig: EnemyRigRefs;
} {
  const g = new THREE.Group();
  addEnemyContactShadow(g, textures?.contactShadow, 2.9, 0.68);

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: textures ? 0xffffff : 0x6f5a38,
    map: textures?.verdigrisBronze.map,
    normalMap: textures?.verdigrisBronze.normalMap,
    roughnessMap: textures?.verdigrisBronze.roughnessMap,
    roughness: 0.44,
    metalness: 0.84,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: textures ? 0xffffff : 0xb8944f,
    map: textures?.polishedBrass.map,
    normalMap: textures?.polishedBrass.normalMap,
    roughness: 0.25,
    metalness: 0.94,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x454d55,
    roughness: 0.48,
    metalness: 0.62,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.16, metalness: 0.98 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffc05e,
    emissive: 0xff6e18,
    emissiveIntensity: 1.5,
    roughness: 0.14,
    metalness: 0.3,
  });

  const pistons: { rod: THREE.Object3D; baseY: number; phaseOffset: number }[] = [];

  const makeLeg = (sx: number, phaseOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 2.9, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 1.58, 10), bronzeMat);
    thigh.position.set(0, -0.52, 0);
    thigh.castShadow = true;
    const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.96, 10), brassMat);
    kneeCap.rotation.z = Math.PI / 2;
    kneeCap.position.set(0, -1.16, -0.14);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 1.44, 10), bronzeMat);
    shin.position.set(0, -1.9, 0.04);
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 1.52), ironMat);
    foot.position.set(0, -2.72, -0.06);
    foot.castShadow = true;

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.92, 10), ironMat);
    sleeve.position.set(sx > 0 ? 0.22 : -0.22, -0.78, 0.52);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.15, 10), chromeMat);
    rod.position.set(sx > 0 ? 0.22 : -0.22, -1.32, 0.52);
    pistons.push({ rod, baseY: -1.32, phaseOffset });

    pivot.add(thigh, kneeCap, shin, foot, sleeve, rod);
    g.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.98, 0);
  const rightLeg = makeLeg(0.98, Math.PI);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.72, 12), ironMat);
  waist.position.set(0, 3.05, 0);

  const chassis = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.32, 2.32, 10), bronzeMat);
  chassis.scale.set(1.08, 1.0, 0.76);
  chassis.position.set(0, 4.18, 0);
  chassis.castShadow = true;

  const breastTrim = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.14, 8, 20), brassMat);
  breastTrim.rotation.x = Math.PI / 2;
  breastTrim.scale.set(1.12, 0.78, 1.0);
  breastTrim.position.set(0, 5.12, 0);
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.9, 0.72), ironMat);
  backPack.position.set(0, 4.35, 1.08);
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.56, 0.08), brassMat);
  backFrame.position.set(0, 4.35, 1.44);
  const backCorePanel = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.24, 0.1), ironMat);
  backCorePanel.position.set(0, 4.35, 1.46);
  const backVent = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 0.06), coreMat);
  backVent.position.set(0, 4.35, 1.51);
  g.add(backFrame, backCorePanel, backVent);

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

  const steamPuffs: THREE.Mesh[] = [];
  const steamGeo = new THREE.SphereGeometry(0.32, 8, 6);
  for (const sx of [-0.74, 0.74]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.45, 10), ironMat);
    stack.position.set(sx, 5.65, 1.12);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 12), brassMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(sx, 6.38, 1.12);
    g.add(stack, lip);

    for (let p = 0; p < 3; p++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xe6e0d6,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(steamGeo, sMat);
      puff.position.set(sx, 6.55 + p * 0.65, 1.12);
      puff.userData.stackX = sx;
      puff.userData.offset = p / 3 + (sx > 0 ? 0.5 : 0);
      g.add(puff);
      steamPuffs.push(puff);
    }
  }

  const detachablePlates: THREE.Object3D[] = [];
  for (const [sx, pName] of [[-1.85, 'plate_pauldronL'], [1.85, 'plate_pauldronR']] as const) {
    const pGroup = new THREE.Group();
    pGroup.name = pName;
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.88, 12, 10), bronzeMat);
    pauldron.scale.set(1.05, 0.85, 1.18);
    pauldron.position.set(sx, 4.95, 0);
    pauldron.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 6, 16), brassMat);
    band.rotation.y = Math.PI / 2;
    band.position.set(sx, 4.88, 0);
    pGroup.add(pauldron, band);
    g.add(pGroup);
    detachablePlates.push(pGroup);
  }
  const thighPlateL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.16), brassMat);
  thighPlateL.name = 'plate_thighL';
  thighPlateL.position.set(-0.98, 2.38, -0.52);
  const thighPlateR = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.16), brassMat);
  thighPlateR.name = 'plate_thighR';
  thighPlateR.position.set(0.98, 2.38, -0.52);
  const chestLatch = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 0.18), brassMat);
  chestLatch.name = 'plate_chestLatch';
  chestLatch.position.set(0, 4.18, -1.28);
  g.add(thighPlateL, thighPlateR, chestLatch);
  detachablePlates.push(thighPlateL, thighPlateR, chestLatch);

  // Spline hydraulic hoses connecting backpack manifold to shoulder actuators
  for (const sx of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.65, 4.85, 1.25),
      new THREE.Vector3(sx * 1.32, 5.25, 0.95),
      new THREE.Vector3(sx * 1.72, 4.78, 0.25),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.065, 6, false), ironMat);
    g.add(hose);
  }

  const crownOuter = new THREE.Group();
  crownOuter.position.set(0, 5.55, 0.65);
  crownOuter.add(new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.13, 10, 32), brassMat));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.75, 0.075), brassMat);
    spoke.rotation.z = a;
    spoke.position.set(Math.sin(a) * 0.9, -Math.cos(a) * 0.9, 0);
    crownOuter.add(spoke);
  }

  const crownInner = new THREE.Group();
  crownInner.position.set(0, 5.55, 0.65);
  crownInner.add(new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.08, 8, 24), bronzeMat));

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.72, 10), ironMat);
  head.position.set(0, 5.65, -0.2);
  const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.25), coreMat);
  eyeSlit.position.set(0, 5.68, -0.58);

  const makeArm = (sx: number, phaseOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 4.65, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 2.22, 10), bronzeMat);
    arm.position.set(0, -1.4, -0.25);
    arm.castShadow = true;
    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.35, 8), chromeMat);
    pistonRod.position.set(sx > 0 ? 0.32 : -0.32, -1.05, 0.15);
    pistons.push({ rod: pistonRod, baseY: -1.05, phaseOffset: phaseOffset + Math.PI * 0.5 });
    const fist = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.86, 1.12), brassMat);
    fist.position.set(0, -2.8, -0.42);
    fist.castShadow = true;
    pivot.add(arm, pistonRod, fist);
    g.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1.92, Math.PI);
  const rightArm = makeArm(1.92, 0);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 1), coreMat);
  core.position.set(0, 4.18, -1.06);
  core.name = 'sentinelCore';
  const coreFrame = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.11, 8, 22), brassMat);
  coreFrame.position.set(0, 4.18, -0.98);

  g.add(waist, chassis, breastTrim, backPack, crownOuter, crownInner, head, eyeSlit, core, coreFrame);

  const pistonSet = new Set<THREE.Object3D>(pistons.map((p) => p.rod));
  batchGroupStaticMeshes(crownOuter);
  batchGroupStaticMeshes(leftArm, { exclude: pistonSet });
  batchGroupStaticMeshes(rightArm, { exclude: pistonSet });
  batchGroupStaticMeshes(leftLeg, { exclude: pistonSet });
  batchGroupStaticMeshes(rightLeg, { exclude: pistonSet });
  batchGroupStaticMeshes(g, {
    exclude: new Set<THREE.Object3D>([
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      dorsalAnchor,
      crownOuter,
      crownInner,
      core,
      ...detachablePlates,
      ...steamPuffs,
    ]),
  });

  return {
    group: g,
    weakpoint: core,
    rig: { leftLeg, rightLeg, leftArm, rightArm, dorsalAnchor, coreMat, crownOuter, crownInner, pistons, steamPuffs, baseScale: 1.0 },
  };
}

export interface SentinelCallbacks {
  onPlayerHit?: (damage: number, sourcePos: THREE.Vector3) => void;
  onPillarShatter?: (pillarIndex: number, pos: THREE.Vector3) => void;
  onCeilingDebris?: (zone: ZoneId, x: number, z: number) => void;
  onShockwave?: (pos: THREE.Vector3, radius: number, damage: number) => void;
}

export function updateSentinelVisuals(e: EnemyEntity, dt: number, nowSec: number): void {
  if (e.rig.coreMat) {
    const pulse =
      e.exposedVents || e.state === 'stagger'
        ? 2.6 + Math.sin(nowSec * 16) * 0.9
        : e.phase === 3
        ? 1.9 + Math.sin(nowSec * 10) * 0.5
        : e.phase === 2
        ? 1.2 + Math.sin(nowSec * 6) * 0.3
        : 0.65 + Math.sin(nowSec * 3.5) * 0.15;
    e.rig.coreMat.emissiveIntensity = pulse;
  }
  const crownSpeed = e.phase === 3 ? 2.1 : e.phase === 2 ? 1.25 : 0.48;
  if (e.rig.crownOuter) e.rig.crownOuter.rotation.z += dt * crownSpeed;
  if (e.rig.crownInner) {
    e.rig.crownInner.rotation.z -= dt * crownSpeed * 1.65;
    e.rig.crownInner.rotation.x = Math.sin(nowSec * 1.6) * 0.22;
  }
  // Detach physical 3D armor plates sequentially as HP crosses damage thresholds
  const hpPct = e.maxHp > 0 ? e.hp / e.maxHp : 1;
  const plateOrder: [string, number][] = [
    ['plate_thighL', 0.85],
    ['plate_thighR', 0.72],
    ['plate_pauldronL', 0.56],
    ['plate_pauldronR', 0.42],
    ['plate_chestLatch', 0.28],
  ];
  for (const [name, thresh] of plateOrder) {
    const pObj = e.mesh.getObjectByName(name);
    if (pObj) pObj.visible = hpPct > thresh;
  }
  // Damaged limping tilt below 33% HP
  if (hpPct < 0.33 && e.state !== 'dead') {
    e.mesh.rotation.z = Math.sin(nowSec * 5.2) * 0.065 + 0.055;
  } else {
    e.mesh.rotation.z *= Math.max(0, 1 - dt * 6);
  }
  if (e.rig.steamPuffs) {
    const venting = e.exposedVents || e.state === 'windup' || e.state === 'stagger' || e.phase >= 2;
    for (const puff of e.rig.steamPuffs) {
      const cycle = (nowSec * (venting ? 1.35 : 0.42) + (puff.userData.offset as number)) % 1;
      const sx = puff.userData.stackX as number;
      puff.position.set(sx + Math.sin(cycle * 5 + sx) * 0.18, 6.45 + cycle * 2.2, 1.12 + cycle * 0.35);
      puff.scale.setScalar(0.55 + cycle * 1.75);
      (puff.material as THREE.MeshBasicMaterial).opacity =
        Math.sin(cycle * Math.PI) * (venting ? 0.44 : 0.12);
    }
  }
}

export function stepSentinelSpecialState(
  e: EnemyEntity,
  dt: number,
  playerPos: THREE.Vector3,
  playerInvuln: boolean,
  enemyDmgMult: number,
  currentZone: ZoneId,
  dist: number,
  destructiblePillars: DestructiblePillarDef[] | undefined,
  callbacks: SentinelCallbacks
): number {
  const ringMat = e.telegraphRing.material as THREE.MeshBasicMaterial;
  if (e.state === 'charge') {
    e.stateTimer -= dt;
    const chargeSpeed = e.phase === 3 ? 13.8 : 10.8;
    e.position.x += e.chargeDirX * chargeSpeed * dt;
    e.position.z += e.chargeDirZ * chargeSpeed * dt;
    ringMat.opacity = 0.72;
    e.telegraphRing.scale.setScalar(1.25);

    if (destructiblePillars) {
      for (let pi = 0; pi < destructiblePillars.length; pi++) {
        const dp = destructiblePillars[pi];
        if (dp.broken) continue;
        if (Math.hypot(e.position.x - dp.position.x, e.position.z - dp.position.z) < 2.85) {
          dp.broken = true;
          e.state = 'stagger';
          e.stateTimer = 4.2;
          e.exposedVents = true;
          e.hp = Math.max(1, e.hp - 36);
          _pillarPos.set(dp.position.x, dp.position.y + 1.5, dp.position.z);
          callbacks.onPillarShatter?.(pi, _pillarPos);
          break;
        }
      }
    }
    if (!playerInvuln && dist < 3.1 && e.state === 'charge') {
      callbacks.onPlayerHit?.(Math.round(28 * enemyDmgMult), e.position);
      e.state = 'chase';
      e.attackCooldown = e.phase === 3 ? 1.35 : 2.1;
    } else if (e.stateTimer <= 0 && e.state === 'charge') {
      e.state = 'chase';
      e.attackCooldown = e.phase === 3 ? 1.45 : 2.2;
    }
    return chargeSpeed;
  }

  if (e.state === 'slam') {
    e.stateTimer -= dt;
    ringMat.opacity = 0.85;
    e.telegraphRing.scale.setScalar(1.0 + (0.65 - e.stateTimer) * 2.2);
    if (e.stateTimer <= 0) {
      // Phase 3 overdrive triggers sweeping larger shockwave + falling debris telegraph
      const shockRadius = e.phase === 3 ? 15.0 : 12.5;
      _shockPos.copy(e.position);
      callbacks.onShockwave?.(_shockPos, shockRadius, Math.round((e.phase === 3 ? 25 : 22) * enemyDmgMult));
      if (e.phase === 3) {
        callbacks.onCeilingDebris?.(currentZone, playerPos.x + (Math.random() - 0.5) * 4, playerPos.z + (Math.random() - 0.5) * 4);
        callbacks.onCeilingDebris?.(currentZone, playerPos.x + (Math.random() - 0.5) * 9, playerPos.z + (Math.random() - 0.5) * 9);
      }
      e.state = 'chase';
      e.attackCooldown = e.phase === 3 ? 1.25 : 2.15;
    }
  }
  return 0;
}
