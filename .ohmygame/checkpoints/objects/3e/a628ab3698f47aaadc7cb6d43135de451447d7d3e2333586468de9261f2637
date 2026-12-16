import { LANE_BOARD, type Board } from './board.ts';

/** The shape of the desert: flat where the game happens, dunes beyond. Pure math, shared by scenery and camera. */

function hash(x: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Smooth value noise in 0..1. */
export function noise2(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Distance beyond the flat ground; zero on it. */
export const outside = (x: number, z: number, board: Board = LANE_BOARD): number =>
  Math.hypot(Math.max(0, Math.abs(x) - board.flatX), Math.max(0, Math.abs(z) - board.flatZ));

export function groundHeight(x: number, z: number, board: Board = LANE_BOARD): number {
  const d = outside(x, z, board);
  if (d <= 0) return 0;
  // Long dunes lie across the wind, with smaller humps on top and higher ground far away.
  const dunes = noise2(x * 0.11 + 3.1, z * 0.19 + 8.7);
  const humps = noise2(x * 0.43 + 17.3, z * 0.37 + 2.9);
  const ridges = noise2(x * 0.065 + 41, z * 0.065 + 11);
  return smoothstep(0, 7, d) * (0.35 + 2.3 * dunes + 0.5 * humps) + smoothstep(11, 32, d) * 2.6 * ridges;
}

/** Keeps a camera position from sinking into the sand. */
export function liftAboveGround(position: { x: number; y: number; z: number }, board: Board = LANE_BOARD): void {
  position.y = Math.max(position.y, groundHeight(position.x, position.z, board) + 0.5);
}
