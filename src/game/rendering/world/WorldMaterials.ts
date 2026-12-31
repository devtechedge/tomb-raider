import * as THREE from 'three';

/**
 * Shared live uniforms mutated in-place (zero allocation per frame) across all
 * world stone/sandstone/basalt materials that opt into applyWorldMacroVariation.
 */
export interface WorldSharedUniforms {
  uWaterLevelY: { value: number };
  uDryness: { value: number };
  uCausticTime: { value: number };
  uZoneFloorY: { value: number };
}

export const WORLD_SHARED_UNIFORMS: WorldSharedUniforms = {
  uWaterLevelY: { value: -0.25 },
  uDryness: { value: 0.0 },
  uCausticTime: { value: 0.0 },
  uZoneFloorY: { value: 0.0 },
};

export function updateWorldSharedUniforms(params: {
  waterLevelY: number;
  dryness?: number;
  timeSec: number;
  zoneFloorY?: number;
}): void {
  WORLD_SHARED_UNIFORMS.uWaterLevelY.value = params.waterLevelY;
  if (typeof params.dryness === 'number') {
    WORLD_SHARED_UNIFORMS.uDryness.value = Math.max(0, Math.min(1, params.dryness));
  }
  WORLD_SHARED_UNIFORMS.uCausticTime.value = params.timeSec;
  if (typeof params.zoneFloorY === 'number') {
    WORLD_SHARED_UNIFORMS.uZoneFloorY.value = params.zoneFloorY;
  }
}

/**
 * Injects a GPU-cheap world-space macro-variation shader onto tiled stone, sandstone,
 * and basalt materials to break up repeating grid seams without extra texture memory.
 * - Fixes instanced normal transform under #ifdef USE_INSTANCING
 * - Uses live shared uWaterLevelY / uDryness / uCausticTime uniforms
 * - Adds vertical triplanar-style basalt strata breakup on steep faces
 * - Adds animated chromatic caustic shimmer below water line in Zone 2 Cistern
 */
export function applyWorldMacroVariation(
  mat: THREE.MeshStandardMaterial,
  opts: {
    variantKey: string;
    driftStrength?: number;
    dustStrength?: number;
    wetZone2?: boolean;
    triplanarBasalt?: boolean;
  }
): THREE.MeshStandardMaterial {
  const drift = (opts.driftStrength ?? 0.14).toFixed(3);
  const dust = (opts.dustStrength ?? 0.11).toFixed(3);
  const enableWet = opts.wetZone2 ? '1' : '0';
  const enableTriplanar = opts.triplanarBasalt ? '1' : '0';

  mat.customProgramCacheKey = () =>
    `vespera_macro_v2_${opts.variantKey}_${drift}_${dust}_${enableWet}_${enableTriplanar}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevelY = WORLD_SHARED_UNIFORMS.uWaterLevelY;
    shader.uniforms.uDryness = WORLD_SHARED_UNIFORMS.uDryness;
    shader.uniforms.uCausticTime = WORLD_SHARED_UNIFORMS.uCausticTime;
    shader.uniforms.uZoneFloorY = WORLD_SHARED_UNIFORMS.uZoneFloorY;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMacroWorldPos;
        varying vec3 vMacroWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 macroWp = modelMatrix * vec4(transformed, 1.0);
        mat3 macroNormMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          macroWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          macroNormMat = mat3(modelMatrix) * mat3(instanceMatrix);
        #endif
        vMacroWorldPos = macroWp.xyz;
        vMacroWorldNormal = normalize(macroNormMat * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterLevelY;
        uniform float uDryness;
        uniform float uCausticTime;
        uniform float uZoneFloorY;
        varying vec3 vMacroWorldPos;
        varying vec3 vMacroWorldNormal;
        float vMacroHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vMacroNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(vMacroHash(i), vMacroHash(i + vec2(1.0, 0.0)), u.x),
            mix(vMacroHash(i + vec2(0.0, 1.0)), vMacroHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float mBig = vMacroNoise(vMacroWorldPos.xz * 0.11 + vMacroWorldPos.y * 0.06);
        float mMid = vMacroNoise(vMacroWorldPos.xz * 0.34 - vMacroWorldPos.y * 0.14);
        float mVar = (mBig * 0.65 + mMid * 0.35 - 0.5) * 2.0;
        diffuseColor.rgb *= 1.0 + mVar * ${drift};
        // Geological horizontal strata + optional triplanar vertical basalt grain breakup
        float steepMask = 1.0 - smoothstep(0.22, 0.62, abs(vMacroWorldNormal.y));
        float strata = vMacroNoise(vec2(vMacroWorldPos.y * 0.92 + mBig * 1.4, (vMacroWorldPos.x + vMacroWorldPos.z) * 0.08));
        ${
          opts.triplanarBasalt
            ? `vec3 blendW = pow(abs(vMacroWorldNormal), vec3(4.0));
               blendW /= max(0.0001, blendW.x + blendW.y + blendW.z);
               float nX = vMacroNoise(vMacroWorldPos.zy * 0.48);
               float nY = vMacroNoise(vMacroWorldPos.xz * 0.32);
               float nZ = vMacroNoise(vMacroWorldPos.xy * 0.48);
               float triNoise = nX * blendW.x + nY * blendW.y + nZ * blendW.z;
               diffuseColor.rgb *= mix(1.0, 0.78 + triNoise * 0.42, steepMask * 0.72);`
            : `diffuseColor.rgb *= mix(1.0, 0.84 + strata * 0.34, steepMask * 0.55);`
        }
        // Per-zone wall-to-floor crevice ambient occlusion darkening
        float floorRef = vMacroWorldPos.z < -48.0 && vMacroWorldPos.z > -106.0 ? -2.2 : uZoneFloorY;
        float distFloor = abs(vMacroWorldPos.y - floorRef);
        float creviceAo = mix(0.74, 1.0, smoothstep(0.0, 1.05, distFloor));
        diffuseColor.rgb *= mix(1.0, creviceAo, steepMask * 0.68);
        // Upward-facing warm sandstone dust accumulation (stronger in Zone 1 canyon)
        float upMask = smoothstep(0.55, 0.96, vMacroWorldNormal.y) * smoothstep(-42.0, -8.0, vMacroWorldPos.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.61, 0.44), upMask * ${dust} * (0.45 + 0.55 * mBig));
        ${
          opts.wetZone2
            ? `float inCistern = smoothstep(-46.0, -52.0, vMacroWorldPos.z) * (1.0 - smoothstep(-104.0, -108.0, vMacroWorldPos.z));
               float capillaryH = uWaterLevelY + 0.52 + mMid * 0.16;
               float wetBand = inCistern * (1.0 - smoothstep(uWaterLevelY - 0.18, capillaryH, vMacroWorldPos.y));
               float effectiveWet = wetBand * (1.0 - uDryness * 0.62);
               diffuseColor.rgb *= mix(1.0, 0.54, effectiveWet);
               // Subtle animated chromatic caustics below live water level
               float subMask = inCistern * (1.0 - smoothstep(uWaterLevelY - 0.12, uWaterLevelY + 0.04, vMacroWorldPos.y));
               if (subMask > 0.01) {
                 vec2 cUv = vMacroWorldPos.xz * 0.58;
                 float cR = sin(cUv.x * 2.4 + uCausticTime * 1.45) * cos(cUv.y * 2.1 - uCausticTime * 1.15);
                 float cG = sin(cUv.x * 2.4 + uCausticTime * 1.45 + 0.35) * cos(cUv.y * 2.1 - uCausticTime * 1.15 + 0.2);
                 float cB = sin(cUv.x * 2.4 + uCausticTime * 1.45 + 0.72) * cos(cUv.y * 2.1 - uCausticTime * 1.15 + 0.45);
                 vec3 caustic = pow(max(vec3(cR, cG, cB), 0.0), vec3(2.2)) * vec3(0.18, 0.34, 0.38);
                 diffuseColor.rgb += caustic * subMask;
               }`
            : ''
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rMacro = vMacroNoise(vMacroWorldPos.xz * 0.17 + 4.3);
        roughnessFactor = clamp(roughnessFactor + (rMacro - 0.5) * 0.18, 0.12, 0.98);
        ${
          opts.wetZone2
            ? `float inCisternR = smoothstep(-46.0, -52.0, vMacroWorldPos.z) * (1.0 - smoothstep(-104.0, -108.0, vMacroWorldPos.z));
               float wetBandR = inCisternR * (1.0 - smoothstep(uWaterLevelY - 0.15, uWaterLevelY + 0.55, vMacroWorldPos.y));
               float effWetR = wetBandR * (1.0 - uDryness * 0.7);
               roughnessFactor = mix(roughnessFactor, 0.14, effWetR * 0.88);`
            : ''
        }`
      );
  };
  return mat;
}
