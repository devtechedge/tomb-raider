import type { ZoneId } from '../types';

export const MAP_VIEWBOX_W = 240;
export const MAP_VIEWBOX_H = 450;

export const MAP_WORLD_MIN_X = -28;
export const MAP_WORLD_MAX_X = 28;
export const MAP_WORLD_MIN_Z = -186;
export const MAP_WORLD_MAX_Z = 18;

export const MAP_GRID_COLS = 14;
export const MAP_GRID_ROWS = 28;

export interface ExplorationState {
  cols: number;
  rows: number;
  cells: Uint8Array;
}

export interface ZoneMapCampfire {
  id: string;
  x: number;
  z: number;
  zone: ZoneId;
  discovered: boolean;
  label: string;
}

export interface ZoneMapSnapshot {
  zone: ZoneId;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inCombat: boolean;
  scannerActive: boolean;
  waterState: 'flooded' | 'draining' | 'drained';
  waterLevelY: number;
  zone1GateOpen: boolean;
  zone2Solved: boolean;
  zone3RingsAligned: [boolean, boolean, boolean];
  exploredCells: number[];
  exploredPct: number;
  campfires: ZoneMapCampfire[];
  relics: { id: string; x: number; z: number; zone: ZoneId; discovered: boolean; inFog: boolean }[];
  shards: { id: string; x: number; z: number; zone: ZoneId; collected: boolean; inFog: boolean }[];
  plates: { id: string; x: number; z: number; zone: ZoneId; pressed: boolean; weighted: boolean }[];
  mirrors: { id: string; x: number; z: number; yaw: number; locked: boolean; receivesBeam: boolean }[];
  shortcutsCut: number;
  shortcutsTotal: number;
}

/** Projects world coordinates (X right, Z south-to-north) into the 240x450 SVG map space. */
export function projectWorldToMap(x: number, z: number): { x: number; y: number } {
  return {
    x: 120 + x * 4.2,
    y: 420 + (z - 10) * 2.15,
  };
}

/** Inverse projection from 240x450 SVG map space back to clamped world XZ coordinates. */
export function unprojectMapToWorld(svgX: number, svgY: number): { x: number; z: number } {
  const x = (svgX - 120) / 4.2;
  const z = (svgY - 420) / 2.15 + 10;
  return {
    x: Math.max(MAP_WORLD_MIN_X, Math.min(MAP_WORLD_MAX_X, x)),
    z: Math.max(MAP_WORLD_MIN_Z, Math.min(MAP_WORLD_MAX_Z, z)),
  };
}

/** Converts player world yaw (radians, 0 = -Z north) into clockwise SVG heading degrees [0, 360). */
export function computeHeadingDeg(yaw: number): number {
  const raw = (-yaw * 180) / Math.PI;
  return ((raw % 360) + 360) % 360;
}

export function createExplorationState(): ExplorationState {
  return {
    cols: MAP_GRID_COLS,
    rows: MAP_GRID_ROWS,
    cells: new Uint8Array(MAP_GRID_COLS * MAP_GRID_ROWS),
  };
}

export function resetExplorationState(state: ExplorationState): void {
  state.cells.fill(0);
}

export function getCellWorldCenter(col: number, row: number): { x: number; z: number } {
  const cellW = (MAP_WORLD_MAX_X - MAP_WORLD_MIN_X) / MAP_GRID_COLS;
  const cellH = (MAP_WORLD_MAX_Z - MAP_WORLD_MIN_Z) / MAP_GRID_ROWS;
  return {
    x: MAP_WORLD_MIN_X + (col + 0.5) * cellW,
    z: MAP_WORLD_MIN_Z + (row + 0.5) * cellH,
  };
}

export function getCellRectInMap(col: number, row: number): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const cellW = (MAP_WORLD_MAX_X - MAP_WORLD_MIN_X) / MAP_GRID_COLS;
  const cellH = (MAP_WORLD_MAX_Z - MAP_WORLD_MIN_Z) / MAP_GRID_ROWS;
  const worldMinX = MAP_WORLD_MIN_X + col * cellW;
  const worldMaxZ = MAP_WORLD_MIN_Z + (row + 1) * cellH;
  const p0 = projectWorldToMap(worldMinX, worldMaxZ);
  const p1 = projectWorldToMap(worldMinX + cellW, worldMaxZ - cellH);
  return {
    x: p0.x,
    y: p0.y,
    width: Math.max(0.5, p1.x - p0.x),
    height: Math.max(0.5, p1.y - p0.y),
  };
}

export function markExplored(
  state: ExplorationState,
  worldX: number,
  worldZ: number,
  radius = 15
): boolean {
  const cellW = (MAP_WORLD_MAX_X - MAP_WORLD_MIN_X) / state.cols;
  const cellH = (MAP_WORLD_MAX_Z - MAP_WORLD_MIN_Z) / state.rows;
  const minCol = Math.max(0, Math.floor((worldX - radius - MAP_WORLD_MIN_X) / cellW));
  const maxCol = Math.min(state.cols - 1, Math.floor((worldX + radius - MAP_WORLD_MIN_X) / cellW));
  const minRow = Math.max(0, Math.floor((worldZ - radius - MAP_WORLD_MIN_Z) / cellH));
  const maxRow = Math.min(state.rows - 1, Math.floor((worldZ + radius - MAP_WORLD_MIN_Z) / cellH));

  const rSq = radius * radius;
  let revealedAny = false;
  for (let row = minRow; row <= maxRow; row++) {
    const cz = MAP_WORLD_MIN_Z + (row + 0.5) * cellH;
    const dz = cz - worldZ;
    for (let col = minCol; col <= maxCol; col++) {
      const cx = MAP_WORLD_MIN_X + (col + 0.5) * cellW;
      const dx = cx - worldX;
      if (dx * dx + dz * dz <= rSq) {
        const idx = row * state.cols + col;
        if (state.cells[idx] === 0) {
          state.cells[idx] = 1;
          revealedAny = true;
        }
      }
    }
  }
  return revealedAny;
}

export function isPositionDiscovered(
  state: ExplorationState,
  worldX: number,
  worldZ: number
): boolean {
  const cellW = (MAP_WORLD_MAX_X - MAP_WORLD_MIN_X) / state.cols;
  const cellH = (MAP_WORLD_MAX_Z - MAP_WORLD_MIN_Z) / state.rows;
  const col = Math.floor((worldX - MAP_WORLD_MIN_X) / cellW);
  const row = Math.floor((worldZ - MAP_WORLD_MIN_Z) / cellH);
  if (col < 0 || col >= state.cols || row < 0 || row >= state.rows) return false;
  return state.cells[row * state.cols + col] === 1;
}

export function getExploredIndices(state: ExplorationState): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.cells.length; i++) {
    if (state.cells[i] === 1) out.push(i);
  }
  return out;
}

export function getExploredPercent(state: ExplorationState): number {
  if (state.cells.length === 0) return 0;
  let count = 0;
  for (let i = 0; i < state.cells.length; i++) {
    if (state.cells[i] === 1) count++;
  }
  return Math.round((count / state.cells.length) * 100);
}
