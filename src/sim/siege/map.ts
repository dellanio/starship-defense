import type { Side } from '../combat.ts';

/** The siege field: open desert, the command building in the middle, one burrow in the middle of each edge. */

export const COLS = 25;
export const ROWS = 19;

export const tileX = (col: number): number => col - (COLS - 1) / 2;
export const tileZ = (row: number): number => row - (ROWS - 1) / 2;
export const colAt = (x: number): number => Math.round(x + (COLS - 1) / 2);
export const rowAt = (z: number): number => Math.round(z + (ROWS - 1) / 2);
export const inside = (col: number, row: number): boolean => col >= 0 && row >= 0 && col < COLS && row < ROWS;
export const index = (col: number, row: number): number => row * COLS + col;

export interface Tile { col: number; row: number }

/** The 3 x 3 command building. */
export const BASE_TILES: Tile[] = [];
for (let row = 8; row <= 10; row++) for (let col = 11; col <= 13; col++) BASE_TILES.push({ col, row });

export const SIDES: Side[] = ['N', 'E', 'S', 'W'];
export const BURROWS: Record<Side, Tile> = { N: { col: 12, row: 0 }, E: { col: 24, row: 9 }, S: { col: 12, row: 18 }, W: { col: 0, row: 9 } };
/** Nothing may be built this close to a burrow. */
export const BURROW_CLEAR = 2;

const tiles = (list: [number, number][]): Tile[] => list.map(([col, row]) => ({ col, row }));

/** Fixed outcrops that make natural chokepoints outside the wall. */
export const ROCKS = tiles([
  [4, 3], [5, 3], [4, 4], [19, 3], [20, 3], [20, 4], [3, 14], [4, 14], [4, 15], [20, 14], [21, 14], [20, 15],
  [8, 1], [16, 17], [2, 6], [22, 12],
]);

/** Ammunition dumps inside the wall: +30% damage. */
export const AMPS = tiles([[9, 6], [15, 6], [9, 12], [15, 12]]);

export type StartKind = 'wall' | 'gate' | 'post';

/** The weak perimeter every run begins with: an 11 x 11 square, a three-tile gate per side, a post per corner. */
export const START: (Tile & { kind: StartKind })[] = (() => {
  const list: (Tile & { kind: StartKind })[] = [];
  const left = 7, right = 17, top = 4, bottom = 14;
  for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
    const sideways = col === left || col === right, endways = row === top || row === bottom;
    if (!sideways && !endways) continue;
    const gate = (endways && col >= 11 && col <= 13) || (sideways && row >= 8 && row <= 10);
    list.push({ col, row, kind: sideways && endways ? 'post' : gate ? 'gate' : 'wall' });
  }
  return list;
})();

const key = (col: number, row: number) => index(col, row);
const baseSet = new Set(BASE_TILES.map((t) => key(t.col, t.row)));
const rockSet = new Set(ROCKS.map((t) => key(t.col, t.row)));
const ampSet = new Set(AMPS.map((t) => key(t.col, t.row)));

export const isBase = (col: number, row: number): boolean => inside(col, row) && baseSet.has(key(col, row));
export const isRock = (col: number, row: number): boolean => inside(col, row) && rockSet.has(key(col, row));
export const isAmp = (col: number, row: number): boolean => inside(col, row) && ampSet.has(key(col, row));

/** Ground that could ever take a structure; what stands on it right now is the simulation's business. */
export function buildable(col: number, row: number): boolean {
  if (!inside(col, row) || isBase(col, row) || isRock(col, row)) return false;
  return SIDES.every((s) => Math.max(Math.abs(col - BURROWS[s].col), Math.abs(row - BURROWS[s].row)) > BURROW_CLEAR);
}

/** Inside the starting perimeter: the ground between the wall and the building. */
export const inYard = (x: number, z: number): boolean => Math.abs(x) < 4.5 && Math.abs(z) < 4.5;
