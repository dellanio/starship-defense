import { TERRAIN } from './dynamics.ts';
import { FREE_LANE_STAGE, type LaneStage } from './stage.ts';

export type TileType = 'pad' | 'path' | 'amp' | 'blocked' | 'ground' | 'high';
export interface PathPoint { x: number; z: number; d: number }

/**
 * One road from an entry to the base. Route 0 is the main trail; every other route is an extra trail of the stage (`LaneStage.paths`) followed by the
 * main trail's rest from the corner where it joins it. `merge` is how far along this route that corner lies (0 for the main trail).
 */
export interface Route {
  readonly waypoints: [number, number][];
  readonly path: PathPoint[];
  readonly length: number;
  readonly merge: number;
  samplePath(distance: number, out: { x: number; z: number; dx: number; dz: number }): void;
}

const COLS = 18;
const ROWS = 11;
const key = (c: number, r: number) => `${c},${r}`;

/** The lane field of one stage: which tiles are pads or path, and the world-space route the bugs walk. */
export class LaneMap {
  readonly cols = COLS;
  readonly rows = ROWS;
  readonly path: PathPoint[];
  readonly pathLength: number;
  readonly waypoints: [number, number][];
  readonly amps: [number, number][];
  readonly blocked: [number, number][];
  /** Every road of the stage: the main trail first, then each extra trail joined to the main one's rest. */
  readonly routes: Route[];
  private readonly pathTiles = new Set<string>();
  private readonly ampSet: Set<string>;
  private readonly blockedSet: Set<string>;
  /** Marked pads and high ground of a stage with terrain (null without: every free tile is a pad). */
  private readonly padSet: Set<string> | null;
  private readonly highSet: Set<string>;
  /** Whether the blocked tiles stop direct fire. */
  readonly walls: boolean;
  readonly high: [number, number][];
  /** What each tile sees, worked out the first time a gun stands on it: one flag per half-tile cell of the board. */
  private readonly sightFrom = new Map<string, Uint8Array>();

  readonly cover: [number, number][];
  readonly ice: [number, number][];
  readonly vents: [number, number][];
  private readonly coverSet: Set<string>;
  private readonly iceSet: Set<string>;
  /** The index in `routes` of the flight off the road (LaneStage.air), -1 without one. */
  readonly airRoute: number;

  constructor(stage: Pick<LaneStage, 'waypoints' | 'amps' | 'blocked' | 'paths' | 'terrain' | 'cover' | 'ice' | 'air' | 'vents'>) {
    const waypoints = stage.waypoints;
    this.waypoints = waypoints;
    this.amps = stage.amps;
    this.blocked = stage.blocked;
    this.ampSet = new Set(stage.amps.map(([c, r]) => key(c, r)));
    this.blockedSet = new Set(stage.blocked.map(([c, r]) => key(c, r)));
    this.padSet = stage.terrain ? new Set(stage.terrain.pads.map(([c, r]) => key(c, r))) : null;
    this.high = stage.terrain?.high ?? [];
    this.highSet = new Set(this.high.map(([c, r]) => key(c, r)));
    this.walls = !!stage.terrain?.sight;
    this.cover = stage.cover ?? [];
    this.ice = stage.ice ?? [];
    this.vents = stage.vents ?? [];
    this.coverSet = new Set(this.cover.map(([c, r]) => key(c, r)));
    this.iceSet = new Set(this.ice.map(([c, r]) => key(c, r)));
    this.markTiles(waypoints);
    this.path = this.polyline(waypoints);
    this.pathLength = this.path[this.path.length - 1].d;
    this.routes = [this.route(waypoints, this.path, 0)];
    for (const trail of stage.paths ?? []) {
      // An extra trail ends on a corner of the main one; from there it is the main trail's road.
      const end = trail[trail.length - 1];
      const at = waypoints.findIndex(([c, r]) => c === end[0] && r === end[1]);
      if (at <= 0 || at >= waypoints.length - 1) throw new Error(`lane trail must end on an inner corner of the main trail, not at ${end}`);
      this.markTiles(trail);
      const whole = [...trail, ...waypoints.slice(at + 1)];
      const path = this.polyline(whole);
      // The corner where it joins is its trail's last waypoint: the middle of that rounded turn.
      const merge = path[1 + (trail.length - 2) * 9 + 4].d;
      this.routes.push(this.route(whole, path, merge));
    }
    // The flight is no road: it marks no tile, and nothing of it counts as road to cover (merge 0).
    this.airRoute = stage.air ? this.routes.length : -1;
    if (stage.air) this.routes.push(this.route(stage.air, this.polyline(stage.air), 0));
  }

  /** The tile under a point; a point just off the board (a road starts a little before its first tile) counts as the tile at the edge. */
  private tileKey(x: number, z: number): string {
    return key(Math.max(0, Math.min(COLS - 1, Math.round(x - this.tileX(0)))), Math.max(0, Math.min(ROWS - 1, Math.round(z - this.tileZ(0)))));
  }
  /** Whether a point of the field lies under a roof. */
  covered(x: number, z: number): boolean { return this.coverSet.size > 0 && this.coverSet.has(this.tileKey(x, z)); }
  /** Whether a point of the field lies on ice. */
  onIce(x: number, z: number): boolean { return this.iceSet.size > 0 && this.iceSet.has(this.tileKey(x, z)); }
  /** The vent that burns during a wave (its index in `vents`), -1 when none does. */
  ventOn(wave: number): number {
    return this.vents.length && wave > 0 && wave % TERRAIN.ventEvery === 0 ? (wave / TERRAIN.ventEvery - 1) % this.vents.length : -1;
  }
  /** Whether a point of the field is within a vent's reach. */
  nearVent(vent: number, x: number, z: number): boolean {
    const v = this.vents[vent];
    return !!v && Math.hypot(this.tileX(v[0]) - x, this.tileZ(v[1]) - z) <= TERRAIN.ventReach;
  }

  private markTiles(waypoints: [number, number][]): void {
    for (let i = 0; i < waypoints.length - 1; i++) {
      const [c0, r0] = waypoints[i];
      const [c1, r1] = waypoints[i + 1];
      const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
      for (let s = 0; s <= steps; s++) this.pathTiles.add(key(c0 + Math.sign(c1 - c0) * s, r0 + Math.sign(r1 - r0) * s));
    }
  }

  private route(waypoints: [number, number][], path: PathPoint[], merge: number): Route {
    const length = path[path.length - 1].d;
    return { waypoints, path, length, merge, samplePath: (distance, out) => sample(path, length, distance, out) };
  }

  /** World-space polyline with rounded corners and cumulative distance. */
  private polyline(waypoints: [number, number][]): PathPoint[] {
    const pts: { x: number; z: number }[] = [];
    const w = waypoints.map(([c, r]) => ({ x: this.tileX(c), z: this.tileZ(r) }));
    const radius = 0.55;
    // The road starts a little before its first tile, on the line of its first stretch.
    const lead = Math.hypot(w[1].x - w[0].x, w[1].z - w[0].z);
    pts.push({ x: w[0].x - ((w[1].x - w[0].x) / lead) * 0.6, z: w[0].z - ((w[1].z - w[0].z) / lead) * 0.6 });
    for (let i = 1; i < w.length - 1; i++) {
      const a = w[i - 1], b = w[i], c = w[i + 1];
      const inLen = Math.hypot(b.x - a.x, b.z - a.z);
      const outLen = Math.hypot(c.x - b.x, c.z - b.z);
      const p0 = { x: b.x - ((b.x - a.x) / inLen) * radius, z: b.z - ((b.z - a.z) / inLen) * radius };
      const p2 = { x: b.x + ((c.x - b.x) / outLen) * radius, z: b.z + ((c.z - b.z) / outLen) * radius };
      for (let s = 0; s <= 8; s++) {
        const t = s / 8, u = 1 - t;
        pts.push({ x: u * u * p0.x + 2 * u * t * b.x + t * t * p2.x, z: u * u * p0.z + 2 * u * t * b.z + t * t * p2.z });
      }
    }
    pts.push(w[w.length - 1]);
    let d = 0;
    return pts.map((p, i) => {
      if (i > 0) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      return { x: p.x, z: p.z, d };
    });
  }

  tileX(col: number): number { return col - (COLS - 1) / 2; }
  tileZ(row: number): number { return row - (ROWS - 1) / 2; }

  tileType(col: number, row: number): TileType | null {
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return null;
    const k = key(col, row);
    if (this.pathTiles.has(k)) return 'path';
    if (this.blockedSet.has(k)) return 'blocked';
    if (this.ampSet.has(k)) return 'amp';
    if (this.highSet.has(k)) return 'high';
    return !this.padSet || this.padSet.has(k) ? 'pad' : 'ground';
  }

  /**
   * Whether a gun on this tile has a clear line to a point of the field: no wall (blocked tile) between them. Always true where the stage has
   * no walls, and from high ground, which looks over them. Read from a grid of half-tile cells, so a point counts as its cell's centre.
   */
  sees(col: number, row: number, x: number, z: number): boolean {
    if (!this.walls) return true;
    const k = key(col, row);
    if (this.highSet.has(k)) return true;
    let cells = this.sightFrom.get(k);
    if (!cells) {
      cells = new Uint8Array(COLS * 2 * ROWS * 2);
      const ox = this.tileX(col), oz = this.tileZ(row);
      for (let j = 0; j < ROWS * 2; j++) for (let i = 0; i < COLS * 2; i++) {
        const tx = this.tileX(0) - 0.25 + i * 0.5, tz = this.tileZ(0) - 0.25 + j * 0.5;
        const steps = Math.max(1, Math.ceil(Math.hypot(tx - ox, tz - oz) / 0.1));
        let clear = 1;
        for (let s = 1; s < steps && clear; s++) {
          const c = Math.round(ox + ((tx - ox) * s) / steps - this.tileX(0)), r = Math.round(oz + ((tz - oz) * s) / steps - this.tileZ(0));
          if (this.blockedSet.has(key(c, r))) clear = 0;
        }
        cells[j * COLS * 2 + i] = clear;
      }
      this.sightFrom.set(k, cells);
    }
    const i = Math.max(0, Math.min(COLS * 2 - 1, Math.floor((x - this.tileX(0) + 0.5) * 2)));
    const j = Math.max(0, Math.min(ROWS * 2 - 1, Math.floor((z - this.tileZ(0) + 0.5) * 2)));
    return cells[j * COLS * 2 + i] === 1;
  }

  /** Where each corner of the route lies: the path distance and the position at the middle of its rounded turn. */
  bends(): { distance: number; x: number; z: number }[] {
    const list: { distance: number; x: number; z: number }[] = [];
    // Every interior waypoint added nine points to the polyline after the first one; its corner is the fifth of them.
    for (let i = 1; i < this.waypoints.length - 1; i++) {
      const p = this.path[1 + (i - 1) * 9 + 4];
      list.push({ distance: p.d, x: p.x, z: p.z });
    }
    return list;
  }

  /**
   * The road on the board, each stretch once: the main trail whole, then each extra trail up to where it joins (its points past the merge are the
   * main trail's). What a pad can cover is measured over these, so a shared stretch is not counted twice.
   */
  get roads(): PathPoint[][] {
    return this.routes.filter((_, i) => i !== this.airRoute).map((r, i) => (i === 0 ? r.path : r.path.filter((p) => p.d <= r.merge + 1e-9)));
  }

  /** A point on the main trail. */
  samplePath(distance: number, out: { x: number; z: number; dx: number; dz: number }): void {
    sample(this.path, this.pathLength, distance, out);
  }
}

function sample(path: PathPoint[], length: number, distance: number, out: { x: number; z: number; dx: number; dz: number }): void {
  let lo = 0, hi = path.length - 1;
  const d = Math.max(0, Math.min(length, distance));
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].d <= d) lo = mid; else hi = mid;
  }
  const a = path[lo], b = path[hi];
  const span = b.d - a.d || 1;
  const t = (d - a.d) / span;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.dx = (b.x - a.x) / span;
  out.dz = (b.z - a.z) / span;
}

export const FREE_LANE_MAP = new LaneMap(FREE_LANE_STAGE);

const made = new WeakMap<LaneStage, LaneMap>();

/** The map of a stage, made once: the free-play map for any stage that keeps its ground, else one map per stage. */
export function laneMapFor(stage: LaneStage): LaneMap {
  if (stage === FREE_LANE_STAGE || (stage.waypoints === FREE_LANE_STAGE.waypoints && stage.amps === FREE_LANE_STAGE.amps && stage.blocked === FREE_LANE_STAGE.blocked && !stage.paths && !stage.terrain && !stage.cover && !stage.ice && !stage.air && !stage.vents)) return FREE_LANE_MAP;
  let map = made.get(stage);
  if (!map) { map = new LaneMap(stage); made.set(stage, map); }
  return map;
}
