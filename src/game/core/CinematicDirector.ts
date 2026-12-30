import * as THREE from 'three';

export interface CinematicBeat {
  id: string;
  camPos: THREE.Vector3;
  lookAt: THREE.Vector3;
  duration: number;
  label?: string;
}

const _blendPos = new THREE.Vector3();
const _blendLook = new THREE.Vector3();
const _baseLook = new THREE.Vector3();
const _camFwd = new THREE.Vector3();

/**
 * Skippable 2–3s non-locking camera focus beats for major puzzle payoffs
 * (Zone 1 Hydraulic Gate, Zone 2 Cistern Drain, Zone 3 Astrolabe Awakening).
 */
export class CinematicDirector {
  private activeBeat: CinematicBeat | null = null;
  private elapsed = 0;
  private readonly seenBeats = new Set<string>();
  public fadeAlpha = 0;

  public reset(): void {
    this.activeBeat = null;
    this.elapsed = 0;
    this.seenBeats.clear();
    this.fadeAlpha = 0;
  }

  public playBeat(beat: CinematicBeat, force = false): boolean {
    if (!force && this.seenBeats.has(beat.id)) return false;
    this.seenBeats.add(beat.id);
    this.activeBeat = beat;
    this.elapsed = 0;
    return true;
  }

  public skip(): boolean {
    if (!this.activeBeat) return false;
    this.activeBeat = null;
    this.elapsed = 0;
    return true;
  }

  public triggerFadePulse(alpha = 0.85): void {
    this.fadeAlpha = Math.max(this.fadeAlpha, alpha);
  }

  public isActive(): boolean {
    return this.activeBeat !== null;
  }

  public getLabel(): string | null {
    return this.activeBeat?.label ?? null;
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, reducedMotion: boolean): void {
    this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 1.9);
    const beat = this.activeBeat;
    if (!beat) return;

    this.elapsed += dt;
    if (this.elapsed >= beat.duration) {
      this.activeBeat = null;
      return;
    }

    if (reducedMotion) return;

    const fadeIn = Math.min(1, this.elapsed / 0.45);
    const fadeOut = Math.min(1, (beat.duration - this.elapsed) / 0.55);
    const rawW = Math.min(fadeIn, fadeOut);
    // Smoothstep ease
    const w = rawW * rawW * (3 - 2 * rawW);

    camera.getWorldDirection(_camFwd);
    _baseLook.copy(camera.position).addScaledVector(_camFwd, 12);

    _blendPos.copy(camera.position).lerp(beat.camPos, w);
    _blendLook.copy(_baseLook).lerp(beat.lookAt, w);
    camera.position.copy(_blendPos);
    camera.lookAt(_blendLook);
  }
}
