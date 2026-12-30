import type { ZoneId } from '../types';

export type MusicState = 'exploration' | 'stealth' | 'combat' | 'boss';

export interface MusicDirectorContext {
  ctx: AudioContext;
  musicBus: GainNode;
  canyonSend: GainNode | null;
  tombSend: GainNode | null;
  autoDisconnect: (src: AudioScheduledSourceNode, nodes: AudioNode[]) => void;
}

/**
 * 4-state bar-synced adaptive music director:
 * exploration (sparse pentatonic bronze pluck) →
 * stealth (low heartbeat pulse) →
 * combat (escalating taiko pulse) →
 * boss (accelerated taiko + low brass stabs across phases 2–3).
 */
export class MusicDirector {
  private pulseCooldown = 1.4;
  private motifCooldown = 3.2;
  private heartbeatCooldown = 1.1;
  private motifStep = 0;
  private beatStep = 0;
  private barTimer = 0;
  private musicState: MusicState = 'exploration';
  private pendingMusicState: MusicState = 'exploration';

  public getState(): MusicState {
    return this.musicState;
  }

  public reset(): void {
    this.pulseCooldown = 1.4;
    this.motifCooldown = 3.2;
    this.heartbeatCooldown = 1.1;
    this.motifStep = 0;
    this.beatStep = 0;
    this.barTimer = 0;
    this.musicState = 'exploration';
    this.pendingMusicState = 'exploration';
  }

  public update(
    deps: MusicDirectorContext,
    zone: ZoneId,
    combatIntensity: number,
    bossPhase: 0 | 1 | 2 | 3,
    dt: number,
    muted: boolean
  ): void {
    this.pendingMusicState =
      bossPhase >= 2
        ? 'boss'
        : combatIntensity > 0.45
        ? 'combat'
        : combatIntensity >= 0.18
        ? 'stealth'
        : 'exploration';

    this.barTimer -= dt;
    if (this.barTimer <= 0) {
      this.barTimer = this.musicState === 'boss' ? 1.2 : 1.6;
      if (this.pendingMusicState !== this.musicState) {
        this.musicState = this.pendingMusicState;
        this.beatStep = 0;
      }
    }

    if (muted) return;

    if (this.musicState === 'exploration') {
      this.motifCooldown -= dt;
      if (this.motifCooldown <= 0) {
        this.motifCooldown = zone === 'zone1' ? 3.8 + Math.random() * 2.6 : 4.4 + Math.random() * 3.0;
        this.playExplorationMotif(deps, zone);
      }
    }

    if (this.musicState === 'stealth') {
      this.heartbeatCooldown -= dt;
      if (this.heartbeatCooldown <= 0) {
        this.heartbeatCooldown = 1.05;
        this.playStealthHeartbeat(deps);
      }
    }

    if (this.musicState === 'combat' || this.musicState === 'boss') {
      this.pulseCooldown -= dt;
      if (this.pulseCooldown <= 0) {
        this.pulseCooldown =
          this.musicState === 'boss'
            ? bossPhase >= 3
              ? 0.44
              : 0.56
            : zone === 'zone3'
            ? 0.74
            : 0.88;
        this.playBronzeTensionPulse(
          deps,
          this.musicState === 'boss' ? 1.0 : combatIntensity,
          this.musicState === 'boss' ? (Math.max(2, bossPhase) as 2 | 3) : bossPhase
        );
      }
    } else {
      this.pulseCooldown = Math.min(this.pulseCooldown, 0.45);
    }
  }

  private playExplorationMotif(deps: MusicDirectorContext, zone: ZoneId): void {
    const { ctx, musicBus, canyonSend, tombSend, autoDisconnect } = deps;
    const scale =
      zone === 'zone1'
        ? [293.66, 329.63, 392.0, 440.0, 523.25]
        : zone === 'zone2'
        ? [233.08, 261.63, 311.13, 349.23, 415.3]
        : [207.65, 246.94, 277.18, 311.13, 369.99];
    const freq = scale[this.motifStep % scale.length];
    this.motifStep += 1 + (this.motifStep % 2);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.028, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.45);
    osc.connect(gain);
    gain.connect(musicBus);
    const routed: AudioNode[] = [gain];
    if (canyonSend && tombSend) {
      const send = ctx.createGain();
      send.gain.value = 0.65;
      gain.connect(send);
      send.connect(canyonSend);
      send.connect(tombSend);
      routed.push(send);
    }
    autoDisconnect(osc, routed);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  private playStealthHeartbeat(deps: MusicDirectorContext): void {
    const { ctx, musicBus, autoDisconnect } = deps;
    const now = ctx.currentTime;
    const hit = (offset: number, amp: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(58, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.14);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.055 * amp, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(musicBus);
      autoDisconnect(osc, [gain]);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    };
    hit(0, 1.0);
    hit(0.18, 0.62);
  }

  public playBronzeTensionPulse(
    deps: MusicDirectorContext,
    intensity: number,
    bossPhase: 0 | 1 | 2 | 3 = 0
  ): void {
    const { ctx, musicBus, autoDisconnect } = deps;
    const now = ctx.currentTime;
    const accent = this.beatStep % 4 === 0 ? 1.25 : 0.78;
    this.beatStep++;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent > 1 ? 82 : 64, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.28);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.068 * Math.min(1, intensity) * accent, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(musicBus);
    autoDisconnect(osc, [gain]);
    osc.start(now);
    osc.stop(now + 0.38);

    if (bossPhase >= 2 && accent > 1) {
      const brass = ctx.createOscillator();
      brass.type = 'sawtooth';
      brass.frequency.setValueAtTime(bossPhase === 3 ? 69.3 : 61.74, now);
      const bFilter = ctx.createBiquadFilter();
      bFilter.type = 'lowpass';
      bFilter.frequency.setValueAtTime(360, now);
      bFilter.frequency.exponentialRampToValueAtTime(140, now + 0.45);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.042, now + 0.05);
      bGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.5);
      brass.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(musicBus);
      autoDisconnect(brass, [bFilter, bGain]);
      brass.start(now);
      brass.stop(now + 0.54);
    }
  }

  public playHeartbeatCue(deps: MusicDirectorContext): void {
    this.playStealthHeartbeat(deps);
  }
}
