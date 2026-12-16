import type { Side } from '../combat.ts';
import { BURROWS, BURROW_CLEAR, COLS, ROWS, index, inside, isBase, type Tile } from './map.ts';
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

  readonly acidList: Tile[];
  readonly mudList: Tile[];
  readonly barrenList: Tile[];
  private readonly acid: Set<number>;
  private readonly mud: Set<number>;
  private readonly barren: Set<number>;

  private readonly tall: Set<number>;
  readonly tallList: Tile[];
  /** Where the stage's second thing to defend stands, null where there is none. */
  readonly outpost: Tile | null;

  constructor(stage: Pick<SiegeStage, 'burrows' | 'rocks' | 'amps' | 'ground'>) {
    this.tallList = (stage.ground?.tall ?? []).map(([col, row]) => ({ col, row }));
    this.tall = new Set(this.tallList.map((t) => index(t.col, t.row)));
    this.outpost = stage.ground?.outpost ? { col: stage.ground.outpost.tile[0], row: stage.ground.outpost.tile[1] } : null;
    const list = (tiles: [number, number][] | undefined): Tile[] => (tiles ?? []).map(([col, row]) => ({ col, row }));
    this.acidList = list(stage.ground?.acid);
    this.mudList = list(stage.ground?.mud);
    this.barrenList = list(stage.ground?.barren);
    this.acid = new Set(this.acidList.map((t) => index(t.col, t.row)));
    this.mud = new Set(this.mudList.map((t) => index(t.col, t.row)));
    this.barren = new Set(this.barrenList.map((t) => index(t.col, t.row)));
    for (const side of stage.burrows) this.burrows[side] = BURROWS[side];
    this.rockList = stage.rocks.map(([col, row]) => ({ col, row }));
    this.ampList = stage.amps.map(([col, row]) => ({ col, row }));
    this.rocks = new Set(stage.rocks.map(([col, row]) => index(col, row)));
    this.amps = new Set(stage.amps.map(([col, row]) => index(col, row)));
  }

  isRock(col: number, row: number): boolean { return inside(col, row) && this.rocks.has(index(col, row)); }
  isAmp(col: number, row: number): boolean { return inside(col, row) && this.amps.has(index(col, row)); }
  isAcid(col: number, row: number): boolean { return this.acid.size > 0 && inside(col, row) && this.acid.has(index(col, row)); }
  isMud(col: number, row: number): boolean { return this.mud.size > 0 && inside(col, row) && this.mud.has(index(col, row)); }
  isBarren(col: number, row: number): boolean { return this.barren.size > 0 && inside(col, row) && this.barren.has(index(col, row)); }

  get walled(): boolean { return this.tall.size > 0; }
  isTall(col: number, row: number): boolean { return this.tall.size > 0 && inside(col, row) && this.tall.has(index(col, row)); }

  /** Whether a straight line between two points clears every tall rock; sampled every quarter tile. */
  sees(x0: number, z0: number, x1: number, z1: number): boolean {
    if (!this.tall.size) return true;
    const dx = x1 - x0, dz = z1 - z0, steps = Math.ceil(Math.hypot(dx, dz) * 4);
    for (let i = 1; i < steps; i++) {
      const x = x0 + (dx * i) / steps, z = z0 + (dz * i) / steps;
      if (this.tall.has(index(Math.round(x + (COLS - 1) / 2), Math.round(z + (ROWS - 1) / 2)))) return false;
    }
    return true;
  }

  /** Ground that could ever take a structure; what stands on it right now is the simulation's business. */
  buildable(col: number, row: number): boolean {
    if (!inside(col, row) || isBase(col, row) || this.isRock(col, row) || this.isAcid(col, row) || this.isBarren(col, row)) return false;
    if (this.outpost && this.outpost.col === col && this.outpost.row === row) return false;
    return Object.values(this.burrows).every((b) => Math.max(Math.abs(col - b.col), Math.abs(row - b.row)) > BURROW_CLEAR);
  }
}

export const FREE_SIEGE_MAP = new SiegeMap(FREE_SIEGE_STAGE);

const made = new WeakMap<SiegeStage, SiegeMap>();

/** The map of a stage, made once: the free-play map for any stage that keeps its ground, else one map per stage. */
export function siegeMapFor(stage: SiegeStage): SiegeMap {
  if (stage === FREE_SIEGE_STAGE || (stage.burrows === FREE_SIEGE_STAGE.burrows && stage.rocks === FREE_SIEGE_STAGE.rocks && stage.amps === FREE_SIEGE_STAGE.amps && !stage.ground)) return FREE_SIEGE_MAP;
  let map = made.get(stage);
  if (!map) { map = new SiegeMap(stage); made.set(stage, map); }
  return map;
}
