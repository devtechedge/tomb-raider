import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  batchFoliageGroup,
  batchGroupStaticMeshes,
  countGroupTriangles,
  normalizeGeometryForMerge,
} from './GeometryBatcher';

test('normalizeGeometryForMerge converts indexed geometry and harmonizes normal/uv/uv1 attributes', () => {
  const indexed = new THREE.BoxGeometry(1, 1, 1);
  assert.ok(indexed.index !== null);

  const normalized = normalizeGeometryForMerge(indexed, undefined, true);
  assert.ok(normalized !== null);
  assert.equal(normalized.index, null);
  assert.ok(normalized.getAttribute('position'));
  assert.ok(normalized.getAttribute('normal'));
  assert.ok(normalized.getAttribute('uv'));
  assert.ok(normalized.getAttribute('uv1'));
  normalized.dispose();
  indexed.dispose();
});

test('batchGroupStaticMeshes merges matching static meshes and preserves triangle count', () => {
  const group = new THREE.Group();
  const sharedMat = new THREE.MeshStandardMaterial({ color: 0xbfa580 });
  const excludedMat = new THREE.MeshStandardMaterial({ color: 0x52c7c2 });

  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    m.position.set(i * 2, 0, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const excluded = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), excludedMat);
  excluded.position.set(0, 3, 0);
  group.add(excluded);

  const beforeTris = countGroupTriangles(group);
  const res = batchGroupStaticMeshes(group, {
    exclude: new Set([excluded]),
    batchTransparent: true,
    disposeSources: true,
  });
  const afterTris = countGroupTriangles(group);

  assert.equal(afterTris, beforeTris);
  assert.equal(res.sourceMeshes, 6);
  assert.equal(res.mergedMeshes, 1);
  assert.equal(res.drawCallsSaved, 5);
  assert.ok(group.children.includes(excluded));
  sharedMat.dispose();
  excludedMat.dispose();
});

test('batchFoliageGroup collapses multi-frond swaying bush into a single mesh preserving triangles', () => {
  const bush = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f6342 });
  for (let i = 0; i < 9; i++) {
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.9), leafMat);
    frond.rotation.y = (i / 9) * Math.PI * 2;
    bush.add(frond);
  }

  const beforeTris = countGroupTriangles(bush);
  batchFoliageGroup(bush);
  const afterTris = countGroupTriangles(bush);

  assert.equal(bush.children.length, 1);
  assert.equal(afterTris, beforeTris);
  leafMat.dispose();
});
