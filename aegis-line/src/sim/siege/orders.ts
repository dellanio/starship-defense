import type { Enemy, Side } from '../combat.ts';
import { ENEMIES } from '../config.ts';
import { SOLDIER } from './config.ts';
import { SIDES, colAt, inYard, rowAt, tileX, tileZ, type Tile } from './map.ts';
import type { SiegeSim } from './siege.ts';
import type { Soldier } from './soldiers.ts';

/**
 * Where each soldier goes, in order of urgency: whatever is biting the base, whatever got into the yard, then the
 * most pressed side — met outside while the swarm is still coming, from the top of its wall once it arrives.
 */

export { inYard };

export const sideAt = (x: number, z: number): Side => (Math.abs(x) > Math.abs(z) ? (x > 0 ? 'E' : 'W') : z > 0 ? 'S' : 'N');

/** Tiles from the outer face of the starting wall; negative on it or inside. */
const wallGap = (x: number, z: number): number => Math.max(Math.abs(x), Math.abs(z)) - 5.5;
const outside = (s: Soldier): boolean => s.stance === 'ground' && wallGap(s.x, s.z) > 0;

const spots = (list: [number, number][]): Tile[] => list.map(([col, row]) => ({ col, row }));
/** Where they stand outside each gate, one to a tile, the middle first. */
const SORTIE: Record<Side, Tile[]> = {
  N: spots([[12, 2], [11, 2], [13, 2], [10, 2]]),
  E: spots([[19, 9], [19, 8], [19, 10], [19, 7]]),
  S: spots([[12, 16], [13, 16], [11, 16], [14, 16]]),
  W: spots([[5, 9], [5, 10], [5, 8], [5, 11]]),
};
/** Where they wait, or fire from the yard, behind each gate. */
const BEHIND: Record<Side, Tile[]> = {
  N: spots([[12, 5], [11, 5], [13, 5], [10, 5]]),
  E: spots([[16, 9], [16, 8], [16, 10], [16, 11]]),
  S: spots([[12, 13], [13, 13], [11, 13], [14, 13]]),
  W: spots([[8, 9], [8, 10], [8, 8], [8, 7]]),
};

/** Whether a colleague is already standing there or on the way. */
const claimed = (sim: SiegeSim, s: Soldier, t: Tile): boolean => sim.squad.soldiers.some((o) => o !== s && o.stance !== 'down'
  && o.order.kind === 'ground' && o.order.tile.col === t.col && o.order.tile.row === t.row);

const ground = (tile: Tile) => ({ kind: 'ground' as const, tile });
const nearest = (s: Soldier, bugs: Enemy[]): Enemy => bugs.reduce((a, b) => (Math.hypot(a.x - s.x, a.z - s.z) <= Math.hypot(b.x - s.x, b.z - s.z) ? a : b));
const covered = (bugs: Enemy[], tile: Tile): number => bugs.reduce((n, e) => n
  + (Math.hypot(e.x - tileX(tile.col), e.z - tileZ(tile.row)) <= SOLDIER.wallRange + ENEMIES[e.kind].radius * 0.5 ? 1 : 0), 0);

/** Gets within reach of a bug that is inside the wall or at the building. */
function engage(sim: SiegeSim, s: Soldier, target: Enemy): void {
  const gap = (x: number, z: number) => Math.hypot(target.x - x, target.z - z);
  if (s.stance !== 'ground' && s.perch) {
    if (gap(tileX(s.perch.col), tileZ(s.perch.row)) <= SOLDIER.wallRange) { sim.squad.order(s, { kind: 'wall', tile: s.perch }); return; }
  } else if (inYard(s.x, s.z) && gap(s.x, s.z) <= SOLDIER.range - 0.2 && !claimed(sim, s, { col: colAt(s.x), row: rowAt(s.z) })) {
    sim.squad.order(s, ground({ col: colAt(s.x), row: rowAt(s.z) }));
    return;
  }
  let best: Tile | null = null, walk = Infinity;
  for (let row = 5; row <= 13; row++) for (let col = 8; col <= 16; col++) {
    const x = tileX(col), z = tileZ(row);
    if (gap(x, z) > SOLDIER.range - 0.5 || !sim.squad.open({ col, row }) || claimed(sim, s, { col, row })) continue;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < walk) { best = { col, row }; walk = d; }
  }
  if (best) sim.squad.order(s, ground(best));
}

/** The wall tile of this side that covers the most bugs, free for him to climb. */
function wallFor(sim: SiegeSim, s: Soldier, side: Side, bugs: Enemy[]): Tile | null {
  const squad = sim.squad;
  const taken = (col: number, row: number) => squad.soldiers.some((o) => o !== s && o.stance !== 'down'
    && ((o.perch?.col === col && o.perch.row === row) || (o.order.kind === 'wall' && o.order.tile.col === col && o.order.tile.row === row)));
  let best: Tile | null = null, bestScore = -Infinity, held: Tile | null = null, heldCount = 0, most = 0;
  for (const piece of sim.structures) {
    if (piece.kind !== 'wall' || sideAt(piece.x, piece.z) !== side) continue;
    const tile = { col: piece.col, row: piece.row };
    // Only walls climbed from the yard: he never goes out to man a stray one.
    const foot = squad.footOf(tile);
    if (!foot || !inYard(tileX(foot.col), tileZ(foot.row)) || taken(tile.col, tile.row)) continue;
    const count = covered(bugs, tile);
    const near = bugs.reduce((d, e) => Math.min(d, Math.hypot(e.x - piece.x, e.z - piece.z)), Infinity);
    const score = count * 100 - near - Math.hypot(piece.x - s.x, piece.z - s.z) * 0.1;
    if (score > bestScore) { best = tile; bestScore = score; }
    most = Math.max(most, count);
    if (s.order.kind === 'wall' && s.order.tile.col === tile.col && s.order.tile.row === tile.row) { held = tile; heldCount = count; }
  }
  // He does not climb down for a slightly better view.
  return held && heldCount > 0 && heldCount * SOLDIER.switchRatio >= most ? held : best;
}

export function decide(sim: SiegeSim, dt: number): void {
  const squad = sim.squad;
  const alive = sim.enemies.filter((e) => e.alive);
  const biters = alive.filter((e) => e.attacking && sim.atBase(e));
  const intruders = alive.filter((e) => inYard(e.x, e.z));
  const pressing: Record<Side, Enemy[]> = { N: [], E: [], S: [], W: [] };
  for (const e of alive) {
    if (e.kind !== 'warden' && !inYard(e.x, e.z) && wallGap(e.x, e.z) <= SOLDIER.threatReach) pressing[sideAt(e.x, e.z)].push(e);
  }

  squad.soldiers.forEach((s) => {
    if (s.stance === 'down') { s.think = 0; s.side = null; return; }
    s.think -= dt;
    // Falling back cannot wait for the next look around, and neither can the building.
    if (!s.holding && s.side && outside(s) && alive.some((e) => e.kind !== 'warden' && Math.hypot(e.x - s.x, e.z - s.z) < SOLDIER.retreat)) {
      s.holding = true;
      s.think = 0;
    }
    if (biters.length && s.duty !== 'base') s.think = 0;
    if (s.think > 0) return;
    s.think = SOLDIER.rethink;

    if (biters.length || intruders.length) {
      s.duty = biters.length ? 'base' : 'yard';
      s.side = null;
      s.holding = false;
      engage(sim, s, nearest(s, biters.length ? biters : intruders));
      return;
    }

    // Each colleague already headed for a side shares its load.
    const score = (side: Side) => pressing[side].length / (1 + squad.soldiers.filter((o) => o !== s && o.side === side).length);
    let side = SIDES.reduce((a, b) => (score(b) > score(a) ? b : a));
    if (s.side && pressing[s.side].length && score(side) < score(s.side) * SOLDIER.switchRatio) side = s.side;
    if (!pressing[side].length) {
      s.duty = 'wait';
      s.side = null;
      s.holding = false;
      const first = sim.stage.waves[Math.max(0, sim.wave - 1)]?.reduce((a, b) => (b.delay < a.delay ? b : a)).side ?? 'N';
      squad.order(s, ground(BEHIND[first].find((t) => !claimed(sim, s, t) && squad.open(t)) ?? BEHIND[first][0]));
      return;
    }
    if (side !== s.side) s.holding = false;
    s.duty = 'side';
    s.side = side;

    const bugs = pressing[side];
    // Once the swarm is at that stretch of wall, the wall is where he stays until the side is quiet.
    if (bugs.some((e) => wallGap(e.x, e.z) <= SOLDIER.wallAlarm)) s.holding = true;
    const post = s.holding ? undefined : SORTIE[side].find((t) => !claimed(sim, s, t) && squad.canReach(s, t));
    if (post) { squad.order(s, ground(post)); return; }
    const wall = wallFor(sim, s, side, bugs);
    if (wall) { squad.order(s, { kind: 'wall', tile: wall }); return; }
    const behind = BEHIND[side].find((t) => !claimed(sim, s, t) && squad.open(t)) ?? BEHIND[side][0];
    squad.order(s, ground(behind));
    if (!bugs.some((e) => Math.hypot(e.x - tileX(behind.col), e.z - tileZ(behind.row)) <= SOLDIER.range)) engage(sim, s, nearest(s, bugs));
  });
}
