import type {
  ArrowType,
  CombatDifficulty,
  EnemyKind,
  MasteryMedal,
} from '../../types';

export function getCombatMultipliers(difficulty: CombatDifficulty, glassCannon: boolean) {
  const base =
    difficulty === 'explorer'
      ? { enemyHp: 0.72, enemyDmg: 0.55, focusGain: 1.35 }
      : difficulty === 'raider'
      ? { enemyHp: 1.0, enemyDmg: 1.0, focusGain: 1.0 }
      : { enemyHp: 1.35, enemyDmg: 1.45, focusGain: 0.85 };

  if (glassCannon) {
    return {
      enemyHp: base.enemyHp,
      enemyDmg: base.enemyDmg * 2.0,
      focusGain: base.focusGain * 2.0,
    };
  }
  return base;
}

export function computeDamage({
  baseDamage,
  isWeakpoint,
  focusActive,
  recoilUpgrade,
  bowUpgrade,
  isBow,
}: {
  baseDamage: number;
  isWeakpoint: boolean;
  focusActive: boolean;
  recoilUpgrade: number;
  bowUpgrade: number;
  isBow: boolean;
}): number {
  let dmg = baseDamage * (1 + recoilUpgrade * 0.12);
  if (isWeakpoint) {
    const critMult = (isBow ? 2.1 + bowUpgrade * 0.15 : 1.75) * (focusActive ? 1.25 : 1.0);
    dmg *= critMult;
  } else if (focusActive) {
    dmg *= 1.15;
  }
  return Math.round(dmg);
}

export function computeArrowTypeEffects(
  arrowType: ArrowType,
  targetKind: EnemyKind,
  shielded: boolean
): {
  damageMult: number;
  staggerMult: number;
  burnDps: number;
  burnSec: number;
  breaksShield: boolean;
  overloadsVent: boolean;
} {
  if (arrowType === 'fire') {
    return {
      damageMult: targetKind === 'wolf' ? 1.38 : 1.12,
      staggerMult: targetKind === 'wolf' ? 1.65 : 1.1,
      burnDps: targetKind === 'sentinel' ? 5 : 9,
      burnSec: 3.5,
      breaksShield: false,
      overloadsVent: false,
    };
  }
  if (arrowType === 'emp') {
    return {
      damageMult: targetKind === 'sentinel' ? 1.28 : shielded ? 1.35 : 0.95,
      staggerMult: shielded ? 2.4 : targetKind === 'sentinel' ? 1.75 : 1.25,
      burnDps: 0,
      burnSec: 0,
      breaksShield: shielded,
      overloadsVent: targetKind === 'sentinel',
    };
  }
  return {
    damageMult: 1.0,
    staggerMult: 1.0,
    burnDps: 0,
    burnSec: 0,
    breaksShield: false,
    overloadsVent: false,
  };
}

export function calculateFocusGain(
  action: 'dodge' | 'vault' | 'grapple_kick' | 'crit' | 'kill',
  upgradeLvl: number,
  mult: number
): number {
  const base =
    action === 'dodge'
      ? 22
      : action === 'vault'
      ? 14
      : action === 'grapple_kick'
      ? 28
      : action === 'crit'
      ? 16
      : 20;
  return base * (1 + upgradeLvl * 0.2) * mult;
}

export function calculateMasteryMedal({
  clearTimeSec,
  relicsFound,
  damageTaken,
  maxFocusCombo,
  outcome,
}: {
  clearTimeSec: number;
  relicsFound: number;
  damageTaken: number;
  maxFocusCombo: number;
  outcome: 'victory' | 'defeat';
}): MasteryMedal {
  if (outcome !== 'victory') return 'none';
  if (clearTimeSec <= 300 && relicsFound >= 6 && damageTaken <= 40 && maxFocusCombo >= 5) {
    return 'obsidian';
  }
  if (clearTimeSec <= 420 && relicsFound >= 4 && damageTaken <= 95) {
    return 'gold';
  }
  if (clearTimeSec <= 600 && relicsFound >= 2) {
    return 'silver';
  }
  return 'bronze';
}

export function medalRank(medal: MasteryMedal): number {
  switch (medal) {
    case 'obsidian':
      return 4;
    case 'gold':
      return 3;
    case 'silver':
      return 2;
    case 'bronze':
      return 1;
    default:
      return 0;
  }
}

/**
 * Computes stealth detection fill multiplier based on crouch posture, reed cover, and ambient light.
 */
export function computeStealthFillRate({
  distance,
  maxDetectRange,
  crouching,
  inCover,
  darkness,
}: {
  distance: number;
  maxDetectRange: number;
  crouching: boolean;
  inCover: boolean;
  darkness: boolean;
}): number {
  const safeRange = Math.max(1, maxDetectRange);
  const prox = Math.max(0.25, 1.5 - distance / safeRange);
  const postureMult = crouching ? 0.55 : 1.0;
  const coverMult = inCover ? 0.35 : 1.0;
  const lightMult = darkness ? 0.72 : 1.0;
  return Math.max(0.08, prox * postureMult * coverMult * lightMult);
}

/**
 * Determines Bronze Sentinel boss phase (1: 100-66%, 2: 66-33%, 3: <33%).
 */
export function getBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  if (maxHp <= 0) return 3;
  const pct = hp / maxHp;
  if (pct <= 0.33) return 3;
  if (pct <= 0.66) return 2;
  return 1;
}

/**
 * Returns how many destructible Sentinel armor plates (0..4) have sheared off at the given HP.
 */
export function getSentinelArmorBreakCount(hp: number, maxHp: number): number {
  if (maxHp <= 0) return 4;
  const pct = hp / maxHp;
  if (pct <= 0.2) return 4;
  if (pct <= 0.4) return 3;
  if (pct <= 0.6) return 2;
  if (pct <= 0.8) return 1;
  return 0;
}

/**
 * Pure check for Core Overdrive Grapple Takedown availability (<10% HP while staggered).
 */
export function isBossFinisherReady(hp: number, maxHp: number, staggered: boolean): boolean {
  return staggered && maxHp > 0 && hp > 0 && hp / maxHp <= 0.1;
}
