import type {
  AABB,
  PuzzleDifficulty,
  Vec3Like,
  ZoneId,
} from '../../types';

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDifference(a: number, b: number): number {
  return Math.abs(normalizeAngle(a - b));
}

export function getMirrorToleranceRad(difficulty: PuzzleDifficulty): number {
  if (difficulty === 'guided') return 0.34;
  if (difficulty === 'standard') return 0.22;
  return 0.13;
}

export function isMirrorAligned(yaw: number, targetYaw: number, difficulty: PuzzleDifficulty): boolean {
  return angleDifference(yaw, targetYaw) <= getMirrorToleranceRad(difficulty);
}

export function pointInsideAABB(p: Vec3Like, box: AABB, pad = 0): boolean {
  return (
    p.x >= box.minX - pad &&
    p.x <= box.maxX + pad &&
    p.y >= box.minY - pad &&
    p.y <= box.maxY + pad &&
    p.z >= box.minZ - pad &&
    p.z <= box.maxZ + pad
  );
}

export function resolveCylinderAABB(
  pos: Vec3Like,
  radius: number,
  height: number,
  box: AABB
): {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
  hitWall: boolean;
  hitCeiling: boolean;
  normalX: number;
  normalZ: number;
} {
  let x = pos.x;
  let y = pos.y;
  let z = pos.z;
  let grounded = false;
  let hitWall = false;
  let hitCeiling = false;
  let normalX = 0;
  let normalZ = 0;

  if (y + height <= box.minY || y >= box.maxY) {
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  // Step/stand on top if feet are near the upper surface
  const feetAboveTop = y - box.maxY;
  if (feetAboveTop >= -0.48 && feetAboveTop <= 0.12) {
    y = box.maxY;
    grounded = true;
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  // Ceiling collision when actor's head rises into the underside of an arch or overhang
  const headPenetration = y + height - box.minY;
  const horizPenetration = distSq > 1e-8 ? radius - Math.sqrt(distSq) : radius;
  if (
    y < box.minY &&
    headPenetration > 0 &&
    headPenetration <= 0.52 &&
    (distSq <= 1e-8 || headPenetration < horizPenetration * 1.15)
  ) {
    y = box.minY - height;
    hitCeiling = true;
    return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
  }

  // Push out horizontally
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    normalX = dx / dist;
    normalZ = dz / dist;
    x += normalX * push;
    z += normalZ * push;
    hitWall = true;
  } else {
    const dLeft = Math.abs(x - box.minX);
    const dRight = Math.abs(box.maxX - x);
    const dBack = Math.abs(z - box.minZ);
    const dFront = Math.abs(box.maxZ - z);
    const m = Math.min(dLeft, dRight, dBack, dFront);
    if (m === dLeft) {
      x = box.minX - radius;
      normalX = -1;
    } else if (m === dRight) {
      x = box.maxX + radius;
      normalX = 1;
    } else if (m === dBack) {
      z = box.minZ - radius;
      normalZ = -1;
    } else {
      z = box.maxZ + radius;
      normalZ = 1;
    }
    hitWall = true;
  }

  return { x, y, z, grounded, hitWall, hitCeiling, normalX, normalZ };
}

export function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}

export function getZoneFromZ(z: number): ZoneId {
  if (z > -48) return 'zone1';
  if (z > -106) return 'zone2';
  return 'zone3';
}

/**
 * Pure 3D reflection helper: R = D - 2 * dot(D, N) * N (zero allocations).
 */
export function reflectDirection(
  dx: number,
  dy: number,
  dz: number,
  nx: number,
  ny: number,
  nz: number
): { x: number; y: number; z: number } {
  const dot = dx * nx + dy * ny + dz * nz;
  return {
    x: dx - 2 * dot * nx,
    y: dy - 2 * dot * ny,
    z: dz - 2 * dot * nz,
  };
}

/**
 * Closest hit distance along ray (origin + t * dir) against sphere, or null if missed.
 */
export function raySphereIntersect(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  maxDist: number
): number | null {
  const lx = cx - ox;
  const ly = cy - oy;
  const lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  if (tca < 0) return null;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  const r2 = radius * radius;
  if (d2 > r2) return null;
  const thc = Math.sqrt(r2 - d2);
  let t0 = tca - thc;
  if (t0 < 0.05) t0 = tca + thc;
  if (t0 < 0.05 || t0 > maxDist) return null;
  return t0;
}

export function isSteamVentActive(timeSec: number, periodSec: number, phaseOffset: number): boolean {
  const p = Math.max(1, periodSec);
  const phase = (((timeSec + phaseOffset) % p) + p) % p;
  return phase >= p * 0.64;
}

export function isCrumblingLedgeSolid(state: 'solid' | 'shaking' | 'fallen'): boolean {
  return state !== 'fallen';
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ZoneEnvConfig {
  zenith: number;
  horizon: number;
  ground: number;
  accentColor: number;
  accentIntensity: number;
  environmentIntensity: number;
}

export function getZoneEnvConfig(zone: ZoneId): ZoneEnvConfig {
  if (zone === 'zone1') {
    return {
      zenith: 0x5292c8,
      horizon: 0xf2d1a0,
      ground: 0x9a6d44,
      accentColor: 0xffd59c,
      accentIntensity: 2.2,
      environmentIntensity: 0.92,
    };
  }
  if (zone === 'zone2') {
    return {
      zenith: 0x102838,
      horizon: 0x2c6c78,
      ground: 0x0d2128,
      accentColor: 0x4fd1c5,
      accentIntensity: 1.5,
      environmentIntensity: 0.72,
    };
  }
  return {
    zenith: 0x15100d,
    horizon: 0x3b271a,
    ground: 0x1d130b,
    accentColor: 0xffaa4c,
    accentIntensity: 1.9,
    environmentIntensity: 0.8,
  };
}

export function computeFootIkAdjustment(
  baseY: number,
  leftHitY: number | null,
  rightHitY: number | null,
  maxReach = 0.34
): { leftOffset: number; rightOffset: number; pelvisDrop: number } {
  const clampOff = (hitY: number | null): number => {
    if (hitY === null || !Number.isFinite(hitY)) return 0;
    const raw = hitY - baseY;
    return Math.max(-maxReach, Math.min(maxReach, raw));
  };
  const l = clampOff(leftHitY);
  const r = clampOff(rightHitY);
  const lowest = Math.min(l, r);
  const pelvisDrop = lowest < 0 ? Math.max(-maxReach * 0.65, lowest * 0.55) : 0;
  return {
    leftOffset: l - pelvisDrop,
    rightOffset: r - pelvisDrop,
    pelvisDrop,
  };
}

export function formatSplitDelta(deltaSec: number | null): string {
  if (deltaSec === null || !Number.isFinite(deltaSec)) return '';
  const sign = deltaSec <= 0 ? '-' : '+';
  const abs = Math.abs(deltaSec);
  if (abs >= 60) {
    const mins = Math.floor(abs / 60);
    const secs = (abs % 60).toFixed(1).padStart(4, '0');
    return `${sign}${mins}:${secs}`;
  }
  return `${sign}${abs.toFixed(1).padStart(4, '0')}s`;
}

export function stepCrumblingLedgeState(
  state: 'solid' | 'shaking' | 'fallen',
  timer: number,
  playerStanding: boolean,
  dt: number
): { state: 'solid' | 'shaking' | 'fallen'; timer: number; justShook: boolean; justFell: boolean } {
  if (state === 'solid') {
    if (playerStanding) {
      return { state: 'shaking', timer: 1.15, justShook: true, justFell: false };
    }
    return { state: 'solid', timer: 0, justShook: false, justFell: false };
  }
  if (state === 'shaking') {
    const next = timer - dt;
    if (next <= 0) {
      return { state: 'fallen', timer: 0, justShook: false, justFell: true };
    }
    return { state: 'shaking', timer: next, justShook: false, justFell: false };
  }
  return { state: 'fallen', timer: 0, justShook: false, justFell: false };
}

export function stepDartTrapState(
  state: 'armed' | 'telegraph' | 'firing' | 'cooldown',
  timer: number,
  playerInTripzone: boolean,
  dt: number
): { state: 'armed' | 'telegraph' | 'firing' | 'cooldown'; timer: number; didFire: boolean } {
  if (state === 'armed') {
    if (playerInTripzone) {
      return { state: 'telegraph', timer: 0.65, didFire: false };
    }
    return { state: 'armed', timer: 0, didFire: false };
  }
  const next = timer - dt;
  if (state === 'telegraph' && next <= 0) {
    return { state: 'firing', timer: 0.25, didFire: true };
  }
  if (state === 'firing' && next <= 0) {
    return { state: 'cooldown', timer: 2.8, didFire: false };
  }
  if (state === 'cooldown' && next <= 0) {
    return { state: 'armed', timer: 0, didFire: false };
  }
  return { state, timer: Math.max(0, next), didFire: false };
}

export function isValidTextureSize(size: number): boolean {
  return Number.isInteger(size) && size >= 64 && size <= 2048;
}

export function isOpaqueModalMode(mode: string): boolean {
  return (
    mode === 'map' ||
    mode === 'paused' ||
    mode === 'settings' ||
    mode === 'relics' ||
    mode === 'campfire' ||
    mode === 'gameover'
  );
}

export function computeModalFrameDecision(
  mode: string,
  modalNeedsRender: boolean,
  rawElapsedSec: number
): { shouldSimulate: boolean; shouldRender: boolean; nextModalNeedsRender: boolean; clampedDt: number } {
  const clampedDt = Math.max(0, Math.min(rawElapsedSec, 0.05));
  if (isOpaqueModalMode(mode)) {
    return {
      shouldSimulate: false,
      shouldRender: modalNeedsRender,
      nextModalNeedsRender: false,
      clampedDt,
    };
  }
  return {
    shouldSimulate: true,
    shouldRender: true,
    nextModalNeedsRender: false,
    clampedDt,
  };
}

export interface AcousticZoneWeights {
  canyon: number;
  archway: number;
  cistern: number;
  vault: number;
}

/**
 * Pure 4-zone convolution mix weights driven by zone and overhead enclosure [0..1].
 */
export function computeAcousticZoneWeights(
  zone: ZoneId,
  enclosure: number
): AcousticZoneWeights {
  const enc = Math.max(0, Math.min(1, enclosure));
  if (zone === 'zone2') {
    const cistern = 0.72 + enc * 0.28;
    const archway = (1 - cistern) * 0.7;
    const canyon = Math.max(0, 1 - cistern - archway);
    return { canyon, archway, cistern, vault: 0 };
  }
  if (zone === 'zone3') {
    const vault = 0.78 + enc * 0.22;
    const cistern = (1 - vault) * 0.5;
    const archway = Math.max(0, 1 - vault - cistern);
    return { canyon: 0, archway, cistern, vault };
  }
  // Zone 1: open sunlit canyon blending into stone archway reverb near the gate/overhangs
  const archway = Math.min(0.68, enc * 0.78);
  const canyon = Math.max(0, 1 - archway);
  return { canyon, archway, cistern: 0, vault: 0 };
}

/**
 * Relative bearing [-PI, PI] from the player's camera yaw to a custom world waypoint.
 */
export function computeCustomWaypointBearing(
  playerPos: Vec3Like,
  cameraYaw: number,
  waypoint: { x: number; z: number } | null
): number | null {
  if (!waypoint) return null;
  const dx = waypoint.x - playerPos.x;
  const dz = waypoint.z - playerPos.z;
  if (dx * dx + dz * dz < 1.0) return null;
  const targetYaw = Math.atan2(-dx, -dz);
  return normalizeAngle(targetYaw - cameraYaw);
}
