import type { SurfaceType, WeaponId, ZoneId } from '../types';
import { computeAcousticZoneWeights } from '../core/rules';
import { MusicDirector, type MusicState } from './MusicDirector';
import { SfxBank, type SfxHost } from './SfxBank';
import { SpatialAmbience, type SpatialVec3 } from './SpatialAmbience';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private canyonConvolver: ConvolverNode | null = null;
  private archwayConvolver: ConvolverNode | null = null;
  private tombConvolver: ConvolverNode | null = null;
  private vaultConvolver: ConvolverNode | null = null;
  private canyonSend: GainNode | null = null;
  private archwaySend: GainNode | null = null;
  private tombSend: GainNode | null = null;
  private vaultSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private readonly music = new MusicDirector();
  private readonly spatial = new SpatialAmbience();
  private readonly sfx = new SfxBank();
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

  private get sfxHost(): SfxHost {
    return {
      ctx: this.ctx,
      noiseBuffer: this.noiseBuffer,
      sfxBus: this.sfxBus,
      muted: this.muted,
      routeOutput: (n, s, p) => this.routeOutput(n, s, p),
      autoDisconnect: (src, nodes) => this.autoDisconnect(src, nodes),
      caption: (text, tone) => this.onCaption?.(text, tone),
    };
  }

  public markUserGesture(): void {
    this.hasGesture = true;
    this.unlock();
  }

  public unlock(): void {
    if (!this.hasGesture) return;
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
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

      this.canyonConvolver = this.ctx.createConvolver();
      this.canyonConvolver.buffer = this.createImpulseResponse(1.1, 2.8);
      this.canyonSend = this.ctx.createGain();
      this.canyonSend.gain.value = 0.16;
      this.canyonSend.connect(this.canyonConvolver);
      this.canyonConvolver.connect(this.masterFilter);

      this.archwayConvolver = this.ctx.createConvolver();
      this.archwayConvolver.buffer = this.createImpulseResponse(0.7, 3.2);
      this.archwaySend = this.ctx.createGain();
      this.archwaySend.gain.value = 0.04;
      this.archwaySend.connect(this.archwayConvolver);
      this.archwayConvolver.connect(this.masterFilter);

      this.tombConvolver = this.ctx.createConvolver();
      this.tombConvolver.buffer = this.createImpulseResponse(2.7, 1.9);
      this.tombSend = this.ctx.createGain();
      this.tombSend.gain.value = 0.04;
      this.tombSend.connect(this.tombConvolver);
      this.tombConvolver.connect(this.masterFilter);

      this.vaultConvolver = this.ctx.createConvolver();
      this.vaultConvolver.buffer = this.createImpulseResponse(3.4, 1.5);
      this.vaultSend = this.ctx.createGain();
      this.vaultSend.gain.value = 0.02;
      this.vaultSend.connect(this.vaultConvolver);
      this.vaultConvolver.connect(this.masterFilter);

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
    this.musicBus?.gain.setTargetAtTime(paused ? this.musicVolume * 0.22 : this.musicVolume, now, 0.14);
    this.sfxBus?.gain.setTargetAtTime(paused ? this.sfxVolume * 0.25 : this.sfxVolume, now, 0.1);
    this.ambienceBus?.gain.setTargetAtTime(paused ? this.ambienceVolume * 0.35 : this.ambienceVolume, now, 0.18);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : paused ? this.volume * 0.5 : this.volume, now, 0.12);
  }

  public updateAtmosphere(
    zone: ZoneId,
    combatLevel: number,
    enclosureOverride?: number,
    dt = 0.016,
    underwater = false,
    bossPhase: 0 | 1 | 2 | 3 = 0
  ): void {
    if (!this.ctx || !this.canyonSend || !this.tombSend || !this.ambientGain || !this.ambientOscA || !this.ambientOscB) {
      return;
    }
    const targetEnc = enclosureOverride !== undefined ? enclosureOverride : zone === 'zone1' ? 0.05 : zone === 'zone2' ? 0.85 : 0.95;
    this.enclosure += (targetEnc - this.enclosure) * 0.06;
    this.combatIntensity += (combatLevel - this.combatIntensity) * 0.08;
    this.underwaterAmount += ((underwater ? 1 : 0) - this.underwaterAmount) * Math.min(1, dt * 6);

    const now = this.ctx.currentTime;
    if (this.masterFilter) {
      const cutoff = 420 + (1 - this.underwaterAmount) * (20000 - 420);
      this.masterFilter.frequency.setTargetAtTime(cutoff, now, 0.09);
      this.masterFilter.Q.setTargetAtTime(0.8 + this.underwaterAmount * 2.6, now, 0.09);
    }

    const ac = computeAcousticZoneWeights(zone, this.enclosure);
    this.canyonSend.gain.setTargetAtTime(ac.canyon * 0.22, now, 0.25);
    this.archwaySend?.gain.setTargetAtTime(ac.archway * 0.2, now, 0.25);
    this.tombSend.gain.setTargetAtTime(ac.cistern * 0.3, now, 0.25);
    this.vaultSend?.gain.setTargetAtTime(ac.vault * 0.34, now, 0.25);

    const baseFreq = zone === 'zone1' ? 73.42 : zone === 'zone2' ? 58.27 : 51.91;
    this.ambientOscA.frequency.setTargetAtTime(baseFreq, now, 0.5);
    this.ambientOscB.frequency.setTargetAtTime(baseFreq * (1.498 + this.combatIntensity * 0.03 + bossPhase * 0.012), now, 0.5);
    this.ambientGain.gain.setTargetAtTime(0.042 + this.combatIntensity * 0.042, now, 0.35);

    if (this.windGain && this.windFilter) {
      this.windGain.gain.setTargetAtTime(0.045 * (1 - this.enclosure * 0.55) * (1 - this.underwaterAmount * 0.7), now, 0.4);
      this.windFilter.frequency.setTargetAtTime(zone === 'zone1' ? 540 : 280, now, 0.4);
    }

    if (this.musicBus) {
      this.music.update(
        {
          ctx: this.ctx,
          musicBus: this.musicBus,
          canyonSend: this.canyonSend,
          archwaySend: this.archwaySend,
          tombSend: this.tombSend,
          vaultSend: this.vaultSend,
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
        this.sfx.playWaterDrip(this.sfxHost);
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
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private createImpulseResponse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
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

  private routeOutput(node: AudioNode, sendAmount = 0.28, pos?: SpatialVec3): AudioNode[] {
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
      if (this.archwaySend) send.connect(this.archwaySend);
      send.connect(this.tombSend);
      if (this.vaultSend) send.connect(this.vaultSend);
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

  public playBowSweetSpotTick(): void { this.sfx.playBowSweetSpotTick(this.sfxHost); }
  public playFootstep(surface: SurfaceType, intensity = 1): void { this.sfx.playFootstep(this.sfxHost, surface, intensity); }
  public playWaterSplash(intensity = 0.8): void { this.sfx.playWaterSplash(this.sfxHost, intensity); }
  public playJumpEffort(): void { this.sfx.playJumpEffort(this.sfxHost); }
  public playLedgeGrab(): void { this.sfx.playLedgeGrab(this.sfxHost); }
  public playDodgeWhoosh(isBackflip: boolean): void { this.sfx.playDodgeWhoosh(this.sfxHost, isBackflip); }
  public playReloadClick(): void { this.sfx.playReloadClick(this.sfxHost); }
  public playEmptyClick(): void { this.sfx.playEmptyClick(this.sfxHost); }
  public playWeaponSwap(): void { this.sfx.playWeaponSwap(this.sfxHost); }
  public playShieldClang(pos?: SpatialVec3): void { this.sfx.playShieldClang(this.sfxHost, pos); }
  public playAlertChirp(pos?: SpatialVec3): void { this.sfx.playAlertChirp(this.sfxHost, pos); }
  public playUiChime(): void { this.sfx.playUiChime(this.sfxHost); }
  public playWeaponFire(weapon: WeaponId, focusActive: boolean): void { this.sfx.playWeaponFire(this.sfxHost, weapon, focusActive); }
  public playImpact(crit: boolean, metallic: boolean, pos?: SpatialVec3): void { this.sfx.playImpact(this.sfxHost, crit, metallic, pos); }
  public playSurfaceImpact(surface: SurfaceType, pos?: SpatialVec3): void { this.sfx.playSurfaceImpact(this.sfxHost, surface, pos); }
  public playGrappleFire(): void { this.sfx.playGrappleFire(this.sfxHost); }
  public playScannerPulse(): void { this.sfx.playScannerPulse(this.sfxHost); }
  public playMechanismStone(): void { this.sfx.playMechanismStone(this.sfxHost); }
  public playChime(pitch = 587.33): void { this.sfx.playChime(this.sfxHost, pitch); }
  public playFocusToggle(activating: boolean): void { this.sfx.playFocusToggle(this.sfxHost, activating); }
  public playPlayerHurt(): void { this.sfx.playPlayerHurt(this.sfxHost); }
  public playBossTelegraph(pos?: SpatialVec3): void { this.sfx.playBossTelegraph(this.sfxHost, pos); }
  public playBowDrawCreak(tension = 0.6): void { this.sfx.playBowDrawCreak(this.sfxHost, tension); }
  public playExhaustionBreath(): void { this.sfx.playExhaustionBreath(this.sfxHost); }
  public playMirrorHum(): void { this.sfx.playMirrorHum(this.sfxHost); }
  public playWaterDrainRumble(): void { this.sfx.playWaterDrainRumble(this.sfxHost); }
  public playWolfGrowl(pos?: SpatialVec3): void { this.sfx.playWolfGrowl(this.sfxHost, pos); }
  public playSniperGlint(pos?: SpatialVec3): void { this.sfx.playSniperGlint(this.sfxHost, pos); }
  public playMirrorApproachChime(closeness: number): void { this.sfx.playMirrorApproachChime(this.sfxHost, closeness); }
  public playRingLockBell(ringIndex: number): void { this.sfx.playRingLockBell(this.sfxHost, ringIndex); }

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
