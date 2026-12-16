import type { LaneMap } from '../../sim/laneMap.ts';
import { BURROWS, COLS as SIEGE_COLS, ROWS as SIEGE_ROWS, tileX as siegeX, tileZ as siegeZ } from '../../sim/siege/map.ts';
import type { SiegeMap } from '../../sim/siege/siegeMap.ts';

/** Scenery placement shared by the campaign looks: seeded points that keep off the playing field. */

export interface Placed { x: number; z: number; yaw: number; scale: number }

/** Clear ground kept around the field, in tiles: nothing is placed this close to a playable tile. */
const MARGIN = 0.6;

/**
 * Whether a point is part of the game: true on the board (pads, road and every tile of the siege grid), around the lane's
 * burrow and base, and in front of each siege burrow. Lane tiles blocked by the stage stay free, for low scenery only.
 */
export function playable(layout: 'lane' | 'siege', map: LaneMap | SiegeMap): (x: number, z: number) => boolean {
  if (layout === 'lane') {
    const lane = map as LaneMap;
    const x0 = lane.tileX(0) - 0.5 - MARGIN, x1 = lane.tileX(lane.cols - 1) + 0.5 + MARGIN;
    const z0 = lane.tileZ(0) - 0.5 - MARGIN, z1 = lane.tileZ(lane.rows - 1) + 0.5 + MARGIN;
    const w = lane.waypoints, first = w[0], last = w[w.length - 1];
    const portal = { x: lane.tileX(0) - 0.75, z: lane.tileZ(first[1]) };
    const core = { x: lane.tileX(last[0]) + 0.75, z: lane.tileZ(last[1]) };
    return (x, z) => {
      if (Math.hypot(x - portal.x, z - portal.z) < 2.4 || Math.hypot(x - core.x, z - core.z) < 3.2) return true;
      if (x < x0 || x > x1 || z < z0 || z > z1) return false;
      const col = Math.round(x - lane.tileX(0)), row = Math.round(z - lane.tileZ(0));
      const inTile = Math.abs(x - lane.tileX(col)) < 0.5 - MARGIN * 0.5 && Math.abs(z - lane.tileZ(row)) < 0.5 - MARGIN * 0.5;
      return !(inTile && col >= 0 && row >= 0 && col < lane.cols && row < lane.rows && lane.tileType(col, row) === 'blocked');
    };
  }
  const siege = map as SiegeMap;
  const x0 = siegeX(0) - 0.5 - MARGIN, x1 = siegeX(SIEGE_COLS - 1) + 0.5 + MARGIN;
  const z0 = siegeZ(0) - 0.5 - MARGIN, z1 = siegeZ(SIEGE_ROWS - 1) + 0.5 + MARGIN;
  // Each burrow opens just beyond its edge of the board; its mouth and the ground in front of it stay clear.
  const mouths = Object.keys(siege.burrows).map((side) => {
    const t = BURROWS[side as keyof typeof BURROWS];
    const out = { N: [0, -1.5], S: [0, 1.5], E: [1.5, 0], W: [-1.5, 0] }[side as 'N' | 'S' | 'E' | 'W'];
    return { x: siegeX(t.col) + out[0], z: siegeZ(t.row) + out[1] };
  });
  return (x, z) => (x >= x0 && x <= x1 && z >= z0 && z <= z1) || mouths.some((m) => Math.hypot(x - m.x, z - m.z) < 3);
}

/** Up to `count` seeded points in `area`, none where `blocked` says so and none closer than `minGap` to another. */
export function scatter(opts: {
  rng: () => number; count: number; area: { x0: number; x1: number; z0: number; z1: number };
  blocked: (x: number, z: number) => boolean; minGap: number;
}): Placed[] {
  const { rng, count, area, blocked, minGap } = opts;
  const cell = Math.max(minGap, 0.05);
  const grid = new Map<string, Placed[]>();
  const key = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const out: Placed[] = [];
  for (let tries = 0; out.length < count && tries < count * 30; tries++) {
    const x = area.x0 + rng() * (area.x1 - area.x0), z = area.z0 + rng() * (area.z1 - area.z0);
    const yaw = rng() * Math.PI * 2, scale = 0.75 + rng() * 0.5;
    if (blocked(x, z)) continue;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let near = false;
    for (let dx = -1; dx <= 1 && !near; dx++) for (let dz = -1; dz <= 1 && !near; dz++) {
      for (const p of grid.get(`${cx + dx},${cz + dz}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < minGap) { near = true; break; }
    }
    if (near) continue;
    const p = { x, z, yaw, scale };
    out.push(p);
    const k = key(x, z);
    grid.set(k, [...(grid.get(k) ?? []), p]);
  }
  return out;
}
