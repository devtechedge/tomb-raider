import * as THREE from 'three';

const _contactShadowMatCache = new WeakMap<THREE.Texture, Map<number, THREE.MeshBasicMaterial>>();
const _contactShadowCacheKeys = new Set<THREE.Texture>();
const _allContactShadowMats = new Set<THREE.MeshBasicMaterial>();

export function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.Texture,
  radius: number,
  x: number,
  y: number,
  z: number,
  opacity = 0.55
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const bucket = Math.round(opacity * 20) / 20;
  let texMap = _contactShadowMatCache.get(tex);
  if (!texMap) {
    texMap = new Map();
    _contactShadowMatCache.set(tex, texMap);
    _contactShadowCacheKeys.add(tex);
  }
  let mat = texMap.get(bucket);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      name: `contactShadow_${Math.round(bucket * 100)}`,
      map: tex,
      transparent: true,
      opacity: bucket,
      depthWrite: false,
    });
    texMap.set(bucket, mat);
    _allContactShadowMats.add(mat);
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y + 0.018, z);
  m.renderOrder = 1;
  m.userData.allowBatch = true;
  parent.add(m);
  return m;
}

export function createSkyDome(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(235, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x3f6f9d) },
      uHorizon: { value: new THREE.Color(0xe6be8a) },
      uGround: { value: new THREE.Color(0x5b4029) },
      uSunColor: { value: new THREE.Color(0xfff0c8) },
      uSunDir: { value: new THREE.Vector3(0.46, 0.56, 0.68).normalize() },
      uCloudOpacity: { value: 0.34 },
      uCelestialGlow: { value: 0.0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uCloudOpacity;
      uniform float uCelestialGlow;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        float skyFactor = pow(clamp(h, 0.0, 1.0), 0.52);
        vec3 col = mix(uHorizon, uZenith, skyFactor);
        if (h < 0.0) {
          col = mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
        }

        float haze = exp(-abs(h) * 6.5);
        col = mix(col, mix(uHorizon, uSunColor, 0.25), haze * 0.35);

        if (h > 0.03 && uCloudOpacity > 0.01) {
          vec2 uv = d.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv);
          float mask = smoothstep(0.47, 0.78, c) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.75, 0.98, h));
          vec3 cloudCol = mix(uHorizon * 1.08, uSunColor, 0.45);
          col = mix(col, cloudCol, mask * uCloudOpacity);
        }

        // Subtle celestial armillary rings brightening in Zone 3 as Astrolabe awakens
        if (uCelestialGlow > 0.01 && h > 0.08) {
          float ring1 = smoothstep(0.018, 0.0, abs(h - 0.56 - sin(d.x * 2.0 + uTime * 0.08) * 0.04));
          float ring2 = smoothstep(0.014, 0.0, abs(h - 0.38 - cos(d.z * 2.0 - uTime * 0.06) * 0.05));
          col += vec3(0.98, 0.84, 0.5) * (ring1 * 0.55 + ring2 * 0.35) * uCelestialGlow;
        }

        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.22;
        col += uSunColor * pow(sunDot, 180.0) * 0.9;
        col += uSunColor * smoothstep(0.9985, 0.9996, sunDot) * 2.2;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, mat };
}

export function createGodRayMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edge = pow(abs(dot(normalize(vNormalView), viewDir)), 1.75);
        float vert = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.12, 1.0 - vUv.y);
        float verticalFade = mix(0.25, 1.0, vUv.y);
        float streak = 0.78 + 0.22 * sin(vUv.x * 24.0 + uTime * 0.18) * cos(vUv.y * 8.0 - uTime * 0.12);
        float alpha = edge * vert * verticalFade * streak * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

const _flameMatCache = new WeakMap<
  object,
  { outer: THREE.SpriteMaterial; mid: THREE.SpriteMaterial; core: THREE.SpriteMaterial }
>();
const _allFlameMats = new Set<THREE.SpriteMaterial>();
const _flameCacheKeys = new Set<object>();
const _noTexKey = {};

function getFlameMaterials(sparkTex?: THREE.Texture) {
  const key = sparkTex ?? _noTexKey;
  let cached = _flameMatCache.get(key);
  if (!cached) {
    cached = {
      outer: new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xff5a12,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      mid: new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xff9e2c,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      core: new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xffe896,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };
    _flameMatCache.set(key, cached);
    _flameCacheKeys.add(key);
    _allFlameMats.add(cached.outer);
    _allFlameMats.add(cached.mid);
    _allFlameMats.add(cached.core);
  }
  return cached;
}

export function disposeCachedSkyPropMaterials(): void {
  for (const m of _allContactShadowMats) m.dispose();
  _allContactShadowMats.clear();
  for (const t of _contactShadowCacheKeys) _contactShadowMatCache.delete(t);
  _contactShadowCacheKeys.clear();
  for (const m of _allFlameMats) m.dispose();
  _allFlameMats.clear();
  for (const k of _flameCacheKeys) _flameMatCache.delete(k);
  _flameCacheKeys.clear();
}

export function addFlamePlume(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  scale: number,
  _flameMat: THREE.Material,
  flameMeshes: THREE.Object3D[],
  sparkTex?: THREE.Texture
): void {
  const mats = getFlameMaterials(sparkTex);
  const outer = new THREE.Sprite(mats.outer);
  outer.position.set(x, y + 0.42 * scale, z);
  outer.scale.set(0.88 * scale, 1.38 * scale, 1);
  outer.userData = {
    baseY: outer.position.y,
    baseScaleX: 0.88 * scale,
    baseScaleY: 1.38 * scale,
    phase: x * 1.7 + z * 2.3,
  };

  const mid = new THREE.Sprite(mats.mid);
  mid.position.set(x, y + 0.3 * scale, z);
  mid.scale.set(0.56 * scale, 0.96 * scale, 1);
  mid.userData = {
    baseY: mid.position.y,
    baseScaleX: 0.56 * scale,
    baseScaleY: 0.96 * scale,
    phase: x * 2.1 + z * 1.3 + 1.2,
  };

  const core = new THREE.Sprite(mats.core);
  core.position.set(x, y + 0.18 * scale, z);
  core.scale.set(0.34 * scale, 0.54 * scale, 1);
  core.userData = {
    baseY: core.position.y,
    baseScaleX: 0.34 * scale,
    baseScaleY: 0.54 * scale,
    phase: x * 3.1 + z * 0.9 + 2.4,
  };

  parent.add(outer, mid, core);
  flameMeshes.push(outer, mid, core);
}
