import * as THREE from 'three';
import type { ProceduralTextureSet } from '../../rendering/TextureFactory';
import { batchGroupStaticMeshes } from '../../rendering/world/GeometryBatcher';
import type { EnemyAIState, EnemyKind, ZoneId } from '../../types';

export interface EnemyRigRefs {
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  rearLeftLeg?: THREE.Object3D;
  rearRightLeg?: THREE.Object3D;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  earL?: THREE.Object3D;
  earR?: THREE.Object3D;
  tail?: THREE.Object3D;
  tailTip?: THREE.Object3D;
  dorsalAnchor?: THREE.Object3D;
  coreMat?: THREE.MeshStandardMaterial;
  shieldCrackMat?: THREE.MeshBasicMaterial;
  crownOuter?: THREE.Object3D;
  crownInner?: THREE.Object3D;
  pistons?: { rod: THREE.Object3D; baseY: number; phaseOffset: number }[];
  steamPuffs?: THREE.Mesh[];
  baseScale?: number;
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
  suspicionArc: THREE.Mesh;
  sniperLaser?: THREE.Mesh;
  position: THREE.Vector3;
  homePos: THREE.Vector3;
  investigatePos: THREE.Vector3 | null;
  chargeDirX: number;
  chargeDirZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stagger: number;
  suspicion: number;
  state: EnemyAIState;
  stateTimer: number;
  attackCooldown: number;
  flashTimer: number;
  deathTimer: number;
  phase: 1 | 2 | 3;
  patrolAngle: number;
  animPhase: number;
  alerted: boolean;
  flankSide: number;
  radius: number;
  height: number;
  weakpointRadius: number;
  exposedVents: boolean;
  arrowRecoverable: boolean;
  burnTimer?: number;
  burnDps?: number;
  armorBreaks?: number;
}

export function addEnemyContactShadow(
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

export function buildWolfMesh(
  variantIdx: number,
  textures?: ProceduralTextureSet
): {
  group: THREE.Group;
  weakpoint: THREE.Mesh;
  rig: EnemyRigRefs;
} {
  const g = new THREE.Group();
  addEnemyContactShadow(g, textures?.contactShadow, 0.78, 0.52);

  const furColors = [0x614b3a, 0x4e443d];
  const darkColors = [0x2c221b, 0x241f1c];
  const furMat = new THREE.MeshStandardMaterial({
    color: furColors[variantIdx % furColors.length],
    normalMap: textures?.ripstop.normalMap ?? textures?.fabric.normalMap,
    roughnessMap: textures?.ripstop.roughnessMap ?? textures?.fabric.roughnessMap,
    roughness: 0.92,
  });
  const underbellyMat = new THREE.MeshStandardMaterial({
    color: 0x9b8269,
    normalMap: textures?.linen.normalMap ?? textures?.fabric.normalMap,
    roughness: 0.94,
  });
  const darkFurMat = new THREE.MeshStandardMaterial({
    color: darkColors[variantIdx % darkColors.length],
    normalMap: textures?.ripstop.normalMap ?? textures?.fabric.normalMap,
    roughness: 0.95,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xf4a83b,
    emissive: 0xd97818,
    emissiveIntensity: 0.85,
    roughness: 0.12,
  });
  const wetNoseMat = new THREE.MeshStandardMaterial({
    color: 0x161210,
    roughness: 0.18,
    metalness: 0.08,
  });

  const torso = new THREE.Group();
  torso.position.set(0, 0.58, 0);

  const ribcage = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 8, 12), furMat);
  ribcage.rotation.x = Math.PI / 2 - 0.06;
  ribcage.scale.set(0.92, 1.0, 1.08);
  ribcage.position.set(0, 0.03, -0.14);
  ribcage.castShadow = true;

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.38, 6, 10), underbellyMat);
  belly.rotation.x = Math.PI / 2 + 0.05;
  belly.position.set(0, -0.09, -0.02);

  const flank = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.3, 8, 12), furMat);
  flank.rotation.x = Math.PI / 2 + 0.08;
  flank.scale.set(0.88, 1.0, 1.0);
  flank.position.set(0, -0.01, 0.2);
  flank.castShadow = true;

  const ruffBase = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), darkFurMat);
  ruffBase.scale.set(1.06, 0.96, 0.88);
  ruffBase.position.set(0, 0.08, -0.34);
  ruffBase.castShadow = true;

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 5), i % 2 === 0 ? darkFurMat : furMat);
    tuft.position.set(Math.sin(a) * 0.18, 0.09 + Math.cos(a) * 0.16, -0.28 + Math.abs(Math.sin(a)) * 0.05);
    tuft.rotation.x = Math.PI * 0.38;
    tuft.rotation.z = -Math.sin(a) * 0.65;
    torso.add(tuft);
  }

  for (let i = 0; i < 4; i++) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 4), darkFurMat);
    ridge.position.set(0, 0.22 - i * 0.02, -0.18 + i * 0.15);
    ridge.rotation.x = Math.PI * 0.42;
    torso.add(ridge);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.185, 0.36, 10), furMat);
  neck.rotation.x = 0.72;
  neck.position.set(0, 0.14, -0.46);

  const head = new THREE.Group();
  head.position.set(0, 0.22, -0.64);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 10), darkFurMat);
  cranium.scale.set(0.92, 0.88, 1.12);
  cranium.castShadow = true;

  const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.12), darkFurMat);
  browRidge.position.set(0, 0.065, -0.1);
  browRidge.rotation.x = 0.2;

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 8), furMat);
  snout.scale.set(0.9, 1.0, 0.76);
  snout.rotation.x = -Math.PI / 2 - 0.04;
  snout.position.set(0, -0.02, -0.24);
  snout.castShadow = true;

  const jaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 4, 8), underbellyMat);
  jaw.rotation.x = Math.PI / 2 + 0.1;
  jaw.position.set(0, -0.085, -0.21);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), wetNoseMat);
  nose.scale.set(1.15, 0.85, 1.0);
  nose.position.set(0, -0.012, -0.41);

  const makeEar = (sx: number) => {
    const ep = new THREE.Group();
    ep.position.set(sx, 0.12, -0.01);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.17, 6), darkFurMat);
    outer.position.y = 0.07;
    outer.rotation.z = sx > 0 ? -0.16 : 0.16;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.11, 5), underbellyMat);
    inner.position.set(0, 0.055, -0.022);
    inner.rotation.z = outer.rotation.z;
    ep.add(outer, inner);
    return ep;
  };
  const earL = makeEar(-0.092);
  const earR = makeEar(0.092);

  for (const sx of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
    eye.position.set(sx, 0.032, -0.145);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), wetNoseMat);
    pupil.position.set(sx, 0.032, -0.168);
    head.add(eye, pupil);
  }

  head.add(cranium, browRidge, snout, jaw, nose, earL, earR);

  const tail = new THREE.Group();
  tail.position.set(0, 0.04, 0.36);
  const tailBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 5, 8), darkFurMat);
  tailBase.rotation.x = Math.PI * 0.62;
  tailBase.position.set(0, 0.01, 0.14);
  const tailTip = new THREE.Group();
  tailTip.position.set(0, -0.04, 0.29);
  const tailEnd = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.32, 7), furMat);
  tailEnd.rotation.x = Math.PI * 0.68;
  tailEnd.position.set(0, -0.04, 0.13);
  tailTip.add(tailEnd);
  tail.add(tailBase, tailTip);

  torso.add(ribcage, belly, flank, ruffBase, neck, head, tail);
  g.add(torso);

  const makeLeg = (lx: number, lz: number, isRear: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.52, lz);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(isRear ? 0.078 : 0.058, 0.22, 6, 10), furMat);
    upper.position.set(0, -0.1, isRear ? 0.02 : 0);
    upper.rotation.x = isRear ? -0.34 : 0.14;
    upper.castShadow = true;
    const hock = new THREE.Mesh(new THREE.SphereGeometry(isRear ? 0.046 : 0.038, 7, 7), darkFurMat);
    hock.position.set(0, -0.23, isRear ? 0.08 : -0.02);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.27, 8), darkFurMat);
    lower.position.set(0, -0.35, isRear ? 0.04 : -0.03);
    lower.rotation.x = isRear ? 0.26 : -0.08;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), darkFurMat);
    paw.scale.set(0.95, 0.55, 1.38);
    paw.position.set(0, -0.49, isRear ? 0.01 : -0.06);
    pivot.add(upper, hock, lower, paw);
    g.add(pivot);
    return pivot;
  };

  const leftLeg = makeLeg(-0.165, -0.32, false);
  const rightLeg = makeLeg(0.165, -0.32, false);
  const rearLeftLeg = makeLeg(-0.175, 0.31, true);
  const rearRightLeg = makeLeg(0.175, 0.31, true);

  batchGroupStaticMeshes(head, { exclude: new Set<THREE.Object3D>([cranium, earL, earR]) });
  batchGroupStaticMeshes(torso, { exclude: new Set<THREE.Object3D>([head, tail]) });
  batchGroupStaticMeshes(tail, { exclude: new Set<THREE.Object3D>([tailTip]) });
  batchGroupStaticMeshes(leftLeg);
  batchGroupStaticMeshes(rightLeg);
  batchGroupStaticMeshes(rearLeftLeg);
  batchGroupStaticMeshes(rearRightLeg);

  return {
    group: g,
    weakpoint: cranium,
    rig: {
      leftLeg,
      rightLeg,
      rearLeftLeg,
      rearRightLeg,
      torso,
      head,
      earL,
      earR,
      tail,
      tailTip,
      baseScale: 0.96 + (variantIdx % 2) * 0.12,
    },
  };
}

export function buildHumanMercMesh(
  kind: EnemyKind,
  variantIdx: number,
  textures?: ProceduralTextureSet
): { group: THREE.Group; weakpoint: THREE.Mesh; rig: EnemyRigRefs } {
  const g = new THREE.Group();
  const isFemale = variantIdx % 2 === 1 && kind !== 'breacher';
  const baseScale = isFemale ? 0.94 : kind === 'breacher' ? 1.05 : 1.0;
  g.scale.setScalar(baseScale);
  addEnemyContactShadow(g, textures?.contactShadow, 0.58, 0.56);

  const skinTones = [0xc99672, 0x8e5c3e, 0xd8b190, 0x6b4530];
  const hairColors = [0x1c1714, 0x3b2a1e, 0x26211c, 0x523925];
  const suitColor =
    kind === 'breacher' ? 0x29323b : kind === 'sniper' ? 0x453d31 : variantIdx % 2 === 0 ? 0x36312d : 0x3e3b30;
  const accentColor = kind === 'breacher' ? 0x82412c : kind === 'sniper' ? 0xa37e3c : 0x6a533c;

  const suitMat = new THREE.MeshStandardMaterial({
    color: suitColor,
    normalMap: textures?.ripstop.normalMap ?? textures?.fabric.normalMap,
    roughnessMap: textures?.ripstop.roughnessMap ?? textures?.fabric.roughnessMap,
    roughness: 0.86,
    metalness: 0.08,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: 0x2e2b27,
    normalMap: textures?.twill.normalMap ?? textures?.fabric.normalMap,
    roughnessMap: textures?.twill.roughnessMap ?? textures?.fabric.roughnessMap,
    roughness: 0.88,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    normalMap: textures?.leather.normalMap,
    roughness: 0.58,
    metalness: 0.28,
  });
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x202327, roughness: 0.46, metalness: 0.62 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTones[variantIdx % skinTones.length],
    emissive: 0x5c2410,
    emissiveIntensity: 0.06,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColors[variantIdx % hairColors.length], roughness: 0.82 });
  const gaiterMat = new THREE.MeshStandardMaterial({
    color: kind === 'sniper' ? 0x584c3a : 0x322c28,
    normalMap: textures?.linen.normalMap ?? textures?.fabric.normalMap,
    roughness: 0.92,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xe69546,
    emissive: 0xc2651c,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.55,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeae4dc, roughness: 0.28 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.14 });

  const shoulderSpread = isFemale ? 0.23 : kind === 'breacher' ? 0.285 : 0.26;
  const hipSpread = isFemale ? 0.135 : 0.125;

  const makeLeg = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.082 : 0.088, 0.3, 6, 10), trouserMat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.3, 6, 10), trouserMat);
    shin.position.set(0, -0.58, 0.01);
    shin.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), gearMat);
    knee.scale.set(0.95, 1.0, 0.65);
    knee.position.set(0, -0.41, -0.075);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.14, 5, 8), gearMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.82, -0.04);
    pivot.add(thigh, shin, knee, boot);
    g.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-hipSpread);
  const rightLeg = makeLeg(hipSpread);

  const torsoPts = isFemale
    ? [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.155, 0.02),
        new THREE.Vector2(0.135, 0.16),
        new THREE.Vector2(0.17, 0.36),
        new THREE.Vector2(0.18, 0.46),
        new THREE.Vector2(0.09, 0.54),
        new THREE.Vector2(0.0, 0.55),
      ]
    : [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.165, 0.02),
        new THREE.Vector2(0.16, 0.18),
        new THREE.Vector2(0.195, 0.38),
        new THREE.Vector2(0.21, 0.48),
        new THREE.Vector2(0.1, 0.55),
        new THREE.Vector2(0.0, 0.56),
      ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 14), suitMat);
  torso.scale.set(1.08, 1.0, 0.72);
  torso.position.y = 0.88;
  torso.castShadow = true;

  const carrier = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.185 : 0.215, isFemale ? 0.16 : 0.19, 0.38, 12),
    plateMat
  );
  carrier.scale.set(1.06, 1.0, 0.78);
  carrier.position.y = 1.2;
  carrier.castShadow = true;

  for (const px of [-0.1, 0, 0.1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.1, 0.055), gearMat);
    pouch.position.set(px, 1.09, -0.165);
    g.add(pouch);
  }

  const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.18, 6, 10), gearMat);
  pack.scale.set(1.25, 1.0, 0.62);
  pack.position.set(0, 1.22, 0.18);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.08, 12), gearMat);
  belt.scale.set(1.12, 1.0, 0.76);
  belt.position.y = 0.92;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.11, 10), skinMat);
  neck.position.set(0, 1.46, 0);

  const makeArm = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.37, 0);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.085 : 0.1, 10, 8), plateMat);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.052 : 0.06, 0.2, 5, 8), suitMat);
    upper.position.set(0, -0.13, -0.02);
    upper.rotation.x = 0.28;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.044 : 0.05, 0.2, 5, 8), skinMat);
    forearm.position.set(0, -0.27, sx > 0 ? -0.14 : -0.09);
    forearm.rotation.x = sx > 0 ? 1.15 : 0.78;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 7), gearMat);
    glove.position.set(0, -0.29, sx > 0 ? -0.25 : -0.17);
    pivot.add(pauldron, upper, forearm, glove);
    g.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-shoulderSpread);
  const rightArm = makeArm(shoulderSpread);

  const head = new THREE.Group();
  head.position.set(0, 1.61, 0);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), skinMat);
  cranium.scale.set(0.88, 1.08, 0.96);
  cranium.castShadow = true;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.048, 5), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0, -0.006, -0.118);

  for (const ex of [-0.036, 0.036]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.014, 7, 7), eyeWhiteMat);
    ew.position.set(ex, 0.022, -0.102);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), pupilMat);
    pupil.position.set(ex, 0.022, -0.114);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.012), hairMat);
    brow.position.set(ex, 0.042, -0.106);
    brow.rotation.z = ex > 0 ? 0.14 : -0.14;
    head.add(ew, pupil, brow);
  }

  if (kind === 'breacher') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), gearMat);
    helm.position.set(0, 0.015, 0.005);
    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.048, 0.045), lensMat);
    visorBand.position.set(0, 0.022, -0.116);
    const chinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.08, 10), gaiterMat);
    chinGuard.position.set(0, -0.068, -0.01);
    head.add(helm, visorBand, chinGuard);
  } else if (kind === 'sniper') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), gaiterMat);
    hood.position.set(0, 0.02, 0.01);
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.095, 0.075, 10), gaiterMat);
    mask.position.set(0, -0.062, -0.012);
    for (const gx of [-0.042, 0.042]) {
      const goggle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.028, 10), lensMat);
      goggle.rotation.x = Math.PI / 2;
      goggle.position.set(gx, 0.065, -0.112);
      head.add(goggle);
    }
    head.add(hood, mask);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.123, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 0.022, 0.012);
    head.add(hair);
    if (isFemale) {
      const pony = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.16, 4, 7), hairMat);
      pony.rotation.x = 0.42;
      pony.position.set(0, -0.04, 0.14);
      head.add(pony);
    }
    const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.088, 0.06, 10), gaiterMat);
    bandana.position.set(0, -0.068, -0.008);
    if (variantIdx % 2 === 0) head.add(bandana);
    const earPiece = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.055, 0.045), gearMat);
    earPiece.position.set(-0.11, 0.0, 0.0);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 0.24, 5), gearMat);
    antenna.position.set(-0.11, 0.14, 0.02);
    head.add(earPiece, antenna);
  }
  head.add(cranium, nose);

  const rifleLen = kind === 'sniper' ? 1.02 : 0.62;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.082, rifleLen * 0.72), gearMat);
  receiver.position.set(0, -0.24, -0.34);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.088, 0.2), plateMat);
  stock.position.set(0, -0.26, -0.06);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.14, 0.055), gearMat);
  mag.position.set(0, -0.32, -0.36);
  mag.rotation.x = 0.18;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, rifleLen * 0.62, 8), gearMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.22, -0.34 - rifleLen * 0.56);
  rightArm.add(receiver, stock, mag, barrel);

  if (kind === 'sniper') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.28, 10), gearMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, -0.16, -0.34);
    const scopeLens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 10), lensMat);
    scopeLens.position.set(0, -0.16, -0.482);
    scopeLens.rotation.y = Math.PI;
    rightArm.add(scope, scopeLens);
  }

  let shieldCrackMat: THREE.MeshBasicMaterial | undefined;
  if (kind === 'breacher') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.24, 0.075), plateMat);
    shield.position.set(-0.04, -0.34, -0.32);
    shield.castShadow = true;
    const shieldFrame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.28, 0.048), gearMat);
    shieldFrame.position.set(-0.04, -0.34, -0.3);
    const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.095, 0.1), lensMat);
    viewport.position.set(-0.04, 0.04, -0.33);

    // Diegetic glowing guard-break fracture line intensifies as Scattergun/hits build stagger
    shieldCrackMat = new THREE.MeshBasicMaterial({
      color: 0xff9a38,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const crack1 = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.72), shieldCrackMat);
    crack1.position.set(-0.04, -0.36, -0.365);
    crack1.rotation.z = 0.28;
    const crack2 = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.44), shieldCrackMat);
    crack2.position.set(0.06, -0.22, -0.366);
    crack2.rotation.z = -0.52;
    leftArm.add(shield, shieldFrame, viewport, crack1, crack2);
  }

  g.add(torso, carrier, pack, belt, neck, head);

  batchGroupStaticMeshes(g, {
    exclude: new Set<THREE.Object3D>([leftLeg, rightLeg, leftArm, rightArm, head]),
  });
  batchGroupStaticMeshes(head, { exclude: new Set<THREE.Object3D>([cranium]) });
  batchGroupStaticMeshes(leftLeg);
  batchGroupStaticMeshes(rightLeg);
  batchGroupStaticMeshes(leftArm);
  batchGroupStaticMeshes(rightArm);

  return {
    group: g,
    weakpoint: cranium,
    rig: { leftLeg, rightLeg, leftArm, rightArm, head, shieldCrackMat, baseScale },
  };
}
