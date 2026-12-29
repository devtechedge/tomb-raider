import * as THREE from 'three';
import type { PhysicsWorld } from '../core/Physics';
import type { ProceduralTextureSet } from '../rendering/TextureFactory';
import { computeStealthFillRate, getBossPhase, isBossFinisherReady } from '../core/rules';
import type {
  DestructiblePillarDef,
  EnemyAIState,
  EnemyHudState,
  EnemyKind,
  StealthState,
  WeaponId,
  ZoneId,
} from '../types';

const _pillarPos = new THREE.Vector3();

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
  suspicion: number; // 0..1 diegetic gauge (white -> amber -> crimson)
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

function buildWolfMesh(
  variantIdx: number,
  textures?: ProceduralTextureSet
): {
  group: THREE.Group;
  weakpoint: THREE.Mesh;
  rig: EnemyRigRefs;
} {
  const g = new THREE.Group();
  addContactShadow(g, textures?.contactShadow, 0.78, 0.52);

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

  // Torso pivot allows organic quadruped spine undulation & panting ribcage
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

  // Layered spiky fur ruff tufts around shoulders & nape
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 5), i % 2 === 0 ? darkFurMat : furMat);
    tuft.position.set(Math.sin(a) * 0.18, 0.09 + Math.cos(a) * 0.16, -0.28 + Math.abs(Math.sin(a)) * 0.05);
    tuft.rotation.x = Math.PI * 0.38;
    tuft.rotation.z = -Math.sin(a) * 0.65;
    torso.add(tuft);
  }

  // Spine dorsal ridge fur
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

  // Articulated ear pivots (pin back on lunge windup)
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

  // Multi-segment tail pivot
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
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(isRear ? 0.078 : 0.058, 0.22, 6, 10),
      furMat
    );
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

  return {
    group: g,
    weakpoint: cranium,
    rig: { leftLeg, rightLeg, rearLeftLeg, rearRightLeg, torso, head, earL, earR, tail, tailTip, baseScale: 0.96 + (variantIdx % 2) * 0.12 },
  };
}

function buildHumanMercMesh(
  kind: EnemyKind,
  variantIdx: number,
  textures?: ProceduralTextureSet
): { group: THREE.Group; weakpoint: THREE.Mesh; rig: EnemyRigRefs } {
  const g = new THREE.Group();
  const isFemale = variantIdx % 2 === 1 && kind !== 'breacher';
  const baseScale = isFemale ? 0.94 : kind === 'breacher' ? 1.05 : 1.0;
  g.scale.setScalar(baseScale);
  addContactShadow(g, textures?.contactShadow, 0.58, 0.56);

  const skinTones = [0xc99672, 0x8e5c3e, 0xd8b190, 0x6b4530];
  const hairColors = [0x1c1714, 0x3b2a1e, 0x26211c, 0x523925];
  const suitColor =
    kind === 'breacher' ? 0x29323b : kind === 'sniper' ? 0x453d31 : variantIdx % 2 === 0 ? 0x36312d : 0x3e3b30;
  const accentColor =
    kind === 'breacher' ? 0x82412c : kind === 'sniper' ? 0xa37e3c : 0x6a533c;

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
  const gearMat = new THREE.MeshStandardMaterial({
    color: 0x202327,
    roughness: 0.46,
    metalness: 0.62,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTones[variantIdx % skinTones.length],
    emissive: 0x5c2410,
    emissiveIntensity: 0.06,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColors[variantIdx % hairColors.length],
    roughness: 0.82,
  });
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
    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFemale ? 0.082 : 0.088, 0.3, 6, 10),
      trouserMat
    );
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

  // Contoured torso via LatheGeometry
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

  // Tapered tactical vest & mag pouches (no boxy cube)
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

  // Articulated arms with hands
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

  // Sculpted human head with visible face, eyes, brows, nose, and optional gaiter/helm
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

  // Distinct headgear per archetype/variant
  if (kind === 'breacher') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      gearMat
    );
    helm.position.set(0, 0.015, 0.005);
    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.048, 0.045), lensMat);
    visorBand.position.set(0, 0.022, -0.116);
    const chinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.08, 10), gaiterMat);
    chinGuard.position.set(0, -0.068, -0.01);
    head.add(helm, visorBand, chinGuard);
  } else if (kind === 'sniper') {
    // Desert shemagh wrap + goggles on forehead + rifle optics sheen
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      gaiterMat
    );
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
    // Scout: expedition cap/hair + tactical headset or bandana, exposed face!
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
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

  // Detailed rifle in rightArm pivot
  const rifleLen = kind === 'sniper' ? 1.02 : 0.62;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.082, rifleLen * 0.72), gearMat);
  receiver.position.set(0, -0.24, -0.34);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.088, 0.2), plateMat);
  stock.position.set(0, -0.26, -0.06);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.14, 0.055), gearMat);
  mag.position.set(0, -0.32, -0.36);
  mag.rotation.x = 0.18;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.019, rifleLen * 0.62, 8),
    gearMat
  );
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

  if (kind === 'breacher') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.24, 0.075), plateMat);
    shield.position.set(-0.04, -0.34, -0.32);
    shield.castShadow = true;
    const shieldFrame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.28, 0.048), gearMat);
    shieldFrame.position.set(-0.04, -0.34, -0.3);
    const viewport = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.095, 0.1), lensMat);
    viewport.position.set(-0.04, 0.04, -0.33);
    leftArm.add(shield, shieldFrame, viewport);
  }

  g.add(torso, carrier, pack, belt, neck, head);
  return {
    group: g,
    weakpoint: cranium,
    rig: { leftLeg, rightLeg, leftArm, rightArm, head, baseScale },
  };
}

function buildBronzeSentinelMesh(textures?: ProceduralTextureSet): {
  group: THREE.Group;
  weakpoint: THREE.Mesh;
  rig: EnemyRigRefs;
} {
  const g = new THREE.Group();
  addContactShadow(g, textures?.contactShadow, 2.9, 0.68);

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
    color: 0x26292c,
    roughness: 0.38,
    metalness: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4d8,
    roughness: 0.16,
    metalness: 0.98,
  });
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

    // Hydraulic cylinder housing + telescoping chrome rod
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

  // Dorsal magnetic grapple anchor ring mounted directly on back housing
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

    // 3 rising steam vent puffs per exhaust stack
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

  for (const sx of [-1.85, 1.85]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.88, 12, 10), bronzeMat);
    pauldron.scale.set(1.05, 0.85, 1.18);
    pauldron.position.set(sx, 4.95, 0);
    pauldron.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 6, 16), brassMat);
    band.rotation.y = Math.PI / 2;
    band.position.set(sx, 4.88, 0);
    g.add(pauldron, band);
  }

  // Rotating astrolabe halo crown rings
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
  return {
    group: g,
    weakpoint: core,
    rig: { leftLeg, rightLeg, leftArm, rightArm, dorsalAnchor, coreMat, crownOuter, crownInner, pistons, steamPuffs, baseScale: 1.0 },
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
      const ring = makeRing(
        kind === 'sentinel' ? 4.4 : 1.15,
        kind === 'sentinel' ? 0xff5a2a : 0xff9a3c
      );
      ring.position.y = 0.06;
      built.group.add(ring);

      // Diegetic suspicion chevron arc floating above non-boss enemies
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
      built.group.add(suspicionArc);

      // Visible crimson laser sight beam for Charter Marksman snipers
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
      finisherReady: isBossFinisherReady(boss.hp, boss.maxHp, boss.state === 'stagger'),
    };
  }

  public getBossHpPct(): number {
    const boss = this.enemies.find((e) => e.kind === 'sentinel');
    if (!boss || boss.state === 'dead') return 0;
    return Math.round((Math.max(0, boss.hp) / boss.maxHp) * 100);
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
        if (e.investigatePos) {
          e.investigatePos.set(x, e.position.y, z);
        } else {
          e.investigatePos = new THREE.Vector3(x, e.position.y, z);
        }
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
  ): { enemy: EnemyEntity; aerial: boolean } | null {
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.kind === 'sentinel') continue;
      if (e.alerted && e.state !== 'investigate' && !isAirborne) continue;
      const dx = e.position.x - playerPos.x;
      const dz = e.position.z - playerPos.z;
      const hDist = Math.hypot(dx, dz);
      const dy = playerPos.y - e.position.y;
      if (isAirborne && dy >= 1.4 && dy <= 5.5 && hDist <= 2.9) {
        return { enemy: e, aerial: true };
      }
      if ((isCrouching || !e.alerted) && hDist <= 2.45 && Math.abs(dy) < 1.2) {
        return { enemy: e, aerial: false };
      }
    }
    return null;
  }

  public executeTakedown(enemy: EnemyEntity): boolean {
    if (enemy.state === 'dead') return false;
    enemy.hp = 0;
    enemy.state = 'dead';
    enemy.deathTimer = 0.65;
    enemy.suspicion = 0;
    this.onEnemyDefeated?.(enemy, 'stealth');
    if (enemy.arrowRecoverable) {
      this.onSpawnAmmoPickup?.(enemy.position.clone(), 'bow', 1);
      enemy.arrowRecoverable = false;
    }
    if (enemy.kind === 'scout') this.onSpawnAmmoPickup?.(enemy.position.clone(), 'pistols', 18);
    else if (enemy.kind === 'sniper') this.onSpawnAmmoPickup?.(enemy.position.clone(), 'bow', 3);
    else if (enemy.kind === 'breacher') this.onSpawnAmmoPickup?.(enemy.position.clone(), 'scattergun', 4);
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
    return { position: _dorsalWorldPos.clone(), grappleable, finisherReady };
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
      enemy.stateTimer = enemy.kind === 'sentinel' ? 3.6 : 1.2;
      enemy.exposedVents = true;
    }

    if (enemy.kind === 'sentinel') {
      const nextPhase = getBossPhase(enemy.hp, enemy.maxHp);
      if (nextPhase > enemy.phase) {
        enemy.phase = nextPhase;
        enemy.exposedVents = true;
        enemy.state = 'stagger';
        enemy.stateTimer = 2.6;
      }
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.state = 'dead';
      enemy.deathTimer = 0.65;
      this.onEnemyDefeated?.(enemy, source);

      if (enemy.arrowRecoverable) {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'bow', 1);
        enemy.arrowRecoverable = false;
      }
      if (enemy.kind === 'scout') {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'pistols', 18);
      } else if (enemy.kind === 'sniper') {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'bow', 3);
      } else if (enemy.kind === 'breacher') {
        this.onSpawnAmmoPickup?.(enemy.position.clone(), 'scattergun', 4);
      }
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
    physics: PhysicsWorld,
    stealthCtx?: {
      crouching: boolean;
      inCover: boolean;
      darkness: boolean;
      cameraPos: THREE.Vector3;
      destructiblePillars?: DestructiblePillarDef[];
    }
  ): number {
    let combatLevel = 0;
    this.activeAttackTokens = 0;
    for (const e of this.enemies) {
      if (
        e.state === 'windup' ||
        e.state === 'attack' ||
        e.state === 'charge' ||
        e.state === 'slam' ||
        e.state === 'sweep'
      ) {
        this.activeAttackTokens++;
      }
    }

    const nowSec = performance.now() * 0.001;

    for (const e of this.enemies) {
      if (e.state === 'dead') {
        (e.suspicionArc.material as THREE.MeshBasicMaterial).opacity = 0;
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

      const baseSc = e.rig.baseScale ?? 1.0;
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        e.mesh.scale.setScalar(baseSc * 1.05);
        // Subtle directional hit-react recoil tilt for crisp combat impact feel
        e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, -0.14, 18, dt);
        e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, (e.flankSide || 1) * 0.1, 18, dt);
      } else {
        e.mesh.scale.setScalar(baseSc);
        if (e.state !== 'stagger') {
          e.mesh.rotation.x = THREE.MathUtils.damp(e.mesh.rotation.x, 0, 12, dt);
          e.mesh.rotation.z = THREE.MathUtils.damp(e.mesh.rotation.z, 0, 12, dt);
        }
      }

      if (e.zone !== currentZone) continue;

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

      // Update diegetic suspicion arc billboard (white -> amber -> crimson)
      if (e.kind !== 'sentinel') {
        const arcMat = e.suspicionArc.material as THREE.MeshBasicMaterial;
        if (e.suspicion > 0.05 && e.state !== 'chase' && e.state !== 'windup' && e.state !== 'attack') {
          arcMat.opacity = Math.min(0.9, e.suspicion * 1.25);
          if (e.suspicion > 0.72) arcMat.color.setHex(0xef4444);
          else if (e.suspicion > 0.35) arcMat.color.setHex(0xf59e0b);
          else arcMat.color.setHex(0xf8fafc);
          e.suspicionArc.scale.setScalar(0.85 + e.suspicion * 0.35);
          if (stealthCtx) e.suspicionArc.lookAt(stealthCtx.cameraPos);
        } else {
          arcMat.opacity = 0;
        }
      }

      if (e.sniperLaser && e.state !== 'windup') {
        e.sniperLaser.visible = false;
      }

      // Pulse boss thermal core, rotating astrolabe crown & steam vent puffs
      if (e.kind === 'sentinel') {
        if (e.rig.coreMat) {
          const pulse =
            e.exposedVents || e.state === 'stagger'
              ? 2.4 + Math.sin(nowSec * 15) * 0.8
              : e.phase === 3
              ? 1.65 + Math.sin(nowSec * 9) * 0.45
              : 0.65 + Math.sin(nowSec * 3.5) * 0.15;
          e.rig.coreMat.emissiveIntensity = pulse;
        }
        const crownSpeed = e.phase === 3 ? 1.85 : e.phase === 2 ? 1.15 : 0.48;
        if (e.rig.crownOuter) e.rig.crownOuter.rotation.z += dt * crownSpeed;
        if (e.rig.crownInner) e.rig.crownInner.rotation.z -= dt * crownSpeed * 1.65;
        if (e.rig.steamPuffs) {
          const venting = e.exposedVents || e.state === 'windup' || e.state === 'stagger' || e.phase >= 2;
          for (const puff of e.rig.steamPuffs) {
            const cycle = (nowSec * (venting ? 1.25 : 0.42) + (puff.userData.offset as number)) % 1;
            const sx = puff.userData.stackX as number;
            puff.position.set(sx + Math.sin(cycle * 5 + sx) * 0.18, 6.45 + cycle * 2.2, 1.12 + cycle * 0.35);
            puff.scale.setScalar(0.55 + cycle * 1.75);
            (puff.material as THREE.MeshBasicMaterial).opacity =
              Math.sin(cycle * Math.PI) * (venting ? 0.38 : 0.12);
          }
        }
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
              // Alert nearby squadmates within 12m in line of sight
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
        if (
          dist < detectRange &&
          this.isInVisionCone(e, dx, dz) &&
          this.hasLineOfSight(e, playerPos, physics)
        ) {
          e.suspicion = Math.min(1, e.suspicion + dt * 1.4);
          if (e.suspicion >= 1) {
            e.alerted = true;
            e.state = 'chase';
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'patrol';
          e.investigatePos = null;
          e.suspicion = 0;
        }
      } else if (e.state === 'charge' && e.kind === 'sentinel') {
        combatLevel = 1.0;
        e.stateTimer -= dt;
        const chargeSpeed = e.phase === 3 ? 13.5 : 10.8;
        e.position.x += e.chargeDirX * chargeSpeed * dt;
        e.position.z += e.chargeDirZ * chargeSpeed * dt;
        movingSpeed = chargeSpeed;
        ringMat.opacity = 0.72;
        e.telegraphRing.scale.setScalar(1.25);

        // Baiting Sentinel charge into intact cover pillar shatters pillar & triggers heavy stagger!
        if (stealthCtx?.destructiblePillars) {
          for (let pi = 0; pi < stealthCtx.destructiblePillars.length; pi++) {
            const dp = stealthCtx.destructiblePillars[pi];
            if (dp.broken) continue;
            if (Math.hypot(e.position.x - dp.position.x, e.position.z - dp.position.z) < 2.85) {
              dp.broken = true;
              e.state = 'stagger';
              e.stateTimer = 4.2;
              e.exposedVents = true;
              e.hp = Math.max(1, e.hp - 36);
              _pillarPos.set(dp.position.x, dp.position.y + 1.5, dp.position.z);
              this.onPillarShatter?.(pi, _pillarPos);
              break;
            }
          }
        }
        if (!playerInvuln && dist < 3.1 && e.state === 'charge') {
          this.onPlayerHit?.(Math.round(28 * enemyDmgMult), e.position);
          e.state = 'chase';
          e.attackCooldown = e.phase === 3 ? 1.4 : 2.1;
        } else if (e.stateTimer <= 0 && e.state === 'charge') {
          e.state = 'chase';
          e.attackCooldown = e.phase === 3 ? 1.5 : 2.2;
        }
      } else if (e.state === 'slam' && e.kind === 'sentinel') {
        combatLevel = 1.0;
        e.stateTimer -= dt;
        ringMat.opacity = 0.85;
        e.telegraphRing.scale.setScalar(1.0 + (0.65 - e.stateTimer) * 2.2);
        if (e.stateTimer <= 0) {
          this.onShockwave?.(e.position.clone(), 12.5, Math.round(22 * enemyDmgMult));
          if (e.phase === 3) {
            // Phase 3 falling ceiling masonry debris with red ground rings!
            this.onCeilingDebris?.(currentZone, playerPos.x + (Math.random() - 0.5) * 4, playerPos.z + (Math.random() - 0.5) * 4);
            this.onCeilingDebris?.(currentZone, playerPos.x + (Math.random() - 0.5) * 8, playerPos.z + (Math.random() - 0.5) * 8);
          }
          e.state = 'chase';
          e.attackCooldown = e.phase === 3 ? 1.35 : 2.2;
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
          // Flanking Scouts & pack-circling Wolves strafe around target angle
          e.position.x += (-dz / Math.max(0.1, dist)) * e.flankSide * (e.kind === 'wolf' ? 2.6 : 1.9) * dt;
          e.position.z += (dx / Math.max(0.1, dist)) * e.flankSide * (e.kind === 'wolf' ? 2.6 : 1.9) * dt;
          movingSpeed = e.kind === 'wolf' ? 2.6 : 1.9;
        }

        const attackRange =
          e.kind === 'sniper' ? 25 : e.kind === 'scout' ? 16 : e.kind === 'sentinel' ? 14.5 : 3.6;
        if (
          canSee &&
          dist <= attackRange &&
          e.attackCooldown <= 0 &&
          this.activeAttackTokens < this.maxAttackTokens
        ) {
          if (e.kind === 'sentinel') {
            this.onBossTelegraph?.();
            if (dist > 8.5) {
              e.state = 'charge';
              e.stateTimer = 1.15;
              const inv = 1 / Math.max(0.1, dist);
              e.chargeDirX = dx * inv;
              e.chargeDirZ = dz * inv;
            } else if (Math.random() < 0.52) {
              e.state = 'slam';
              e.stateTimer = 0.65;
            } else {
              e.state = 'windup';
              e.stateTimer = e.phase === 3 ? 0.55 : 0.72;
            }
          } else {
            e.state = 'windup';
            e.stateTimer = e.kind === 'sniper' ? 1.2 : 0.45;
          }
          this.activeAttackTokens++;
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
          const lMat = e.sniperLaser.material as THREE.MeshBasicMaterial;
          lMat.opacity = 0.42 + Math.sin(e.stateTimer * 28) * 0.35;
        }
        // Wolf crouch-pounce telegraph before lunging
        if (e.kind === 'wolf' && e.rig.torso) {
          e.rig.torso.position.y = THREE.MathUtils.damp(e.rig.torso.position.y, 0.4, 12, dt);
          e.rig.torso.rotation.x = THREE.MathUtils.damp(e.rig.torso.rotation.x, -0.22, 12, dt);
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
            const hitRange =
              e.kind === 'sentinel' ? 10.5 : e.kind === 'sniper' ? 28 : e.kind === 'scout' ? 17 : 3.6;
            if (dist <= hitRange) {
              const rawDmg =
                e.kind === 'sentinel' ? 24 : e.kind === 'sniper' ? 24 : e.kind === 'breacher' ? 16 : 12;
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

      // Articulated walk/lunge limb cycle + organic spine undulation, ear-pinning, and hydraulic pistons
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
          // Quadruped galloping spine pitch & vertical bound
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
          // Subtle panting ribcage expansion at idle
          const pant = 1 + Math.sin(nowSec * 5.2 + e.animPhase) * 0.032;
          e.rig.torso.scale.set(pant, 1, pant);
          e.rig.torso.rotation.x *= 0.85;
          e.rig.torso.position.y = THREE.MathUtils.damp(e.rig.torso.position.y, 0.58, 6, dt);
        }
      }

      // Wolf ear-pinning telegraph during windup & lunge attack
      if (e.kind === 'wolf' && e.rig.earL && e.rig.earR) {
        const targetEarX = e.state === 'windup' || e.state === 'attack' ? -0.88 : e.state === 'chase' ? -0.32 : 0.0;
        e.rig.earL.rotation.x = THREE.MathUtils.damp(e.rig.earL.rotation.x, targetEarX, 12, dt);
        e.rig.earR.rotation.x = THREE.MathUtils.damp(e.rig.earR.rotation.x, targetEarX, 12, dt);
      }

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
      const worldAngle = Math.atan2(-dx, -dz);
      let rel = worldAngle - cameraYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      // Only show off-screen / flank threats outside central forward cone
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
