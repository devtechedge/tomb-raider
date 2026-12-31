import * as THREE from 'three';

export interface InstancedFlameResult {
  mesh: THREE.InstancedMesh;
  material: THREE.ShaderMaterial;
  count: number;
}

/**
 * Replaces dozens of per-brazier/campfire flame sprite triplets with a single
 * GPU-instanced billboarded FBM fire shader (1 draw call for every flame in the world).
 */
export function buildInstancedFlames(
  parent: THREE.Object3D,
  flameMeshes: THREE.Object3D[]
): InstancedFlameResult | null {
  const entries: { x: number; y: number; z: number; scale: number; phase: number }[] = [];
  const toRemove: THREE.Object3D[] = [];
  const worldPos = new THREE.Vector3();

  // Deduplicate sprite triplets sharing the same parent brazier/campfire origin
  const seenOriginKeys = new Set<string>();
  for (let i = 0; i < flameMeshes.length; i++) {
    const obj = flameMeshes[i];
    if (!(obj instanceof THREE.Sprite)) continue;
    obj.updateWorldMatrix(true, false);
    obj.getWorldPosition(worldPos);
    const key = `${Math.round(worldPos.x * 2)},${Math.round(worldPos.z * 2)}`;
    toRemove.push(obj);
    if (seenOriginKeys.has(key)) continue;
    seenOriginKeys.add(key);
    const scale = Math.max(0.55, (obj.scale.x + obj.scale.y) * 0.55);
    entries.push({
      x: worldPos.x,
      y: worldPos.y + 0.08,
      z: worldPos.z,
      scale,
      phase: (i * 1.73 + worldPos.x * 0.41 + worldPos.z * 0.29) % 10,
    });
  }

  for (const obj of toRemove) {
    obj.parent?.remove(obj);
  }
  if (entries.length === 0) {
    return null;
  }

  const baseGeo = new THREE.PlaneGeometry(1.0, 1.45, 1, 1);
  baseGeo.translate(0, 0.45, 0);

  const phases = new Float32Array(entries.length);
  for (let i = 0; i < entries.length; i++) phases[i] = entries[i].phase;
  baseGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sx = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
        float sy = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
        // Spherical/cylindrical billboard aligned to camera right & world up
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 worldUp = vec3(0.0, 1.0, 0.0);
        vec3 pos = instOrigin + camRight * (position.x * sx) + worldUp * (position.y * sy);
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 2.6 + vPhase * 3.1;
        float n = fbm(vec2(uv.x * 3.8, uv.y * 3.4 - t));
        float dx = abs(uv.x - 0.5 + (n - 0.5) * 0.24 * uv.y);
        float taper = mix(0.46, 0.04, pow(uv.y, 0.92));
        float core = smoothstep(taper, taper * 0.22, dx);
        float vert = smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.35, uv.y + (n - 0.5) * 0.28);
        float mask = core * vert;
        if (mask < 0.04) discard;

        vec3 colDeep = vec3(0.95, 0.24, 0.04);
        vec3 colMid  = vec3(1.00, 0.58, 0.12);
        vec3 colCore = vec3(1.00, 0.92, 0.62);
        vec3 col = mix(colDeep, colMid, smoothstep(0.18, 0.65, mask));
        col = mix(col, colCore, smoothstep(0.65, 0.98, mask) * (1.0 - uv.y * 0.45));

        float flicker = 0.9 + 0.1 * sin(uTime * 11.0 + vPhase * 5.0);
        gl_FragColor = vec4(col * 1.15 * flicker, mask * 0.86);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(baseGeo, material, entries.length);
  mesh.name = 'InstancedFbmFlames';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    dummy.position.set(e.x, e.y, e.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(e.scale, e.scale, e.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  // Remove migrated sprites from flameMeshes array in-place
  for (let i = flameMeshes.length - 1; i >= 0; i--) {
    if (flameMeshes[i] instanceof THREE.Sprite) {
      flameMeshes.splice(i, 1);
    }
  }

  parent.add(mesh);
  return { mesh, material, count: entries.length };
}
