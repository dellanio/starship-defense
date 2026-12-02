import { FUNNEL, WALL } from './config.ts';

/** Where every tile of the field leads: the swarm reads this instead of following a lane. */

/** Cost of passing a structure with this much health left, in tiles of open ground. */
export const passCost = (hp: number): number => Math.max(2, 1 + (FUNNEL * hp) / WALL.hp);

export interface FlowField {
  /** Cost still to travel from each tile; Infinity where the goal cannot be reached. */
  dist: Float32Array;
  /** Index of the neighbour to walk to next; -1 on goals and unreachable tiles. */
  next: Int32Array;
}

const STEPS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/**
 * Dijkstra from the goals outwards. `cost` is paid for entering a tile (Infinity: never), `solid`
 * marks structures and rock: they are only entered head-on, and nothing squeezes diagonally past them.
 */
export function flowField(cols: number, cost: Float32Array, solid: Uint8Array, goals: number[]): FlowField {
  const count = cost.length, rows = count / cols;
  const dist = new Float32Array(count).fill(Infinity);
  const next = new Int32Array(count).fill(-1);
  const done = new Uint8Array(count);
  // A binary heap of [distance, tile].
  const heap: [number, number][] = [];
  const push = (d: number, tile: number) => {
    heap.push([d, tile]);
    for (let i = heap.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let low = i;
        for (const child of [i * 2 + 1, i * 2 + 2]) if (child < heap.length && heap[child][0] < heap[low][0]) low = child;
        if (low === i) break;
        [heap[low], heap[i]] = [heap[i], heap[low]];
        i = low;
      }
    }
    return top;
  };
  for (const goal of goals) { dist[goal] = 0; push(0, goal); }
  while (heap.length) {
    const [d, u] = pop();
    if (done[u]) continue;
    done[u] = 1;
    const ux = u % cols, uy = (u - ux) / cols;
    if (!Number.isFinite(cost[u])) continue;
    for (const [dx, dy, length] of STEPS) {
      const x = ux + dx, y = uy + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const v = y * cols + x;
      if (done[v] || !Number.isFinite(cost[v])) continue;
      if (dx && dy && (solid[u] || solid[v] || solid[uy * cols + x] || solid[y * cols + ux])) continue;
      // Walking from v to u means entering u.
      const total = d + cost[u] * length;
      if (total < dist[v]) { dist[v] = total; next[v] = u; push(total, v); }
    }
  }
  return { dist, next };
}
