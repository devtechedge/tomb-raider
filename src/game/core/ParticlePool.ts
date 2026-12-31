import * as THREE from 'three';
import type { ProceduralTextureSet } from '../rendering/TextureFactory';
import type { WeaponId } from '../types';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

interface ShellCasing {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  floorY: number;
  isHull: boolean;
}

interface Footprint {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  side: number;
  life: number;
  maxLife: number;
}

const _dummyMat = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyScale = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _sparkColor = new THREE.Color();
const _shellColor = new THREE.Color();
const _shellEuler = new THREE.Euler();
const _shellQuat = new THREE.Quaternion();
const _shellScale = new THREE.Vector3();
const _decalUp = new THREE.Vector3(0, 1, 0);
const _decalNorm = new THREE.Vector3();
const _arrowDir = new THREE.Vector3();
const _arrowUnitY = new THREE.Vector3(0, 1, 0);

/**
 * Zero-GC pooled particle, shell casing, wet footprint, rising smoke, and ember manager.
 */
export class ParticlePool {
  private readonly particleCount = 84;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];
  private particleCursor = 0;

  private readonly shellCount = 36;
  private readonly shellMesh: THREE.InstancedMesh;
  private readonly shells: ShellCasing[] = [];
  private shellCursor = 0;

  private readonly footprintCount = 24;
  private readonly footprintMesh: THREE.InstancedMesh;
  private readonly footprints: Footprint[] = [];
  private footprintCursor = 0;
  private footprintSide = 1;
  private wetBootsTimer = 0;
  private wasInWater = false;

  private readonly scorchCount = 32;
  private readonly scorchMesh: THREE.InstancedMesh;
  private scorchCursor = 0;

  private readonly arrowCount = 18;
  private readonly arrowMesh: THREE.InstancedMesh;
  private arrowCursor = 0;

  private readonly smokePoints: THREE.Points;
  private readonly smokeData: {
    ox: number;
    oy: number;
    oz: number;
    life: number;
    maxLife: number;
    driftX: number;
    driftZ: number;
    scale: number;
  }[] = [];

  private readonly emberPoints: THREE.Points;
  private readonly emberData: {
    ox: number;
    oy: number;
    oz: number;
    life: number;
    maxLife: number;
    phase: number;
  }[] = [];

  constructor(
    scene: THREE.Scene,
    textures: ProceduralTextureSet,
    smokeOrigins: { x: number; y: number; z: number; scale: number }[],
    campfireOrigins: { x: number; y: number; z: number }[],
    isSoftwareGl: boolean
  ) {
    // Pooled spark/dust/splash particles
    const pGeo = new THREE.OctahedronGeometry(0.08, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    this.particleMesh.frustumCulled = false;
    scene.add(this.particleMesh);
    _sparkColor.setHex(0xffd27a);
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
      });
      _dummyMat.makeTranslation(0, -100, 0);
      this.particleMesh.setMatrixAt(i, _dummyMat);
      this.particleMesh.setColorAt(i, _sparkColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // Pooled brass pistol casings & red scattergun hulls
    const sGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.056, 7);
    sGeo.rotateZ(Math.PI / 2);
    const sMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.85,
    });
    this.shellMesh = new THREE.InstancedMesh(sGeo, sMat, this.shellCount);
    this.shellMesh.frustumCulled = false;
    scene.add(this.shellMesh);
    _shellColor.setHex(0xd6a84a);
    for (let i = 0; i < this.shellCount; i++) {
      this.shells.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.8,
        floorY: 0,
        isHull: false,
      });
      _dummyMat.makeTranslation(0, -100, 0);
      this.shellMesh.setMatrixAt(i, _dummyMat);
      this.shellMesh.setColorAt(i, _shellColor);
    }
    this.shellMesh.instanceMatrix.needsUpdate = true;
    if (this.shellMesh.instanceColor) this.shellMesh.instanceColor.needsUpdate = true;

    // Pooled wet boot footprint decals
    const fpGeo = new THREE.PlaneGeometry(0.14, 0.28);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({
      color: 0x241d17,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.footprintMesh = new THREE.InstancedMesh(fpGeo, fpMat, this.footprintCount);
    this.footprintMesh.frustumCulled = false;
    scene.add(this.footprintMesh);
    for (let i = 0; i < this.footprintCount; i++) {
      this.footprints.push({ active: false, x: 0, y: -100, z: 0, yaw: 0, side: 1, life: 0, maxLife: 6 });
      _dummyMat.makeTranslation(0, -100, 0);
      this.footprintMesh.setMatrixAt(i, _dummyMat);
    }
    this.footprintMesh.instanceMatrix.needsUpdate = true;

    // Ambient rising smoke plumes
    const sOrigins = smokeOrigins.length ? smokeOrigins : [{ x: -7.5, y: 1.2, z: -7.5, scale: 1 }];
    const smokeCount = isSoftwareGl ? 32 : 64;
    const smokePos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      const origin = sOrigins[i % sOrigins.length];
      const maxLife = 2.8 + Math.random() * 1.8;
      const life = Math.random() * maxLife;
      this.smokeData.push({
        ox: origin.x,
        oy: origin.y,
        oz: origin.z,
        life,
        maxLife,
        driftX: (Math.random() - 0.5) * 0.45,
        driftZ: (Math.random() - 0.5) * 0.35 - 0.2,
        scale: origin.scale,
      });
      const t = life / maxLife;
      smokePos[i * 3] = origin.x + t * 0.3;
      smokePos[i * 3 + 1] = origin.y + t * 3.8 * origin.scale;
      smokePos[i * 3 + 2] = origin.z;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smokeMat = new THREE.PointsMaterial({
      size: 1.35,
      map: textures.smokeSprite,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.smokePoints = new THREE.Points(smokeGeo, smokeMat);
    this.smokePoints.frustumCulled = false;
    scene.add(this.smokePoints);

    // Floating warm campfire embers
    const eOrigins = campfireOrigins.length ? campfireOrigins : [{ x: -7.5, y: 0.4, z: -7.5 }];
    const emberCount = isSoftwareGl ? 20 : 40;
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      const origin = eOrigins[i % eOrigins.length];
      const maxLife = 1.6 + Math.random() * 1.4;
      this.emberData.push({
        ox: origin.x,
        oy: origin.y + 0.3,
        oz: origin.z,
        life: Math.random() * maxLife,
        maxLife,
        phase: Math.random() * Math.PI * 2,
      });
      emberPos[i * 3] = origin.x;
      emberPos[i * 3 + 1] = origin.y + 0.5;
      emberPos[i * 3 + 2] = origin.z;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({
      size: 0.16,
      color: 0xffaa44,
      map: textures.sparkSprite,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.emberPoints.frustumCulled = false;
    scene.add(this.emberPoints);

    // Pooled persistent bullet/blast impact scorch decals
    const scGeo = new THREE.CircleGeometry(0.14, 10);
    scGeo.rotateX(-Math.PI / 2);
    const scMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.scorchMesh = new THREE.InstancedMesh(scGeo, scMat, this.scorchCount);
    this.scorchMesh.frustumCulled = false;
    scene.add(this.scorchMesh);
    _sparkColor.setHex(0x1b1612);
    for (let i = 0; i < this.scorchCount; i++) {
      _dummyMat.makeTranslation(0, -100, 0);
      this.scorchMesh.setMatrixAt(i, _dummyMat);
      this.scorchMesh.setColorAt(i, _sparkColor);
    }
    this.scorchMesh.instanceMatrix.needsUpdate = true;
    if (this.scorchMesh.instanceColor) this.scorchMesh.instanceColor.needsUpdate = true;

    // Pooled embedded recurve arrow shafts sticking out of stone/pillars
    const arGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.72, 6);
    const arMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.25,
    });
    this.arrowMesh = new THREE.InstancedMesh(arGeo, arMat, this.arrowCount);
    this.arrowMesh.frustumCulled = false;
    scene.add(this.arrowMesh);
    _sparkColor.setHex(0xd6b272);
    for (let i = 0; i < this.arrowCount; i++) {
      _dummyMat.makeTranslation(0, -100, 0);
      this.arrowMesh.setMatrixAt(i, _dummyMat);
      this.arrowMesh.setColorAt(i, _sparkColor);
    }
    this.arrowMesh.instanceMatrix.needsUpdate = true;
    if (this.arrowMesh.instanceColor) this.arrowMesh.instanceColor.needsUpdate = true;
  }

  public hasWetBoots(): boolean {
    return this.wetBootsTimer > 0;
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.particles.length; i++) if (this.particles[i].active) count++;
    for (let i = 0; i < this.shells.length; i++) if (this.shells[i].active) count++;
    for (let i = 0; i < this.footprints.length; i++) if (this.footprints[i].active) count++;
    return count;
  }

  public reset(): void {
    this.wetBootsTimer = 0;
    this.wasInWater = false;
    for (const fp of this.footprints) fp.active = false;
    for (let i = 0; i < this.footprintCount; i++) {
      _dummyMat.makeTranslation(0, -100, 0);
      this.footprintMesh.setMatrixAt(i, _dummyMat);
    }
    this.footprintMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.scorchCount; i++) {
      _dummyMat.makeTranslation(0, -100, 0);
      this.scorchMesh.setMatrixAt(i, _dummyMat);
    }
    this.scorchMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.arrowCount; i++) {
      _dummyMat.makeTranslation(0, -100, 0);
      this.arrowMesh.setMatrixAt(i, _dummyMat);
    }
    this.arrowMesh.instanceMatrix.needsUpdate = true;
  }

  public spawnImpactDecal(
    x: number,
    y: number,
    z: number,
    nx = 0,
    ny = 1,
    nz = 0,
    scale = 1.0,
    colorHex = 0x1b1612
  ): void {
    const idx = this.scorchCursor;
    this.scorchCursor = (this.scorchCursor + 1) % this.scorchCount;
    _decalNorm.set(nx, ny, nz);
    if (_decalNorm.lengthSq() < 0.001) _decalNorm.set(0, 1, 0);
    else _decalNorm.normalize();
    _dummyQuat.setFromUnitVectors(_decalUp, _decalNorm);
    _dummyPos.set(x + _decalNorm.x * 0.015, y + _decalNorm.y * 0.015, z + _decalNorm.z * 0.015);
    _dummyScale.setScalar(scale);
    _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
    this.scorchMesh.setMatrixAt(idx, _dummyMat);
    _sparkColor.setHex(colorHex);
    this.scorchMesh.setColorAt(idx, _sparkColor);
    this.scorchMesh.instanceMatrix.needsUpdate = true;
    if (this.scorchMesh.instanceColor) this.scorchMesh.instanceColor.needsUpdate = true;
  }

  public spawnEmbeddedArrow(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    colorHex = 0xd6b272
  ): void {
    const idx = this.arrowCursor;
    this.arrowCursor = (this.arrowCursor + 1) % this.arrowCount;
    _arrowDir.set(dirX, dirY, dirZ);
    if (_arrowDir.lengthSq() < 0.001) _arrowDir.set(0, 0, -1);
    else _arrowDir.normalize();
    _dummyQuat.setFromUnitVectors(_arrowUnitY, _arrowDir);
    _dummyPos.set(x - _arrowDir.x * 0.22, y - _arrowDir.y * 0.22, z - _arrowDir.z * 0.22);
    _dummyScale.setScalar(1);
    _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
    this.arrowMesh.setMatrixAt(idx, _dummyMat);
    _sparkColor.setHex(colorHex);
    this.arrowMesh.setColorAt(idx, _sparkColor);
    this.arrowMesh.instanceMatrix.needsUpdate = true;
    if (this.arrowMesh.instanceColor) this.arrowMesh.instanceColor.needsUpdate = true;
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    colorHex = 0xffd27a
  ): void {
    _sparkColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleMesh.setColorAt(this.particleCursor, _sparkColor);
      this.particleCursor = (this.particleCursor + 1) % this.particleCount;
      p.active = true;
      p.pos.set(x, y, z);
      p.vel.set(
        (Math.random() - 0.5) * speed,
        Math.random() * speed * 0.85 + 1.2,
        (Math.random() - 0.5) * speed
      );
      p.life = 0.35 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.scale = 0.65 + Math.random() * 0.85;
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  public ejectShellCasing(
    pos: THREE.Vector3,
    yaw: number,
    weapon: WeaponId,
    barrelIndex: number
  ): void {
    const idx = this.shellCursor;
    const s = this.shells[idx];
    this.shellCursor = (this.shellCursor + 1) % this.shellCount;
    const isHull = weapon === 'scattergun';
    const side = weapon === 'pistols' ? (barrelIndex % 2 === 0 ? -1 : 1) : 1;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);

    s.active = true;
    s.isHull = isHull;
    s.life = 1.9;
    s.maxLife = 1.9;
    s.floorY = pos.y + 0.025;
    s.pos.set(pos.x + rightX * (0.28 * side) + fwdX * 0.38, pos.y + 1.32, pos.z + rightZ * (0.28 * side) + fwdZ * 0.38);
    const ejectSpeed = isHull ? 2.4 : 2.9;
    s.vel.set(
      rightX * side * (ejectSpeed + Math.random() * 0.8) + fwdX * (Math.random() - 0.5) * 0.6,
      1.95 + Math.random() * 0.75,
      rightZ * side * (ejectSpeed + Math.random() * 0.8) + fwdZ * (Math.random() - 0.5) * 0.6
    );
    s.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    s.rotVel.set(14 + Math.random() * 12, 8 + Math.random() * 8, 12 + Math.random() * 10);

    _shellColor.setHex(isHull ? 0xb83324 : 0xdcb04c);
    this.shellMesh.setColorAt(idx, _shellColor);
    if (this.shellMesh.instanceColor) this.shellMesh.instanceColor.needsUpdate = true;
  }

  public spawnWetFootprint(x: number, y: number, z: number, yaw: number): void {
    const fp = this.footprints[this.footprintCursor];
    this.footprintCursor = (this.footprintCursor + 1) % this.footprintCount;
    this.footprintSide *= -1;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    fp.active = true;
    fp.x = x + rightX * 0.13 * this.footprintSide;
    fp.y = y;
    fp.z = z + rightZ * 0.13 * this.footprintSide;
    fp.yaw = yaw;
    fp.side = this.footprintSide;
    fp.life = 6.0;
    fp.maxLife = 6.0;
  }

  public updateParticles(dt: number): void {
    let anyChange = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChange = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummyMat.makeTranslation(0, -100, 0);
        this.particleMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      p.vel.y -= 11.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.scale * (p.life / p.maxLife);
      _dummyPos.copy(p.pos);
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.particleMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyChange) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public updateShellCasings(dt: number): void {
    let anyChange = false;
    for (let i = 0; i < this.shellCount; i++) {
      const s = this.shells[i];
      if (!s.active) continue;
      anyChange = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummyMat.makeTranslation(0, -100, 0);
        this.shellMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      s.vel.y -= 13.5 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < s.floorY) {
        s.pos.y = s.floorY;
        s.vel.y = Math.abs(s.vel.y) * 0.36;
        s.vel.x *= 0.64;
        s.vel.z *= 0.64;
        s.rotVel.multiplyScalar(0.55);
      }
      s.rot.addScaledVector(s.rotVel, dt);
      const fade = s.life < 0.35 ? s.life / 0.35 : 1.0;
      const sx = (s.isHull ? 1.38 : 1.0) * fade;
      const sy = (s.isHull ? 1.25 : 0.9) * fade;
      _shellEuler.set(s.rot.x, s.rot.y, s.rot.z);
      _shellQuat.setFromEuler(_shellEuler);
      _shellScale.set(sx, sy, sy);
      _dummyMat.compose(s.pos, _shellQuat, _shellScale);
      this.shellMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyChange) {
      this.shellMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public updateFootprints(dt: number, inWater: boolean): void {
    if (inWater) {
      this.wasInWater = true;
      this.wetBootsTimer = 6.0;
    } else if (this.wasInWater) {
      this.wasInWater = false;
      this.wetBootsTimer = 6.0;
    } else if (this.wetBootsTimer > 0) {
      this.wetBootsTimer = Math.max(0, this.wetBootsTimer - dt);
    }

    let anyChange = false;
    for (let i = 0; i < this.footprintCount; i++) {
      const fp = this.footprints[i];
      if (!fp.active) continue;
      anyChange = true;
      fp.life -= dt;
      if (fp.life <= 0) {
        fp.active = false;
        _dummyMat.makeTranslation(0, -100, 0);
        this.footprintMesh.setMatrixAt(i, _dummyMat);
        continue;
      }
      const fade = Math.min(1, fp.life / 2.2);
      _dummyPos.set(fp.x, fp.y, fp.z);
      _shellEuler.set(0, fp.yaw, 0);
      _dummyQuat.setFromEuler(_shellEuler);
      _dummyScale.set(fade, 1, fade);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      this.footprintMesh.setMatrixAt(i, _dummyMat);
    }
    if (anyChange) {
      this.footprintMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public updateAmbientPlumes(dt: number, totalTime: number): void {
    const sAttr = this.smokePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.smokeData.length; i++) {
      const sd = this.smokeData[i];
      sd.life += dt;
      if (sd.life >= sd.maxLife) sd.life = 0;
      const t = sd.life / sd.maxLife;
      const sway = Math.sin(totalTime * 1.4 + i) * 0.28 * t;
      sAttr.setXYZ(
        i,
        sd.ox + sd.driftX * t * 2.2 + sway,
        sd.oy + t * 3.8 * sd.scale,
        sd.oz + sd.driftZ * t * 2.2
      );
    }
    sAttr.needsUpdate = true;

    const eAttr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.emberData.length; i++) {
      const ed = this.emberData[i];
      ed.life += dt;
      if (ed.life >= ed.maxLife) ed.life = 0;
      const t = ed.life / ed.maxLife;
      eAttr.setXYZ(
        i,
        ed.ox + Math.sin(totalTime * 3.2 + ed.phase) * (0.18 + t * 0.52),
        ed.oy + t * 3.2,
        ed.oz + Math.cos(totalTime * 2.7 + ed.phase) * (0.18 + t * 0.48)
      );
    }
    eAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.shellMesh.geometry.dispose();
    (this.shellMesh.material as THREE.Material).dispose();
    this.footprintMesh.geometry.dispose();
    (this.footprintMesh.material as THREE.Material).dispose();
    this.smokePoints.geometry.dispose();
    (this.smokePoints.material as THREE.Material).dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.scorchMesh.geometry.dispose();
    (this.scorchMesh.material as THREE.Material).dispose();
    this.arrowMesh.geometry.dispose();
    (this.arrowMesh.material as THREE.Material).dispose();
  }
}
