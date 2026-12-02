import type { Side } from '../combat.ts';
import { BURROWS, BURROW_CLEAR, index, inside, isBase, type Tile } from './map.ts';
import { FREE_SIEGE_STAGE, type SiegeStage } from '../stage.ts';

/**
 * What differs from one siege stage to the next: the rocks, the ammunition dumps and which burrows exist.
 * The board, the command building and the starting perimeter are the same in every stage.
 */
export class SiegeMap {
  readonly burrows: Partial<Record<Side, Tile>> = {};
  readonly rockList: Tile[];
  readonly ampList: Tile[];
  private readonly rocks: Set<number>;
  private readonly amps: Set<number>;

  constructor(stage: Pick<SiegeStage, 'burrows' | 'rocks' | 'amps'>) {
    for (const side of stage.burrows) this.burrows[side] = BURROWS[side];
    this.rockList = stage.rocks.map(([col, row]) => ({ col, row }));
    this.ampList = stage.amps.map(([col, row]) => ({ col, row }));
    this.rocks = new Set(stage.rocks.map(([col, row]) => index(col, row)));
    this.amps = new Set(stage.amps.map(([col, row]) => index(col, row)));
  }

  isRock(col: number, row: number): boolean { return inside(col, row) && this.rocks.has(index(col, row)); }
  isAmp(col: number, row: number): boolean { return inside(col, row) && this.amps.has(index(col, row)); }

  /** Ground that could ever take a structure; what stands on it right now is the simulation's business. */
  buildable(col: number, row: number): boolean {
    if (!inside(col, row) || isBase(col, row) || this.isRock(col, row)) return false;
    return Object.values(this.burrows).every((b) => Math.max(Math.abs(col - b.col), Math.abs(row - b.row)) > BURROW_CLEAR);
  }
}

export const FREE_SIEGE_MAP = new SiegeMap(FREE_SIEGE_STAGE);

const made = new WeakMap<SiegeStage, SiegeMap>();

/** The map of a stage, made once: the free-play map for any stage that keeps its ground, else one map per stage. */
export function siegeMapFor(stage: SiegeStage): SiegeMap {
  if (stage === FREE_SIEGE_STAGE || (stage.burrows === FREE_SIEGE_STAGE.burrows && stage.rocks === FREE_SIEGE_STAGE.rocks && stage.amps === FREE_SIEGE_STAGE.amps)) return FREE_SIEGE_MAP;
  let map = made.get(stage);
  if (!map) { map = new SiegeMap(stage); made.set(stage, map); }
  return map;
}
