import type { Side } from '../sim/combat.ts';
import type { EnemyKind } from '../sim/config.ts';
import { inYard } from '../sim/siege/map.ts';

/**
 * Where the siege camera should look. A pure decision: it reads the fight and never touches it.
 * Every tuning number of the automatic camera lives in FOCUS.
 */

export type FocusKind = 'base' | 'invasion' | 'queen' | 'side';

export interface FocusBug { x: number; z: number; kind: EnemyKind; attacking: boolean; atBase: boolean }

export interface FocusInput {
  /** Seconds, monotonic frame clock. */
  time: number;
  /** Between waves, or the run is over. */
  calm: boolean;
  bugs: readonly FocusBug[];
  /** Structures and towers still standing. */
  standing: readonly { x: number; z: number }[];
}

export interface Focus { kind: FocusKind; x: number; z: number; zoom: number; side: Side | null }

export const FOCUS = {
  weight: { skitter: 1, strider: 1, mite: 1, burrower: 1, stalker: 1, warden: 1, bulwark: 3, leviathan: 3, ram: 3, spitter: 1, bloater: 2, mender: 1, howler: 2 } as Record<EnemyKind, number>,
  /** Weight inside the starting yard (or biting the base) that counts as an invasion. */
  invasion: 3,
  /** Tiles from a standing piece within which the Queen takes the camera. */
  queenReach: 2,
  /** Tiles from a standing piece within which a bug adds pressure to its side. */
  reach: 2,
  /** Pressure to enter a side, how many times the second side, and the pressure below which it is dropped. */
  sideEnter: 8, sideRatio: 2, sideExit: 5,
  /** A challenger must have this many times the pressure of the side being watched. */
  switchRatio: 1.5,
  /** Seconds a target is kept before another may replace it. */
  hold: 4,
  zoom: { base: 1, invasion: 1.35, queen: 1.6, side: 1.8 },
} as const;

const SIDES: readonly Side[] = ['N', 'E', 'S', 'W'];
const BASE: Focus = { kind: 'base', x: 0, z: 0, zoom: FOCUS.zoom.base, side: null };

const sideOf = (x: number, z: number): Side => (Math.abs(x) >= Math.abs(z) ? (x > 0 ? 'E' : 'W') : (z > 0 ? 'S' : 'N'));
const near = (p: { x: number; z: number }, x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) <= r;
const loose = (b: FocusBug) => !inYard(b.x, b.z) && !b.atBase;

function pressing(input: FocusInput, b: FocusBug): boolean {
  return loose(b) && (b.attacking || input.standing.some((p) => near(p, b.x, b.z, FOCUS.reach)));
}

export function sidePressure(input: FocusInput): Record<Side, number> {
  const out: Record<Side, number> = { N: 0, E: 0, S: 0, W: 0 };
  for (const b of input.bugs) if (pressing(input, b)) out[sideOf(b.x, b.z)] += FOCUS.weight[b.kind];
  return out;
}

function invaders(input: FocusInput): FocusBug[] {
  return input.bugs.filter((b) => inYard(b.x, b.z) || b.atBase);
}

function centroid(points: readonly { x: number; z: number }[], weights?: readonly number[]): { x: number; z: number } {
  let x = 0, z = 0, total = 0;
  points.forEach((p, i) => { const w = weights?.[i] ?? 1; x += p.x * w; z += p.z * w; total += w; });
  return total > 0 ? { x: x / total, z: z / total } : { x: 0, z: 0 };
}

/** The bugs pressing a side and the pieces they threaten, each counted once. */
export function sideCenter(input: FocusInput, side: Side): { x: number; z: number } { return sideTarget(input, side); }

function sideTarget(input: FocusInput, side: Side): { x: number; z: number } {
  const bugs = input.bugs.filter((b) => pressing(input, b) && sideOf(b.x, b.z) === side);
  const pieces = input.standing.filter((p) => bugs.some((b) => near(p, b.x, b.z, FOCUS.reach)));
  return centroid([...bugs, ...pieces]);
}

export class FocusPlanner {
  private current: Focus = BASE;
  private since = 0;

  reset(): void { this.current = BASE; this.since = 0; }

  decide(input: FocusInput): Focus {
    if (input.calm) { this.adopt(BASE, input.time); return this.current; }

    const hostile = invaders(input);
    const weight = hostile.reduce((sum, b) => sum + FOCUS.weight[b.kind], 0);
    // Once an invasion is on, it lasts while anyone is still inside: a bug stepping in and out of the yard
    // must not flip the camera between the invaders and the rest every few frames.
    const lingering = this.current.kind === 'invasion' && weight >= 1;
    if (weight >= FOCUS.invasion || lingering) {
      const where = centroid(hostile, hostile.map((b) => FOCUS.weight[b.kind]));
      this.adopt({ kind: 'invasion', ...where, zoom: FOCUS.zoom.invasion, side: null }, input.time);
      return this.current;
    }

    const wanted = this.candidate(input);
    const same = wanted.kind === this.current.kind && wanted.side === this.current.side;
    if (same) this.current = wanted;
    // The resting base view is not a target worth holding: anything that qualifies takes over from it at once.
    else if (this.current.kind === 'base' || input.time - this.since >= FOCUS.hold) this.adopt(wanted, input.time);
    return this.current;
  }

  private adopt(focus: Focus, time: number): void {
    if (focus.kind !== this.current.kind || focus.side !== this.current.side) this.since = time;
    this.current = focus;
  }

  private candidate(input: FocusInput): Focus {
    const queen = input.bugs.find((b) => b.kind === 'leviathan' && input.standing.some((p) => near(p, b.x, b.z, FOCUS.queenReach)));
    if (queen) return { kind: 'queen', x: queen.x, z: queen.z, zoom: FOCUS.zoom.queen, side: null };

    const pressure = sidePressure(input);
    const ranked = [...SIDES].sort((a, b) => pressure[b] - pressure[a]);
    const watched = this.current.kind === 'side' ? this.current.side : null;
    let pick: Side | null = null;
    if (watched) {
      // Keep the watched side while it still matters. A challenger takes over only with a clear margin,
      // so two sides of nearly equal pressure never make the camera swing back and forth.
      const challenger = ranked.find((s) => s !== watched);
      if (challenger && pressure[challenger] >= FOCUS.sideEnter && pressure[challenger] >= FOCUS.switchRatio * pressure[watched]) pick = challenger;
      else if (pressure[watched] >= FOCUS.sideExit) pick = watched;
    } else {
      const [first, second] = ranked;
      if (pressure[first] >= FOCUS.sideEnter && pressure[first] >= FOCUS.sideRatio * pressure[second]) pick = first;
    }
    if (!pick) return BASE;
    return { kind: 'side', ...sideTarget(input, pick), zoom: FOCUS.zoom.side, side: pick };
  }
}
