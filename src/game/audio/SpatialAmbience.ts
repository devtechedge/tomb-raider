import type { ZoneId } from '../types';

export interface SpatialVec3 {
  x: number;
  y: number;
  z: number;
}

export interface SpatialAmbienceInput {
  playerPos: SpatialVec3;
  zone: ZoneId;
  campfires: SpatialVec3[];
  braziers: SpatialVec3[];
  zone2WaterLow: boolean;
  bossPhase: 0 | 1 | 2 | 3;
  enclosure: number;
  dt: number;
  muted: boolean;
  paused: boolean;
}

interface PooledFireVoice {
  src: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  panner: PannerNode;
}

const FIRE_POOL_SIZE = 3;
const CISTERN_WATER_POS: SpatialVec3 = { x: 0, y: -3.2, z: -88 };
const ASTROLABE_CORE_POS: SpatialVec3 = { x: 0, y: 7.5, z: -158 };

/**
 * Pooled world-anchored HRTF spatial ambience bank:
 * - Nearest 3 campfires/braziers crackle via filtered noise beds
 * - Zone 2 cistern rushing/draining water shifts pitch & gain with zone2WaterLow
 * - Zone 3 astrolabe bronze clockwork ticks from the central oculus, accelerating with bossPhase
 * - Enclosure slapback subtle echo tick scaling with canyon/tomb enclosure
 */
export class SpatialAmbience {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private firePool: PooledFireVoice[] = [];
  private waterSrc: AudioBufferSourceNode | null = null;
  private waterFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private waterPanner: PannerNode | null = null;
  private clockTimer = 0.9;
  private clockParity = false;
  private crackleTimer = 0.45;
  private initialized = false;
  private disposed = false;

  // Scratch selection array to avoid per-frame allocations
  private candidateList: { pos: SpatialVec3; distSq: number; isCampfire: boolean }[] = [];

  public init(ctx: AudioContext, ambienceBus: GainNode, noiseBuffer: AudioBuffer): void {
    if (this.initialized || this.disposed) return;
    this.ctx = ctx;
    this.bus = ambienceBus;
    this.noiseBuffer = noiseBuffer;

    for (let i = 0; i < FIRE_POOL_SIZE; i++) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.loopStart = (i * 0.57) % Math.max(0.5, noiseBuffer.duration - 0.5);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + i * 180;
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const panner = this.createPanner(ctx, 2.2, 24);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(ambienceBus);
      src.start();
      this.firePool.push({ src, filter, gain, panner });
    }

    // Zone 2 cistern rushing/draining water bed
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = noiseBuffer;
    wSrc.loop = true;
    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.value = 340;
    wFilter.Q.value = 0.85;
    const wGain = ctx.createGain();
    wGain.gain.value = 0;
    const wPanner = this.createPanner(ctx, 5.5, 48);
    wPanner.positionX.value = CISTERN_WATER_POS.x;
    wPanner.positionY.value = CISTERN_WATER_POS.y;
    wPanner.positionZ.value = CISTERN_WATER_POS.z;

    wSrc.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(wPanner);
    wPanner.connect(ambienceBus);
    wSrc.start();

    this.waterSrc = wSrc;
    this.waterFilter = wFilter;
    this.waterGain = wGain;
    this.waterPanner = wPanner;
    this.initialized = true;
  }

  private createPanner(ctx: AudioContext, refDistance: number, maxDistance: number): PannerNode {
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDistance;
    panner.maxDistance = maxDistance;
    panner.rolloffFactor = 1.25;
    return panner;
  }

  public setPaused(paused: boolean): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;
    if (paused) {
      for (const v of this.firePool) {
        v.gain.gain.setTargetAtTime(0, now, 0.08);
      }
      this.waterGain?.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public update(input: SpatialAmbienceInput): void {
    if (!this.initialized || !this.ctx || !this.bus || this.disposed) return;
    const now = this.ctx.currentTime;
    if (input.paused || input.muted) {
      for (const v of this.firePool) {
        v.gain.gain.setTargetAtTime(0, now, 0.08);
      }
      this.waterGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // 1) Nearest 3 fire emitters (campfires prioritized slightly by distance feel)
    const list = this.candidateList;
    list.length = 0;
    const px = input.playerPos.x;
    const py = input.playerPos.y;
    const pz = input.playerPos.z;

    for (let i = 0; i < input.campfires.length; i++) {
      const c = input.campfires[i];
      const dx = c.x - px;
      const dy = c.y - py;
      const dz = c.z - pz;
      list.push({ pos: c, distSq: dx * dx + dy * dy + dz * dz, isCampfire: true });
    }
    for (let i = 0; i < input.braziers.length; i++) {
      const b = input.braziers[i];
      const dx = b.x - px;
      const dy = b.y - py;
      const dz = b.z - pz;
      list.push({ pos: b, distSq: dx * dx + dy * dy + dz * dz, isCampfire: false });
    }
    list.sort((a, b) => a.distSq - b.distSq);

    let closestFireDistSq = Infinity;
    let closestFirePos: SpatialVec3 | null = null;
    for (let i = 0; i < FIRE_POOL_SIZE; i++) {
      const voice = this.firePool[i];
      const cand = list[i];
      if (!cand || cand.distSq > 26 * 26) {
        voice.gain.gain.setTargetAtTime(0, now, 0.14);
        continue;
      }
      if (i === 0) {
        closestFireDistSq = cand.distSq;
        closestFirePos = cand.pos;
      }
      voice.panner.positionX.setTargetAtTime(cand.pos.x, now, 0.06);
      voice.panner.positionY.setTargetAtTime(cand.pos.y + 0.8, now, 0.06);
      voice.panner.positionZ.setTargetAtTime(cand.pos.z, now, 0.06);
      const dist = Math.sqrt(cand.distSq);
      const att = Math.max(0, 1 - dist / 24);
      const baseVol = cand.isCampfire ? 0.062 : 0.038;
      voice.gain.gain.setTargetAtTime(baseVol * att * att, now, 0.12);
      voice.filter.frequency.setTargetAtTime(
        (cand.isCampfire ? 920 : 1280) + input.enclosure * 180,
        now,
        0.18
      );
    }

    // Occasional sharp ember pop from the closest campfire/brazier
    if (closestFirePos && closestFireDistSq < 15 * 15) {
      this.crackleTimer -= input.dt;
      if (this.crackleTimer <= 0) {
        this.crackleTimer = 0.28 + Math.random() * 0.55;
        this.playEmberCrackle(closestFirePos, closestFireDistSq);
      }
    }

    // 2) Zone 2 cistern water rush / drain shift
    if (this.waterGain && this.waterFilter && this.waterPanner) {
      const distZ2 = Math.hypot(px - CISTERN_WATER_POS.x, pz - CISTERN_WATER_POS.z);
      const activeZ2 = input.zone === 'zone2' || distZ2 < 46;
      if (activeZ2) {
        const proximity = Math.max(0, 1 - distZ2 / 48);
        const lowScale = input.zone2WaterLow ? 0.48 : 1.0;
        const targetGain = (0.088 * lowScale + (input.zone === 'zone2' ? 0.025 : 0)) * proximity;
        this.waterGain.gain.setTargetAtTime(targetGain, now, 0.25);
        this.waterFilter.frequency.setTargetAtTime(input.zone2WaterLow ? 210 : 410, now, 0.35);
      } else {
        this.waterGain.gain.setTargetAtTime(0, now, 0.25);
      }
    }

    // 3) Zone 3 astrolabe clockwork bronze ticking accelerating across boss phases 1 -> 3
    const distZ3 = Math.hypot(px - ASTROLABE_CORE_POS.x, pz - ASTROLABE_CORE_POS.z);
    if (input.zone === 'zone3' || distZ3 < 42) {
      this.clockTimer -= input.dt;
      if (this.clockTimer <= 0) {
        this.clockTimer =
          input.bossPhase >= 3 ? 0.34 : input.bossPhase === 2 ? 0.48 : input.bossPhase === 1 ? 0.64 : 0.92;
        this.playClockworkTick(ASTROLABE_CORE_POS, input.bossPhase, input.enclosure);
      }
    }
  }

  private playEmberCrackle(pos: SpatialVec3, distSq: number): void {
    if (!this.ctx || !this.bus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2400 + Math.random() * 1400;
    const gain = this.ctx.createGain();
    const att = Math.max(0.15, 1 - Math.sqrt(distSq) / 16);
    gain.gain.setValueAtTime(0.055 * att, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
    const panner = this.createPanner(this.ctx, 2.0, 20);
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y + 0.45;
    panner.positionZ.value = pos.z;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.bus);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
        panner.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(now, Math.random() * Math.max(0.5, this.noiseBuffer.duration - 0.1), 0.04);
  }

  private playClockworkTick(pos: SpatialVec3, bossPhase: 0 | 1 | 2 | 3, enclosure: number): void {
    if (!this.ctx || !this.bus) return;
    const now = this.ctx.currentTime;
    this.clockParity = !this.clockParity;
    const baseFreq = this.clockParity ? 318 + bossPhase * 42 : 254 + bossPhase * 32;

    const triggerTick = (offset: number, volScale: number) => {
      if (!this.ctx || !this.bus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.46, now + offset + 0.075);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + bossPhase * 220;
      filter.Q.value = 3.2;
      const gain = this.ctx.createGain();
      const peak = (0.048 + bossPhase * 0.012) * volScale;
      gain.gain.setValueAtTime(peak, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + offset + 0.09);
      const panner = this.createPanner(this.ctx, 8, 56);
      panner.positionX.value = pos.x;
      panner.positionY.value = pos.y;
      panner.positionZ.value = pos.z;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this.bus);
      osc.onended = () => {
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
          panner.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(now + offset);
      osc.stop(now + offset + 0.1);
    };

    triggerTick(0, 1.0);
    // Subtle enclosure slapback reflection echoing off sandstone/vault walls
    if (enclosure > 0.35) {
      triggerTick(0.145, 0.28 * enclosure);
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const v of this.firePool) {
      try {
        v.src.stop();
        v.src.disconnect();
        v.filter.disconnect();
        v.gain.disconnect();
        v.panner.disconnect();
      } catch {
        // ignore
      }
    }
    this.firePool.length = 0;

    try {
      this.waterSrc?.stop();
      this.waterSrc?.disconnect();
      this.waterFilter?.disconnect();
      this.waterGain?.disconnect();
      this.waterPanner?.disconnect();
    } catch {
      // ignore
    }
    this.waterSrc = null;
    this.waterFilter = null;
    this.waterGain = null;
    this.waterPanner = null;
    this.ctx = null;
    this.bus = null;
    this.noiseBuffer = null;
    this.initialized = false;
  }
}
