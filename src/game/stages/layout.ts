import type { LaneStage, LaneTerrain } from '../../sim/stage.ts';

/**
 * The ground of a lane phase drawn as text, one string per row of the 18 x 11 board:
 * `#` road, `X` wall (blocked), `o` pad, `H` high ground, `A` amp, `.` open ground that takes no tower.
 * The road is drawn only so the picture reads; it must match the waypoints (and the extra trails), and a mismatch throws.
 */
export function layout(rows: readonly string[], waypoints: [number, number][], sight: boolean, paths: [number, number][][] = []): Pick<LaneStage, 'amps' | 'blocked'> & { terrain: LaneTerrain } {
  if (rows.length !== 11 || rows.some((row) => row.length !== 18)) throw new Error('a lane layout is 11 rows of 18 tiles');
  const road = new Set<string>();
  for (const trail of [waypoints, ...paths]) for (let i = 0; i < trail.length - 1; i++) {
    const [c0, r0] = trail[i], [c1, r1] = trail[i + 1];
    const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
    for (let s = 0; s <= steps; s++) road.add(`${c0 + Math.sign(c1 - c0) * s},${r0 + Math.sign(r1 - r0) * s}`);
  }
  const amps: [number, number][] = [], blocked: [number, number][] = [], pads: [number, number][] = [], high: [number, number][] = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if ((ch === '#') !== road.has(`${c},${r}`)) throw new Error(`lane layout and waypoints disagree at ${c},${r}`);
    if (ch === 'X') blocked.push([c, r]);
    else if (ch === 'o') pads.push([c, r]);
    else if (ch === 'H') high.push([c, r]);
    else if (ch === 'A') amps.push([c, r]);
    else if (ch !== '#' && ch !== '.') throw new Error(`unknown lane layout tile "${ch}" at ${c},${r}`);
  }));
  return { amps, blocked, terrain: { pads, high, sight } };
}
