import { FREE_LANE_STAGE, type LaneStage } from './stage.ts';

export type TileType = 'pad' | 'path' | 'amp' | 'blocked';
export interface PathPoint { x: number; z: number; d: number }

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
  private readonly pathTiles = new Set<string>();
  private readonly ampSet: Set<string>;
  private readonly blockedSet: Set<string>;

  constructor(stage: Pick<LaneStage, 'waypoints' | 'amps' | 'blocked'>) {
    const waypoints = stage.waypoints;
    this.waypoints = waypoints;
    this.amps = stage.amps;
    this.blocked = stage.blocked;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const [c0, r0] = waypoints[i];
      const [c1, r1] = waypoints[i + 1];
      const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
      for (let s = 0; s <= steps; s++) this.pathTiles.add(key(c0 + Math.sign(c1 - c0) * s, r0 + Math.sign(r1 - r0) * s));
    }
    this.ampSet = new Set(stage.amps.map(([c, r]) => key(c, r)));
    this.blockedSet = new Set(stage.blocked.map(([c, r]) => key(c, r)));

    // World-space polyline with rounded corners and cumulative distance.
    const pts: { x: number; z: number }[] = [];
    const w = waypoints.map(([c, r]) => ({ x: this.tileX(c), z: this.tileZ(r) }));
    const radius = 0.55;
    pts.push({ x: w[0].x - 0.6, z: w[0].z });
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
    this.path = pts.map((p, i) => {
      if (i > 0) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      return { x: p.x, z: p.z, d };
    });
    this.pathLength = this.path[this.path.length - 1].d;
  }

  tileX(col: number): number { return col - (COLS - 1) / 2; }
  tileZ(row: number): number { return row - (ROWS - 1) / 2; }

  tileType(col: number, row: number): TileType | null {
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return null;
    const k = key(col, row);
    if (this.pathTiles.has(k)) return 'path';
    if (this.blockedSet.has(k)) return 'blocked';
    if (this.ampSet.has(k)) return 'amp';
    return 'pad';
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

  samplePath(distance: number, out: { x: number; z: number; dx: number; dz: number }): void {
    const path = this.path;
    let lo = 0, hi = path.length - 1;
    const d = Math.max(0, Math.min(this.pathLength, distance));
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
}

export const FREE_LANE_MAP = new LaneMap(FREE_LANE_STAGE);

const made = new WeakMap<LaneStage, LaneMap>();

/** The map of a stage, made once: the free-play map for any stage that keeps its ground, else one map per stage. */
export function laneMapFor(stage: LaneStage): LaneMap {
  if (stage === FREE_LANE_STAGE || (stage.waypoints === FREE_LANE_STAGE.waypoints && stage.amps === FREE_LANE_STAGE.amps && stage.blocked === FREE_LANE_STAGE.blocked)) return FREE_LANE_MAP;
  let map = made.get(stage);
  if (!map) { map = new LaneMap(stage); made.set(stage, map); }
  return map;
}
