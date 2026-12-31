import * as THREE from 'three';
import type { ProceduralTextureSet } from '../TextureFactory';
import { batchGroupStaticMeshes } from '../world/GeometryBatcher';

export interface BuiltCharacterRig {
  root: THREE.Group;
  contactShadow: THREE.Mesh;
  contactShadowMat: THREE.MeshBasicMaterial;
  pelvis: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  braidSegments: THREE.Group[];
  looseHairCards: THREE.Mesh[];
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftWristSocket: THREE.Object3D;
  leftPistol: THREE.Group;
  rightPistol: THREE.Group;
  pistolSlideL: THREE.Mesh;
  pistolSlideR: THREE.Mesh;
  pistolBarrelMat: THREE.MeshStandardMaterial;
  bowGroup: THREE.Group;
  bowUpperLimb: THREE.Mesh;
  bowLowerLimb: THREE.Mesh;
  bowStrTop: THREE.Mesh;
  bowStrBot: THREE.Mesh;
  nockedArrow: THREE.Group;
  scattergunGroup: THREE.Group;
  sgPump: THREE.Mesh;
  grappleEmitterMat: THREE.MeshStandardMaterial;
  scannerRingMat: THREE.MeshStandardMaterial;
  scannerArcMesh: THREE.Mesh;
  bootMat: THREE.MeshStandardMaterial;
  trouserMat: THREE.MeshStandardMaterial;
  tankMat: THREE.MeshStandardMaterial;
  vestMat: THREE.MeshStandardMaterial;
  scarfMat: THREE.MeshStandardMaterial;
  scarfSegments: THREE.Group[];
  quiverArrows: THREE.Object3D[];
  hipSatchel: THREE.Mesh;
  packCanteen: THREE.Group;
  packRope: THREE.Mesh;
  eyelids: THREE.Mesh[];
  brows: THREE.Mesh[];
  muzzleFlashL: THREE.Mesh;
  muzzleFlashR: THREE.Mesh;
  muzzleFlashSG: THREE.Mesh;
  stowedBow: THREE.Group;
  stowedScattergun: THREE.Group;
  stowedPistols: THREE.Mesh[];
}

export function buildCharacterRig(textures: ProceduralTextureSet): BuiltCharacterRig {
  const root = new THREE.Group();
  root.name = 'DrNadiaReyes';

  const pelvis = new THREE.Group();
  const spine = new THREE.Group();
  const head = new THREE.Group();
  const braidSegments: THREE.Group[] = [];
  const looseHairCards: THREE.Mesh[] = [];
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftForearm = new THREE.Group();
  const rightForearm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftShin = new THREE.Group();
  const rightShin = new THREE.Group();
  const leftWristSocket = new THREE.Object3D();
  const leftPistol = new THREE.Group();
  const rightPistol = new THREE.Group();
  const bowGroup = new THREE.Group();
  const scattergunGroup = new THREE.Group();
  const eyelids: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];
  const stowedPistols: THREE.Mesh[] = [];

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc48b66, emissive: 0x6e2e14, emissiveIntensity: 0.08, roughness: 0.6, metalness: 0.0 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x9b5a4a, roughness: 0.42, metalness: 0.0 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeee8df, roughness: 0.18 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2d1d12, roughness: 0.08, metalness: 0.15 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x2b1910, roughness: 0.72 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xdfd3bc, map: textures.ribbedCotton.map, normalMap: textures.ribbedCotton.normalMap, roughnessMap: textures.ribbedCotton.roughnessMap, roughness: 0.92, metalness: 0.0 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x9aa48e, map: textures.ripstop.map, normalMap: textures.ripstop.normalMap, roughnessMap: textures.ripstop.roughnessMap, roughness: 0.9, metalness: 0.04 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: 0xa69378, map: textures.twill.map, normalMap: textures.twill.normalMap, roughnessMap: textures.twill.roughnessMap, roughness: 0.89, metalness: 0.02 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x353736, roughness: 0.72, metalness: 0.1 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0xb87e54, map: textures.leather.map, normalMap: textures.leather.normalMap, roughnessMap: textures.leather.roughnessMap, roughness: 0.62, metalness: 0.06 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8f7752, roughness: 0.96, metalness: 0.0 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x453123, normalMap: textures.leather.normalMap, roughness: 0.72, metalness: 0.06 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e1915, roughness: 0.94 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x331f15, roughness: 0.45, metalness: 0.08 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x292f35, roughness: 0.28, metalness: 0.88 });
  const pistolBarrelMat = new THREE.MeshStandardMaterial({ color: 0x2f353b, emissive: 0xd96b27, emissiveIntensity: 0, roughness: 0.24, metalness: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd6b272, map: textures.polishedBrass.map, roughness: 0.24, metalness: 0.94 });
  const grappleEmitterMat = new THREE.MeshStandardMaterial({ color: 0xa18048, emissive: 0xd6a44e, emissiveIntensity: 0.18, roughness: 0.24, metalness: 0.9 });
  const scannerRingMat = new THREE.MeshStandardMaterial({ color: 0x509ea0, emissive: 0x52c7c2, emissiveIntensity: 0.16, roughness: 0.2, metalness: 0.82 });

  // Dynamic contact shadow
  const shadowGeo = new THREE.CircleGeometry(0.72, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, opacity: 0.56, depthWrite: false });
  const contactShadow = new THREE.Mesh(shadowGeo, contactShadowMat);
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // Pelvis
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);
  const hipCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.12, 8, 12), trouserMat);
  hipCore.rotation.z = Math.PI / 2;
  hipCore.scale.set(0.86, 1.0, 0.82);
  hipCore.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.168, 0.056, 16), leatherMat);
  belt.scale.set(1.04, 1, 0.7);
  belt.position.y = 0.065;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.044, 0.025), brassMat);
  buckle.position.set(0, 0.065, -0.118);
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.052), leatherMat);
  pouchL.position.set(-0.155, 0.04, 0.04);
  const pouchR = pouchL.clone();
  pouchR.position.x = 0.155;
  const hipSatchel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.075), leatherMat);
  hipSatchel.position.set(0.05, 0.04, 0.13);
  const satchelFlap = new THREE.Mesh(new THREE.BoxGeometry(0.166, 0.042, 0.082), leatherMat);
  satchelFlap.position.set(0, 0.042, 0.002);
  hipSatchel.add(satchelFlap);
  const carabiner = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 12), brassMat);
  carabiner.position.set(-0.14, 0.02, 0.09);
  pelvis.add(hipCore, belt, buckle, pouchL, pouchR, hipSatchel, carabiner);

  // Spine & lofted torso + expedition vest
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);
  const torsoGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.118, 0.0), new THREE.Vector2(0.112, 0.09), new THREE.Vector2(0.128, 0.19),
    new THREE.Vector2(0.148, 0.3), new THREE.Vector2(0.14, 0.38), new THREE.Vector2(0.085, 0.42),
  ], 18);
  torsoGeo.scale(1.06, 1.0, 0.72);
  const torso = new THREE.Mesh(torsoGeo, tankMat);
  torso.castShadow = true;
  const vestGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.132, 0.08), new THREE.Vector2(0.146, 0.2), new THREE.Vector2(0.16, 0.31),
    new THREE.Vector2(0.15, 0.39), new THREE.Vector2(0.112, 0.415),
  ], 18);
  vestGeo.scale(1.06, 1.0, 0.78);
  const vestShell = new THREE.Mesh(vestGeo, vestMat);
  vestShell.castShadow = true;
  const vestCollar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 16), vestMat);
  vestCollar.rotation.x = Math.PI / 2;
  vestCollar.position.set(0, 0.41, 0.005);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.245), leatherMat);
  strap.position.set(0, 0.26, 0);
  strap.rotation.z = 0.54;
  const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), brassMat);
  dRing.position.set(-0.08, 0.31, -0.13);
  spine.add(torso, vestShell, vestCollar, strap, dRing);

  // Field pack + bedroll + canteen + rope + quiver with fletched arrows
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.31, 0.12), leatherMat);
  pack.position.set(0, 0.25, 0.145);
  pack.castShadow = true;
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.132), vestMat);
  packFlap.position.set(0, 0.365, 0.148);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.27, 12), vestMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.435, 0.145);
  for (const sx of [-0.068, 0.068]) {
    const cStrap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.29, 0.016), soleMat);
    cStrap.position.set(sx, 0.25, 0.208);
    const cBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 0.02), brassMat);
    cBuckle.position.set(sx, 0.31, 0.214);
    spine.add(cStrap, cBuckle);
  }
  const quiverTube = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.32, 8), leatherMat);
  quiverTube.position.set(-0.115, 0.32, 0.17);
  quiverTube.rotation.set(0.08, 0, 0.22);
  const quiverLip = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.005, 6, 12), brassMat);
  quiverLip.rotation.x = Math.PI / 2;
  quiverLip.position.y = 0.16;
  quiverTube.add(quiverLip);
  const fletchMat = new THREE.MeshBasicMaterial({ color: 0xd9a84c });
  const quiverArrows: THREE.Object3D[] = [];
  for (let ai = 0; ai < 3; ai++) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 5), leatherMat);
    shaft.position.set((ai - 1) * 0.012, 0.22, (ai % 2 === 0 ? 1 : -1) * 0.008);
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.052, 0.003), fletchMat);
    vane.position.y = 0.055;
    shaft.add(vane);
    quiverTube.add(shaft);
    quiverArrows.push(shaft);
  }
  // Flowing 2-segment expedition scarf trailing Nadia's collar
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xb85236,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.017, 6, 14), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 0.445, 0.01);
  spine.add(scarfRing);
  const scarfSegments: THREE.Group[] = [];
  const scarfTailA = new THREE.Group();
  scarfTailA.position.set(0.095, 0.455, 0.218);
  const sClothA = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.18, 0.015), scarfMat);
  sClothA.position.set(0, -0.09, 0);
  scarfTailA.add(sClothA);
  const scarfTailB = new THREE.Group();
  scarfTailB.position.set(0, -0.17, 0);
  const sClothB = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.19, 0.012), scarfMat);
  sClothB.position.set(0, -0.095, 0);
  scarfTailB.add(sClothB);
  scarfTailA.add(scarfTailB);
  spine.add(scarfTailA);
  scarfSegments.push(scarfTailA, scarfTailB);
  const packCanteen = new THREE.Group();
  packCanteen.position.set(-0.14, 0.255, 0.145);
  const canteen = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.11, 10), gunmetalMat);
  canteen.position.y = -0.035;
  const canteenCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.025, 8), brassMat);
  canteenCap.position.y = 0.03;
  const canteenBand = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.005, 6, 12), leatherMat);
  canteenBand.rotation.x = Math.PI / 2;
  canteenBand.position.y = -0.035;
  packCanteen.add(canteen, canteenCap, canteenBand);
  const packRope = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.014, 8, 18), ropeMat);
  packRope.rotation.y = Math.PI * 0.42;
  packRope.rotation.x = 0.28;
  packRope.position.set(0.135, 0.24, 0.155);
  spine.add(pack, packFlap, bedroll, quiverTube, packCanteen, packRope);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.11, 12), skinMat);
  neck.position.set(0, 0.455, 0);
  spine.add(neck);
  head.position.set(0, 0.56, 0);
  spine.add(head);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), skinMat);
  cranium.scale.set(0.92, 1.07, 0.96);
  cranium.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.042, 0.06, 12), skinMat);
  jaw.position.set(0, -0.052, -0.032);
  jaw.scale.set(1.05, 1, 0.95);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.038, 6), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0, -0.008, -0.102);
  const lipUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.022, 4, 6), lipMat);
  lipUpper.rotation.z = Math.PI / 2;
  lipUpper.position.set(0, -0.035, -0.095);
  const lipLower = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.018, 4, 6), lipMat);
  lipLower.rotation.z = Math.PI / 2;
  lipLower.position.set(0, -0.044, -0.094);
  head.add(cranium, jaw, nose, lipUpper, lipLower);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), skinMat);
    ear.scale.set(0.45, 1.05, 0.72);
    ear.position.set(sx * 0.095, -0.006, 0.0);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.007, 0.012), browMat);
    brow.position.set(sx * 0.032, 0.022, -0.092);
    brow.rotation.z = sx * -0.08;
    brows.push(brow);
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeWhiteMat);
    eyeW.position.set(sx * 0.031, 0.006, -0.089);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 8, 6), irisMat);
    iris.position.set(sx * 0.031, 0.006, -0.098);
    const eyelid = new THREE.Mesh(new THREE.SphereGeometry(0.0132, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), skinMat);
    eyelid.position.set(sx * 0.031, 0.006, -0.09);
    eyelid.rotation.x = -Math.PI * 0.42;
    eyelids.push(eyelid);
    head.add(ear, brow, eyeW, iris, eyelid);
  }

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.114, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64), hairMat);
  hairCap.position.set(0, 0.016, 0.02);
  head.add(hairCap);
  for (const sx of [-0.088, 0.088]) {
    const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.085, 4, 8), hairMat);
    lock.position.set(sx, -0.01, -0.038);
    lock.rotation.x = 0.18;
    head.add(lock);
  }
  const hairCardMat = new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.48, metalness: 0.08, side: THREE.DoubleSide });
  const strandGeo = new THREE.ConeGeometry(0.012, 0.115, 3);
  strandGeo.scale(1.2, 1.0, 0.25);
  strandGeo.rotateX(Math.PI);
  strandGeo.translate(0, -0.056, 0);
  for (const [hx, hy, hz, rx, rz] of [
    [-0.082, 0.012, -0.028, 0.1, -0.1], [0.082, 0.012, -0.028, 0.1, 0.1],
    [-0.056, -0.042, 0.076, -0.14, -0.06], [0.056, -0.042, 0.076, -0.14, 0.06],
    [-0.024, -0.052, 0.086, -0.12, -0.03], [0.024, -0.052, 0.086, -0.12, 0.03],
  ] as [number, number, number, number, number][]) {
    const card = new THREE.Mesh(strandGeo, hairCardMat);
    card.position.set(hx, hy, hz);
    card.rotation.set(rx, 0, rz);
    card.userData = { baseRx: rx, baseRz: rz };
    head.add(card);
    looseHairCards.push(card);
  }

  let parentObj: THREE.Object3D = head;
  for (let i = 0; i < 5; i++) {
    const segGroup = new THREE.Group();
    segGroup.position.set(0, i === 0 ? -0.025 : -0.092, i === 0 ? 0.108 : 0.008);
    const radius = 0.036 - i * 0.0046;
    const bead = new THREE.Mesh(new THREE.CapsuleGeometry(radius, 0.058, 5, 8), hairMat);
    bead.position.y = -0.036;
    bead.castShadow = true;
    segGroup.add(bead);
    if (i === 0 || i === 2 || i === 4) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.06, 0.007, 6, 12), brassMat);
      tie.rotation.x = Math.PI / 2;
      tie.position.y = -0.01;
      segGroup.add(tie);
    }
    parentObj.add(segGroup);
    braidSegments.push(segGroup);
    parentObj = segGroup;
  }

  // Smooth tapered shoulder/deltoid caps blending cleanly into torso vest
  const deltoidGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.044, -0.075),
    new THREE.Vector2(0.058, -0.02),
    new THREE.Vector2(0.062, 0.025),
    new THREE.Vector2(0.044, 0.064),
  ], 12);
  for (const sx of [-1, 1]) {
    const deltoid = new THREE.Mesh(deltoidGeo, skinMat);
    deltoid.scale.set(1.06, 1.02, 0.96);
    deltoid.position.set(sx * 0.172, 0.352, 0);
    deltoid.rotation.z = sx * -0.18;
    const shoulderCuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.013, 8, 16), leatherMat);
    shoulderCuff.rotation.y = Math.PI / 2;
    shoulderCuff.position.set(sx * 0.145, 0.358, 0);
    spine.add(deltoid, shoulderCuff);
  }

  const buildHand = (side: number): THREE.Group => {
    const h = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.026, 4, 8), skinMat);
    palm.scale.set(0.92, 1.0, 1.12);
    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.024, 4, 8), skinMat);
    fingers.position.set(0, -0.026, -0.014);
    fingers.rotation.x = 0.42;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 6), skinMat);
    thumb.position.set(side * -0.022, -0.004, -0.016);
    thumb.rotation.set(0.45, 0, side * 0.55);
    const gloveBand = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), leatherMat);
    gloveBand.rotation.x = Math.PI / 2;
    gloveBand.position.y = 0.03;
    h.add(palm, fingers, thumb, gloveBand);
    h.position.set(0, -0.232, -0.008);
    return h;
  };

  // Left Arm (Kinetix-IV magnetic piton grapple gauntlet)
  leftArm.position.set(-0.185, 0.352, 0);
  spine.add(leftArm);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.21, 6, 10), skinMat);
  lUpper.position.y = -0.132;
  lUpper.castShadow = true;
  const lElbowCuff = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 8, 14), padMat);
  lElbowCuff.rotation.x = Math.PI / 2;
  lElbowCuff.position.y = -0.245;
  leftArm.add(lUpper, lElbowCuff);
  leftForearm.position.set(0, -0.265, 0);
  leftArm.add(leftForearm);
  const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.19, 6, 10), skinMat);
  lFore.position.y = -0.115;
  const lBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.039, 0.16, 12), leatherMat);
  lBracer.position.y = -0.14;
  const lBracerTrim = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.006, 6, 14), brassMat);
  lBracerTrim.rotation.x = Math.PI / 2;
  lBracerTrim.position.y = -0.062;
  const grappleHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.105, 8), grappleEmitterMat);
  grappleHousing.position.set(-0.026, -0.155, -0.036);
  const grappleNozzle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 12), brassMat);
  grappleNozzle.rotation.x = Math.PI / 2;
  grappleNozzle.position.set(-0.026, -0.205, -0.036);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 10), ropeMat);
  spool.rotation.z = Math.PI / 2;
  spool.position.set(-0.045, -0.125, -0.036);
  const spoolFlangeL = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 12), brassMat);
  spoolFlangeL.rotation.y = Math.PI / 2;
  spoolFlangeL.position.set(-0.062, -0.125, -0.036);
  const spoolFlangeR = spoolFlangeL.clone();
  spoolFlangeR.position.x = -0.028;
  leftWristSocket.position.set(-0.03, -0.16, -0.058);
  leftForearm.add(lFore, buildHand(-1), lBracer, lBracerTrim, grappleHousing, grappleNozzle, spool, spoolFlangeL, spoolFlangeR, leftWristSocket);

  // Right Arm (Ocular Pulse scanner bracer + diegetic recharge arc)
  rightArm.position.set(0.185, 0.352, 0);
  spine.add(rightArm);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.21, 6, 10), skinMat);
  rUpper.position.y = -0.132;
  rUpper.castShadow = true;
  const rElbowCuff = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 8, 14), padMat);
  rElbowCuff.rotation.x = Math.PI / 2;
  rElbowCuff.position.y = -0.245;
  rightArm.add(rUpper, rElbowCuff);
  rightForearm.position.set(0, -0.265, 0);
  rightArm.add(rightForearm);
  const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.19, 6, 10), skinMat);
  rFore.position.y = -0.115;
  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.039, 0.16, 12), leatherMat);
  rBracer.position.y = -0.14;
  const rBracerTrim = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.006, 6, 14), brassMat);
  rBracerTrim.rotation.x = Math.PI / 2;
  rBracerTrim.position.y = -0.062;
  const scannerBand = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.008, 8, 18), scannerRingMat);
  scannerBand.rotation.x = Math.PI / 2;
  scannerBand.position.y = -0.18;
  const scannerArcMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.053, 0.004, 6, 16, Math.PI * 1.45),
    new THREE.MeshBasicMaterial({ color: 0x52c7c2, transparent: true, opacity: 0.9 })
  );
  scannerArcMesh.rotation.x = Math.PI / 2;
  scannerArcMesh.position.y = -0.18;
  const scannerBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.014, 12), brassMat);
  scannerBezel.rotation.z = Math.PI / 2;
  scannerBezel.position.set(0.045, -0.175, -0.02);
  rightForearm.add(rFore, buildHand(1), rBracer, rBracerTrim, scannerBand, scannerArcMesh, scannerBezel);

  // Dual Kestrel-9 pistols with thermal barrel material
  const makePistol = (): { group: THREE.Group; slide: THREE.Mesh } => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.19), gunmetalMat);
    frame.position.set(0, -0.012, -0.068);
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.21), gunmetalMat);
    slide.position.set(0, 0.008, -0.075);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.214, 8), pistolBarrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, -0.088);
    const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.048, 8), brassMat);
    comp.rotation.x = Math.PI / 2;
    comp.position.set(0, 0.006, -0.198);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.012), brassMat);
    frontSight.position.set(0, 0.028, -0.175);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.098, 0.044), leatherMat);
    grip.position.set(0, -0.052, 0.0);
    grip.rotation.x = 0.22;
    g.add(frame, slide, barrel, comp, frontSight, grip);
    g.position.set(0, -0.24, -0.02);
    g.rotation.x = Math.PI / 2;
    return { group: g, slide };
  };
  const pL = makePistol();
  const pR = makePistol();
  leftPistol.add(pL.group);
  rightPistol.add(pR.group);
  leftForearm.add(leftPistol);
  rightForearm.add(rightPistol);

  // Active Recurve Expedition Bow
  const riser = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.3, 0.048), brassMat);
  const upperLimbGeo = new THREE.BoxGeometry(0.022, 0.46, 0.026);
  upperLimbGeo.translate(0, 0.23, 0);
  const bowUpperLimb = new THREE.Mesh(upperLimbGeo, leatherMat);
  bowUpperLimb.position.set(0, 0.14, 0.01);
  bowUpperLimb.rotation.x = 0.24;
  const lowerLimbGeo = new THREE.BoxGeometry(0.022, 0.46, 0.026);
  lowerLimbGeo.translate(0, -0.23, 0);
  const bowLowerLimb = new THREE.Mesh(lowerLimbGeo, leatherMat);
  bowLowerLimb.position.set(0, -0.14, 0.01);
  bowLowerLimb.rotation.x = -0.24;
  const strMat = new THREE.MeshBasicMaterial({ color: 0xefe2cb });
  const strSegGeo = new THREE.CylinderGeometry(0.0026, 0.0026, 0.56, 6);
  const bowStrTop = new THREE.Mesh(strSegGeo, strMat);
  const bowStrBot = new THREE.Mesh(strSegGeo, strMat);
  const nockedArrow = new THREE.Group();
  const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.72, 6), leatherMat);
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.z = -0.22;
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.06, 4), gunmetalMat);
  arrowTip.rotation.x = -Math.PI / 2;
  arrowTip.position.z = -0.58;
  const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.075), fletchMat);
  fletch.position.z = 0.1;
  const fletchV = fletch.clone();
  fletchV.rotation.z = Math.PI / 2;
  nockedArrow.add(arrowShaft, arrowTip, fletch, fletchV);
  bowGroup.add(riser, bowUpperLimb, bowLowerLimb, bowStrTop, bowStrBot, nockedArrow);
  bowGroup.position.set(0, -0.25, -0.06);
  bowGroup.visible = false;
  leftForearm.add(bowGroup);

  // Trench Scattergun
  const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.58, 10), gunmetalMat);
  sgBarrel.rotation.x = Math.PI / 2;
  sgBarrel.position.set(0, 0, -0.23);
  const sgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8), gunmetalMat);
  sgTube.rotation.x = Math.PI / 2;
  sgTube.position.set(0, -0.032, -0.18);
  const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.085, 0.34), leatherMat);
  sgStock.position.set(0, -0.025, 0.04);
  const sgPump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 10), brassMat);
  sgPump.rotation.x = Math.PI / 2;
  sgPump.position.set(0, -0.032, -0.26);
  scattergunGroup.add(sgBarrel, sgTube, sgStock, sgPump);
  scattergunGroup.position.set(0, -0.24, -0.04);
  scattergunGroup.rotation.x = Math.PI / 2;
  scattergunGroup.visible = false;
  rightForearm.add(scattergunGroup);

  // Sculpted slung recurve bow + scattergun
  const stowedBow = new THREE.Group();
  const sBowArc = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.016, 8, 22, Math.PI * 1.12), leatherMat);
  sBowArc.rotation.set(0.08, 0, Math.PI * 0.44);
  const sBowTipA = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.09, 6), brassMat);
  sBowTipA.position.set(-0.34, 0.13, 0);
  sBowTipA.rotation.z = 0.65;
  const sBowTipB = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.09, 6), brassMat);
  sBowTipB.position.set(0.06, -0.35, 0);
  sBowTipB.rotation.z = -1.2;
  const sBowString = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.68, 6), new THREE.MeshBasicMaterial({ color: 0xe6d8be }));
  sBowString.position.set(0, -0.02, 0);
  const sBowRiser = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.17, 0.034), brassMat);
  sBowRiser.position.set(0.35, 0, 0);
  stowedBow.add(sBowArc, sBowTipA, sBowTipB, sBowString, sBowRiser);
  stowedBow.position.set(-0.04, 0.25, 0.165);
  stowedBow.rotation.set(0.06, 0.08, -0.45);
  spine.add(stowedBow);

  const stowedScattergun = new THREE.Group();
  const sSgBar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.56, 8), gunmetalMat);
  const sSgStk = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.055), leatherMat);
  sSgStk.position.y = -0.32;
  const sSgBand = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 8), brassMat);
  sSgBand.position.y = 0.08;
  stowedScattergun.add(sSgBar, sSgStk, sSgBand);
  stowedScattergun.position.set(0.11, 0.26, 0.165);
  stowedScattergun.rotation.set(0.08, 0, 0.54);
  spine.add(stowedScattergun);

  const makeFlash = (scale: number) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1 * scale, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd584, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    m.visible = false;
    return m;
  };
  const muzzleFlashL = makeFlash(0.95);
  muzzleFlashL.position.set(0, -0.23, -0.24);
  leftPistol.add(muzzleFlashL);
  const muzzleFlashR = makeFlash(0.95);
  muzzleFlashR.position.set(0, -0.23, -0.24);
  rightPistol.add(muzzleFlashR);
  const muzzleFlashSG = makeFlash(1.55);
  muzzleFlashSG.position.set(0, 0, -0.56);
  scattergunGroup.add(muzzleFlashSG);

  // Legs with beveled boot collars
  const buildLeg = (side: number, legGroup: THREE.Group, shinGroup: THREE.Group) => {
    legGroup.position.set(side * 0.105, -0.04, 0);
    pelvis.add(legGroup);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.33, 6, 10), trouserMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    const holsterStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.072, 0.042, 12), leatherMat);
    holsterStrap.position.y = -0.19;
    const holsterBox = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.155, 0.095), leatherMat);
    holsterBox.position.set(side * 0.082, -0.195, 0.01);
    const holsterClip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, 0.025), brassMat);
    holsterClip.position.set(side * 0.105, -0.15, -0.01);
    const stowedGrip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.075, 0.038), gunmetalMat);
    stowedGrip.position.set(side * 0.09, -0.105, 0.02);
    stowedGrip.rotation.x = 0.35;
    stowedPistols.push(stowedGrip);
    legGroup.add(thigh, holsterStrap, holsterBox, holsterClip, stowedGrip);

    shinGroup.position.set(0, -0.44, 0);
    legGroup.add(shinGroup);
    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.088, 0.048), padMat);
    kneePad.position.set(0, 0.015, -0.056);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.051, 0.28, 6, 10), trouserMat);
    calf.position.y = -0.17;
    calf.castShadow = true;
    const bootCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.054, 0.145, 12), bootMat);
    bootCollar.position.y = -0.355;
    const bootBevel = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.011, 8, 14), leatherMat);
    bootBevel.rotation.x = Math.PI / 2;
    bootBevel.position.y = -0.286;
    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.068, 0.215), bootMat);
    bootFoot.position.set(0, -0.425, -0.045);
    bootFoot.castShadow = true;
    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.024, 0.228), soleMat);
    bootSole.position.set(0, -0.464, -0.045);
    shinGroup.add(kneePad, calf, bootCollar, bootBevel, bootFoot, bootSole);
  };
  buildLeg(-1, leftLeg, leftShin);
  buildLeg(1, rightLeg, rightShin);
  for (const gp of stowedPistols) gp.visible = false;

  // Batch rigid static sub-meshes per bone to keep draw calls minimal
  batchGroupStaticMeshes(pelvis, { exclude: new Set<THREE.Object3D>([spine, hipSatchel, ...stowedPistols]) });
  batchGroupStaticMeshes(spine, { exclude: new Set<THREE.Object3D>([head, leftArm, rightArm, packCanteen, packRope, stowedBow, stowedScattergun, scarfTailA, ...quiverArrows]) });
  batchGroupStaticMeshes(head, { exclude: new Set<THREE.Object3D>([...braidSegments, ...looseHairCards, ...eyelids, ...brows]) });
  batchGroupStaticMeshes(leftArm, { exclude: new Set<THREE.Object3D>([leftForearm]) });
  batchGroupStaticMeshes(leftForearm, { exclude: new Set<THREE.Object3D>([leftWristSocket, leftPistol, bowGroup]) });
  batchGroupStaticMeshes(rightArm, { exclude: new Set<THREE.Object3D>([rightForearm]) });
  batchGroupStaticMeshes(rightForearm, { exclude: new Set<THREE.Object3D>([rightPistol, scattergunGroup, scannerArcMesh]) });
  batchGroupStaticMeshes(leftLeg, { exclude: new Set<THREE.Object3D>([leftShin]) });
  batchGroupStaticMeshes(leftShin);
  batchGroupStaticMeshes(rightLeg, { exclude: new Set<THREE.Object3D>([rightShin]) });
  batchGroupStaticMeshes(rightShin);
  batchGroupStaticMeshes(leftPistol, { exclude: new Set<THREE.Object3D>([pL.slide, muzzleFlashL]) });
  batchGroupStaticMeshes(rightPistol, { exclude: new Set<THREE.Object3D>([pR.slide, muzzleFlashR]) });
  batchGroupStaticMeshes(scattergunGroup, { exclude: new Set<THREE.Object3D>([sgPump, muzzleFlashSG]) });
  batchGroupStaticMeshes(stowedBow);
  batchGroupStaticMeshes(stowedScattergun);
  batchGroupStaticMeshes(packCanteen);

  return {
    root, contactShadow, contactShadowMat, pelvis, spine, head, braidSegments, looseHairCards,
    leftArm, rightArm, leftForearm, rightForearm, leftLeg, rightLeg, leftShin, rightShin,
    leftWristSocket, leftPistol, rightPistol, pistolSlideL: pL.slide, pistolSlideR: pR.slide, pistolBarrelMat,
    bowGroup, bowUpperLimb, bowLowerLimb, bowStrTop, bowStrBot, nockedArrow,
    scattergunGroup, sgPump, grappleEmitterMat, scannerRingMat, scannerArcMesh,
    bootMat, trouserMat, tankMat, vestMat, scarfMat, scarfSegments, quiverArrows, hipSatchel, packCanteen, packRope,
    eyelids, brows, muzzleFlashL, muzzleFlashR, muzzleFlashSG,
    stowedBow, stowedScattergun, stowedPistols,
  };
}
