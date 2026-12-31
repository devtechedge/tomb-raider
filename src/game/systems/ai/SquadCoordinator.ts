import { computeFlankSlotAngle, computeSquadRoleState } from '../../core/rules/systemsMath';
import type { EnemyKind, SquadTacticState, Vec3Like } from '../../types';

export interface SquadMemberInput {
  id: string;
  role: EnemyKind;
  x: number;
  z: number;
  awareness: number;
  hasLineOfSight: boolean;
  timeSinceSeenSec: number;
  distanceToPlayer: number;
  alive: boolean;
}

export interface SquadMemberOrder {
  tactic: SquadTacticState;
  flankAngle: number;
  targetX: number;
  targetZ: number;
}

export interface LastKnownEcho {
  x: number;
  z: number;
  ageSec: number;
  maxAgeSec: number;
}

/**
 * Coordinates enemy squad tactics:
 * - Assigns UNAWARE → SUSPICIOUS → SEARCHING → ENGAGED → FLANKING → SUPPRESSING states
 * - Spaces flanking attackers around the player using deterministic angular slots
 * - Tracks last-known player echoes for map/scanner visualization
 */
export class SquadCoordinator {
  private readonly orders = new Map<string, SquadMemberOrder>();
  private readonly echoes: LastKnownEcho[] = [];
  private echoCooldown = 0;

  public update(
    dt: number,
    playerPos: Vec3Like,
    members: SquadMemberInput[]
  ): Map<string, SquadMemberOrder> {
    this.orders.clear();
    const alive = members.filter((m) => m.alive);
    const allySuppressing = alive.some(
      (m) => m.role === 'sniper' && m.hasLineOfSight && m.awareness >= 0.55
    );

    const flankers = alive.filter(
      (m) => (m.role === 'scout' || m.role === 'breacher' || m.role === 'wolf') && m.awareness >= 0.55
    );

    let sawPlayer = false;
    for (let i = 0; i < alive.length; i++) {
      const m = alive[i];
      if (m.hasLineOfSight && m.awareness >= 0.55) sawPlayer = true;
      const tactic = computeSquadRoleState({
        role: m.role,
        awareness: m.awareness,
        hasLineOfSight: m.hasLineOfSight,
        timeSinceSeenSec: m.timeSinceSeenSec,
        allySuppressing,
        distanceToPlayer: m.distanceToPlayer,
      });

      const baseAngle = Math.atan2(m.z - playerPos.z, m.x - playerPos.x);
      const flankIdx = flankers.indexOf(m);
      const flankAngle =
        tactic === 'FLANKING' && flankIdx >= 0
          ? computeFlankSlotAngle(flankIdx, flankers.length, baseAngle)
          : baseAngle;
      const orbitDist = m.role === 'sniper' ? 14 : m.role === 'breacher' ? 6.2 : 8.5;
      this.orders.set(m.id, {
        tactic,
        flankAngle,
        targetX: playerPos.x + Math.cos(flankAngle) * orbitDist,
        targetZ: playerPos.z + Math.sin(flankAngle) * orbitDist,
      });
    }

    this.echoCooldown = Math.max(0, this.echoCooldown - dt);
    if (sawPlayer && this.echoCooldown <= 0) {
      this.echoCooldown = 2.4;
      this.echoes.push({ x: playerPos.x, z: playerPos.z, ageSec: 0, maxAgeSec: 8.0 });
      if (this.echoes.length > 5) this.echoes.shift();
    }

    for (let i = this.echoes.length - 1; i >= 0; i--) {
      this.echoes[i].ageSec += dt;
      if (this.echoes[i].ageSec >= this.echoes[i].maxAgeSec) {
        this.echoes.splice(i, 1);
      }
    }

    return this.orders;
  }

  public getEchoesForHud(): { x: number; z: number; agePct: number }[] {
    return this.echoes.map((e) => ({
      x: e.x,
      z: e.z,
      agePct: Math.max(0, Math.min(1, 1 - e.ageSec / e.maxAgeSec)),
    }));
  }

  public reset(): void {
    this.orders.clear();
    this.echoes.length = 0;
    this.echoCooldown = 0;
  }
}
