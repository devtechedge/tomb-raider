import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BatchStats {
  sourceMeshes: number;
  mergedMeshes: number;
  trianglesPreserved: number;
  drawCallsSaved: number;
  zone2Meshes?: THREE.Object3D[];
  zone3Meshes?: THREE.Object3D[];
}

export interface BatchOptions {
  /** Root objects (and all of their descendants) that must remain individual/unmerged. */
  exclude?: ReadonlySet<THREE.Object3D>;
  /** Skip transparent materials (except explicitly allowed ones like contact shadows). */
  batchTransparent?: boolean;
  /** Keep merged meshes grouped under this parent instead of root directly. */
  targetParent?: THREE.Object3D;
  /** Dispose original source geometries once merged into a batch buffer. */
  disposeSources?: boolean;
  /** Split merged static batches by world-Z zone (z1 >= -44, z2 -104..-44, z3 < -104) for gate occlusion culling. */
  splitByZone?: boolean;
}

/**
 * Normalizes a BufferGeometry into a merge-safe, non-indexed clone with consistent
 * `position`, `normal`, `uv`, and (optionally) `uv1` attributes, transformed by `matrix`.
 * Returns null if the geometry lacks a valid position attribute.
 */
export function normalizeGeometryForMerge(
  source: THREE.BufferGeometry,
  matrix?: THREE.Matrix4,
  ensureUv1 = false
): THREE.BufferGeometry | null {
  const posAttr = source.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  const working = source.index ? source.toNonIndexed() : source.clone();

  if (matrix) {
    working.applyMatrix4(matrix);
  }

  // Ensure normals exist for PBR shading
  if (!working.getAttribute('normal')) {
    working.computeVertexNormals();
  }

  // Ensure primary UVs exist (zero-filled fallback keeps attribute layouts aligned)
  const count = working.getAttribute('position').count;
  if (!working.getAttribute('uv')) {
    working.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  // Ensure secondary UVs for aoMap consistency when any peer in the bucket uses uv1
  if (ensureUv1) {
    if (!working.getAttribute('uv1')) {
      const uv = working.getAttribute('uv');
      const uv2 = working.getAttribute('uv2');
      if (uv2) {
        working.setAttribute('uv1', uv2.clone());
      } else {
        working.setAttribute('uv1', uv.clone());
      }
    }
  }

  // Strip extra attributes that differ across primitives so mergeGeometries never returns null
  const allowed = ensureUv1
    ? new Set(['position', 'normal', 'uv', 'uv1'])
    : new Set(['position', 'normal', 'uv']);
  for (const attrName of Object.keys(working.attributes)) {
    if (!allowed.has(attrName)) {
      working.deleteAttribute(attrName);
    }
  }

  // Clear groups so merged geometry draws cleanly as one single draw call
  working.clearGroups();
  return working;
}

function getTriangleCount(geo: THREE.BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

function isExcludedDescendant(obj: THREE.Object3D, root: THREE.Object3D, exclude: ReadonlySet<THREE.Object3D>): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr && curr !== root) {
    if (exclude.has(curr) || curr.userData?.noBatch === true) return true;
    curr = curr.parent;
  }
  return exclude.has(root);
}

interface BucketEntry {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  zoneBucket: 'all' | 'z1' | 'z2' | 'z3';
  meshes: THREE.Mesh[];
  localMatrices: THREE.Matrix4[];
  needsUv1: boolean;
}

/**
 * Merges eligible static Mesh descendants beneath `root` into single per-material
 * draw calls while preserving world transforms, shadow flags, UVs, AO attributes,
 * and renderOrder. Original geometries can be disposed immediately to save memory.
 */
export function batchGroupStaticMeshes(root: THREE.Object3D, options: BatchOptions = {}): BatchStats {
  const exclude = options.exclude ?? new Set<THREE.Object3D>();
  const batchTransparent = options.batchTransparent ?? true;
  const targetParent = options.targetParent ?? root;
  const disposeSources = options.disposeSources ?? true;

  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, BucketEntry>();

  const candidates: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh) return;
    if (Array.isArray(obj.material)) return;
    if (obj.material instanceof THREE.ShaderMaterial) return;
    if (!obj.visible) return;
    if (isExcludedDescendant(obj, root, exclude)) return;
    // Skip transparent materials unless explicitly allowed (contact shadow planes are allowed via userData.allowBatch)
    if (obj.material.transparent && !batchTransparent && !obj.userData?.allowBatch) return;
    if (obj.material.transparent && !obj.userData?.allowBatch && !(obj.material instanceof THREE.MeshBasicMaterial)) {
      return;
    }
    candidates.push(obj);
  });

  const worldCenter = new THREE.Vector3();
  const splitByZone = options.splitByZone ?? false;
  const zone2Meshes: THREE.Object3D[] = [];
  const zone3Meshes: THREE.Object3D[] = [];

  for (const mesh of candidates) {
    const mat = mesh.material as THREE.Material;
    let zoneBucket: 'all' | 'z1' | 'z2' | 'z3' = 'all';
    if (splitByZone) {
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) {
        mesh.geometry.boundingBox.getCenter(worldCenter);
        worldCenter.applyMatrix4(mesh.matrixWorld);
        const spanZ =
          (mesh.geometry.boundingBox.max.z - mesh.geometry.boundingBox.min.z) *
          Math.abs(mesh.scale.z);
        // Only split meshes localized inside Zone 2 or Zone 3; leave spanning geometry visible
        if (spanZ < 38 && worldCenter.z < -104) zoneBucket = 'z3';
        else if (spanZ < 38 && worldCenter.z < -44) zoneBucket = 'z2';
        else zoneBucket = 'z1';
      } else {
        zoneBucket = 'z1';
      }
    }
    const key = `${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}|${zoneBucket}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        zoneBucket,
        meshes: [],
        localMatrices: [],
        needsUv1: false,
      };
      buckets.set(key, entry);
    }
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
    entry.meshes.push(mesh);
    entry.localMatrices.push(rel);
    if (
      mesh.geometry.getAttribute('uv1') ||
      (mat instanceof THREE.MeshStandardMaterial && Boolean(mat.aoMap))
    ) {
      entry.needsUv1 = true;
    }
  }

  let sourceMeshes = 0;
  let mergedMeshes = 0;
  let trianglesPreserved = 0;
  const sourceGeosToDispose = new Set<THREE.BufferGeometry>();
  const retainedGeos = new Set<THREE.BufferGeometry>();

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) {
      for (const m of bucket.meshes) retainedGeos.add(m.geometry);
      continue;
    }

    const parts: THREE.BufferGeometry[] = [];
    let bucketTris = 0;
    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      const norm = normalizeGeometryForMerge(m.geometry, bucket.localMatrices[i], bucket.needsUv1);
      if (!norm) {
        retainedGeos.add(m.geometry);
        continue;
      }
      bucketTris += getTriangleCount(m.geometry);
      parts.push(norm);
    }

    if (parts.length < 2) {
      for (const p of parts) p.dispose();
      for (const m of bucket.meshes) retainedGeos.add(m.geometry);
      continue;
    }

    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) {
      for (const m of bucket.meshes) retainedGeos.add(m.geometry);
      continue;
    }

    merged.computeBoundingSphere();
    merged.computeBoundingBox();

    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.name = `StaticBatch_${bucket.zoneBucket}_${bucket.material.name || bucket.material.uuid.slice(0, 6)}`;
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    batchMesh.renderOrder = bucket.renderOrder;
    targetParent.add(batchMesh);
    if (bucket.zoneBucket === 'z2') zone2Meshes.push(batchMesh);
    else if (bucket.zoneBucket === 'z3') zone3Meshes.push(batchMesh);

    for (const m of bucket.meshes) {
      sourceGeosToDispose.add(m.geometry);
      m.parent?.remove(m);
    }

    sourceMeshes += bucket.meshes.length;
    mergedMeshes += 1;
    trianglesPreserved += bucketTris;
  }

  if (disposeSources) {
    for (const geo of sourceGeosToDispose) {
      if (!retainedGeos.has(geo)) {
        geo.dispose();
      }
    }
  }

  return {
    sourceMeshes,
    mergedMeshes,
    trianglesPreserved,
    drawCallsSaved: Math.max(0, sourceMeshes - mergedMeshes),
    zone2Meshes,
    zone3Meshes,
  };
}

/**
 * Merges static sub-meshes inside an individual animated foliage Group in local space
 * so ferns, shrubs, reeds, and hanging vines render in 1–2 draw calls while still
 * swaying cleanly as whole Groups.
 */
export function batchFoliageGroup(group: THREE.Group): BatchStats {
  return batchGroupStaticMeshes(group, {
    batchTransparent: false,
    disposeSources: true,
    targetParent: group,
  });
}

/**
 * Helper for pure tests & diagnostics: sums triangles across all meshes under `root`.
 */
export function countGroupTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      tris += getTriangleCount(obj.geometry) * obj.count;
    } else if (obj instanceof THREE.Mesh) {
      tris += getTriangleCount(obj.geometry);
    }
  });
  return tris;
}
