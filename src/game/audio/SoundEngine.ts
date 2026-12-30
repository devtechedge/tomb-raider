import type { SurfaceType, WeaponId, ZoneId } from '../types';
import { MusicDirector, type MusicState } from './MusicDirector';
import { SpatialAmbience, type SpatialVec3 } from './SpatialAmbience';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private canyonConvolver: ConvolverNode | null = null;
  private tombConvolver: ConvolverNode | null = null;
  private canyonSend: GainNode | null = null;
  private tombSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private readonly music = new MusicDirector();
  private readonly spatial = new SpatialAmbience();
  private muted = false;
  private paused = false;
  private volume = 0.75;
  private musicVolume = 0.75;
  private sfxVolume = 0.85;
  private ambienceVolume = 0.7;
  private unlocked = false;
  private hasGesture = false;
  private enclosure = 0;
  private combatIntensity = 0;
  private dripCooldown = 2.0;
  private underwaterAmount = 0;
  public onCaption?: (text: string, tone?: 'neutral' | 'alert' | 'puzzle') => void;

  public markUserGesture(): void {
    this.hasGesture = true;
    this.unlock();
  }

  public unlock(): void {
    if (!this.hasGesture) return;
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.value = 20000;
      this.masterFilter.Q.value = 0.8;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicVolume;
      this.musicBus.connect(this.masterFilter);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxVolume;
      this.sfxBus.connect(this.masterFilter);

      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.value = this.ambienceVolume;
      this.ambienceBus.connect(this.masterFilter);

      this.noiseBuffer = this.createNoiseBuffer(2.0);

      // Dual procedural convolution reverb (canyon vs deep echoing tomb)
      this.canyonConvolver = this.ctx.createConvolver();
      this.canyonConvolver.buffer = this.createImpulseResponse(1.1, 2.8);
      this.canyonSend = this.ctx.createGain();
      this.canyonSend.gain.value = 0.16;
      this.canyonSend.connect(this.canyonConvolver);
      this.canyonConvolver.connect(this.masterFilter);

      this.tombConvolver = this.ctx.createConvolver();
      this.tombConvolver.buffer = this.createImpulseResponse(2.7, 1.9);
      this.tombSend = this.ctx.createGain();
      this.tombSend.gain.value = 0.04;
      this.tombSend.connect(this.tombConvolver);
      this.tombConvolver.connect(this.masterFilter);

      this.startAmbientBeds();
      this.spatial.init(this.ctx, this.ambienceBus, this.noiseBuffer);
      this.unlocked = true;
    } catch {
      // Ignore audio errors in restricted headless environments
    }
  }

  public setSettings(
    muted: boolean,
    volume: number,
    musicVolume = this.musicVolume,
    sfxVolume = this.sfxVolume,
    ambienceVolume = this.ambienceVolume
  ): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.ambienceVolume = Math.max(0, Math.min(1, ambienceVolume));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.04);
    this.musicBus?.gain.setTargetAtTime(this.musicVolume, now, 0.04);
    this.sfxBus?.gain.setTargetAtTime(this.sfxVolume, now, 0.04);
    this.ambienceBus?.gain.setTargetAtTime(this.ambienceVolume, now, 0.04);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.spatial.setPaused(paused);
    if (!this.masterGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(paused ? this.musicVolume * 0.22 : this.musicVolume, now, 0.14);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(paused ? this.sfxVolume * 0.25 : this.sfxVolume, now, 0.1);
    }
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(paused ? this.ambienceVolume * 0.35 : this.ambienceVolume, now, 0.18);
    }
    const target = this.muted ? 0 : paused ? this.volume * 0.5 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, now, 0.12);
  }

  public updateAtmosphere(
    zone: ZoneId,
    combatLevel: number,
    enclosureOverride?: number,
    dt = 0.016,
    underwater = false,
    bossPhase: 0 | 1 | 2 | 3 = 0
  ): void {
    if (
      !this.ctx ||
      !this.canyonSend ||
      !this.tombSend ||
      !this.ambientGain ||
      !this.ambientOscA ||
      !this.ambientOscB
    ) {
      return;
    }
    const targetEnc =
      enclosureOverride !== undefined
        ? enclosureOverride
        : zone === 'zone1'
        ? 0.05
        : zone === 'zone2'
        ? 0.85
        : 0.95;
    this.enclosure += (targetEnc - this.enclosure) * 0.06;
    this.combatIntensity += (combatLevel - this.combatIntensity) * 0.08;
    this.underwaterAmount += ((underwater ? 1 : 0) - this.underwaterAmount) * Math.min(1, dt * 6);

    const now = this.ctx.currentTime;
    if (this.masterFilter) {
      const cutoff = 420 + (1 - this.underwaterAmount) * (20000 - 420);
      this.masterFilter.frequency.setTargetAtTime(cutoff, now, 0.09);
      this.masterFilter.Q.setTargetAtTime(0.8 + this.underwaterAmount * 2.2, now, 0.09);
    }

    this.canyonSend.gain.setTargetAtTime(0.18 * (1 - this.enclosure * 0.7), now, 0.25);
    this.tombSend.gain.setTargetAtTime(0.05 + this.enclosure * 0.26, now, 0.25);

    const baseFreq = zone === 'zone1' ? 73.42 : zone === 'zone2' ? 58.27 : 51.91;
    this.ambientOscA.frequency.setTargetAtTime(baseFreq, now, 0.5);
    this.ambientOscB.frequency.setTargetAtTime(
      baseFreq * (1.498 + this.combatIntensity * 0.03 + bossPhase * 0.012),
      now,
      0.5
    );
    this.ambientGain.gain.setTargetAtTime(0.042 + this.combatIntensity * 0.042, now, 0.35);

    if (this.windGain && this.windFilter) {
      this.windGain.gain.setTargetAtTime(
        0.045 * (1 - this.enclosure * 0.55) * (1 - this.underwaterAmount * 0.7),
        now,
        0.4
      );
      this.windFilter.frequency.setTargetAtTime(zone === 'zone1' ? 540 : 280, now, 0.4);
    }

    if (this.musicBus) {
      this.music.update(
        {
          ctx: this.ctx,
          musicBus: this.musicBus,
          canyonSend: this.canyonSend,
          tombSend: this.tombSend,
          autoDisconnect: (s, n) => this.autoDisconnect(s, n),
        },
        zone,
        this.combatIntensity,
        bossPhase,
        dt,
        this.muted || this.paused
      );
    }

    if (zone !== 'zone1' && !this.muted && !this.paused) {
      this.dripCooldown -= dt;
      if (this.dripCooldown <= 0) {
        this.dripCooldown = 1.6 + Math.random() * 2.8;
        this.playWaterDrip();
      }
    }
  }

  public updateSpatialAmbience(
    playerPos: SpatialVec3,
    zone: ZoneId,
    campfires: SpatialVec3[],
    braziers: SpatialVec3[],
    zone2WaterLow: boolean,
    bossPhase: 0 | 1 | 2 | 3,
    dt: number
  ): void {
    this.spatial.update({
      playerPos,
      zone,
      campfires,
      braziers,
      zone2WaterLow,
      bossPhase,
      enclosure: this.enclosure,
      dt,
      muted: this.muted,
      paused: this.paused,
    });
  }

  public updateListener(pos: SpatialVec3, fwd: SpatialVec3): void {
    if (!this.ctx || !this.ctx.listener) return;
    const l = this.ctx.listener;
    if (typeof l.positionX !== 'undefined') {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = fwd.x;
      l.forwardY.value = fwd.y;
      l.forwardZ.value = fwd.z;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
  }

  private createNoiseBuffer(duration: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private createImpulseResponse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  private startAmbientBeds(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 185;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.04;

    this.ambientOscA = this.ctx.createOscillator();
    this.ambientOscA.type = 'sawtooth';
    this.ambientOscA.frequency.value = 73.42;

    this.ambientOscB = this.ctx.createOscillator();
    this.ambientOscB.type = 'triangle';
    this.ambientOscB.frequency.value = 110.0;

    this.ambientOscA.connect(filter);
    this.ambientOscB.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.ambienceBus ?? this.masterGain);
    this.ambientOscA.start();
    this.ambientOscB.start();

    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = this.noiseBuffer;
    this.windSource.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 520;
    this.windFilter.Q.value = 1.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.04;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ambienceBus ?? this.masterGain);
    this.windSource.start();
  }

  private routeOutput(
    node: AudioNode,
    sendAmount = 0.28,
    pos?: SpatialVec3
  ): AudioNode[] {
    if (!this.masterGain || !this.ctx) return [];
    const created: AudioNode[] = [];
    let tail: AudioNode = node;

    if (pos) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3.5;
      panner.maxDistance = 45;
      panner.positionX.value = pos.x;
      panner.positionY.value = pos.y;
      panner.positionZ.value = pos.z;
      tail.connect(panner);
      tail = panner;
      created.push(panner);
    }

    tail.connect(this.sfxBus ?? this.masterGain);
    if (this.canyonSend && this.tombSend) {
      const send = this.ctx.createGain();
      send.gain.value = sendAmount;
      tail.connect(send);
      send.connect(this.canyonSend);
      send.connect(this.tombSend);
      created.push(send);
    }
    return created;
  }

  private autoDisconnect(src: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    src.onended = () => {
      try {
        src.disconnect();
        for (const n of nodes) n.disconnect();
      } catch {
        // Already disconnected
      }
    };
  }

  private playWaterDrip(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 980 + Math.random() * 520;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.06);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.08);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.72);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Crisp bronze-string harmonic tick fired when entering the bow perfect-draw sweet spot. */
  public playBowSweetSpotTick(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(1660, now + 0.055);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.11);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.22);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playFootstep(surface: SurfaceType, intensity = 1): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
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
      const ring = this.ctx.createOscillator();
      ring.type = 'sine';
      ring.frequency.value = 540 * pitch;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.025 * intensity, now);
      rg.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);
      ring.connect(rg);
      const rRouted = this.routeOutput(rg, 0.35);
      this.autoDisconnect(ring, [rg, ...rRouted]);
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
    const routed = this.routeOutput(gain, 0.22);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playWaterSplash(intensity = 0.8): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.45);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.48);
  }

  public playJumpEffort(): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.12);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playLedgeGrab(): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.25);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playDodgeWhoosh(isBackflip: boolean): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isBackflip ? 580 : 380, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.24);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.18);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.28);
  }

  public playReloadClick(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.setValueAtTime(1320, now + 0.05);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.14);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playEmptyClick(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.035);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.08);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playWeaponSwap(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.12);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playShieldClang(pos?: SpatialVec3): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.35, pos);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playUiChime(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.25);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playWeaponFire(weapon: WeaponId, focusActive: boolean): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const rateScale = focusActive ? 0.62 : 1.0;

    if (weapon === 'bow') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320 * rateScale, now);
      osc.frequency.exponentialRampToValueAtTime(95 * rateScale, now + 0.16);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      const routed = this.routeOutput(gain, 0.2);
      this.autoDisconnect(osc, [gain, ...routed]);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime((weapon === 'scattergun' ? 2100 : 3200) * rateScale, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + (weapon === 'scattergun' ? 0.26 : 0.14));

    const gain = this.ctx.createGain();
    const peak = weapon === 'scattergun' ? 0.34 : 0.22;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (weapon === 'scattergun' ? 0.28 : 0.15));

    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.48);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.32);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((weapon === 'scattergun' ? 130 : 185) * rateScale, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(weapon === 'scattergun' ? 0.26 : 0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og);
    const oRouted = this.routeOutput(og, 0.15);
    this.autoDisconnect(osc, [og, ...oRouted]);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playImpact(crit: boolean, metallic: boolean, pos?: SpatialVec3): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = metallic ? 'square' : 'triangle';
    const base = crit ? 1120 : metallic ? 780 : 280;
    osc.frequency.setValueAtTime(base * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(crit ? 420 : 110, now + 0.1);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(crit ? 0.14 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.3, pos);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playGrappleFire(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.35);
    this.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playScannerPulse(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.68);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.6);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public playMechanismStone(): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.55);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 1.1);
  }

  public playChime(pitch = 587.33): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [pitch, pitch * 1.5, pitch * 2.0];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.08 / (idx + 1), now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9 + idx * 0.1);
      osc.connect(gain);
      const routed = this.routeOutput(gain, 0.65);
      this.autoDisconnect(osc, [gain, ...routed]);
      osc.start(now + idx * 0.04);
      osc.stop(now + 1.1);
    });
  }

  public playFocusToggle(activating: boolean): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(activating ? 180 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(activating ? 55 : 220, now + 0.28);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.25);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.2);
    this.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBossTelegraph(pos?: SpatialVec3): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.45);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 280;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.65, pos);
    this.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.55);
    this.onCaption?.('Bronze Sentinel charging attack', 'alert');
  }

  public playBowDrawCreak(tension = 0.6): void {
    if (!this.ctx || this.muted || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 180 + tension * 95;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.18, now + 0.16);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 640;
    filter.Q.value = 4.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.18);
    this.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playBreathWarning(): void {
    if (!this.ctx || !this.musicBus || this.muted) return;
    this.music.playHeartbeatCue({
      ctx: this.ctx,
      musicBus: this.musicBus,
      canyonSend: this.canyonSend,
      tombSend: this.tombSend,
      autoDisconnect: (s, n) => this.autoDisconnect(s, n),
    });
    this.onCaption?.('Low oxygen — surface now', 'alert');
  }

  public playBronzeTensionPulse(intensity: number, bossPhase: 0 | 1 | 2 | 3 = 0): void {
    if (!this.ctx || !this.musicBus || this.muted) return;
    this.music.playBronzeTensionPulse(
      {
        ctx: this.ctx,
        musicBus: this.musicBus,
        canyonSend: this.canyonSend,
        tombSend: this.tombSend,
        autoDisconnect: (s, n) => this.autoDisconnect(s, n),
      },
      intensity,
      bossPhase
    );
  }

  public playExhaustionBreath(): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.42);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.1);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 0.5);
    this.onCaption?.('Stamina depleted', 'neutral');
  }

  public playMirrorHum(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(294, now);
    osc.frequency.exponentialRampToValueAtTime(330, now + 0.28);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.55);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.36);
    this.onCaption?.('Optical mirror resonating', 'puzzle');
  }

  public playWaterDrainRumble(): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.5);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
    src.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.7);
    this.autoDisconnect(src, [filter, gain, ...routed]);
    src.start(now);
    src.stop(now + 1.8);
    this.onCaption?.('Aquifer sluice roaring', 'puzzle');
  }

  public playWolfGrowl(pos?: SpatialVec3): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.38);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(filter);
    filter.connect(gain);
    const routed = this.routeOutput(gain, 0.35, pos);
    this.autoDisconnect(osc, [filter, gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.42);
    this.onCaption?.('Canyon wolf growling', 'alert');
  }

  public playSniperGlint(pos?: SpatialVec3): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(2420, now + 0.28);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.45, pos);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.36);
    this.onCaption?.('Marksman locking aim', 'alert');
  }

  public playMirrorApproachChime(closeness: number): void {
    if (!this.ctx || this.muted) return;
    const t = Math.max(0, Math.min(1, closeness));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 360 + t * 380;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.12, now + 0.24);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.03 + t * 0.045, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.32);
    osc.connect(gain);
    const routed = this.routeOutput(gain, 0.65);
    this.autoDisconnect(osc, [gain, ...routed]);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playRingLockBell(ringIndex: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const root = [220, 261.63, 329.63][ringIndex % 3] ?? 220;
    const partials = [1, 2.0, 2.756, 4.07];
    partials.forEach((ratio, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(root * ratio, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.095 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + 2.1 - idx * 0.3);
      osc.connect(gain);
      const routed = this.routeOutput(gain, 0.85);
      this.autoDisconnect(osc, [gain, ...routed]);
      osc.start(now);
      osc.stop(now + 2.2);
    });
    this.onCaption?.('Astrolabe ring resonated', 'puzzle');
  }

  public getMusicState(): MusicState {
    return this.music.getState();
  }

  public dispose(): void {
    this.spatial.dispose();
    this.music.reset();
    try {
      this.ambientOscA?.stop();
      this.ambientOscB?.stop();
      this.windSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
