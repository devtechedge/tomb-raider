import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { GraphicsQuality, HudSnapshot } from '../types';

const PostGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uFocus: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
    uReducedMotion: { value: 0.0 },
    uUnderwater: { value: 0.0 },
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
    uniform float uFocus;
    uniform float uLowHp;
    uniform float uDamageFlash;
    uniform float uReducedMotion;
    uniform float uUnderwater;
    uniform float uTime;
    uniform int uFilterMode;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      // Reduced motion disables chromatic aberration safely
      float caScale = 1.0 - uReducedMotion;
      float ca = (uLowHp * 0.0045 + uDamageFlash * 0.006) * dist * caScale;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + centered * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - centered * ca).b;

      // Focus slow-mo desaturation & warm amber edge vignette
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma * 1.04, luma * 0.99, luma * 0.90), uFocus * 0.48);

      // Subtle teal tint when submerged in Zone 2 cistern
      col = mix(col, vec3(col.r * 0.62, col.g * 0.92, col.b * 1.05), uUnderwater * 0.52);

      // Photo mode color grades (in-shader — zero CSS filter!)
      if (uFilterMode == 1) {
        col = vec3(col.r * 1.12, col.g * 1.04, col.b * 0.85);
      } else if (uFilterMode == 2) {
        col = vec3(luma * 1.05);
      } else if (uFilterMode == 3) {
        col = vec3(col.r * 0.86, col.g * 0.95, col.b * 1.16);
      }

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
 * Manages EffectComposer, UnrealBloomPass, custom color-grading shader,
 * graphics quality tier scaling, resize updates, and clean GPU disposal.
 */
export class PostFXPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;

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

    if (!isSoftwareGl) {
      this.composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width >> 1), Math.max(1, height >> 1)),
        0.18,
        0.45,
        0.92
      );
      this.gradePass = new ShaderPass(PostGradeShader);
      const outputPass = new OutputPass();
      this.composer.addPass(renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.gradePass);
      this.composer.addPass(outputPass);
    }
  }

  public applyQuality(
    quality: GraphicsQuality,
    sunLight?: THREE.DirectionalLight
  ): ResolvedQuality {
    const resolved = resolveGraphicsTier(quality, this.isSoftwareGl);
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
    if (this.bloomPass) {
      this.bloomPass.enabled = resolved.bloomEnabled;
      this.bloomPass.strength = resolved.tier === 'high' ? 0.18 : 0.12;
    }
    if (this.composer) {
      this.composer.setPixelRatio(resolved.pixelRatio);
    }
    return resolved;
  }

  public resize(width: number, height: number): void {
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, width >> 1), Math.max(1, height >> 1));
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
    }
  ): void {
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    u.uFocus.value = THREE.MathUtils.damp(u.uFocus.value, params.focusActive ? 1.0 : 0.0, 8.0, dt);
    const lowHpTarget = params.hp < 35 ? 1 - params.hp / 35 : 0;
    u.uLowHp.value = THREE.MathUtils.damp(u.uLowHp.value, lowHpTarget, 6.0, dt);
    u.uDamageFlash.value = params.damageFlash;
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
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.gradePass = null;
  }
}
