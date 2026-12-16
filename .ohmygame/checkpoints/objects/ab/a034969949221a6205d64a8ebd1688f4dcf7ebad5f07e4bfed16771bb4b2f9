import { expect, test } from '@playwright/test';
import { LaneMap, FREE_LANE_MAP } from '../src/sim/laneMap.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';

/**
 * Plan Task K2.12, the ground: a lane stage may have more than one trail (phase 7, two roads up the plateau). `paths` lists the extra trails, each
 * from its own entry to a corner of the main trail where it joins it; from there every bug walks the main trail's rest to the base. A wave group picks
 * its trail with `path` (0 or absent: the main one). A stage with one trail is exactly what it was.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const DT = 1 / 60;
const TWO: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'two-paths',
  waypoints: [[0, 2], [5, 2], [5, 5], [11, 5], [11, 2], [17, 2]],
  paths: [[[0, 9], [5, 9], [5, 5]]],
  amps: [],
  blocked: [],
};
const probe = () => ({ x: 0, z: 0, dx: 0, dz: 0 });

test('one trail: the map has a single route, the very path it always had', () => {
  expect(FREE_LANE_MAP.routes).toHaveLength(1);
  expect(FREE_LANE_MAP.routes[0].path).toBe(FREE_LANE_MAP.path);
  expect(FREE_LANE_MAP.routes[0].length).toBe(FREE_LANE_MAP.pathLength);
  expect(FREE_LANE_MAP.routes[0].merge, 'the main trail joins nothing').toBe(0);
});

test('two paths merge at a corner of the main trail and share the final straight', () => {
  const map = new LaneMap(TWO);
  expect(map.routes).toHaveLength(2);
  const [main, side] = map.routes;
  // The side trail is a road on the board.
  for (const [c, r] of [[0, 9], [3, 9], [5, 9], [5, 7]] as const) expect(map.tileType(c, r), `${c},${r}`).toBe('path');
  // It starts at its own entry, on the left edge, and ends where the main trail ends.
  const a = probe(), b = probe();
  side.samplePath(0, a);
  expect(a.x).toBeLessThan(map.tileX(0));
  expect(a.z).toBeCloseTo(map.tileZ(9), 6);
  main.samplePath(main.length, a);
  side.samplePath(side.length, b);
  expect(b.x).toBeCloseTo(a.x, 6);
  expect(b.z).toBeCloseTo(a.z, 6);
  // From the merge on, the two routes are the same road: any distance from the base gives the same spot.
  expect(side.merge, 'where it joins, along its own route').toBeGreaterThan(0);
  const shared = side.length - side.merge;
  for (const back of [0.5, 3, shared - 1]) {
    main.samplePath(main.length - back, a);
    side.samplePath(side.length - back, b);
    expect(Math.hypot(a.x - b.x, a.z - b.z), `${back} tiles from the base`).toBeLessThan(1e-6);
  }
  // Before the merge they are different roads.
  main.samplePath(1, a);
  side.samplePath(1, b);
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5);
});

test('a group on path 1 comes out of the side entry, walks its road to the base and leaks there', () => {
  const sim = new Sim('commander', 1, { ...TWO, waves: [[{ kind: 'skitter', count: 1, gap: 1, delay: 0, hpScale: 1, path: 1 }], [{ kind: 'skitter', count: 1, gap: 1, delay: 0, hpScale: 1 }]] });
  const lives = sim.lives;
  sim.callWave();
  sim.step(DT);
  const [e] = sim.enemies;
  expect(e.route).toBe(1);
  expect(e.z, 'on the bottom row').toBeCloseTo(sim.map.tileZ(9), 0);
  let seen = false;
  for (let i = 0; i < 60 / DT && sim.enemies.length; i++) { sim.step(DT); if (Math.abs(e.x - sim.map.tileX(5)) < 0.3 && Math.abs(e.z - sim.map.tileZ(7)) < 0.4) seen = true; }
  expect(seen, 'it walked up the side road').toBe(true);
  expect(lives - sim.lives, 'a Scout leaks one life at the base').toBe(1);
  expect(sim.leaked).toBe(1);
});

test('two bugs equally far from the base count as equally advanced, whichever road they came by', () => {
  const sim = new Sim('commander', 1, TWO);
  const main = sim.spawn('strider', 1, 3);
  const side = sim.spawn('strider', 1, 3, 1);
  const p = sim as unknown as { progress(e: unknown): number };
  expect(p.progress(main)).toBeCloseTo(3, 6);
  expect(p.progress(side)).toBeCloseTo(3 - (sim.map.routes[1].length - sim.map.pathLength), 6);
  side.dist = sim.map.routes[1].length - (sim.map.pathLength - 3);
  expect(p.progress(side)).toBeCloseTo(p.progress(main), 6);
});
