import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { normalizeGeometryForMerge } from './GeometryBatcher';

export interface WindFoliageResult {
  meshes: THREE.Mesh[];
  uniforms: { uTime: { value: number } }[];
}

/**
 * Merges all static foliage groups across the world into one vertex-wind-swaying
 * mesh per material (collapsing dozens of individual bush/fern/reed draw calls into ~2–3).
 */
export function buildWindFoliageBatches(
  targetParent: THREE.Object3D,
  foliageGroups: THREE.Group[]
): WindFoliageResult {
  if (foliageGroups.length === 0) return { meshes: [], uniforms: [] };

  const buckets = new Map<
    string,
    { baseMat: THREE.Material; parts: THREE.BufferGeometry[]; needsUv1: boolean }
  >();
  const localPos = new THREE.Matrix4();
  const groupWorld = new THREE.Matrix4();
  const invParent = new THREE.Matrix4();
  targetParent.updateMatrixWorld(true);
  invParent.copy(targetParent.matrixWorld).invert();

  const sourceGeos = new Set<THREE.BufferGeometry>();

  for (let gi = 0; gi < foliageGroups.length; gi++) {
    const fg = foliageGroups[gi];
    fg.updateMatrixWorld(true);
    const baseY = fg.position.y;
    const phase = gi * 1.37;

    fg.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      if (Array.isArray(obj.material) || obj.material instanceof THREE.ShaderMaterial) return;
      const mat = obj.material;
      const needsUv1 = Boolean(
        obj.geometry.getAttribute('uv1') ||
          (mat instanceof THREE.MeshStandardMaterial && mat.aoMap)
      );
      groupWorld.multiplyMatrices(invParent, obj.matrixWorld);
      const norm = normalizeGeometryForMerge(obj.geometry, groupWorld, needsUv1);
      if (!norm) return;

      // Compute normalized height sway weight (0 at root base, 1 at tips) + deterministic phase
      const posAttr = norm.getAttribute('position');
      const swayArr = new Float32Array(posAttr.count * 2);
      for (let i = 0; i < posAttr.count; i++) {
        const wy = posAttr.getY(i);
        const weight = THREE.MathUtils.clamp((wy - baseY) * 0.9, 0, 1.4);
        swayArr[i * 2] = weight;
        swayArr[i * 2 + 1] = phase;
      }
      norm.setAttribute('aSway', new THREE.BufferAttribute(swayArr, 2));

      const key = mat.uuid;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { baseMat: mat, parts: [], needsUv1 };
        buckets.set(key, bucket);
      }
      bucket.parts.push(norm);
      sourceGeos.add(obj.geometry);
      localPos.identity();
    });
  }

  const meshes: THREE.Mesh[] = [];
  const windUniforms: { uTime: { value: number } }[] = [];

  for (const bucket of buckets.values()) {
    if (bucket.parts.length === 0) continue;
    const merged = mergeGeometries(bucket.parts, false);
    for (const p of bucket.parts) p.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();

    const windUniform = { uTime: { value: 0 } };
    windUniforms.push(windUniform);

    // Clone base material so wind vertex hook doesn't leak onto non-foliage meshes
    const mat = bucket.baseMat.clone();
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniform.uTime;
      shader.vertexShader =
        'attribute vec2 aSway;\nuniform float uTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float w = aSway.x;
        float ph = aSway.y;
        transformed.x += sin(uTime * 1.85 + ph + transformed.z * 0.35) * 0.085 * w;
        transformed.z += cos(uTime * 1.45 + ph * 1.2 + transformed.x * 0.35) * 0.068 * w;
        `
      );
    };
    mat.customProgramCacheKey = () => `vespera_wind_foliage_${bucket.baseMat.uuid}`;

    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'WindFoliageBatch';
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    targetParent.add(mesh);
    meshes.push(mesh);
  }

  // Detach original foliage groups and dispose their individual geometries
  for (const fg of foliageGroups) {
    fg.parent?.remove(fg);
  }
  foliageGroups.length = 0;
  for (const geo of sourceGeos) {
    geo.dispose();
  }

  return { meshes, uniforms: windUniforms };
}
