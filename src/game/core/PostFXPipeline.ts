import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import type { GraphicsQuality, HudSnapshot } from '../types';

const _sunWorld = new THREE.Vector3();
const _sunProj = new THREE.Vector3();

const PostGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uHasDepth: { value: 0.0 },
    uNear: { value: 0.1 },
    uFar: { value: 240.0 },
    uFocalDist: { value: 12.0 },
    uBokehEnabled: { value: 1.0 },
    uFocus: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uHitPulse: { value: 0.0 },
    uReducedMotion: { value: 0.0 },
    uUnderwater: { value: 0.0 },
    uWetLens: { value: 0.0 },
    uDof: { value: 0.0 },
    uSunShafts: { value: 0.0 },
    uSunUv: { value: new THREE.Vector2(0.54, 0.92) },
    uTime: { value: 0.0 },
    uFilterMode: { value: 0 }, // 0=natural, 1=golden, 2=mono, 3=indigo
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float uHasDepth;
    uniform float uNear;
    uniform float uFar;
    uniform float uFocalDist;
    uniform float uBokehEnabled;
    uniform float uFocus;
    uniform float uLowHp;
    uniform float uDamageFlash;
    uniform float uHitPulse;
    uniform float uReducedMotion;
    uniform float uUnderwater;
    uniform float uWetLens;
    uniform float uDof;
    uniform float uSunShafts;
    uniform vec2 uSunUv;
    uniform float uTime;
    uniform int uFilterMode;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    float linearizeDepth(float depthSample) {
      float z = depthSample * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float dist = length(centered);

      // Wet-lens droplet & condensation streak distortion after leaving Zone 2 cistern
      if (uWetLens > 0.01 && uReducedMotion < 0.5) {
        float colId = floor(uv.x * 26.0);
        float dropSpeed = 0.25 + fract(sin(colId * 91.7) * 43.1) * 0.45;
        float dropY = fract(uv.y * 2.2 + uTime * dropSpeed + fract(sin(colId * 13.7) * 19.3));
        float dropX = abs(fract(uv.x * 26.0) - 0.5);
        float droplet = smoothstep(0.32, 0.06, dropX) * smoothstep(0.24, 0.02, abs(dropY - 0.5));
        uv += vec2((fract(uv.x * 26.0) - 0.5) * -0.018, -0.022) * droplet * uWetLens;
      }

      // Reduced motion disables chromatic aberration safely
      float caScale = 1.0 - uReducedMotion;
      float ca = (uLowHp * 0.0045 + uDamageFlash * 0.006 + uHitPulse * 0.0085) * dist * caScale;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + centered * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - centered * ca).b;

      // Depth-aware hexagonal bokeh DOF (falls back cleanly to radial aperture blur if no depth texture)
      if (uDof > 0.01 && uBokehEnabled > 0.5) {
        float coc = smoothstep(0.16, 0.62, dist);
        if (uHasDepth > 0.5) {
          float sceneDepth = linearizeDepth(texture2D(tDepth, uv).r);
          coc = clamp(abs(sceneDepth - uFocalDist) / max(3.5, uFocalDist * 0.85), 0.0, 1.0);
        }
        float blurAmt = coc * uDof * 0.0095;
        if (blurAmt > 0.0004) {
          vec3 acc = col * 0.25;
          acc += texture2D(tDiffuse, uv + vec2( blurAmt, 0.0)).rgb * 0.125;
          acc += texture2D(tDiffuse, uv + vec2(-blurAmt, 0.0)).rgb * 0.125;
          acc += texture2D(tDiffuse, uv + vec2( blurAmt * 0.5,  blurAmt * 0.866)).rgb * 0.125;
          acc += texture2D(tDiffuse, uv + vec2(-blurAmt * 0.5,  blurAmt * 0.866)).rgb * 0.125;
          acc += texture2D(tDiffuse, uv + vec2( blurAmt * 0.5, -blurAmt * 0.866)).rgb * 0.125;
          acc += texture2D(tDiffuse, uv + vec2(-blurAmt * 0.5, -blurAmt * 0.866)).rgb * 0.125;
          col = acc;
        }
      }

      // Subtle screen-space contact AO from depth discontinuity when DepthTexture is active
      if (uHasDepth > 0.5) {
        float dC = linearizeDepth(texture2D(tDepth, uv).r);
        float dR = linearizeDepth(texture2D(tDepth, uv + vec2(0.003, 0.0)).r);
        float dU = linearizeDepth(texture2D(tDepth, uv + vec2(0.0, 0.004)).r);
        float crease = clamp(abs(dC - dR) + abs(dC - dU), 0.0, 4.0);
        float aoMask = smoothstep(0.08, 0.9, crease) * (1.0 - smoothstep(18.0, 55.0, dC));
        col *= 1.0 - aoMask * 0.06;
      }

      // Camera-projected crepuscular volumetric god rays in sunlit Zone 1 canyon
      if (uSunShafts > 0.01) {
        vec2 toSun = uv - uSunUv;
        float sunDist = length(toSun);
        float angle = atan(toSun.y, toSun.x);
        float ray = 0.55 + 0.45 * sin(angle * 11.0 + uTime * 0.24);
        float occlusion = 1.0;
        if (uHasDepth > 0.5) {
          float sunSampleDepth = linearizeDepth(texture2D(tDepth, clamp(uSunUv, 0.02, 0.98)).r);
          occlusion = smoothstep(18.0, 75.0, sunSampleDepth);
        }
        float shaft = smoothstep(0.95, 0.04, sunDist) * ray * uSunShafts * 0.082 * occlusion;
        col += vec3(1.0, 0.84, 0.56) * shaft;
      }

      // Focus slow-mo desaturation & warm amber edge vignette
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma * 1.04, luma * 0.99, luma * 0.90), uFocus * 0.48);

      // Subtle teal tint when submerged in Zone 2 cistern & faint condensation haze
      col = mix(col, vec3(col.r * 0.62, col.g * 0.92, col.b * 1.05), uUnderwater * 0.52);
      col = mix(col, vec3(0.68, 0.84, 0.86), uWetLens * smoothstep(0.3, 0.95, dist) * 0.14);

      // Photo mode color grades (in-shader — zero CSS filter!)
      if (uFilterMode == 1) {
        col = vec3(col.r * 1.12, col.g * 1.04, col.b * 0.85);
      } else if (uFilterMode == 2) {
        col = vec3(luma * 1.05);
      } else if (uFilterMode == 3) {
        col = vec3(col.r * 0.86, col.g * 0.95, col.b * 1.16);
      }

      // Warm-key / cool-shadow split-tone
      float shadowMask = 1.0 - smoothstep(0.05, 0.42, luma);
      float highlightMask = smoothstep(0.55, 0.96, luma);
      col += vec3(-0.008, -0.002, 0.014) * shadowMask * (1.0 - uUnderwater);
      col += vec3(0.018, 0.009, -0.008) * highlightMask * (1.0 - uUnderwater);

      // Gentle vignette + low-HP crimson pulse
      float vig = smoothstep(0.48, 0.96, dist);
      col *= 1.0 - vig * (0.12 + uFocus * 0.24 + uUnderwater * 0.16);
      col = mix(col, vec3(0.55, 0.08, 0.05), clamp(vig * (uLowHp * 0.35 + uDamageFlash * 0.45), 0.0, 0.65));

      // Ultra-subtle film grain
      col += (rand(vUv + fract(uTime)) - 0.5) * 0.008;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface ResolvedQuality {
  tier: 'low' | 'medium' | 'high';
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  bloomEnabled: boolean;
}

export function resolveGraphicsTier(
  quality: GraphicsQuality,
  isSoftwareGl: boolean
): ResolvedQuality {
  if (isSoftwareGl) {
    return { tier: 'low', pixelRatio: 1, shadows: false, shadowMapSize: 512, bloomEnabled: false };
  }
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const effective: 'low' | 'medium' | 'high' =
    quality === 'auto'
      ? dpr >= 1.5 && (typeof navigator === 'undefined' || (navigator.hardwareConcurrency ?? 4) >= 6)
        ? 'high'
        : 'medium'
      : quality;

  if (effective === 'low') {
    return { tier: 'low', pixelRatio: 1, shadows: false, shadowMapSize: 1024, bloomEnabled: false };
  }
  if (effective === 'medium') {
    return {
      tier: 'medium',
      pixelRatio: Math.min(dpr, 1.35),
      shadows: true,
      shadowMapSize: 1024,
      bloomEnabled: true,
    };
  }
  return {
    tier: 'high',
    pixelRatio: Math.min(dpr, 2),
    shadows: true,
    shadowMapSize: 2048,
    bloomEnabled: true,
  };
}

/**
 * Manages EffectComposer, optional DepthTexture bokeh DOF, camera-projected sun shafts,
 * UnrealBloomPass, FXAA, custom color-grading shader, quality scaling, and GPU disposal.
 */
export class PostFXPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private depthTexture: THREE.DepthTexture | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private fxaaPass: ShaderPass | null = null;
  private gradePass: ShaderPass | null = null;
  private outputPass: OutputPass | null = null;
  private qualityMode: GraphicsQuality = 'auto';
  private basePixelRatio = 1;
  private activePixelRatio = 1;
  private frameTimeSum = 0;
  private frameCount = 0;
  private lastWidth = 1;
  private lastHeight = 1;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    isSoftwareGl: boolean
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.isSoftwareGl = isSoftwareGl;
    this.lastWidth = Math.max(1, width);
    this.lastHeight = Math.max(1, height);

    if (!isSoftwareGl) {
      if (renderer.capabilities.isWebGL2) {
        this.depthTexture = new THREE.DepthTexture(this.lastWidth, this.lastHeight);
        this.depthTexture.type = THREE.UnsignedIntType;
        this.composerTarget = new THREE.WebGLRenderTarget(this.lastWidth, this.lastHeight, {
          type: THREE.HalfFloatType,
          depthTexture: this.depthTexture,
          samples: 0, // DepthTexture attachment requires single-sample FBO in WebGL2
        });
        this.composer = new EffectComposer(renderer, this.composerTarget);
      } else {
        this.composer = new EffectComposer(renderer);
      }
      this.renderPass = new RenderPass(scene, camera);
      this.gradePass = new ShaderPass(PostGradeShader);
      if (this.depthTexture) {
        this.gradePass.uniforms.tDepth.value = this.depthTexture;
        this.gradePass.uniforms.uHasDepth.value = 1.0;
      }
      this.fxaaPass = new ShaderPass(FXAAShader);
      this.fxaaPass.material.uniforms.resolution.value.set(1 / this.lastWidth, 1 / this.lastHeight);
      this.outputPass = new OutputPass();
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.gradePass);
      this.composer.addPass(this.fxaaPass);
      this.composer.addPass(this.outputPass);
    }
  }

  private rebuildComposerPasses(bloomEnabled: boolean, bloomStrength: number): void {
    if (!this.composer || !this.renderPass || !this.gradePass || !this.outputPass) return;
    if (bloomEnabled && !this.bloomPass) {
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, this.lastWidth >> 1), Math.max(1, this.lastHeight >> 1)),
        bloomStrength,
        0.45,
        0.92
      );
      this.composer.passes = this.fxaaPass
        ? [this.renderPass, this.bloomPass, this.gradePass, this.fxaaPass, this.outputPass]
        : [this.renderPass, this.bloomPass, this.gradePass, this.outputPass];
    } else if (!bloomEnabled && this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
      this.composer.passes = this.fxaaPass
        ? [this.renderPass, this.gradePass, this.fxaaPass, this.outputPass]
        : [this.renderPass, this.gradePass, this.outputPass];
    } else if (this.bloomPass) {
      this.bloomPass.strength = bloomStrength;
    }
  }

  public applyQuality(
    quality: GraphicsQuality,
    sunLight?: THREE.DirectionalLight
  ): ResolvedQuality {
    this.qualityMode = quality;
    const resolved = resolveGraphicsTier(quality, this.isSoftwareGl);
    this.basePixelRatio = resolved.pixelRatio;
    this.activePixelRatio = resolved.pixelRatio;
    this.frameTimeSum = 0;
    this.frameCount = 0;
    this.renderer.setPixelRatio(resolved.pixelRatio);
    this.renderer.shadowMap.enabled = resolved.shadows;
    if (sunLight) {
      sunLight.castShadow = resolved.shadows;
      if (sunLight.shadow.mapSize.x !== resolved.shadowMapSize) {
        sunLight.shadow.mapSize.set(resolved.shadowMapSize, resolved.shadowMapSize);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
    }
    this.rebuildComposerPasses(resolved.bloomEnabled, resolved.tier === 'high' ? 0.18 : 0.12);
    if (this.composer) {
      this.composer.setPixelRatio(resolved.pixelRatio);
    }
    return resolved;
  }

  public getActiveTier(): { mode: GraphicsQuality; resolved: 'low' | 'medium' | 'high'; pixelRatio: number } {
    const r = resolveGraphicsTier(this.qualityMode, this.isSoftwareGl);
    return { mode: this.qualityMode, resolved: r.tier, pixelRatio: this.activePixelRatio };
  }

  public recordFrameMs(frameMs: number): void {
    if (this.isSoftwareGl || this.qualityMode !== 'auto' || !Number.isFinite(frameMs)) return;
    if (frameMs > 120) return;
    this.frameTimeSum += frameMs;
    this.frameCount++;
    if (this.frameCount < 60) return;
    const avg = this.frameTimeSum / this.frameCount;
    this.frameTimeSum = 0;
    this.frameCount = 0;
    let next = this.activePixelRatio;
    if (avg > 22 && next > 0.75) {
      next = Math.max(0.75, next - 0.15);
    } else if (avg < 13 && next < this.basePixelRatio) {
      next = Math.min(this.basePixelRatio, next + 0.1);
    }
    if (Math.abs(next - this.activePixelRatio) > 0.01) {
      this.activePixelRatio = next;
      this.renderer.setPixelRatio(next);
      this.composer?.setPixelRatio(next);
    }
  }

  public triggerHitPulse(strength = 1.0): void {
    if (!this.gradePass) return;
    this.gradePass.uniforms.uHitPulse.value = Math.max(
      this.gradePass.uniforms.uHitPulse.value,
      Math.min(1.2, Math.max(0, strength))
    );
  }

  public triggerWetLens(strength = 1.0): void {
    if (!this.gradePass) return;
    this.gradePass.uniforms.uWetLens.value = Math.max(
      this.gradePass.uniforms.uWetLens.value,
      Math.min(1.0, Math.max(0, strength))
    );
  }

  public resize(width: number, height: number): void {
    this.lastWidth = Math.max(1, width);
    this.lastHeight = Math.max(1, height);
    if (this.composer) {
      this.composer.setSize(this.lastWidth, this.lastHeight);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, this.lastWidth >> 1), Math.max(1, this.lastHeight >> 1));
    }
    if (this.fxaaPass) {
      this.fxaaPass.material.uniforms.resolution.value.set(1 / this.lastWidth, 1 / this.lastHeight);
    }
  }

  public update(
    dt: number,
    params: {
      focusActive: boolean;
      hp: number;
      damageFlash: number;
      totalTime: number;
      reducedMotion: boolean;
      underwater: boolean;
      photoMode: boolean;
      photoFilter: HudSnapshot['photoFilter'];
      aiming?: boolean;
      photoAperture?: number;
      photoFocalDist?: number;
      photoBokehEnabled?: boolean;
      sunShafts?: number;
      sunPosition?: THREE.Vector3;
    }
  ): void {
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;
    u.uFocalDist.value = params.photoFocalDist ?? 12.0;
    u.uBokehEnabled.value = params.photoBokehEnabled === false ? 0.0 : 1.0;

    if (params.sunPosition) {
      _sunWorld.copy(params.sunPosition);
      _sunProj.copy(_sunWorld).project(this.camera);
      if (_sunProj.z < 1.0) {
        u.uSunUv.value.set(
          Math.max(-0.2, Math.min(1.2, _sunProj.x * 0.5 + 0.5)),
          Math.max(-0.2, Math.min(1.2, _sunProj.y * 0.5 + 0.5))
        );
      }
    }

    u.uFocus.value = THREE.MathUtils.damp(u.uFocus.value, params.focusActive ? 1.0 : 0.0, 8.0, dt);
    const lowHpTarget = params.hp < 35 ? 1 - params.hp / 35 : 0;
    u.uLowHp.value = THREE.MathUtils.damp(u.uLowHp.value, lowHpTarget, 6.0, dt);
    u.uDamageFlash.value = params.damageFlash;
    u.uHitPulse.value = THREE.MathUtils.damp(u.uHitPulse.value, 0.0, 12.0, dt);
    u.uWetLens.value = THREE.MathUtils.damp(u.uWetLens.value, params.underwater ? 0.55 : 0.0, 0.65, dt);
    const dofTarget = params.photoMode
      ? Math.max(0, Math.min(1, params.photoAperture ?? 0))
      : params.aiming
      ? 0.28
      : 0.0;
    u.uDof.value = THREE.MathUtils.damp(u.uDof.value, dofTarget, 8.0, dt);
    u.uSunShafts.value = THREE.MathUtils.damp(u.uSunShafts.value, params.sunShafts ?? 0.0, 2.0, dt);
    u.uReducedMotion.value = params.reducedMotion ? 1.0 : 0.0;
    u.uUnderwater.value = THREE.MathUtils.damp(u.uUnderwater.value, params.underwater ? 1.0 : 0.0, 6.0, dt);
    u.uTime.value = params.totalTime;
    u.uFilterMode.value = params.photoMode
      ? params.photoFilter === 'golden'
        ? 1
        : params.photoFilter === 'monochrome'
        ? 2
        : params.photoFilter === 'indigo'
        ? 3
        : 0
      : 0;
  }

  public render(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.bloomPass?.dispose();
    this.depthTexture?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.composer = null;
    this.composerTarget = null;
    this.depthTexture = null;
    this.bloomPass = null;
    this.fxaaPass = null;
    this.gradePass = null;
  }
}
