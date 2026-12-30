import * as THREE from 'three';
import { computeFootIkAdjustment } from '../core/rules';
import type { TraversalState, WeaponId } from '../types';
import type { ProceduralTextureSet } from './TextureFactory';
import { batchGroupStaticMeshes } from './world/GeometryBatcher';

const _wristScratch = new THREE.Vector3();

/**
 * Dr. Nadia Reyes — ~1.72m articulated expedition archaeologist.
 * Sculpted facial planes, articulated hands, leather pack with cinch straps/canteen/rope coil,
 * 5-link spring-damper braid chain, Kinetix-IV magnetic piton grapple gauntlet,
 * Ocular Pulse scanner bezel, bowstring + nocked arrow, alternating firearm muzzle flashes,
 * dynamic raycast contact shadow, and wetness sheen/dust wear.
 */
export class CharacterRig {
  public readonly root = new THREE.Group();
  public readonly contactShadow: THREE.Mesh;
  public readonly contactShadowMat: THREE.MeshBasicMaterial;
  public readonly pelvis = new THREE.Group();
  public readonly spine = new THREE.Group();
  public readonly head = new THREE.Group();
  public readonly braidSegments: THREE.Group[] = [];

  public readonly leftArm = new THREE.Group();
  public readonly rightArm = new THREE.Group();
  public readonly leftForearm = new THREE.Group();
  public readonly rightForearm = new THREE.Group();

  public readonly leftLeg = new THREE.Group();
  public readonly rightLeg = new THREE.Group();
  public readonly leftShin = new THREE.Group();
  public readonly rightShin = new THREE.Group();

  private readonly leftWristSocket = new THREE.Object3D();
  private readonly leftPistol = new THREE.Group();
  private readonly rightPistol = new THREE.Group();
  private readonly pistolSlideL: THREE.Mesh;
  private readonly pistolSlideR: THREE.Mesh;
  private readonly bowGroup = new THREE.Group();
  private readonly bowUpperLimb: THREE.Mesh;
  private readonly bowLowerLimb: THREE.Mesh;
  private readonly bowStrTop: THREE.Mesh;
  private readonly bowStrBot: THREE.Mesh;
  private readonly nockedArrow: THREE.Group;
  private readonly scattergunGroup = new THREE.Group();
  private readonly sgPump: THREE.Mesh;
  private readonly grappleEmitterMat: THREE.MeshStandardMaterial;
  private readonly scannerRingMat: THREE.MeshStandardMaterial;
  private readonly bootMat: THREE.MeshStandardMaterial;
  private readonly trouserMat: THREE.MeshStandardMaterial;
  private readonly tankMat: THREE.MeshStandardMaterial;
  private readonly vestMat: THREE.MeshStandardMaterial;
  private readonly hipSatchel: THREE.Mesh;
  private readonly packCanteen: THREE.Group;
  private readonly packRope: THREE.Mesh;
  private readonly eyelids: THREE.Mesh[] = [];
  private readonly brows: THREE.Mesh[] = [];
  private readonly muzzleFlashL: THREE.Mesh;
  private readonly muzzleFlashR: THREE.Mesh;
  private readonly muzzleFlashSG: THREE.Mesh;
  private readonly stowedBow: THREE.Group;
  private readonly stowedScattergun: THREE.Group;
  private readonly stowedPistols: THREE.Mesh[] = [];
  private muzzleTimer = 0;
  private slideKickL = 0;
  private slideKickR = 0;
  private sgPumpTimer = 0;
  private bowDraw = 0;
  private bowVibe = 0;
  private blinkTimer = 2.6;
  private blinkPhase = 0;
  private wasAirborne = false;
  private landDip = 0;
  private smoothedSpeed = 0;

  private gaitPhase = 0;
  private wetness = 0;
  private dustLevel = 0;
  private braidAngleX = 0.16;
  private braidVelX = 0;
  private braidAngleZ = 0;
  private braidVelZ = 0;
  private bankAngle = 0;
  private prevYaw = 0;
  private readonly looseHairCards: THREE.Mesh[] = [];
  private lastWeapon: WeaponId = 'pistols';

  constructor(textures: ProceduralTextureSet) {
    this.root.name = 'DrNadiaReyes';

    // Subtle warm subsurface-tinted skin so golden sunlight wraps softly across face & ears
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xc48b66,
      emissive: 0x6e2e14,
      emissiveIntensity: 0.08,
      roughness: 0.6,
      metalness: 0.0,
    });
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0x9b5a4a,
      roughness: 0.42,
      metalness: 0.0,
    });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xeee8df,
      roughness: 0.18,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x2d1d12,
      roughness: 0.08,
      metalness: 0.15,
    });
    const browMat = new THREE.MeshStandardMaterial({
      color: 0x2b1910,
      roughness: 0.72,
    });
    this.tankMat = new THREE.MeshStandardMaterial({
      color: 0xdfd3bc,
      map: textures.ribbedCotton.map,
      normalMap: textures.ribbedCotton.normalMap,
      roughnessMap: textures.ribbedCotton.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
    });
    const tankMat = this.tankMat;
    this.vestMat = new THREE.MeshStandardMaterial({
      color: 0x9aa48e,
      map: textures.ripstop.map,
      normalMap: textures.ripstop.normalMap,
      roughnessMap: textures.ripstop.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
    });
    const vestMat = this.vestMat;
    this.trouserMat = new THREE.MeshStandardMaterial({
      color: 0xa69378,
      map: textures.twill.map,
      normalMap: textures.twill.normalMap,
      roughnessMap: textures.twill.roughnessMap,
      roughness: 0.89,
      metalness: 0.02,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x353736,
      roughness: 0.72,
      metalness: 0.1,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0xb87e54,
      map: textures.leather.map,
      normalMap: textures.leather.normalMap,
      roughnessMap: textures.leather.roughnessMap,
      roughness: 0.62,
      metalness: 0.06,
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0x8f7752,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: 0x453123,
      normalMap: textures.leather.normalMap,
      roughness: 0.72,
      metalness: 0.06,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: 0x1e1915,
      roughness: 0.94,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x331f15,
      roughness: 0.45,
      metalness: 0.08,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x292f35,
      roughness: 0.28,
      metalness: 0.88,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd6b272,
      map: textures.polishedBrass.map,
      roughness: 0.24,
      metalness: 0.94,
    });
    this.grappleEmitterMat = new THREE.MeshStandardMaterial({
      color: 0xa18048,
      emissive: 0xd6a44e,
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.9,
    });
    this.scannerRingMat = new THREE.MeshStandardMaterial({
      color: 0x509ea0,
      emissive: 0x52c7c2,
      emissiveIntensity: 0.16,
      roughness: 0.2,
      metalness: 0.82,
    });

    // Dynamic contact shadow grounded via height fade/scale
    const shadowGeo = new THREE.CircleGeometry(0.72, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    this.contactShadow.position.y = 0.015;
    this.root.add(this.contactShadow);

    // Pelvis (~0.94m height)
    this.pelvis.position.set(0, 0.94, 0);
    this.root.add(this.pelvis);

    const hipCore = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.12, 8, 12),
      this.trouserMat
    );
    hipCore.rotation.z = Math.PI / 2;
    hipCore.scale.set(0.86, 1.0, 0.82);
    hipCore.castShadow = true;
    this.pelvis.add(hipCore);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.162, 0.168, 0.056, 16),
      leatherMat
    );
    belt.scale.set(1.04, 1, 0.7);
    belt.position.y = 0.065;
    this.pelvis.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.044, 0.025), brassMat);
    buckle.position.set(0, 0.065, -0.118);
    this.pelvis.add(buckle);

    const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.052), leatherMat);
    pouchL.position.set(-0.155, 0.04, 0.04);
    const pouchR = pouchL.clone();
    pouchR.position.x = 0.155;
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.075), leatherMat);
    satchel.position.set(0.05, 0.04, 0.13);
    const satchelFlap = new THREE.Mesh(new THREE.BoxGeometry(0.166, 0.042, 0.082), leatherMat);
    satchelFlap.position.set(0, 0.042, 0.002);
    satchel.add(satchelFlap);
    this.hipSatchel = satchel;
    const carabiner = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 12), brassMat);
    carabiner.position.set(-0.14, 0.02, 0.09);
    this.pelvis.add(pouchL, pouchR, satchel, carabiner);

    // Spine / torso + expedition vest
    this.spine.position.set(0, 0.08, 0);
    this.pelvis.add(this.spine);

    // Organic lofted female torso contour (LatheGeometry — waist-to-ribcage-to-clavicle taper)
    const torsoPts = [
      new THREE.Vector2(0.118, 0.0),
      new THREE.Vector2(0.112, 0.09),
      new THREE.Vector2(0.128, 0.19),
      new THREE.Vector2(0.148, 0.3),
      new THREE.Vector2(0.14, 0.38),
      new THREE.Vector2(0.085, 0.42),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
    torsoGeo.scale(1.06, 1.0, 0.72);
    const torso = new THREE.Mesh(torsoGeo, tankMat);
    torso.castShadow = true;
    this.spine.add(torso);

    const vestPts = [
      new THREE.Vector2(0.132, 0.08),
      new THREE.Vector2(0.146, 0.2),
      new THREE.Vector2(0.16, 0.31),
      new THREE.Vector2(0.15, 0.39),
      new THREE.Vector2(0.112, 0.415),
    ];
    const vestGeo = new THREE.LatheGeometry(vestPts, 18);
    vestGeo.scale(1.06, 1.0, 0.78);
    const vestShell = new THREE.Mesh(vestGeo, vestMat);
    vestShell.castShadow = true;
    this.spine.add(vestShell);

    const vestCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.022, 8, 16),
      vestMat
    );
    vestCollar.rotation.x = Math.PI / 2;
    vestCollar.position.set(0, 0.41, 0.005);
    this.spine.add(vestCollar);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.245), leatherMat);
    strap.position.set(0, 0.26, 0);
    strap.rotation.z = 0.54;
    const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), brassMat);
    dRing.position.set(-0.08, 0.31, -0.13);
    this.spine.add(strap, dRing);

    // Rear climbing field pack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.31, 0.12), leatherMat);
    pack.position.set(0, 0.25, 0.145);
    pack.castShadow = true;
    const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.132), vestMat);
    packFlap.position.set(0, 0.365, 0.148);
    const bedroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.27, 12),
      vestMat
    );
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.435, 0.145);
    for (const sx of [-0.068, 0.068]) {
      const cStrap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.29, 0.016), soleMat);
      cStrap.position.set(sx, 0.25, 0.208);
      const cBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 0.02), brassMat);
      cBuckle.position.set(sx, 0.31, 0.214);
      this.spine.add(cStrap, cBuckle);
    }
    const canteenGroup = new THREE.Group();
    canteenGroup.position.set(-0.14, 0.255, 0.145);
    const canteen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, 0.11, 10),
      gunmetalMat
    );
    canteen.position.y = -0.035;
    const canteenCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.025, 8),
      brassMat
    );
    canteenCap.position.y = 0.03;
    const canteenBand = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.005, 6, 12), leatherMat);
    canteenBand.rotation.x = Math.PI / 2;
    canteenBand.position.y = -0.035;
    canteenGroup.add(canteen, canteenCap, canteenBand);
    this.packCanteen = canteenGroup;
    const coilRope = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.014, 8, 18),
      ropeMat
    );
    coilRope.rotation.y = Math.PI * 0.42;
    coilRope.rotation.x = 0.28;
    coilRope.position.set(0.135, 0.24, 0.155);
    this.packRope = coilRope;
    this.spine.add(pack, packFlap, bedroll, canteenGroup, coilRope);

    // Neck & sculpted head with subtle facial planes
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.11, 12), skinMat);
    neck.position.set(0, 0.455, 0);
    this.spine.add(neck);

    this.head.position.set(0, 0.56, 0);
    this.spine.add(this.head);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), skinMat);
    cranium.scale.set(0.92, 1.07, 0.96);
    cranium.castShadow = true;
    this.head.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.042, 0.06, 12), skinMat);
    jaw.position.set(0, -0.052, -0.032);
    jaw.scale.set(1.05, 1, 0.95);
    this.head.add(jaw);

    // Sculpted facial planes: nose bridge, cheekbones, layered lips, glossy blinking eyes, brows, ears
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.038, 6), skinMat);
    nose.rotation.x = -Math.PI * 0.42;
    nose.position.set(0, -0.008, -0.102);
    const lipUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.022, 4, 6), lipMat);
    lipUpper.rotation.z = Math.PI / 2;
    lipUpper.position.set(0, -0.035, -0.095);
    const lipLower = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.018, 4, 6), lipMat);
    lipLower.rotation.z = Math.PI / 2;
    lipLower.position.set(0, -0.044, -0.094);
    this.head.add(nose, lipUpper, lipLower);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), skinMat);
      ear.scale.set(0.45, 1.05, 0.72);
      ear.position.set(sx * 0.095, -0.006, 0.0);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.007, 0.012), browMat);
      brow.position.set(sx * 0.032, 0.022, -0.092);
      brow.rotation.z = sx * -0.08;
      this.brows.push(brow);
      const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeWhiteMat);
      eyeW.position.set(sx * 0.031, 0.006, -0.089);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 8, 6), irisMat);
      iris.position.set(sx * 0.031, 0.006, -0.098);
      const eyelid = new THREE.Mesh(
        new THREE.SphereGeometry(0.0132, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
        skinMat
      );
      eyelid.position.set(sx * 0.031, 0.006, -0.09);
      eyelid.rotation.x = -Math.PI * 0.42;
      this.eyelids.push(eyelid);
      this.head.add(ear, brow, eyeW, iris, eyelid);
    }

    // Hair volume cap + side swept locks
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.114, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    hairCap.position.set(0, 0.016, 0.02);
    this.head.add(hairCap);
    for (const sx of [-0.088, 0.088]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.085, 4, 8), hairMat);
      lock.position.set(sx, -0.01, -0.038);
      lock.rotation.x = 0.18;
      this.head.add(lock);
    }

    // Loose tapered temple & nape hair cards with wind-coupled secondary sway
    const hairCardMat = new THREE.MeshStandardMaterial({
      color: 0x3b2418,
      roughness: 0.48,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const strandGeo = new THREE.ConeGeometry(0.012, 0.115, 3);
    strandGeo.scale(1.2, 1.0, 0.25);
    strandGeo.rotateX(Math.PI);
    strandGeo.translate(0, -0.056, 0);
    const strandSpecs: [number, number, number, number, number][] = [
      [-0.082, 0.012, -0.028, 0.1, -0.1],
      [0.082, 0.012, -0.028, 0.1, 0.1],
      [-0.056, -0.042, 0.076, -0.14, -0.06],
      [0.056, -0.042, 0.076, -0.14, 0.06],
      [-0.024, -0.052, 0.086, -0.12, -0.03],
      [0.024, -0.052, 0.086, -0.12, 0.03],
    ];
    for (const [hx, hy, hz, rx, rz] of strandSpecs) {
      const card = new THREE.Mesh(strandGeo, hairCardMat);
      card.position.set(hx, hy, hz);
      card.rotation.set(rx, 0, rz);
      card.userData = { baseRx: rx, baseRz: rz };
      this.head.add(card);
      this.looseHairCards.push(card);
    }

    // 5-segment articulated dark braid chain with brass cuffs
    let parentObj: THREE.Object3D = this.head;
    for (let i = 0; i < 5; i++) {
      const segGroup = new THREE.Group();
      segGroup.position.set(0, i === 0 ? -0.025 : -0.092, i === 0 ? 0.108 : 0.008);
      const radius = 0.036 - i * 0.0046;
      const bead = new THREE.Mesh(new THREE.CapsuleGeometry(radius, 0.058, 5, 8), hairMat);
      bead.position.y = -0.036;
      bead.castShadow = true;
      segGroup.add(bead);
      if (i === 0 || i === 2 || i === 4) {
        const tie = new THREE.Mesh(
          new THREE.TorusGeometry(radius * 1.06, 0.007, 6, 12),
          brassMat
        );
        tie.rotation.x = Math.PI / 2;
        tie.position.y = -0.01;
        segGroup.add(tie);
      }
      parentObj.add(segGroup);
      this.braidSegments.push(segGroup);
      parentObj = segGroup;
    }

    // Shoulders & Arms with softened vest caps
    for (const sx of [-1, 1]) {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), skinMat);
      deltoid.scale.set(1.06, 1.08, 0.96);
      deltoid.position.set(sx * 0.172, 0.352, 0);
      const shoulderCuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 6, 14), leatherMat);
      shoulderCuff.rotation.y = Math.PI / 2;
      shoulderCuff.position.set(sx * 0.145, 0.355, 0);
      this.spine.add(deltoid, shoulderCuff);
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
      const gloveBand = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 12), leatherMat);
      gloveBand.rotation.x = Math.PI / 2;
      gloveBand.position.y = 0.03;
      h.add(palm, fingers, thumb, gloveBand);
      h.position.set(0, -0.232, -0.008);
      return h;
    };

    // Left Arm (Kinetix-IV magnetic piton grapple gauntlet)
    this.leftArm.position.set(-0.185, 0.352, 0);
    this.spine.add(this.leftArm);
    const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.21, 6, 10), skinMat);
    lUpper.position.y = -0.132;
    lUpper.castShadow = true;
    const lElbowCuff = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 6, 12), padMat);
    lElbowCuff.rotation.x = Math.PI / 2;
    lElbowCuff.position.y = -0.245;
    this.leftArm.add(lUpper, lElbowCuff);

    this.leftForearm.position.set(0, -0.265, 0);
    this.leftArm.add(this.leftForearm);
    const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.19, 6, 10), skinMat);
    lFore.position.y = -0.115;
    const lHand = buildHand(-1);
    const lBracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.039, 0.16, 12),
      leatherMat
    );
    lBracer.position.y = -0.14;
    const grappleHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.03, 0.105, 8),
      this.grappleEmitterMat
    );
    grappleHousing.position.set(-0.026, -0.155, -0.036);
    const grappleNozzle = new THREE.Mesh(
      new THREE.TorusGeometry(0.018, 0.005, 6, 12),
      brassMat
    );
    grappleNozzle.rotation.x = Math.PI / 2;
    grappleNozzle.position.set(-0.026, -0.205, -0.036);
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.035, 10),
      ropeMat
    );
    spool.rotation.z = Math.PI / 2;
    spool.position.set(-0.045, -0.125, -0.036);
    const spoolFlangeL = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 12), brassMat);
    spoolFlangeL.rotation.y = Math.PI / 2;
    spoolFlangeL.position.set(-0.062, -0.125, -0.036);
    const spoolFlangeR = spoolFlangeL.clone();
    spoolFlangeR.position.x = -0.028;
    this.leftWristSocket.position.set(-0.03, -0.16, -0.058);
    this.leftForearm.add(lFore, lHand, lBracer, grappleHousing, grappleNozzle, spool, spoolFlangeL, spoolFlangeR, this.leftWristSocket);

    // Right Arm (Ocular Pulse scanner wrist bezel)
    this.rightArm.position.set(0.185, 0.352, 0);
    this.spine.add(this.rightArm);
    const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.21, 6, 10), skinMat);
    rUpper.position.y = -0.132;
    rUpper.castShadow = true;
    const rElbowCuff = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 6, 12), padMat);
    rElbowCuff.rotation.x = Math.PI / 2;
    rElbowCuff.position.y = -0.245;
    this.rightArm.add(rUpper, rElbowCuff);

    this.rightForearm.position.set(0, -0.265, 0);
    this.rightArm.add(this.rightForearm);
    const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.19, 6, 10), skinMat);
    rFore.position.y = -0.115;
    const rHand = buildHand(1);
    const rBracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.039, 0.16, 12),
      leatherMat
    );
    rBracer.position.y = -0.14;
    const scannerBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.047, 0.008, 8, 18),
      this.scannerRingMat
    );
    scannerBand.rotation.x = Math.PI / 2;
    scannerBand.position.y = -0.18;
    const scannerBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.014, 12),
      brassMat
    );
    scannerBezel.rotation.z = Math.PI / 2;
    scannerBezel.position.set(0.045, -0.175, -0.02);
    this.rightForearm.add(rFore, rHand, rBracer, scannerBand, scannerBezel);

    // Weapons — Kestrel-9 machined dual pistols with beveled barrel & animated blowback slide
    const makePistol = (): { group: THREE.Group; slide: THREE.Mesh } => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.19), gunmetalMat);
      frame.position.set(0, -0.012, -0.068);
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.21), gunmetalMat);
      slide.position.set(0, 0.008, -0.075);
      const slideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.206, 8), gunmetalMat);
      slideTop.rotation.x = Math.PI / 2;
      slideTop.position.set(0, 0.014, 0);
      slide.add(slideTop);
      const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.048, 8), brassMat);
      comp.rotation.x = Math.PI / 2;
      comp.position.set(0, 0.006, -0.198);
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.012), brassMat);
      frontSight.position.set(0, 0.028, -0.175);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.098, 0.044), leatherMat);
      grip.position.set(0, -0.052, 0.0);
      grip.rotation.x = 0.22;
      g.add(frame, slide, comp, frontSight, grip);
      g.position.set(0, -0.24, -0.02);
      g.rotation.x = Math.PI / 2;
      return { group: g, slide };
    };
    const pL = makePistol();
    const pR = makePistol();
    this.pistolSlideL = pL.slide;
    this.pistolSlideR = pR.slide;
    this.leftPistol.add(pL.group);
    this.rightPistol.add(pR.group);
    this.leftForearm.add(this.leftPistol);
    this.rightForearm.add(this.rightPistol);

    // Recurve Expedition Bow with flexing limbs, sharp V-string & feathered arrow
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.3, 0.048), brassMat);
    const upperLimbGeo = new THREE.BoxGeometry(0.022, 0.46, 0.026);
    upperLimbGeo.translate(0, 0.23, 0);
    this.bowUpperLimb = new THREE.Mesh(upperLimbGeo, leatherMat);
    this.bowUpperLimb.position.set(0, 0.14, 0.01);
    this.bowUpperLimb.rotation.x = 0.24;

    const lowerLimbGeo = new THREE.BoxGeometry(0.022, 0.46, 0.026);
    lowerLimbGeo.translate(0, -0.23, 0);
    this.bowLowerLimb = new THREE.Mesh(lowerLimbGeo, leatherMat);
    this.bowLowerLimb.position.set(0, -0.14, 0.01);
    this.bowLowerLimb.rotation.x = -0.24;

    const strMat = new THREE.MeshBasicMaterial({ color: 0xefe2cb });
    const strSegGeo = new THREE.CylinderGeometry(0.0026, 0.0026, 0.56, 6);
    this.bowStrTop = new THREE.Mesh(strSegGeo, strMat);
    this.bowStrBot = new THREE.Mesh(strSegGeo, strMat);

    this.nockedArrow = new THREE.Group();
    const arrowShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.72, 6),
      leatherMat
    );
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.z = -0.22;
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.06, 4), gunmetalMat);
    arrowTip.rotation.x = -Math.PI / 2;
    arrowTip.position.z = -0.58;
    const fletch = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.004, 0.075),
      new THREE.MeshBasicMaterial({ color: 0xd9a84c })
    );
    fletch.position.z = 0.1;
    const fletchV = fletch.clone();
    fletchV.rotation.z = Math.PI / 2;
    this.nockedArrow.add(arrowShaft, arrowTip, fletch, fletchV);
    this.bowGroup.add(riser, this.bowUpperLimb, this.bowLowerLimb, this.bowStrTop, this.bowStrBot, this.nockedArrow);
    this.bowGroup.position.set(0, -0.25, -0.06);
    this.bowGroup.visible = false;
    this.leftForearm.add(this.bowGroup);

    // Trench Scattergun with animated walnut/brass pump-action forend
    const sgBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.58, 10),
      gunmetalMat
    );
    sgBarrel.rotation.x = Math.PI / 2;
    sgBarrel.position.set(0, 0, -0.23);
    const sgTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8),
      gunmetalMat
    );
    sgTube.rotation.x = Math.PI / 2;
    sgTube.position.set(0, -0.032, -0.18);
    const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.085, 0.34), leatherMat);
    sgStock.position.set(0, -0.025, 0.04);
    this.sgPump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.16, 10),
      brassMat
    );
    this.sgPump.rotation.x = Math.PI / 2;
    this.sgPump.position.set(0, -0.032, -0.26);
    this.scattergunGroup.add(sgBarrel, sgTube, sgStock, this.sgPump);
    this.scattergunGroup.position.set(0, -0.24, -0.04);
    this.scattergunGroup.rotation.x = Math.PI / 2;
    this.scattergunGroup.visible = false;
    this.rightForearm.add(this.scattergunGroup);

    // Stowed / holstered back mounts (visible when weapon is NOT currently drawn)
    this.stowedBow = new THREE.Group();
    const sBowArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.015, 6, 20, Math.PI * 1.12),
      leatherMat
    );
    sBowArc.rotation.set(0.08, 0, Math.PI * 0.44);
    const sBowString = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0025, 0.0025, 0.68, 6),
      new THREE.MeshBasicMaterial({ color: 0xe6d8be })
    );
    sBowString.position.set(0, -0.02, 0);
    const sBowRiser = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.03), brassMat);
    sBowRiser.position.set(0.35, 0, 0);
    this.stowedBow.add(sBowArc, sBowString, sBowRiser);
    this.stowedBow.position.set(-0.04, 0.25, 0.155);
    this.stowedBow.rotation.set(0.06, 0.08, -0.45);
    this.spine.add(this.stowedBow);

    this.stowedScattergun = new THREE.Group();
    const sSgBar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.56, 8), gunmetalMat);
    const sSgStk = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.055), leatherMat);
    sSgStk.position.y = -0.32;
    const sSgBand = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 8), brassMat);
    sSgBand.position.y = 0.08;
    this.stowedScattergun.add(sSgBar, sSgStk, sSgBand);
    this.stowedScattergun.position.set(0.11, 0.26, 0.155);
    this.stowedScattergun.rotation.set(0.08, 0, 0.54);
    this.spine.add(this.stowedScattergun);

    // Barrel-accurate muzzle flashes (firearms only — never bow)
    const makeFlash = (scale: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd584,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.1 * scale, 0), mat);
      m.visible = false;
      return m;
    };
    this.muzzleFlashL = makeFlash(0.95);
    this.muzzleFlashL.position.set(0, -0.23, -0.24);
    this.leftPistol.add(this.muzzleFlashL);

    this.muzzleFlashR = makeFlash(0.95);
    this.muzzleFlashR.position.set(0, -0.23, -0.24);
    this.rightPistol.add(this.muzzleFlashR);

    this.muzzleFlashSG = makeFlash(1.55);
    this.muzzleFlashSG.position.set(0, 0, -0.56);
    this.scattergunGroup.add(this.muzzleFlashSG);

    // Legs + dual holsters + knee pads + boots
    const buildLeg = (side: number, legGroup: THREE.Group, shinGroup: THREE.Group) => {
      legGroup.position.set(side * 0.105, -0.04, 0);
      this.pelvis.add(legGroup);

      const thigh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.068, 0.33, 6, 10),
        this.trouserMat
      );
      thigh.position.y = -0.21;
      thigh.castShadow = true;
      legGroup.add(thigh);

      const holsterStrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.074, 0.072, 0.042, 12),
        leatherMat
      );
      holsterStrap.position.y = -0.19;
      const holsterBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.155, 0.095),
        leatherMat
      );
      holsterBox.position.set(side * 0.082, -0.195, 0.01);
      const holsterClip = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.032, 0.025),
        brassMat
      );
      holsterClip.position.set(side * 0.105, -0.15, -0.01);
      const stowedGrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.075, 0.038),
        gunmetalMat
      );
      stowedGrip.position.set(side * 0.09, -0.105, 0.02);
      stowedGrip.rotation.x = 0.35;
      this.stowedPistols.push(stowedGrip);
      legGroup.add(holsterStrap, holsterBox, holsterClip, stowedGrip);

      shinGroup.position.set(0, -0.44, 0);
      legGroup.add(shinGroup);

      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.088, 0.048), padMat);
      kneePad.position.set(0, 0.015, -0.056);
      shinGroup.add(kneePad);

      const calf = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.051, 0.28, 6, 10),
        this.trouserMat
      );
      calf.position.y = -0.17;
      calf.castShadow = true;
      shinGroup.add(calf);

      const bootCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.054, 0.145, 12),
        this.bootMat
      );
      bootCollar.position.y = -0.355;
      const bootFoot = new THREE.Mesh(
        new THREE.BoxGeometry(0.094, 0.068, 0.215),
        this.bootMat
      );
      bootFoot.position.set(0, -0.425, -0.045);
      bootFoot.castShadow = true;
      const bootSole = new THREE.Mesh(
        new THREE.BoxGeometry(0.102, 0.024, 0.228),
        soleMat
      );
      bootSole.position.set(0, -0.464, -0.045);
      shinGroup.add(bootCollar, bootFoot, bootSole);
    };

    buildLeg(-1, this.leftLeg, this.leftShin);
    buildLeg(1, this.rightLeg, this.rightShin);
    for (const gp of this.stowedPistols) gp.visible = false;

    // Consolidate static sub-meshes per rigid bone so Nadia renders in far fewer draw calls
    // while keeping every articulated limb, braid link, eyelid, brow, weapon slide, and sway prop intact.
    batchGroupStaticMeshes(this.pelvis, {
      exclude: new Set<THREE.Object3D>([this.spine, this.hipSatchel, ...this.stowedPistols]),
    });
    batchGroupStaticMeshes(this.spine, {
      exclude: new Set<THREE.Object3D>([
        this.head,
        this.leftArm,
        this.rightArm,
        this.packCanteen,
        this.packRope,
        this.stowedBow,
        this.stowedScattergun,
      ]),
    });
    batchGroupStaticMeshes(this.head, {
      exclude: new Set<THREE.Object3D>([
        ...this.braidSegments,
        ...this.looseHairCards,
        ...this.eyelids,
        ...this.brows,
      ]),
    });
    batchGroupStaticMeshes(this.leftArm, { exclude: new Set<THREE.Object3D>([this.leftForearm]) });
    batchGroupStaticMeshes(this.leftForearm, {
      exclude: new Set<THREE.Object3D>([this.leftWristSocket, this.leftPistol, this.bowGroup]),
    });
    batchGroupStaticMeshes(this.rightArm, { exclude: new Set<THREE.Object3D>([this.rightForearm]) });
    batchGroupStaticMeshes(this.rightForearm, {
      exclude: new Set<THREE.Object3D>([this.rightPistol, this.scattergunGroup]),
    });
    batchGroupStaticMeshes(this.leftLeg, { exclude: new Set<THREE.Object3D>([this.leftShin]) });
    batchGroupStaticMeshes(this.leftShin);
    batchGroupStaticMeshes(this.rightLeg, { exclude: new Set<THREE.Object3D>([this.rightShin]) });
    batchGroupStaticMeshes(this.rightShin);
    batchGroupStaticMeshes(this.leftPistol, {
      exclude: new Set<THREE.Object3D>([this.pistolSlideL, this.muzzleFlashL]),
    });
    batchGroupStaticMeshes(this.rightPistol, {
      exclude: new Set<THREE.Object3D>([this.pistolSlideR, this.muzzleFlashR]),
    });
    batchGroupStaticMeshes(this.scattergunGroup, {
      exclude: new Set<THREE.Object3D>([this.sgPump, this.muzzleFlashSG]),
    });
    batchGroupStaticMeshes(this.stowedBow);
    batchGroupStaticMeshes(this.stowedScattergun);
    batchGroupStaticMeshes(this.packCanteen);
  }

  public getLeftWristWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.leftWristSocket.getWorldPosition(_wristScratch);
    return out.copy(_wristScratch);
  }

  public triggerMuzzleFlash(weapon: WeaponId, barrelIndex: 0 | 1 = 0): void {
    if (weapon === 'bow') {
      this.bowVibe = 1.0;
      return;
    }
    this.muzzleTimer = 0.062;
    this.muzzleFlashL.visible = false;
    this.muzzleFlashR.visible = false;
    this.muzzleFlashSG.visible = false;
    if (weapon === 'scattergun') {
      this.muzzleFlashSG.visible = true;
      this.muzzleFlashSG.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleFlashSG.scale.setScalar(0.9 + Math.random() * 0.45);
      this.sgPumpTimer = 0.42;
    } else {
      const target = barrelIndex === 0 ? this.muzzleFlashL : this.muzzleFlashR;
      if (barrelIndex === 0) this.slideKickL = 0.048;
      else this.slideKickR = 0.048;
      target.visible = true;
      target.rotation.z = Math.random() * Math.PI * 2;
      target.scale.setScalar(0.82 + Math.random() * 0.42);
    }
  }

  public getWetness(): number {
    return this.wetness;
  }

  public setWeaponVisible(weapon: WeaponId): void {
    if (weapon === this.lastWeapon) return;
    this.lastWeapon = weapon;
    this.leftPistol.visible = weapon === 'pistols';
    this.rightPistol.visible = weapon === 'pistols';
    this.bowGroup.visible = weapon === 'bow';
    this.scattergunGroup.visible = weapon === 'scattergun';
    this.stowedBow.visible = weapon !== 'bow';
    this.stowedScattergun.visible = weapon !== 'scattergun';
    for (const gp of this.stowedPistols) {
      gp.visible = weapon !== 'pistols';
    }
  }

  public update(
    dt: number,
    time: number,
    state: TraversalState,
    speed: number,
    aiming: boolean,
    aimPitch: number,
    inWater: boolean,
    scannerActive: boolean,
    weapon: WeaponId,
    options?: {
      backflipProgress?: number;
      reloading?: boolean;
      groundHeightAbove?: number;
      yaw?: number;
      cameraYaw?: number;
      windX?: number;
      windZ?: number;
      bandaging?: boolean;
      leftFootHitY?: number | null;
      rightFootHitY?: number | null;
      baseGroundY?: number;
      exhausted?: boolean;
      slopePitch?: number;
    }
  ): void {
    this.setWeaponVisible(weapon);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlashL.visible = false;
        this.muzzleFlashR.visible = false;
        this.muzzleFlashSG.visible = false;
      }
    }

    // Dynamic contact shadow height fade & spread
    const heightAbove = Math.max(0, options?.groundHeightAbove ?? 0);
    const shadowFade = Math.max(0, 1 - heightAbove / 4.5);
    this.contactShadow.position.y = -heightAbove + 0.02;
    this.contactShadow.scale.setScalar(1 + heightAbove * 0.22);
    this.contactShadowMat.opacity = 0.56 * shadowFade;

    // Wetness sheen & subtle cumulative dust wear
    const targetWet = inWater ? 1 : 0;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, inWater ? 4.0 : 0.22, dt);
    if (!inWater && speed > 1.2) {
      this.dustLevel = Math.min(1, this.dustLevel + dt * 0.015);
    } else if (inWater) {
      this.dustLevel = Math.max(0, this.dustLevel - dt * 0.5);
    }
    this.bootMat.roughness = THREE.MathUtils.lerp(0.68 + this.dustLevel * 0.16, 0.18, this.wetness);
    this.trouserMat.roughness = THREE.MathUtils.lerp(0.88, 0.38, this.wetness * 0.72);
    this.tankMat.roughness = THREE.MathUtils.lerp(0.92, 0.56, this.wetness * 0.58);
    this.vestMat.roughness = THREE.MathUtils.lerp(0.9, 0.48, this.wetness * 0.65);
    this.tankMat.envMapIntensity = THREE.MathUtils.lerp(1.0, 1.32, this.wetness * 0.55);
    this.vestMat.envMapIntensity = THREE.MathUtils.lerp(1.0, 1.35, this.wetness * 0.6);
    const darken = 1 - this.wetness * 0.28;
    const clothDarken = 1 - this.wetness * 0.22;
    this.trouserMat.color.setRGB(0.65 * darken, 0.58 * darken, 0.47 * darken);
    this.tankMat.color.setRGB(0.87 * clothDarken, 0.83 * clothDarken, 0.74 * clothDarken);
    this.vestMat.color.setRGB(0.6 * clothDarken, 0.64 * clothDarken, 0.56 * clothDarken);

    this.grappleEmitterMat.emissiveIntensity = state === 'grapple_swing' ? 1.45 : 0.16;
    this.scannerRingMat.emissiveIntensity = scannerActive ? 1.8 : 0.16;

    // Pistol slide blowback & scattergun pump-action cycle
    this.slideKickL = THREE.MathUtils.damp(this.slideKickL, 0, 26, dt);
    this.slideKickR = THREE.MathUtils.damp(this.slideKickR, 0, 26, dt);
    this.pistolSlideL.position.z = -0.075 + this.slideKickL;
    this.pistolSlideR.position.z = -0.075 + this.slideKickR;
    if (this.sgPumpTimer > 0) {
      this.sgPumpTimer = Math.max(0, this.sgPumpTimer - dt);
      const t = 1 - this.sgPumpTimer / 0.42;
      const pumpBack = Math.sin(t * Math.PI) * 0.11;
      this.sgPump.position.z = -0.26 + pumpBack;
    } else {
      this.sgPump.position.z = -0.26;
    }

    // Organic asymmetric blinking every 3–6 seconds
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && this.blinkPhase <= 0) {
      this.blinkPhase = 0.16;
      this.blinkTimer = 3.0 + Math.random() * 3.2;
    }
    let blinkClose = 0;
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt);
      blinkClose = Math.sin((this.blinkPhase / 0.16) * Math.PI);
    }
    for (let i = 0; i < this.eyelids.length; i++) {
      this.eyelids[i].rotation.x = -Math.PI * 0.42 + blinkClose * Math.PI * 0.48;
      if (this.brows[i]) {
        const furrow = aiming ? -0.18 : state === 'hurt' ? 0.14 : -0.08;
        this.brows[i].rotation.z = (i === 0 ? -1 : 1) * furrow;
      }
    }

    // Flexing recurve bow limbs, sharp V-shaped bowstring & vibrating release
    if (weapon === 'bow') {
      const targetDraw = aiming && !options?.reloading ? 1.0 : 0.0;
      this.bowDraw = THREE.MathUtils.damp(this.bowDraw, targetDraw, 9, dt);
      this.bowVibe = THREE.MathUtils.damp(this.bowVibe, 0, 8, dt);
      const breath = this.bowDraw * Math.sin(time * 2.2) * 0.008;
      const vibe = this.bowVibe * Math.sin(time * 48) * 0.018;
      const flex = this.bowDraw * 0.24;
      this.bowUpperLimb.rotation.x = 0.24 + flex;
      this.bowLowerLimb.rotation.x = -0.24 - flex;
      const pullZ = 0.12 + this.bowDraw * 0.24 + breath + vibe;
      const tipY = 0.56 - this.bowDraw * 0.06;
      const tipZ = 0.12 + this.bowDraw * 0.08;
      // Sharp V string segments connecting top/bottom limb tips to nock pull point
      const dz = pullZ - tipZ;
      const segLen = Math.hypot(tipY, dz);
      const segAng = Math.atan2(dz, tipY);
      this.bowStrTop.scale.y = segLen / 0.56;
      this.bowStrTop.position.set(0, tipY * 0.5, tipZ + dz * 0.5);
      this.bowStrTop.rotation.x = segAng;
      this.bowStrBot.scale.y = segLen / 0.56;
      this.bowStrBot.position.set(0, -tipY * 0.5, tipZ + dz * 0.5);
      this.bowStrBot.rotation.x = -segAng;
      this.nockedArrow.position.z = pullZ - 0.12;
      this.nockedArrow.visible = !options?.reloading;
    }

    // Soft landing crouch absorption when returning from air
    const airborne = state === 'jump' || state === 'fall';
    if (!airborne && this.wasAirborne) {
      this.landDip = Math.min(0.18, 0.08 + heightAbove * 0.03);
    }
    this.wasAirborne = airborne;
    this.landDip = THREE.MathUtils.damp(this.landDip, 0, 10, dt);
    this.smoothedSpeed = THREE.MathUtils.damp(this.smoothedSpeed, speed, 10, dt);

    const strideFreq = state === 'sprint' ? 1.55 : state === 'crouch' ? 2.1 : 1.75;
    if (
      speed > 0.25 &&
      (state === 'walk' ||
        state === 'jog' ||
        state === 'sprint' ||
        state === 'crouch' ||
        state === 'swim')
    ) {
      this.gaitPhase += dt * speed * strideFreq;
    }

    const s = Math.sin(this.gaitPhase);
    const c = Math.cos(this.gaitPhase);
    const blend = Math.min(1, speed / 4.5);

    let pelvisY = 0.94;
    let spineRotX = 0;
    let spineRotY = 0;
    let headRotX = 0;
    let headRotY = 0;
    let pelvisRotY = 0;
    let lLegX = 0;
    let rLegX = 0;
    let lShinX = 0;
    let rShinX = 0;
    let lArmX = 0;
    let rArmX = 0;
    let lForeX = -0.18;
    let rForeX = -0.18;
    let rootSpinX = 0;

    if (state === 'idle') {
      pelvisY = 0.94 + Math.sin(time * 1.9) * 0.011;
      spineRotX = Math.sin(time * 1.9) * 0.022;
      pelvisRotY = Math.sin(time * 0.65) * 0.045;
      spineRotY = -pelvisRotY * 0.65;
      headRotY = Math.sin(time * 0.5) * 0.06;
      lArmX = 0.05 + Math.sin(time * 1.9) * 0.02;
      rArmX = 0.05 - Math.sin(time * 1.9) * 0.02;
    } else if (state === 'walk' || state === 'jog' || state === 'sprint') {
      const amp = state === 'sprint' ? 0.92 : 0.62 * blend;
      pelvisY = 0.93 + Math.abs(c) * (state === 'sprint' ? 0.068 : 0.036) * blend;
      spineRotX = state === 'sprint' ? 0.25 : 0.09 * blend;
      // Organic counter-rotation between hips and shoulders
      pelvisRotY = s * (state === 'sprint' ? 0.16 : 0.09) * blend;
      spineRotY = -pelvisRotY * 1.25;
      lLegX = s * amp;
      rLegX = -s * amp;
      lShinX = Math.max(0, -c) * amp * 0.98;
      rShinX = Math.max(0, c) * amp * 0.98;
      lArmX = -s * amp * 0.72;
      rArmX = s * amp * 0.72;
      lForeX = -0.45 - Math.abs(s) * 0.25;
      rForeX = -0.45 - Math.abs(s) * 0.25;
    } else if (state === 'crouch') {
      pelvisY = 0.62;
      spineRotX = 0.34;
      lLegX = 0.52 + s * 0.32 * blend;
      rLegX = 0.52 - s * 0.32 * blend;
      lShinX = 0.85;
      rShinX = 0.85;
    } else if (state === 'jump' || state === 'fall') {
      pelvisY = 0.96;
      spineRotX = 0.14;
      lLegX = 0.38;
      rLegX = -0.28;
      lShinX = 0.52;
      rShinX = 0.34;
      lArmX = -0.75;
      rArmX = -0.55;
    } else if (state === 'dodge') {
      pelvisY = 0.62;
      rootSpinX = -0.65;
      spineRotX = 0.55;
      lLegX = 0.9;
      rLegX = 0.7;
      lShinX = 1.1;
      rShinX = 1.1;
    } else if (state === 'backflip') {
      pelvisY = 0.9;
      const p = options?.backflipProgress ?? 0.5;
      rootSpinX = p * Math.PI * 2;
      lLegX = 0.85;
      rLegX = 0.85;
      lShinX = 1.25;
      rShinX = 1.25;
    } else if (state === 'grapple_swing') {
      pelvisY = 0.94;
      spineRotX = -0.18;
      lArmX = -2.45;
      lForeX = -0.1;
      rArmX = 0.35;
      lLegX = -0.35;
      rLegX = 0.4;
      lShinX = 0.45;
      rShinX = 0.75;
    } else if (state === 'ledge_hang') {
      pelvisY = 0.82;
      lArmX = -2.85;
      rArmX = -2.85;
      lForeX = -0.25;
      rForeX = -0.25;
      lLegX = -0.1;
      rLegX = -0.25;
      lShinX = 0.4;
      rShinX = 0.65;
    } else if (state === 'mantle') {
      pelvisY = 0.88;
      spineRotX = 0.42;
      lArmX = -1.6;
      rArmX = -1.6;
      lForeX = -0.8;
      rForeX = -0.8;
      lLegX = 0.95;
      rLegX = -0.25;
      lShinX = 1.15;
    } else if (state === 'hurt') {
      pelvisY = 0.9;
      spineRotX = -0.28;
      spineRotY = 0.16;
      lArmX = -0.3;
      rArmX = -0.45;
    } else if (state === 'swim') {
      pelvisY = 0.78 + Math.sin(time * 2.8) * 0.04;
      spineRotX = 0.62;
      lLegX = s * 0.45;
      rLegX = -s * 0.45;
      lArmX = -1.2 + c * 0.65;
      rArmX = -1.2 - c * 0.65;
    } else if (state === 'dead') {
      pelvisY = 0.25;
      rootSpinX = -Math.PI / 2;
    }

    // Apply soft landing crouch absorption
    pelvisY -= this.landDip;
    spineRotX += this.landDip * 1.1;
    lShinX += this.landDip * 2.2;
    rShinX += this.landDip * 2.2;

    if (options?.bandaging && state !== 'dead') {
      // Field Bandage wrap animation: draw both forearms across torso
      const wrapPulse = Math.sin(time * 9.5) * 0.12;
      spineRotX = 0.18;
      headRotX = 0.28;
      lArmX = -0.82;
      rArmX = -0.86;
      lForeX = -1.15 + wrapPulse;
      rForeX = -1.12 - wrapPulse;
    } else if (options?.reloading && state !== 'dead') {
      // Magazine-well dip & cross-body slide rack motion
      const magDip = Math.sin(time * 12) * 0.14;
      spineRotX = 0.08;
      headRotX = 0.2;
      rArmX = -0.68 + magDip * 0.4;
      rForeX = -0.88;
      lArmX = -0.78 - magDip;
      lForeX = -0.95 + magDip * 0.7;
    } else if (aiming && state !== 'dead') {
      // aim_torso_twist: distribute aim pitch smoothly across spine -> head -> arms
      const pitchClamp = THREE.MathUtils.clamp(aimPitch, -0.78, 0.78);
      spineRotX = 0.05 + pitchClamp * 0.35;
      headRotX = pitchClamp * 0.25;
      rArmX = -Math.PI / 2 + pitchClamp * 0.65;
      rForeX = -0.04;
      if (weapon === 'pistols') {
        lArmX = -Math.PI / 2 + pitchClamp * 0.65;
        lForeX = -0.04;
      } else if (weapon === 'bow') {
        // True bow_draw pose: left braced forward, right elbow pulled high past jaw
        spineRotY = -0.34;
        headRotY = 0.3;
        lArmX = -Math.PI / 2 + pitchClamp * 0.62;
        lForeX = -0.04;
        rArmX = -Math.PI / 2 + pitchClamp * 0.56 - 0.16;
        rForeX = -1.28;
      } else {
        lArmX = -Math.PI / 2 + pitchClamp * 0.62 + 0.08;
        lForeX = -0.25;
      }
    }

    // Locomotion banking lean when turning hard while moving + subtle head-turn anticipation
    const curYaw = options?.yaw ?? this.root.rotation.y;
    let yawDelta = curYaw - this.prevYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevYaw = curYaw;
    const turnRate = dt > 0.0005 ? yawDelta / dt : 0;
    const targetBank =
      state === 'dead'
        ? 0
        : THREE.MathUtils.clamp(turnRate * Math.min(1, speed / 5.5) * 0.045, -0.18, 0.18);
    this.bankAngle = THREE.MathUtils.damp(this.bankAngle, targetBank, 10, dt);

    if (!aiming && state !== 'dead' && options?.cameraYaw !== undefined) {
      let lookDiff = options.cameraYaw - curYaw;
      while (lookDiff > Math.PI) lookDiff -= Math.PI * 2;
      while (lookDiff < -Math.PI) lookDiff += Math.PI * 2;
      headRotY += THREE.MathUtils.clamp(lookDiff * 0.35, -0.45, 0.45);
    }

    // Analytic Foot IK for stairs/curbs + subtle hip roll & chest breathing
    let ikPelvisDrop = 0;
    let ikLeftLeg = 0;
    let ikRightLeg = 0;
    let ikLeftShin = 0;
    let ikRightShin = 0;
    if (
      state !== 'dead' &&
      state !== 'jump' &&
      state !== 'fall' &&
      options?.baseGroundY !== undefined &&
      (options.leftFootHitY !== undefined || options.rightFootHitY !== undefined)
    ) {
      const ik = computeFootIkAdjustment(
        options.baseGroundY,
        options.leftFootHitY ?? null,
        options.rightFootHitY ?? null
      );
      ikPelvisDrop = ik.pelvisDrop;
      if (ik.leftOffset > 0.02) {
        ikLeftLeg = ik.leftOffset * 1.45;
        ikLeftShin = ik.leftOffset * 1.85;
      }
      if (ik.rightOffset > 0.02) {
        ikRightLeg = ik.rightOffset * 1.45;
        ikRightShin = ik.rightOffset * 1.85;
      }
    }
    const hipRoll = (state === 'walk' || state === 'jog' || state === 'sprint') ? Math.cos(this.gaitPhase) * 0.035 * blend : 0;
    const isExhausted = Boolean(options?.exhausted) && state !== 'dead';
    const breathFreq = isExhausted ? 5.6 : 1.95;
    const breathAmp = isExhausted ? 0.044 : state === 'sprint' ? 0.022 : 0.01;
    const breathScale = 1 + Math.sin(time * breathFreq) * breathAmp;
    if (isExhausted && state === 'idle') {
      spineRotX += 0.14 + Math.sin(time * breathFreq) * 0.045;
      headRotX += 0.12;
      lArmX += 0.08;
      rArmX += 0.08;
    }
    const targetSlopePitch = THREE.MathUtils.clamp(options?.slopePitch ?? 0, -0.22, 0.22);

    const dampK = 14;
    this.root.rotation.x = THREE.MathUtils.damp(this.root.rotation.x, targetSlopePitch, 10, dt);
    this.pelvis.position.y = THREE.MathUtils.damp(this.pelvis.position.y, pelvisY + ikPelvisDrop, dampK, dt);
    this.pelvis.rotation.y = THREE.MathUtils.damp(this.pelvis.rotation.y, pelvisRotY, dampK, dt);
    this.pelvis.rotation.z = THREE.MathUtils.damp(this.pelvis.rotation.z, this.bankAngle * 0.6 + hipRoll, dampK, dt);
    this.pelvis.rotation.x =
      state === 'backflip'
        ? rootSpinX
        : THREE.MathUtils.damp(this.pelvis.rotation.x, rootSpinX, 12, dt);
    this.spine.scale.set(breathScale, 1, breathScale);
    this.spine.rotation.x = THREE.MathUtils.damp(this.spine.rotation.x, spineRotX, dampK, dt);
    this.spine.rotation.y = THREE.MathUtils.damp(this.spine.rotation.y, spineRotY, dampK, dt);
    this.spine.rotation.z = THREE.MathUtils.damp(this.spine.rotation.z, this.bankAngle - hipRoll * 0.7, dampK, dt);
    this.head.rotation.x = THREE.MathUtils.damp(this.head.rotation.x, headRotX, dampK, dt);
    this.head.rotation.y = THREE.MathUtils.damp(this.head.rotation.y, headRotY, dampK, dt);
    this.leftLeg.rotation.x = THREE.MathUtils.damp(this.leftLeg.rotation.x, lLegX + ikLeftLeg, dampK, dt);
    this.rightLeg.rotation.x = THREE.MathUtils.damp(this.rightLeg.rotation.x, rLegX + ikRightLeg, dampK, dt);
    this.leftShin.rotation.x = THREE.MathUtils.damp(this.leftShin.rotation.x, lShinX + ikLeftShin, dampK, dt);
    this.rightShin.rotation.x = THREE.MathUtils.damp(this.rightShin.rotation.x, rShinX + ikRightShin, dampK, dt);
    this.leftArm.rotation.x = THREE.MathUtils.damp(this.leftArm.rotation.x, lArmX, 18, dt);
    this.rightArm.rotation.x = THREE.MathUtils.damp(this.rightArm.rotation.x, rArmX, 18, dt);
    this.leftForearm.rotation.x = THREE.MathUtils.damp(this.leftForearm.rotation.x, lForeX, 18, dt);
    this.rightForearm.rotation.x = THREE.MathUtils.damp(this.rightForearm.rotation.x, rForeX, 18, dt);

    // True spring-damper 5-link braid physics coupled to unified canyon breeze
    const windX = options?.windX ?? 0.78;
    const windZ = options?.windZ ?? -0.62;
    const cosY = Math.cos(-curYaw);
    const sinY = Math.sin(-curYaw);
    const localWindX = windX * cosY - windZ * sinY;
    const localWindZ = windX * sinY + windZ * cosY;

    const breezeGust = 0.75 + Math.sin(time * 2.1) * 0.25;
    const targetBraidX = 0.16 + Math.min(0.75, speed * 0.09) + Math.max(0, localWindZ) * 0.09 * breezeGust + Math.sin(time * 2.5) * 0.04;
    const targetBraidZ = Math.sin(this.gaitPhase) * 0.08 * blend + localWindX * 0.11 * breezeGust - this.bankAngle * 0.85;
    const stiff = 64;
    const damp = 8.5;
    this.braidVelX += ((targetBraidX - this.braidAngleX) * stiff - this.braidVelX * damp) * dt;
    this.braidAngleX += this.braidVelX * dt;
    this.braidVelZ += ((targetBraidZ - this.braidAngleZ) * stiff - this.braidVelZ * damp) * dt;
    this.braidAngleZ += this.braidVelZ * dt;

    for (let i = 0; i < this.braidSegments.length; i++) {
      this.braidSegments[i].rotation.x = this.braidAngleX * (i === 0 ? 1 : 0.34);
      this.braidSegments[i].rotation.z = this.braidAngleZ * (0.45 + i * 0.24);
    }

    // Wind-driven temple & nape hair card sway
    for (let i = 0; i < this.looseHairCards.length; i++) {
      const card = this.looseHairCards[i];
      const baseRx = (card.userData.baseRx as number) ?? 0;
      const baseRz = (card.userData.baseRz as number) ?? 0;
      const flutter = Math.sin(time * 5.2 + i * 1.4) * (0.04 + speed * 0.016);
      card.rotation.x = baseRx + flutter + Math.min(0.22, speed * 0.025);
      card.rotation.z = baseRz + localWindX * 0.08 * breezeGust + flutter * 0.65;
    }

    // Damped micro-sway on hip satchel, canteen, and rope coil coupled to gait & landing impulse
    const equipSwing = Math.sin(this.gaitPhase) * 0.09 * blend + this.landDip * 0.9;
    this.hipSatchel.rotation.x = THREE.MathUtils.damp(this.hipSatchel.rotation.x, equipSwing * 0.85, 10, dt);
    this.hipSatchel.rotation.z = THREE.MathUtils.damp(this.hipSatchel.rotation.z, -this.bankAngle * 0.5, 10, dt);
    this.packCanteen.rotation.z = THREE.MathUtils.damp(this.packCanteen.rotation.z, Math.cos(this.gaitPhase) * 0.11 * blend + this.bankAngle * 0.7, 9, dt);
    this.packRope.rotation.z = THREE.MathUtils.damp(this.packRope.rotation.z, -equipSwing * 0.65, 9, dt);
  }
}
