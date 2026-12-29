import * as THREE from 'three';
import type { TraversalState, WeaponId } from '../types';
import type { ProceduralTextureSet } from './TextureFactory';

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
  private readonly bowGroup = new THREE.Group();
  private readonly bowString: THREE.Mesh;
  private readonly nockedArrow: THREE.Group;
  private readonly scattergunGroup = new THREE.Group();
  private readonly grappleEmitterMat: THREE.MeshStandardMaterial;
  private readonly scannerRingMat: THREE.MeshStandardMaterial;
  private readonly bootMat: THREE.MeshStandardMaterial;
  private readonly trouserMat: THREE.MeshStandardMaterial;
  private readonly muzzleFlashL: THREE.Mesh;
  private readonly muzzleFlashR: THREE.Mesh;
  private readonly muzzleFlashSG: THREE.Mesh;
  private muzzleTimer = 0;

  private gaitPhase = 0;
  private wetness = 0;
  private dustLevel = 0;
  private braidAngleX = 0.16;
  private braidVelX = 0;
  private braidAngleZ = 0;
  private braidVelZ = 0;
  private lastWeapon: WeaponId = 'pistols';

  constructor(textures: ProceduralTextureSet) {
    this.root.name = 'DrNadiaReyes';

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xba825f,
      roughness: 0.56,
      metalness: 0.0,
    });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd6,
      roughness: 0.25,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x2d1e15,
      roughness: 0.15,
      metalness: 0.1,
    });
    const browMat = new THREE.MeshStandardMaterial({
      color: 0x2b1910,
      roughness: 0.72,
    });
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0xd8cbb4,
      roughness: 0.9,
      metalness: 0.0,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: 0x9aa48e,
      map: textures.fabric.map,
      normalMap: textures.fabric.normalMap,
      roughnessMap: textures.fabric.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
    });
    this.trouserMat = new THREE.MeshStandardMaterial({
      color: 0xa69378,
      map: textures.fabric.map,
      roughness: 0.9,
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
    const carabiner = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 12), brassMat);
    carabiner.position.set(-0.14, 0.02, 0.09);
    this.pelvis.add(pouchL, pouchR, satchel, carabiner);

    // Spine / torso + expedition vest
    this.spine.position.set(0, 0.08, 0);
    this.pelvis.add(this.spine);

    const waist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.118, 0.22, 14),
      tankMat
    );
    waist.scale.set(1.02, 1, 0.72);
    waist.position.y = 0.11;
    waist.castShadow = true;
    this.spine.add(waist);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.142, 0.16, 8, 14), tankMat);
    chest.scale.set(1.06, 1.0, 0.72);
    chest.position.y = 0.29;
    chest.castShadow = true;
    this.spine.add(chest);

    const vestShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.156, 0.14, 0.31, 14),
      vestMat
    );
    vestShell.scale.set(1.05, 1, 0.78);
    vestShell.position.y = 0.255;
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
    const canteen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.11, 10),
      gunmetalMat
    );
    canteen.position.set(-0.14, 0.22, 0.145);
    const canteenCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.025, 8),
      brassMat
    );
    canteenCap.position.set(-0.14, 0.285, 0.145);
    const coilRope = new THREE.Mesh(
      new THREE.TorusGeometry(0.056, 0.014, 8, 18),
      ropeMat
    );
    coilRope.rotation.y = Math.PI * 0.42;
    coilRope.rotation.x = 0.28;
    coilRope.position.set(0.135, 0.24, 0.155);
    this.spine.add(pack, packFlap, bedroll, canteen, canteenCap, coilRope);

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

    // Sculpted facial planes: nose bridge, brow ridge, eyes/irises, ears
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.038, 6), skinMat);
    nose.rotation.x = -Math.PI * 0.42;
    nose.position.set(0, -0.008, -0.102);
    this.head.add(nose);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), skinMat);
      ear.scale.set(0.45, 1.05, 0.72);
      ear.position.set(sx * 0.095, -0.006, 0.0);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.012), browMat);
      brow.position.set(sx * 0.032, 0.022, -0.092);
      brow.rotation.z = sx * -0.08;
      const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeWhiteMat);
      eyeW.position.set(sx * 0.031, 0.006, -0.089);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), irisMat);
      iris.position.set(sx * 0.031, 0.006, -0.098);
      this.head.add(ear, brow, eyeW, iris);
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

    // Shoulders & Arms
    for (const sx of [-1, 1]) {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), skinMat);
      deltoid.position.set(sx * 0.185, 0.365, 0);
      this.spine.add(deltoid);
    }

    // Left Arm (Kinetix-IV magnetic piton grapple gauntlet)
    this.leftArm.position.set(-0.195, 0.36, 0);
    this.spine.add(this.leftArm);
    const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.041, 0.21, 6, 10), skinMat);
    lUpper.position.y = -0.135;
    lUpper.castShadow = true;
    this.leftArm.add(lUpper);

    this.leftForearm.position.set(0, -0.265, 0);
    this.leftArm.add(this.leftForearm);
    const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.19, 6, 10), skinMat);
    lFore.position.y = -0.115;
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.052), skinMat);
    lHand.position.set(0, -0.235, -0.008);
    const lBracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.039, 0.16, 12),
      leatherMat
    );
    lBracer.position.y = -0.14;
    const grappleHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.095, 0.058),
      this.grappleEmitterMat
    );
    grappleHousing.position.set(-0.026, -0.155, -0.036);
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.035, 10),
      ropeMat
    );
    spool.rotation.z = Math.PI / 2;
    spool.position.set(-0.045, -0.125, -0.036);
    this.leftWristSocket.position.set(-0.03, -0.16, -0.058);
    this.leftForearm.add(lFore, lHand, lBracer, grappleHousing, spool, this.leftWristSocket);

    // Right Arm (Ocular Pulse scanner wrist bezel)
    this.rightArm.position.set(0.195, 0.36, 0);
    this.spine.add(this.rightArm);
    const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.041, 0.21, 6, 10), skinMat);
    rUpper.position.y = -0.135;
    rUpper.castShadow = true;
    this.rightArm.add(rUpper);

    this.rightForearm.position.set(0, -0.265, 0);
    this.rightArm.add(this.rightForearm);
    const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.19, 6, 10), skinMat);
    rFore.position.y = -0.115;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.052), skinMat);
    rHand.position.set(0, -0.235, -0.008);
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

    // Weapons
    const makePistol = () => {
      const g = new THREE.Group();
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.21), gunmetalMat);
      slide.position.set(0, 0, -0.075);
      const comp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.045), brassMat);
      comp.position.set(0, 0.002, -0.195);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.098, 0.044), leatherMat);
      grip.position.set(0, -0.052, 0.0);
      grip.rotation.x = 0.22;
      g.add(slide, comp, grip);
      g.position.set(0, -0.24, -0.02);
      g.rotation.x = Math.PI / 2;
      return g;
    };
    this.leftPistol.add(makePistol());
    this.rightPistol.add(makePistol());
    this.leftForearm.add(this.leftPistol);
    this.rightForearm.add(this.rightPistol);

    // Recurve Bow with animated bowstring + nocked arrow
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.3, 0.048), brassMat);
    const upperLimb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.028), leatherMat);
    upperLimb.position.set(0, 0.31, 0.06);
    upperLimb.rotation.x = 0.28;
    const lowerLimb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.028), leatherMat);
    lowerLimb.position.set(0, -0.31, 0.06);
    lowerLimb.rotation.x = -0.28;
    this.bowString = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.003, 0.92, 6),
      new THREE.MeshBasicMaterial({ color: 0xe6d8c0 })
    );
    this.bowString.position.set(0, 0, 0.13);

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
      new THREE.BoxGeometry(0.024, 0.005, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xd9a84c })
    );
    fletch.position.z = 0.1;
    this.nockedArrow.add(arrowShaft, arrowTip, fletch);
    this.bowGroup.add(riser, upperLimb, lowerLimb, this.bowString, this.nockedArrow);
    this.bowGroup.position.set(0, -0.25, -0.06);
    this.bowGroup.visible = false;
    this.leftForearm.add(this.bowGroup);

    // Trench Scattergun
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
    const sgPump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10),
      brassMat
    );
    sgPump.rotation.x = Math.PI / 2;
    sgPump.position.set(0, -0.032, -0.25);
    this.scattergunGroup.add(sgBarrel, sgTube, sgStock, sgPump);
    this.scattergunGroup.position.set(0, -0.24, -0.04);
    this.scattergunGroup.rotation.x = Math.PI / 2;
    this.scattergunGroup.visible = false;
    this.rightForearm.add(this.scattergunGroup);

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
      legGroup.add(holsterStrap, holsterBox, holsterClip);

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
  }

  public getLeftWristWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.leftWristSocket.getWorldPosition(_wristScratch);
    return out.copy(_wristScratch);
  }

  public triggerMuzzleFlash(weapon: WeaponId, barrelIndex: 0 | 1 = 0): void {
    // Bow never produces a firearm muzzle flash
    if (weapon === 'bow') return;
    this.muzzleTimer = 0.062;
    this.muzzleFlashL.visible = false;
    this.muzzleFlashR.visible = false;
    this.muzzleFlashSG.visible = false;
    if (weapon === 'scattergun') {
      this.muzzleFlashSG.visible = true;
      this.muzzleFlashSG.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleFlashSG.scale.setScalar(0.9 + Math.random() * 0.45);
    } else {
      const target = barrelIndex === 0 ? this.muzzleFlashL : this.muzzleFlashR;
      target.visible = true;
      target.rotation.z = Math.random() * Math.PI * 2;
      target.scale.setScalar(0.82 + Math.random() * 0.42);
    }
  }

  public setWeaponVisible(weapon: WeaponId): void {
    if (weapon === this.lastWeapon) return;
    this.lastWeapon = weapon;
    this.leftPistol.visible = weapon === 'pistols';
    this.rightPistol.visible = weapon === 'pistols';
    this.bowGroup.visible = weapon === 'bow';
    this.scattergunGroup.visible = weapon === 'scattergun';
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
    const darken = 1 - this.wetness * 0.28;
    this.trouserMat.color.setRGB(0.65 * darken, 0.58 * darken, 0.47 * darken);

    this.grappleEmitterMat.emissiveIntensity = state === 'grapple_swing' ? 1.45 : 0.16;
    this.scannerRingMat.emissiveIntensity = scannerActive ? 1.8 : 0.16;

    // Bowstring draw animation when aiming bow
    if (weapon === 'bow') {
      const pull = aiming ? 0.16 : 0;
      this.bowString.position.z = THREE.MathUtils.damp(this.bowString.position.z, 0.13 + pull, 14, dt);
      this.nockedArrow.position.z = THREE.MathUtils.damp(this.nockedArrow.position.z, pull, 14, dt);
      this.nockedArrow.visible = !options?.reloading;
    }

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
      pelvisY = 0.94 + Math.sin(time * 2.1) * 0.012;
      spineRotX = Math.sin(time * 2.1) * 0.025;
      lArmX = 0.06;
      rArmX = 0.06;
    } else if (state === 'walk' || state === 'jog' || state === 'sprint') {
      const amp = state === 'sprint' ? 0.92 : 0.62 * blend;
      pelvisY = 0.93 + Math.abs(c) * (state === 'sprint' ? 0.065 : 0.035) * blend;
      spineRotX = state === 'sprint' ? 0.26 : 0.1 * blend;
      lLegX = s * amp;
      rLegX = -s * amp;
      lShinX = Math.max(0, -c) * amp * 0.95;
      rShinX = Math.max(0, c) * amp * 0.95;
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

    if (options?.reloading && state !== 'dead') {
      rArmX = -0.65;
      rForeX = -0.85;
      lArmX = -0.68;
      lForeX = -0.75;
    } else if (aiming && state !== 'dead') {
      const pitchClamp = THREE.MathUtils.clamp(aimPitch, -0.75, 0.75);
      rArmX = -Math.PI / 2 + pitchClamp;
      rForeX = -0.04;
      if (weapon === 'pistols') {
        lArmX = -Math.PI / 2 + pitchClamp;
        lForeX = -0.04;
      } else if (weapon === 'bow') {
        spineRotY = -0.26;
        lArmX = -Math.PI / 2 + pitchClamp;
        lForeX = -0.05;
        rArmX = -Math.PI / 2 + pitchClamp - 0.1;
        rForeX = -1.1;
      } else {
        lArmX = -Math.PI / 2 + pitchClamp + 0.08;
        lForeX = -0.25;
      }
      spineRotX = 0.06;
    }

    const dampK = 14;
    this.pelvis.position.y = THREE.MathUtils.damp(this.pelvis.position.y, pelvisY, dampK, dt);
    this.pelvis.rotation.x =
      state === 'backflip'
        ? rootSpinX
        : THREE.MathUtils.damp(this.pelvis.rotation.x, rootSpinX, 12, dt);
    this.spine.rotation.x = THREE.MathUtils.damp(this.spine.rotation.x, spineRotX, dampK, dt);
    this.spine.rotation.y = THREE.MathUtils.damp(this.spine.rotation.y, spineRotY, dampK, dt);
    this.leftLeg.rotation.x = THREE.MathUtils.damp(this.leftLeg.rotation.x, lLegX, dampK, dt);
    this.rightLeg.rotation.x = THREE.MathUtils.damp(this.rightLeg.rotation.x, rLegX, dampK, dt);
    this.leftShin.rotation.x = THREE.MathUtils.damp(this.leftShin.rotation.x, lShinX, dampK, dt);
    this.rightShin.rotation.x = THREE.MathUtils.damp(this.rightShin.rotation.x, rShinX, dampK, dt);
    this.leftArm.rotation.x = THREE.MathUtils.damp(this.leftArm.rotation.x, lArmX, 18, dt);
    this.rightArm.rotation.x = THREE.MathUtils.damp(this.rightArm.rotation.x, rArmX, 18, dt);
    this.leftForearm.rotation.x = THREE.MathUtils.damp(this.leftForearm.rotation.x, lForeX, 18, dt);
    this.rightForearm.rotation.x = THREE.MathUtils.damp(this.rightForearm.rotation.x, rForeX, 18, dt);

    // True spring-damper 5-link braid physics
    const targetBraidX = 0.16 + Math.min(0.75, speed * 0.09) + Math.sin(time * 2.5) * 0.04;
    const targetBraidZ = Math.sin(this.gaitPhase) * 0.08 * blend;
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
  }
}
