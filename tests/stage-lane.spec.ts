import { expect, test } from '@playwright/test';
import { DIFFICULTY, TOWER_ORDER, WAVES, type Difficulty } from '../src/sim/config.ts';
import { PATH_LENGTH, tileType } from '../src/sim/map.ts';
import { FREE_LANE_MAP, LaneMap, laneMapFor } from '../src/sim/laneMap.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';
import { Sim } from '../src/sim/sim.ts';

// Pure rules; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const economy = (credits: number, lives: number) => ({ cadet: { credits, lives }, commander: { credits, lives }, ace: { credits, lives } });
const straight = (over: Partial<LaneStage> = {}): LaneStage => ({
  id: 'straight', waypoints: [[0, 5], [17, 5]], amps: [], blocked: [],
  waves: [[{ kind: 'skitter', count: 3, gap: 0.5, delay: 0, hpScale: 1 }]],
  arsenal: ['pulse'], strike: true, economy: economy(300, 10), ...over,
});

test('the default lane map is today\'s', () => {
  // Numbers recorded from the map before it became data.
  expect(FREE_LANE_MAP.pathLength).toBeCloseTo(33.34803781879316, 12);
  expect(PATH_LENGTH).toBe(FREE_LANE_MAP.pathLength);
  expect(FREE_LANE_MAP.path.length).toBe(56);
  expect(FREE_LANE_MAP.path[0]).toEqual({ x: -9.1, z: -3, d: 0 });
  expect(FREE_LANE_MAP.path[55].x).toBeCloseTo(8.5, 12);
  expect(FREE_LANE_MAP.path[55].z).toBe(2);
  const counts: Record<string, number> = {};
  for (let c = 0; c < 18; c++) for (let r = 0; r < 11; r++) {
    const t = FREE_LANE_MAP.tileType(c, r)!;
    counts[t] = (counts[t] ?? 0) + 1;
    expect(tileType(c, r)).toBe(t);
  }
  expect(counts).toEqual({ blocked: 9, pad: 151, path: 35, amp: 3 });
  expect(FREE_LANE_STAGE.waves).toBe(WAVES);
  expect(FREE_LANE_MAP.tileType(-1, 0)).toBeNull();
});

test('a stage with other waypoints makes another path', () => {
  const map = new LaneMap(straight());
  expect(map.pathLength).toBeGreaterThan(17);
  expect(map.pathLength).toBeLessThan(18.5);
  expect(map.tileType(8, 5)).toBe('path');
  expect(map.tileType(8, 2)).toBe('pad');
});

test('a sim built from a stage walks that stage\'s path and fights that stage\'s waves', () => {
  const sim = new Sim('commander', 1, straight());
  expect(sim.totalWaves).toBe(1);
  expect(sim.callWave()).toBe(true);
  let reached = 0;
  for (let i = 0; i < 60 * 40 && !sim.over; i++) {
    sim.step(1 / 60);
    if (!reached && sim.leaked > 0) reached = sim.time;
  }
  expect(sim.over).toBe(true);
  expect(sim.phase).toBe('won');
  expect(reached).toBeGreaterThan(sim.map.pathLength / 1.75 - 1);
  expect(reached).toBeLessThan(sim.map.pathLength / 1.75 + 2);
  expect(sim.lives).toBe(10 - 3);
});

test('a locked tower cannot be built', () => {
  const sim = new Sim('commander', 1, straight());
  expect(sim.canUse('pulse')).toBe(true);
  expect(sim.canUse('cryo')).toBe(false);
  const credits = sim.credits;
  expect(sim.place('cryo', 3, 3)).toBeNull();
  expect(sim.credits).toBe(credits);
  expect(sim.place('pulse', 3, 3)).not.toBeNull();
  const all = new Sim('commander', 1);
  for (const kind of TOWER_ORDER) expect(all.canUse(kind)).toBe(true);
});

test('the strike can be switched off by the stage', () => {
  const sim = new Sim('commander', 1, straight({ strike: false }));
  sim.callWave();
  expect(sim.strike(0, 0)).toBe(false);
  expect(new Sim('commander', 1, straight()).callWave()).toBe(true);
});

test('the stage economy replaces the difficulty table', () => {
  const sim = new Sim('ace', 1, straight({ economy: { cadet: { credits: 1, lives: 1 }, commander: { credits: 2, lives: 2 }, ace: { credits: 777, lives: 11 } } }));
  expect(sim.credits).toBe(777);
  expect(sim.lives).toBe(11);
  expect(sim.maxLives).toBe(11);
  for (const level of Object.keys(DIFFICULTY) as Difficulty[]) {
    const free = new Sim(level, 1);
    expect(free.credits).toBe(DIFFICULTY[level].credits);
    expect(free.lives).toBe(DIFFICULTY[level].lives);
  }
});

test('no stage means exactly today\'s', () => {
  const run = (sim: Sim) => {
    sim.credits = 10_000;
    sim.place('pulse', 3, 3);
    sim.place('nova', 5, 7);
    sim.wave = 4;
    sim.callWave();
    for (let i = 0; i < 600; i++) { sim.step(1 / 60); sim.events.length = 0; }
    return JSON.stringify({ e: sim.enemies.map((x) => [x.kind, x.dist, x.hp, x.x, x.z]), c: sim.credits, l: sim.lives, k: sim.kills });
  };
  expect(run(new Sim('commander', 3, FREE_LANE_STAGE))).toBe(run(new Sim('commander', 3)));
});

test('a stage that keeps the free-play ground shares its map; others get one map each, made once', () => {
  expect(laneMapFor(FREE_LANE_STAGE)).toBe(FREE_LANE_MAP);
  expect(laneMapFor({ ...FREE_LANE_STAGE, id: 'copy', waves: [] })).toBe(FREE_LANE_MAP);
  const other = straight();
  expect(laneMapFor(other)).toBe(laneMapFor(other));
  expect(laneMapFor(other)).not.toBe(FREE_LANE_MAP);
  expect(new Sim('commander', 1, other).map).toBe(laneMapFor(other));
});
