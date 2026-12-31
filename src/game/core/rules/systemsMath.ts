import type {
  ChallengeShrineId,
  ElementalZoneKind,
  KeybindAction,
  ScarfFinishId,
  SluiceTier,
  SquadTacticState,
  Vec3Like,
} from '../../types';

// ---------------------------------------------------------------------------
// 1. Ballistics (Arrows: gravity, wind, drag, trajectory preview, ricochets)
// ---------------------------------------------------------------------------

export interface BallisticArrowState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  active: boolean;
  stuck: boolean;
  gravityScale: number;
  drag: number;
}

export interface WindVector {
  x: number;
  y: number;
  z: number;
}

export const BALLISTIC_GRAVITY = 14.5;

export function stepBallisticArrow(
  arrow: BallisticArrowState,
  wind: WindVector,
  dt: number
): { prevX: number; prevY: number; prevZ: number } {
  const prevX = arrow.x;
  const prevY = arrow.y;
  const prevZ = arrow.z;
  if (!arrow.active || arrow.stuck || dt <= 0) {
    return { prevX, prevY, prevZ };
  }
  const dragFactor = Math.max(0, 1 - arrow.drag * dt);
  arrow.vx = (arrow.vx + wind.x * dt) * dragFactor;
  arrow.vy = (arrow.vy - BALLISTIC_GRAVITY * arrow.gravityScale * dt + wind.y * dt) * dragFactor;
  arrow.vz = (arrow.vz + wind.z * dt) * dragFactor;
  arrow.x += arrow.vx * dt;
  arrow.y += arrow.vy * dt;
  arrow.z += arrow.vz * dt;
  arrow.age += dt;
  return { prevX, prevY, prevZ };
}

export function computeBowArcPreview(
  origin: Vec3Like,
  dir: Vec3Like,
  charge01: number,
  wind: WindVector,
  steps = 12,
  stepDt = 0.055
): Vec3Like[] {
  const c = Math.max(0.15, Math.min(1, charge01));
  const speed = 22 + c * 32;
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const sim: BallisticArrowState = {
    x: origin.x,
    y: origin.y,
    z: origin.z,
    vx: (dir.x / len) * speed,
    vy: (dir.y / len) * speed + (1 - c) * 0.65,
    vz: (dir.z / len) * speed,
    age: 0,
    active: true,
    stuck: false,
    gravityScale: 0.72 + (1 - c) * 0.38,
    drag: 0.14,
  };
  const out: Vec3Like[] = [];
  for (let i = 0; i < steps; i++) {
    stepBallisticArrow(sim, wind, stepDt);
    out.push({ x: sim.x, y: sim.y, z: sim.z });
  }
  return out;
}

export function shouldArrowRicochet(
  vel: Vec3Like,
  surfaceNormal: Vec3Like,
  surface: string
): boolean {
  if (surface !== 'bronze' && surface !== 'basalt') return false;
  const vLen = Math.hypot(vel.x, vel.y, vel.z);
  const nLen = Math.hypot(surfaceNormal.x, surfaceNormal.y, surfaceNormal.z);
  if (vLen < 6 || nLen < 1e-4) return false;
  const dot =
    (vel.x * surfaceNormal.x + vel.y * surfaceNormal.y + vel.z * surfaceNormal.z) / (vLen * nLen);
  // Grazing angle: |dot| close to 0 means nearly parallel to surface
  return dot < 0 && Math.abs(dot) < (surface === 'bronze' ? 0.34 : 0.19);
}

export function reflectVelocity(vel: Vec3Like, normal: Vec3Like, restitution = 0.56): Vec3Like {
  const nLen = Math.hypot(normal.x, normal.y, normal.z) || 1;
  const nx = normal.x / nLen;
  const ny = normal.y / nLen;
  const nz = normal.z / nLen;
  const dot = vel.x * nx + vel.y * ny + vel.z * nz;
  return {
    x: (vel.x - 2 * dot * nx) * restitution,
    y: (vel.y - 2 * dot * ny) * restitution,
    z: (vel.z - 2 * dot * nz) * restitution,
  };
}

// ---------------------------------------------------------------------------
// 2. Elemental Chemistry (Fire + Oil/Reeds, EMP + Water, Fire + Water → Steam)
// ---------------------------------------------------------------------------

export interface ElementalReactionResult {
  spawnKind: ElementalZoneKind | null;
  spreadRadius: number;
  damagePerSec: number;
  sightObscure: number;
  durationSec: number;
  chainArc: boolean;
}

export function resolveElementalInteraction(
  trigger: 'fire' | 'emp' | 'steam',
  target: 'reeds' | 'oil' | 'water' | 'fire' | 'stone' | 'bronze'
): ElementalReactionResult {
  if (trigger === 'fire' && target === 'oil') {
    return {
      spawnKind: 'fire',
      spreadRadius: 3.8,
      damagePerSec: 18,
      sightObscure: 0.25,
      durationSec: 8.0,
      chainArc: false,
    };
  }
  if (trigger === 'fire' && target === 'reeds') {
    return {
      spawnKind: 'fire',
      spreadRadius: 2.8,
      damagePerSec: 12,
      sightObscure: 0.4,
      durationSec: 6.0,
      chainArc: false,
    };
  }
  if (trigger === 'fire' && target === 'water') {
    return {
      spawnKind: 'steam',
      spreadRadius: 3.6,
      damagePerSec: 2,
      sightObscure: 0.85,
      durationSec: 5.5,
      chainArc: false,
    };
  }
  if (trigger === 'emp' && target === 'water') {
    return {
      spawnKind: 'electric_water',
      spreadRadius: 6.8,
      damagePerSec: 16,
      sightObscure: 0.0,
      durationSec: 4.5,
      chainArc: true,
    };
  }
  if (trigger === 'emp' && target === 'bronze') {
    return {
      spawnKind: 'electric_water',
      spreadRadius: 3.1,
      damagePerSec: 11,
      sightObscure: 0.0,
      durationSec: 2.8,
      chainArc: true,
    };
  }
  if (trigger === 'steam' && target === 'fire') {
    return {
      spawnKind: 'steam',
      spreadRadius: 4.2,
      damagePerSec: 3,
      sightObscure: 0.9,
      durationSec: 6.0,
      chainArc: false,
    };
  }
  return {
    spawnKind: null,
    spreadRadius: 0,
    damagePerSec: 0,
    sightObscure: 0,
    durationSec: 0,
    chainArc: false,
  };
}

export function computeConductionRadius(waterTier: SluiceTier, baseRadius = 5.4): number {
  if (waterTier === 'high') return baseRadius * 1.35;
  if (waterTier === 'mid') return baseRadius;
  return baseRadius * 0.45;
}

// ---------------------------------------------------------------------------
// 3. Archimedes Buoyancy (Crates & Floating Debris in Zone 2 Cistern)
// ---------------------------------------------------------------------------

export interface BuoyantBodyState {
  y: number;
  vy: number;
  halfHeight: number;
  density: number; // < 1.0 floats (e.g. wood = 0.58)
  tiltX: number;
  tiltZ: number;
}

export function stepBuoyantCrate(
  body: BuoyantBodyState,
  waterSurfaceY: number,
  gravity: number,
  waveSlopeX: number,
  waveSlopeZ: number,
  dt: number
): boolean {
  if (dt <= 0) return false;
  const height = body.halfHeight * 2;
  const submergedDepth = Math.max(0, Math.min(height, waterSurfaceY - (body.y - body.halfHeight)));
  const submergedFrac = submergedDepth / height;
  if (submergedFrac > 0) {
    const buoyancyAccel = (gravity / Math.max(0.25, body.density)) * submergedFrac;
    body.vy += (buoyancyAccel - gravity) * dt;
    // Water drag damps oscillation realistically
    body.vy *= Math.max(0, 1 - (2.6 + submergedFrac * 2.2) * dt);
    const tiltLerp = Math.min(1, dt * 4.5);
    body.tiltX += (waveSlopeX * submergedFrac * 0.35 - body.tiltX) * tiltLerp;
    body.tiltZ += (waveSlopeZ * submergedFrac * 0.35 - body.tiltZ) * tiltLerp;
  } else {
    body.vy -= gravity * dt;
    body.tiltX *= Math.max(0, 1 - dt * 2.0);
    body.tiltZ *= Math.max(0, 1 - dt * 2.0);
  }
  body.y += body.vy * dt;
  return submergedFrac > 0.05;
}

// ---------------------------------------------------------------------------
// 4. Verlet Cloth Chain (4-link scarf & ponytail physics)
// ---------------------------------------------------------------------------

export interface VerletNode {
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
}

export interface VerletChain {
  nodes: VerletNode[];
  segmentLen: number;
  damping: number;
}

export function createVerletChain(
  anchor: Vec3Like,
  count: number,
  segmentLen: number,
  damping = 0.94
): VerletChain {
  const nodes: VerletNode[] = [];
  for (let i = 0; i < count; i++) {
    const x = anchor.x;
    const y = anchor.y - i * segmentLen * 0.55;
    const z = anchor.z + i * segmentLen * 0.82;
    nodes.push({ x, y, z, px: x, py: y, pz: z });
  }
  return { nodes, segmentLen, damping };
}

export function stepVerletChain(
  chain: VerletChain,
  anchor: Vec3Like,
  wind: Vec3Like,
  gravity: number,
  dt: number,
  constraints = 3
): void {
  const nodes = chain.nodes;
  if (nodes.length === 0) return;
  const dt2 = Math.min(0.05, Math.max(0.001, dt));
  const dtSq = dt2 * dt2;

  nodes[0].x = anchor.x;
  nodes[0].y = anchor.y;
  nodes[0].z = anchor.z;
  nodes[0].px = anchor.x;
  nodes[0].py = anchor.y;
  nodes[0].pz = anchor.z;

  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const vx = (n.x - n.px) * chain.damping;
    const vy = (n.y - n.py) * chain.damping;
    const vz = (n.z - n.pz) * chain.damping;
    n.px = n.x;
    n.py = n.y;
    n.pz = n.z;
    n.x += vx + wind.x * dtSq;
    n.y += vy - gravity * dtSq + wind.y * dtSq;
    n.z += vz + wind.z * dtSq;
  }

  for (let iter = 0; iter < constraints; iter++) {
    nodes[0].x = anchor.x;
    nodes[0].y = anchor.y;
    nodes[0].z = anchor.z;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dy, dz) || 1e-5;
      const diff = (dist - chain.segmentLen) / dist;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
        b.z -= dz * diff;
      } else {
        a.x += dx * diff * 0.35;
        a.y += dy * diff * 0.35;
        a.z += dz * diff * 0.35;
        b.x -= dx * diff * 0.65;
        b.y -= dy * diff * 0.65;
        b.z -= dz * diff * 0.65;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Squad Tactics State Machine & Flank Slot Spacing
// ---------------------------------------------------------------------------

export function computeSquadRoleState(params: {
  role: 'wolf' | 'scout' | 'breacher' | 'sniper' | 'sentinel';
  awareness: number; // 0..1
  hasLineOfSight: boolean;
  timeSinceSeenSec: number;
  allySuppressing: boolean;
  distanceToPlayer: number;
}): SquadTacticState {
  if (params.awareness < 0.15) return 'UNAWARE';
  if (params.awareness < 0.55) return 'SUSPICIOUS';
  if (!params.hasLineOfSight && params.timeSinceSeenSec > 2.2) return 'SEARCHING';
  if (params.role === 'sniper' && params.hasLineOfSight && params.distanceToPlayer > 11) {
    return 'SUPPRESSING';
  }
  if (params.role === 'breacher' && params.allySuppressing) {
    return 'FLANKING';
  }
  if (params.role === 'scout' && params.distanceToPlayer > 7 && params.distanceToPlayer < 22) {
    return 'FLANKING';
  }
  return 'ENGAGED';
}

export function computeFlankSlotAngle(slotIndex: number, totalSlots: number, baseAngle: number): number {
  if (totalSlots <= 1) return baseAngle;
  const spread = Math.min(Math.PI * 1.15, (totalSlots - 1) * 0.62);
  const offset = -spread * 0.5 + (slotIndex / (totalSlots - 1)) * spread;
  return baseAngle + offset;
}

// ---------------------------------------------------------------------------
// 6. Zone 2 Three-Tier Aquifer Sluice
// ---------------------------------------------------------------------------

export const SLUICE_TIER_Y: Record<SluiceTier, number> = {
  high: -0.25,
  mid: -1.15,
  drained: -2.32,
};

export function getSluiceTargetY(tier: SluiceTier): number {
  return SLUICE_TIER_Y[tier];
}

export function nextSluiceTier(current: SluiceTier): SluiceTier {
  if (current === 'high') return 'mid';
  if (current === 'mid') return 'drained';
  return 'high';
}

export function deriveSluiceTierFromLowFlag(waterLow: boolean, current?: SluiceTier): SluiceTier {
  if (current === 'high' || current === 'mid' || current === 'drained') return current;
  return waterLow ? 'drained' : 'high';
}

// ---------------------------------------------------------------------------
// 7. Challenge Shrines, Scarf Finishes & Keybind Conflict Detection
// ---------------------------------------------------------------------------

export interface ChallengeShrineDef {
  id: ChallengeShrineId;
  zone: 'zone1' | 'zone2';
  name: string;
  parSec: number;
  rewardScarf: ScarfFinishId;
  position: Vec3Like;
  description: string;
}

export const CHALLENGE_SHRINES: readonly ChallengeShrineDef[] = [
  {
    id: 'canyon_gale',
    zone: 'zone1',
    name: 'Shrine of the Canyon Gale',
    parSec: 32,
    rewardScarf: 'gilded',
    position: { x: 14.5, y: 0.4, z: -26.5 },
    description: 'Ignite three canyon signal braziers before the sun-dial drains.',
  },
  {
    id: 'cistern_current',
    zone: 'zone2',
    name: 'Shrine of the Quiet Tide',
    parSec: 38,
    rewardScarf: 'cerulean',
    position: { x: -13.0, y: 0.2, z: -84.0 },
    description: 'Cycle the aquifer sluice and strike all bronze chime crests.',
  },
] as const;

export interface ScarfFinishDef {
  id: ScarfFinishId;
  name: string;
  colorHex: string;
  emissiveHex: string;
  unlockHint: string;
  requiresShrine?: ChallengeShrineId;
}

export const SCARF_FINISHES: readonly ScarfFinishDef[] = [
  {
    id: 'crimson',
    name: 'Sun-Woven Crimson',
    colorHex: '#a3281d',
    emissiveHex: '#2a0704',
    unlockHint: 'Expedition default scarf.',
  },
  {
    id: 'gilded',
    name: 'Gilded Astrolabe Silk',
    colorHex: '#d29c3a',
    emissiveHex: '#3f2806',
    unlockHint: 'Complete Shrine of the Canyon Gale.',
    requiresShrine: 'canyon_gale',
  },
  {
    id: 'cerulean',
    name: 'Cistern Tideweave',
    colorHex: '#2a8f9a',
    emissiveHex: '#062b30',
    unlockHint: 'Complete Shrine of the Quiet Tide.',
    requiresShrine: 'cistern_current',
  },
] as const;

export interface KeybindConflict {
  code: string;
  actions: KeybindAction[];
}

export function detectKeybindConflicts(
  keybinds: Record<KeybindAction, string>
): KeybindConflict[] {
  const byCode = new Map<string, KeybindAction[]>();
  for (const [action, code] of Object.entries(keybinds) as [KeybindAction, string][]) {
    const list = byCode.get(code) ?? [];
    list.push(action);
    byCode.set(code, list);
  }
  const conflicts: KeybindConflict[] = [];
  for (const [code, actions] of byCode.entries()) {
    if (actions.length > 1) {
      conflicts.push({ code, actions });
    }
  }
  return conflicts;
}

// ---------------------------------------------------------------------------
// 8. Procedural Audio DSP (Karplus-Strong Plucked String & Modal Ratios)
// ---------------------------------------------------------------------------

export const MODAL_URN_RATIOS: readonly number[] = [1.0, 2.34, 3.81, 5.47];
export const MODAL_BRONZE_RATIOS: readonly number[] = [1.0, 2.0, 2.756, 4.07, 5.404];

export function synthesizeKarplusStrongSamples(
  freqHz: number,
  sampleRate: number,
  durationSec: number,
  decay = 0.992,
  brightness = 0.5,
  seed = 1337
): Float32Array {
  const safeFreq = Math.max(40, Math.min(2000, freqHz));
  const safeSr = Math.max(8000, Math.min(96000, sampleRate));
  const totalSamples = Math.max(64, Math.floor(safeSr * Math.max(0.1, durationSec)));
  const period = Math.max(2, Math.round(safeSr / safeFreq));
  const ring = new Float32Array(period);
  let state = seed >>> 0;
  for (let i = 0; i < period; i++) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const white = (state / 0xffffffff) * 2 - 1;
    // Slight low-pass tilt for warm oud/lyre pluck body
    const prev = i > 0 ? ring[i - 1] : 0;
    ring[i] = white * brightness + prev * (1 - brightness);
  }
  const out = new Float32Array(totalSamples);
  let idx = 0;
  for (let i = 0; i < totalSamples; i++) {
    const cur = ring[idx];
    const nextIdx = (idx + 1) % period;
    const avg = (cur + ring[nextIdx]) * 0.5 * decay;
    ring[idx] = avg;
    out[i] = cur;
    idx = nextIdx;
  }
  return out;
}
