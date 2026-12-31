import type { SurfaceType, WeaponId } from '../types';
import type { SpatialVec3 } from './SpatialAmbience';

export interface SfxHost {
  readonly ctx: AudioContext | null;
  readonly noiseBuffer: AudioBuffer | null;
  readonly sfxBus: GainNode | null;
  readonly muted: boolean;
  routeOutput: (node: AudioNode, sendAmount?: number, pos?: SpatialVec3) => AudioNode[];
  autoDisconnect: (src: AudioScheduledSourceNode, nodes: AudioNode[]) => void;
  caption: (text: string, tone?: 'neutral' | 'alert' | 'puzzle') => void;
}

/**
 * Stateless procedural Web Audio SFX synthesis bank.
 * Keeps all one-shot weapon, foley, puzzle, enemy telegraph, and UI cues decoupled from SoundEngine.
 */
export class SfxBank {
  public playWaterDrip(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    const base = 980 + Math.random() * 520;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.06);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.08);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.72);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playBowSweetSpotTick(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(1660, now + 0.055);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.11);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.22);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playFootstep(host: SfxHost, surface: SurfaceType, intensity = 1): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;

    const filter = host.ctx.createBiquadFilter();
    const gain = host.ctx.createGain();
    const pitch = 0.92 + Math.random() * 0.16;

    if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100 * pitch;
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.08 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (surface === 'bronze') {
      filter.type = 'highpass';
      filter.frequency.value = 1800 * pitch;
      gain.gain.setValueAtTime(0.06 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      const ring = host.ctx.createOscillator();
      ring.type = 'sine';
      ring.frequency.value = 540 * pitch;
      const rg = host.ctx.createGain();
      rg.gain.setValueAtTime(0.025 * intensity, now);
      rg.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
      ring.connect(rg);
      const rRouted = host.routeOutput(rg, 0.35);
      host.autoDisconnect(ring, [rg, ...rRouted]);
      ring.start(now);
      ring.stop(now + 0.18);
    } else if (surface === 'wood') {
      filter.type = 'lowpass';
      filter.frequency.value = 520 * pitch;
      gain.gain.setValueAtTime(0.09 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = (surface === 'sandstone' ? 880 : 620) * pitch;
      filter.Q.value = 1.1;
      gain.gain.setValueAtTime(0.075 * intensity, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    }

    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.22);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playWaterSplash(host: SfxHost, intensity = 0.8): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    filter.Q.value = 0.7;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.14 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.45);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.48);
  }

  public playJumpEffort(host: SfxHost): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.12);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playLedgeGrab(host: SfxHost): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.25);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playDodgeWhoosh(host: SfxHost, isBackflip: boolean): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isBackflip ? 580 : 380, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.24);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.18);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.28);
  }

  public playReloadClick(host: SfxHost): void {
    this.playDualTone(host, 'square', 920, 1320, 0.045, 0.1, 0.14);
  }

  public playEmptyClick(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.035);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.08);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playWeaponSwap(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.12);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playShieldClang(host: SfxHost, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.14);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.35, pos);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Crisp high-pitch scout alert chirp telegraph before reinforcements engage. */
  public playAlertChirp(host: SfxHost, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1420, now);
    osc.frequency.exponentialRampToValueAtTime(2180, now + 0.06);
    osc.frequency.setValueAtTime(1680, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(2540, now + 0.16);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.42, pos);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.2);
    host.caption('Scout alert chirp', 'alert');
  }

  public playUiChime(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.25);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playWeaponFire(host: SfxHost, weapon: WeaponId, focusActive: boolean): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const rateScale = focusActive ? 0.62 : 1.0;

    if (weapon === 'bow') {
      const osc = host.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320 * rateScale, now);
      osc.frequency.exponentialRampToValueAtTime(95 * rateScale, now + 0.16);
      const gain = host.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      const routed = host.routeOutput(gain, 0.2);
      host.autoDisconnect(osc, [gain, ...routed]);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime((weapon === 'scattergun' ? 2100 : 3200) * rateScale, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + (weapon === 'scattergun' ? 0.26 : 0.14));

    const gain = host.ctx.createGain();
    const peak = weapon === 'scattergun' ? 0.34 : 0.22;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (weapon === 'scattergun' ? 0.28 : 0.15));

    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.48);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.32);

    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((weapon === 'scattergun' ? 130 : 185) * rateScale, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    const og = host.ctx.createGain();
    og.gain.setValueAtTime(weapon === 'scattergun' ? 0.26 : 0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og);
    const oRouted = host.routeOutput(og, 0.15);
    host.autoDisconnect(osc, [og, ...oRouted]);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playImpact(host: SfxHost, crit: boolean, metallic: boolean, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = metallic ? 'square' : 'triangle';
    const base = crit ? 1120 : metallic ? 780 : 280;
    osc.frequency.setValueAtTime(base * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(crit ? 420 : 110, now + 0.1);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(crit ? 0.14 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.3, pos);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Surface-matched bullet/arrow ricochet foley (stone dust thud, bronze ping, or water plink). */
  public playSurfaceImpact(host: SfxHost, surface: SurfaceType, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    if (surface === 'bronze') {
      this.playShieldClang(host, pos);
      return;
    }
    if (surface === 'water') {
      this.playWaterSplash(host, 0.35);
      return;
    }
    if (!host.noiseBuffer) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = surface === 'sandstone' ? 1150 : surface === 'wood' ? 580 : 820;
    filter.Q.value = 1.6;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.24, pos);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playGrappleFire(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.35);
    host.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playScannerPulse(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.68);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.6);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public playMechanismStone(host: SfxHost): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.55);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 1.1);
  }

  public playChime(host: SfxHost, pitch = 587.33): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const freqs = [pitch, pitch * 1.5, pitch * 2.0];
    freqs.forEach((f, idx) => {
      if (!host.ctx) return;
      const osc = host.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const gain = host.ctx.createGain();
      gain.gain.setValueAtTime(0.08 / (idx + 1), now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9 + idx * 0.1);
      osc.connect(gain);
      const routed = host.routeOutput(gain, 0.65);
      host.autoDisconnect(osc, [gain, ...routed]);
      osc.start(now + idx * 0.04);
      osc.stop(now + 1.1);
    });
  }

  public playFocusToggle(host: SfxHost, activating: boolean): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(activating ? 180 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(activating ? 55 : 220, now + 0.28);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.25);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playPlayerHurt(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.2);
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.2);
    host.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBossTelegraph(host: SfxHost, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.45);
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 280;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.65, pos);
    host.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.55);
    host.caption('Bronze Sentinel charging attack', 'alert');
  }

  public playBowDrawCreak(host: SfxHost, tension = 0.6): void {
    if (!host.ctx || host.muted || !host.sfxBus) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 180 + tension * 95;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.18, now + 0.16);
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 640;
    filter.Q.value = 4.2;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.18);
    host.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playExhaustionBreath(host: SfxHost): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.42);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.1);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.5);
    host.caption('Stamina depleted', 'neutral');
  }

  public playMirrorHum(host: SfxHost): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(294, now);
    osc.frequency.exponentialRampToValueAtTime(330, now + 0.28);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.55);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.36);
    host.caption('Optical mirror resonating', 'puzzle');
  }

  public playWaterDrainRumble(host: SfxHost): void {
    if (!host.ctx || !host.noiseBuffer || host.muted) return;
    const now = host.ctx.currentTime;
    const src = host.ctx.createBufferSource();
    src.buffer = host.noiseBuffer;
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.5);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
    src.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.7);
    host.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 1.8);
    host.caption('Aquifer sluice roaring', 'puzzle');
  }

  public playWolfGrowl(host: SfxHost, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.38);
    const filter = host.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(filter);
    filter.connect(gain);
    const routed = host.routeOutput(gain, 0.35, pos);
    host.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.42);
    host.caption('Canyon wolf growling', 'alert');
  }

  public playSniperGlint(host: SfxHost, pos?: SpatialVec3): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(2420, now + 0.28);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.45, pos);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.36);
    host.caption('Marksman locking aim', 'alert');
  }

  public playMirrorApproachChime(host: SfxHost, closeness: number): void {
    if (!host.ctx || host.muted) return;
    const t = Math.max(0, Math.min(1, closeness));
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = 'sine';
    const base = 360 + t * 380;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.12, now + 0.24);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.03 + t * 0.045, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.32);
    osc.connect(gain);
    const routed = host.routeOutput(gain, 0.65);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playRingLockBell(host: SfxHost, ringIndex: number): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const root = [220, 261.63, 329.63][ringIndex % 3] ?? 220;
    const partials = [1, 2.0, 2.756, 4.07];
    partials.forEach((ratio, idx) => {
      if (!host.ctx) return;
      const osc = host.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(root * ratio, now);
      const gain = host.ctx.createGain();
      gain.gain.setValueAtTime(0.095 / (idx + 1), now + 0.0);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + 2.1 - idx * 0.3);
      osc.connect(gain);
      const routed = host.routeOutput(gain, 0.85);
      host.autoDisconnect(osc, [gain, ...routed]);
      osc.start(now);
      osc.stop(now + 2.2);
    });
    host.caption('Astrolabe ring resonated', 'puzzle');
  }

  private playDualTone(
    host: SfxHost,
    type: OscillatorType,
    f1: number,
    f2: number,
    peak: number,
    dur: number,
    send: number
  ): void {
    if (!host.ctx || host.muted) return;
    const now = host.ctx.currentTime;
    const osc = host.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + dur * 0.5);
    const gain = host.ctx.createGain();
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    const routed = host.routeOutput(gain, send);
    host.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}
