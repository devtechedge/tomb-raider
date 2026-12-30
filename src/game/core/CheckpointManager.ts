import { persistCheckpoint } from '../storage/Persistence';
import type { CampfireSpot, CheckpointState, SaveData, ZoneId } from '../types';

export interface PuzzleCheckpointSlice {
  zone1GateOpen: boolean;
  zone2WaterLow: boolean;
  zone2Solved: boolean;
  zone3RingsAligned: boolean[];
}

export interface FastTravelDestination {
  x: number;
  y: number;
  z: number;
  yaw: number;
  zone: ZoneId;
}

/**
 * Manages checkpoint creation, persistence, respawn eligibility,
 * and campfire fast-travel destination calculation.
 */
export class CheckpointManager {
  public lastCheckpoint: CheckpointState | null = null;
  public readonly discoveredCampfires = new Set<string>();

  public clear(): void {
    this.lastCheckpoint = null;
    this.discoveredCampfires.clear();
  }

  public markCampfireDiscovered(id: string): boolean {
    if (this.discoveredCampfires.has(id)) return false;
    this.discoveredCampfires.add(id);
    return true;
  }

  public isCampfireDiscovered(id: string): boolean {
    return this.discoveredCampfires.has(id);
  }

  public canReload(oneLife: boolean): boolean {
    return !oneLife && this.lastCheckpoint !== null;
  }

  public save(
    currentSave: SaveData,
    zone: ZoneId,
    position: { x: number; y: number; z: number },
    yaw: number,
    puzzle: PuzzleCheckpointSlice
  ): { save: SaveData; checkpoint: CheckpointState } {
    const cp: CheckpointState = {
      zone,
      x: position.x,
      y: Math.max(zone === 'zone1' ? 0 : -2.0, position.y),
      z: position.z,
      yaw,
      zone1GateOpen: puzzle.zone1GateOpen,
      zone2WaterLow: puzzle.zone2WaterLow,
      zone2Solved: puzzle.zone2Solved,
      zone3RingsAligned: [
        Boolean(puzzle.zone3RingsAligned[0]),
        Boolean(puzzle.zone3RingsAligned[1]),
        Boolean(puzzle.zone3RingsAligned[2]),
      ],
      savedAt: Date.now(),
    };
    this.lastCheckpoint = cp;
    const nextSave = persistCheckpoint(currentSave, cp);
    return { save: nextSave, checkpoint: cp };
  }

  public buildFastTravelTarget(cf: CampfireSpot): FastTravelDestination {
    // Land cleanly beside the campfire hearth facing north (-Z)
    return {
      x: cf.position.x + (cf.position.x < 0 ? 1.8 : -1.8),
      y: Math.max(cf.zone === 'zone1' ? 0.15 : -1.85, cf.position.y + 0.25),
      z: cf.position.z + 0.6,
      yaw: 0,
      zone: cf.zone,
    };
  }
}
