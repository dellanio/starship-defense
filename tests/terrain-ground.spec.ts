import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES } from '../src/sim/config.ts';
import { TERRAIN } from '../src/sim/dynamics.ts';
import { FREE_LANE_MAP, laneMapFor } from '../src/sim/laneMap.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';

/** Ground rules of the lane phases 5, 7 and 9: covered road, ice, a flight off the road, lava vents. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

/** One straight road along row 5: ice on columns 3-4, a roof over columns 8-9, a vent at 13,3 with a pad beside it (13,4) and one out of its reach (15,4). */
const BASE: LaneStage = { ...FREE_LANE_STAGE, id: 'ground-test', waypoints: [[0, 5], [17, 5]], amps: [], blocked: [[13, 3]], arsenal: CATALOG_ORDER };
const STAGE: LaneStage = { ...BASE, cover: [[8, 5], [9, 5]], ice: [[3, 5], [4, 5]], vents: [[13, 3]], air: [[0, 1], [17, 9]] };

function sim(stage = STAGE): Sim {
  const s = new Sim('commander', 1, stage);
  s.credits = 100_000;
  s.phase = 'running';
  return s;
}
const run = (s: Sim, seconds: number, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) s.step(dt); };
/** Path distance of a column's centre: the road starts 0.6 before column 0. */
const at = (col: number) => col + 0.6;

test('no gun picks a bug under a roof, and it is fair game once it walks out', () => {
  for (const [stage, hidden] of [[STAGE, true], [BASE, false]] as [LaneStage, boolean][]) {
    const s = sim(stage);
    expect(s.place('pulse', 8, 6)).toBeTruthy();
    run(s, 0.5);
    const e = s.spawn('strider', 60, at(7.6));
    run(s, 1.2);
    expect(e.hp < e.maxHp, hidden ? 'under the roof' : 'the same road without the roof').toBe(!hidden);
    run(s, 2.5);
    expect(e.hp).toBeLessThan(e.maxHp);
  }
});

test('on ice a bug walks 30% faster and a slow does not take', () => {
  const walked = (from: number, slow: number) => {
    const s = sim();
    const e = s.spawn('strider', 60, from);
    e.slow = slow; e.slowTime = 9;
    run(s, 0.6);
    return e.dist - from;
  };
  const plain = walked(at(12), 0);
  expect(plain).toBeCloseTo(ENEMIES.strider.speed * 0.6, 1);
  expect(walked(at(3), 0) / plain).toBeCloseTo(1 + TERRAIN.iceSpeed, 1);
  expect(walked(at(3), 0.5) / plain).toBeCloseTo(1 + TERRAIN.iceSpeed, 1);
  expect(walked(at(12), 0.5) / plain).toBeCloseTo(0.5, 1);
});

/** Kills what is on the field and lets the wave clear. */
const clear = (s: Sim) => {
  (s as unknown as { queue: unknown[] }).queue.length = 0;
  for (const e of s.enemies) if (e.alive) s.damage(e, 1e9, null, true);
  run(s, 0.1);
};
/** Calls waves up to this one and empties its queue, so only what a test spawns walks the road. Nothing is stepped after the last call. */
const toWave = (s: Sim, wave: number) => {
  while (s.wave < wave) { if (s.wave > 0) clear(s); expect(s.callWave()).toBe(true); }
  (s as unknown as { queue: unknown[] }).queue.length = 0;
};

test('a vent lights when its wave is called, shuts down the guns beside it until that wave is cleared, and is warned one wave ahead', () => {
  const s = sim();
  const near = s.place('pulse', 13, 4)!, far = s.place('pulse', 15, 4)!;
  toWave(s, 1);
  expect(s.ventNow).toBe(-1);
  expect(s.ventNext).toBe(0);
  expect(s.offline(near)).toBe(false);
  toWave(s, 2);
  expect(s.ventNow).toBe(0);
  expect(s.offline(near)).toBe(true);
  expect(s.offline(far)).toBe(false);
  // Calling the next wave on top of this one does not put the vent out: the fight it lit for is still on.
  s.spawn('strider', 60, at(2));
  expect(s.callWave()).toBe(true);
  expect(s.wave).toBe(3);
  expect(s.offline(near)).toBe(true);
  clear(s);
  expect(s.ventNow).toBe(-1);
  expect(s.offline(near)).toBe(false);
});

test('the Mine seeder and the Combat engineer beside a burning vent keep working: their work stands elsewhere', () => {
  const s = sim();
  const mines = s.place('mines', 13, 4)!, engineer = s.place('engineer', 12, 4)!, gun = s.place('pulse', 14, 4)!;
  toWave(s, 2);
  expect(s.offline(gun)).toBe(true);
  expect(s.offline(mines)).toBe(false);
  expect(s.offline(engineer)).toBe(false);
});

test('a tower shut down by the vent does not fire', () => {
  for (const wave of [1, 2]) {
    const s = sim({ ...STAGE, cover: [] });
    expect(s.place('pulse', 13, 4)).toBeTruthy();
    run(s, 0.5);
    toWave(s, wave);
    const e = s.spawn('strider', 60, at(12.5));
    run(s, 1.2);
    expect(e.hp < e.maxHp, `wave ${wave}`).toBe(wave === 1);
  }
});

test('the roof reaches the very start of a road, where it begins a little before its first tile', () => {
  const map = laneMapFor({ ...BASE, cover: [[0, 5], [1, 5]] });
  expect(map.covered(map.path[0].x, map.path[0].z)).toBe(true);
  expect(map.covered(map.tileX(2), map.tileZ(5))).toBe(false);
});

test('the flight is the last route: straight from its entry to the base, off the road, and ice does not touch it', () => {
  const map = laneMapFor(STAGE);
  expect(map.airRoute).toBe(1);
  expect(map.roads, 'the flight is no road').toHaveLength(1);
  const s = sim();
  const e = s.spawn('warden', 1, 6, map.airRoute);
  run(s, 0.1);
  expect(map.tileType(Math.round(e.x - map.tileX(0)), Math.round(e.z - map.tileZ(0)))).not.toBe('path');
  expect(e.dz).toBeGreaterThan(0.3);
  expect(laneMapFor(BASE).airRoute).toBe(-1);
});

test('the free map starts where it always did', () => {
  expect(FREE_LANE_MAP.path[0].x).toBe(FREE_LANE_MAP.tileX(0) - 0.6);
  expect(FREE_LANE_MAP.path[0].z).toBe(FREE_LANE_MAP.tileZ(2));
  expect(FREE_LANE_MAP.airRoute).toBe(-1);
  expect(FREE_LANE_MAP.ventOn(2)).toBe(-1);
});
