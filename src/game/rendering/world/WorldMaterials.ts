import * as THREE from 'three';

/**
 * Injects a GPU-cheap world-space macro-variation shader onto tiled stone, sandstone,
 * and basalt materials to break up repeating grid seams without extra texture memory.
 * Adds low-frequency albedo/roughness drift, upward sandstone dust accumulation,
 * and height-based damp darkening near subterranean Zone 2 cistern water.
 */
export function applyWorldMacroVariation(
  mat: THREE.MeshStandardMaterial,
  opts: {
    variantKey: string;
    driftStrength?: number;
    dustStrength?: number;
    wetZone2?: boolean;
  }
): THREE.MeshStandardMaterial {
  const drift = (opts.driftStrength ?? 0.14).toFixed(3);
  const dust = (opts.dustStrength ?? 0.11).toFixed(3);
  const enableWet = opts.wetZone2 ? '1' : '0';

  mat.customProgramCacheKey = () => `vespera_macro_${opts.variantKey}_${drift}_${dust}_${enableWet}`;
  mat.onBeforeCompile = (shader) => {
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
        #ifdef USE_INSTANCING
          macroWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        vMacroWorldPos = macroWp.xyz;
        vMacroWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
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
        // Geological horizontal strata breakup on steep vertical cliff faces (eliminates stretched UVs)
        float steepMask = 1.0 - smoothstep(0.22, 0.62, abs(vMacroWorldNormal.y));
        float strata = vMacroNoise(vec2(vMacroWorldPos.y * 0.92 + mBig * 1.4, (vMacroWorldPos.x + vMacroWorldPos.z) * 0.08));
        diffuseColor.rgb *= mix(1.0, 0.84 + strata * 0.34, steepMask * 0.55);
        // Subtle wall-to-floor crevice ambient occlusion darkening
        float floorRef = vMacroWorldPos.z < -48.0 && vMacroWorldPos.z > -106.0 ? -2.2 : 0.0;
        float distFloor = abs(vMacroWorldPos.y - floorRef);
        float creviceAo = mix(0.76, 1.0, smoothstep(0.0, 0.95, distFloor));
        diffuseColor.rgb *= mix(1.0, creviceAo, steepMask * 0.65);
        // Subtle upward-facing warm sandstone dust accumulation
        float upMask = smoothstep(0.55, 0.96, vMacroWorldNormal.y) * smoothstep(-42.0, -8.0, vMacroWorldPos.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.61, 0.44), upMask * ${dust} * (0.45 + 0.55 * mBig));
        ${
          opts.wetZone2
            ? `float inCistern = smoothstep(-46.0, -52.0, vMacroWorldPos.z) * (1.0 - smoothstep(-104.0, -108.0, vMacroWorldPos.z));
               float wetBand = inCistern * (1.0 - smoothstep(-2.45, -0.55, vMacroWorldPos.y));
               diffuseColor.rgb *= mix(1.0, 0.58, wetBand);`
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
               float wetBandR = inCisternR * (1.0 - smoothstep(-2.45, -0.55, vMacroWorldPos.y));
               roughnessFactor = mix(roughnessFactor, 0.18, wetBandR * 0.85);`
            : ''
        }`
      );
  };
  return mat;
}
