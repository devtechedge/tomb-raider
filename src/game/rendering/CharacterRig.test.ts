import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { ProceduralTextureSet } from './TextureFactory.ts';
import { CharacterRig } from './CharacterRig.ts';

function makeMockTextures(): ProceduralTextureSet {
  const tex = new THREE.Texture();
  const matSet = { map: tex, bumpMap: tex, normalMap: tex, roughnessMap: tex };
  return new Proxy({} as ProceduralTextureSet, {
    get: () => matSet,
  });
}

test('CharacterRig.dispose disposes each unique geometry and material exactly once', () => {
  const rig = new CharacterRig(makeMockTextures());
  const geoCounts = new Map<THREE.BufferGeometry, number>();
  const matCounts = new Map<THREE.Material, number>();

  rig.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !geoCounts.has(mesh.geometry)) {
      const g = mesh.geometry;
      geoCounts.set(g, 0);
      const orig = g.dispose.bind(g);
      g.dispose = () => {
        geoCounts.set(g, (geoCounts.get(g) ?? 0) + 1);
        orig();
      };
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
      ? [mesh.material]
      : [];
    for (const m of mats) {
      if (!matCounts.has(m)) {
        matCounts.set(m, 0);
        const orig = m.dispose.bind(m);
        m.dispose = () => {
          matCounts.set(m, (matCounts.get(m) ?? 0) + 1);
          orig();
        };
      }
    }
  });

  assert.ok(geoCounts.size > 10, 'expected procedural character geometries');
  assert.ok(matCounts.size > 5, 'expected procedural character materials');

  rig.dispose();

  for (const [geo, count] of geoCounts.entries()) {
    assert.equal(count, 1, `geometry ${geo.type} should be disposed once, got ${count}`);
  }
  for (const [mat, count] of matCounts.entries()) {
    assert.equal(count, 1, `material ${mat.type} should be disposed once, got ${count}`);
  }
});

test('CharacterRig.dispose removes root from parent scene cleanly', () => {
  const scene = new THREE.Scene();
  const rig = new CharacterRig(makeMockTextures());
  scene.add(rig.root);
  assert.equal(scene.children.includes(rig.root), true);
  rig.dispose();
  assert.equal(scene.children.includes(rig.root), false);
});
