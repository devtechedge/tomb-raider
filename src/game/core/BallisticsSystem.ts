import * as THREE from 'three';
import {
  computeBowArcPreview,
  reflectVelocity,
  shouldArrowRicochet,
  stepBallisticArrow,
  type BallisticArrowState,
  type WindVector,
} from './rules/systemsMath';
import type { ArrowType, Vec3Like } from '../types';
import type { PhysicsWorld } from './Physics';

interface ActiveArrow {
  state: BallisticArrowState;
  type: ArrowType;
  mesh: THREE.Mesh;
  ricocheted: boolean;
}

export interface BallisticHitEvent {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  surface: string;
  type: ArrowType;
  ricochet: boolean;
}

const _dirTmp = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quatTmp = new THREE.Quaternion();

/**
 * Simulates physical bow arrows (gravity, canyon wind drift, air drag, surface ricochets)
 * and renders a charge-scaled dotted bronze trajectory preview while aiming the bow.
 */
export class BallisticsSystem {
  private readonly maxArrows = 24;
  private readonly arrows: ActiveArrow[] = [];
  private readonly group = new THREE.Group();
  private readonly previewPoints: THREE.Points;
  private readonly previewPositions: Float32Array;
  private readonly arrowGeo: THREE.CylinderGeometry;
  private readonly arrowMats: Record<ArrowType, THREE.MeshStandardMaterial>;
  private readonly wind: WindVector = { x: 1.4, y: 0, z: -0.6 };

  constructor(scene: THREE.Scene) {
    this.arrowGeo = new THREE.CylinderGeometry(0.016, 0.012, 0.72, 6);
    this.arrowGeo.rotateX(Math.PI / 2);
    this.arrowMats = {
      standard: new THREE.MeshStandardMaterial({ color: 0xb89652, roughness: 0.45, metalness: 0.65 }),
      fire: new THREE.MeshStandardMaterial({
        color: 0xff9438,
        emissive: 0xff4c08,
        emissiveIntensity: 1.4,
        roughness: 0.35,
      }),
      emp: new THREE.MeshStandardMaterial({
        color: 0x62e8ff,
        emissive: 0x1aa4d9,
        emissiveIntensity: 1.5,
        roughness: 0.3,
      }),
    };

    const maxPreview = 14;
    this.previewPositions = new Float32Array(maxPreview * 3);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.previewPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xe6b865,
      size: 0.14,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.previewPoints = new THREE.Points(pGeo, pMat);
    this.previewPoints.visible = false;
    this.previewPoints.frustumCulled = false;

    this.group.add(this.previewPoints);
    scene.add(this.group);
  }

  public getWind(): WindVector {
    return this.wind;
  }

  public updateWind(totalTime: number, zone: 'zone1' | 'zone2' | 'zone3'): void {
    const base = zone === 'zone1' ? 1.85 : zone === 'zone2' ? 0.55 : 0.9;
    this.wind.x = Math.cos(totalTime * 0.23) * base;
    this.wind.z = Math.sin(totalTime * 0.19) * base * 0.65;
    this.wind.y = 0;
  }

  public updatePreview(
    visible: boolean,
    origin: Vec3Like,
    dir: Vec3Like,
    charge01: number,
    arrowType: ArrowType
  ): void {
    this.previewPoints.visible = visible;
    if (!visible) return;
    const pts = computeBowArcPreview(origin, dir, charge01, this.wind, 14, 0.048);
    const mat = this.previewPoints.material as THREE.PointsMaterial;
    mat.color.setHex(arrowType === 'fire' ? 0xff9238 : arrowType === 'emp' ? 0x62e8ff : 0xe6b865);
    mat.opacity = 0.28 + Math.min(1, charge01) * 0.56;
    for (let i = 0; i < pts.length; i++) {
      this.previewPositions[i * 3] = pts[i].x;
      this.previewPositions[i * 3 + 1] = pts[i].y;
      this.previewPositions[i * 3 + 2] = pts[i].z;
    }
    this.previewPoints.geometry.attributes.position.needsUpdate = true;
  }

  public spawnArrow(
    origin: Vec3Like,
    dir: Vec3Like,
    charge01: number,
    type: ArrowType
  ): void {
    if (this.arrows.length >= this.maxArrows) {
      const oldest = this.arrows.shift();
      if (oldest) oldest.mesh.removeFromParent();
    }
    const c = Math.max(0.18, Math.min(1, charge01));
    const speed = 22 + c * 32;
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const mesh = new THREE.Mesh(this.arrowGeo, this.arrowMats[type]);
    mesh.position.set(origin.x, origin.y, origin.z);
    this.group.add(mesh);
    this.arrows.push({
      type,
      mesh,
      ricocheted: false,
      state: {
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx: (dir.x / len) * speed,
        vy: (dir.y / len) * speed + (1 - c) * 0.65,
        vz: (dir.z / len) * speed,
        age: 0,
        active: true,
        stuck: false,
        gravityScale: 0.72 + (1 - c) * 0.38,
        drag: 0.14,
      },
    });
  }

  public update(dt: number, physics: PhysicsWorld): BallisticHitEvent[] {
    const hits: BallisticHitEvent[] = [];
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.state.age += dt;
      if (a.state.age > 9.0) {
        a.mesh.removeFromParent();
        this.arrows.splice(i, 1);
        continue;
      }
      if (a.state.stuck) continue;

      stepBallisticArrow(a.state, this.wind, dt);
      const ground = physics.queryGroundHeight(a.state.x, a.state.z, a.state.y + 0.35);
      if (ground && a.state.y <= ground.y + 0.05) {
        const normal = new THREE.Vector3(0, 1, 0);
        const vel = { x: a.state.vx, y: a.state.vy, z: a.state.vz };
        if (!a.ricocheted && shouldArrowRicochet(vel, normal, ground.surface)) {
          const ref = reflectVelocity(vel, normal, 0.56);
          a.state.vx = ref.x;
          a.state.vy = ref.y;
          a.state.vz = ref.z;
          a.state.y = ground.y + 0.08;
          a.ricocheted = true;
          hits.push({
            position: new THREE.Vector3(a.state.x, a.state.y, a.state.z),
            normal,
            surface: ground.surface,
            type: a.type,
            ricochet: true,
          });
        } else {
          a.state.y = ground.y + 0.04;
          a.state.stuck = true;
          hits.push({
            position: new THREE.Vector3(a.state.x, a.state.y, a.state.z),
            normal,
            surface: ground.surface,
            type: a.type,
            ricochet: false,
          });
        }
      }

      a.mesh.position.set(a.state.x, a.state.y, a.state.z);
      _dirTmp.set(a.state.vx, a.state.vy, a.state.vz);
      if (_dirTmp.lengthSq() > 0.01) {
        _dirTmp.normalize();
        _quatTmp.setFromUnitVectors(_up, _dirTmp);
        a.mesh.quaternion.copy(_quatTmp);
        a.mesh.rotateX(Math.PI / 2);
      }
    }
    return hits;
  }

  public reset(): void {
    for (const a of this.arrows) {
      a.mesh.removeFromParent();
    }
    this.arrows.length = 0;
    this.previewPoints.visible = false;
  }

  public dispose(): void {
    this.reset();
    this.arrowGeo.dispose();
    this.arrowMats.standard.dispose();
    this.arrowMats.fire.dispose();
    this.arrowMats.emp.dispose();
    this.previewPoints.geometry.dispose();
    (this.previewPoints.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
