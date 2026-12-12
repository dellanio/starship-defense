import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWERS, type TowerKind } from '../src/sim/config.ts';
import { TERRAIN } from '../src/sim/dynamics.ts';
import { FREE_LANE_MAP, laneMapFor } from '../src/sim/laneMap.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';

/** Terrain rules (docs/superpowers/plans/2026-12-11-fases-desafio-etapa1.md): marked pads, high ground, walls that stop direct fire. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

/**
 * One straight road along row 5. A wall stands north of it (8,4): the pad at 8,3 is behind it, the high pad at 8,2
 * further back still, and the pad at 8,7 south of the road has nothing in its way.
 */
const STAGE: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'terrain-test',
  waypoints: [[0, 5], [17, 5]],
  amps: [[12, 4]],
  blocked: [[8, 4]],
  arsenal: CATALOG_ORDER,
  terrain: { pads: [[8, 3], [8, 7], [2, 4]], high: [[8, 2]], sight: true },
};
const map = laneMapFor(STAGE);
const BEHIND: [number, number] = [8, 3], OPEN: [number, number] = [8, 7], HIGH: [number, number] = [8, 2];

function sim(): Sim {
  const s = new Sim('commander', 1, STAGE);
  s.credits = 100_000;
  s.phase = 'running';
  return s;
}
const run = (s: Sim, seconds: number, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) s.step(dt); };
/** A tough bug on the road just west of column 8; it walks about a tile and a half in the time the tests give it. */
const bug = (s: Sim) => s.spawn('strider', 60, 8.1);
/** Whether a tower of this kind on this pad hurts the bug walking past the wall. */
function hurts(kind: TowerKind, [c, r]: [number, number], seconds = 1.4): boolean {
  const s = sim();
  expect(s.place(kind, c, r), `${kind} stands on ${c},${r}`).toBeTruthy();
  run(s, 0.5);
  const e = bug(s);
  run(s, seconds);
  return e.hp < e.maxHp;
}

test('with marked pads only the marked tiles take a tower; the rest is open ground', () => {
  expect(map.tileType(...BEHIND)).toBe('pad');
  expect(map.tileType(...HIGH)).toBe('high');
  expect(map.tileType(12, 4)).toBe('amp');
  expect(map.tileType(8, 4)).toBe('blocked');
  expect(map.tileType(3, 5)).toBe('path');
  expect(map.tileType(3, 3)).toBe('ground');
  const s = sim();
  expect(s.canBuild(3, 3)).toBe(false);
  expect(s.place('pulse', 3, 3)).toBeNull();
  expect(s.canBuild(...HIGH)).toBe(true);
  expect(s.canBuild(12, 4)).toBe(true);
});

test('a stage without terrain keeps every free tile a pad and sees everywhere', () => {
  expect(FREE_LANE_MAP.tileType(3, 4)).toBe('pad');
  for (const [c, r] of [[3, 4], [10, 9], [16, 3]]) for (const p of FREE_LANE_MAP.path) expect(FREE_LANE_MAP.sees(c, r, p.x, p.z)).toBe(true);
});

test('a wall between a pad and the road hides that stretch; past the wall the road is in sight again', () => {
  const x = (col: number) => map.tileX(col), road = map.tileZ(5);
  expect(map.sees(...BEHIND, x(8), road)).toBe(false);
  expect(map.sees(...BEHIND, x(8.6), road)).toBe(false);
  expect(map.sees(...BEHIND, x(4), road)).toBe(true);
  expect(map.sees(...BEHIND, x(12), road)).toBe(true);
  expect(map.sees(...OPEN, x(8), road)).toBe(true);
});

test('high ground sees over the wall', () => {
  expect(map.sees(...HIGH, map.tileX(8), map.tileZ(5))).toBe(true);
});

test('a tower on high ground reaches 20% further, at every level', () => {
  const s = sim();
  const high = s.place('pulse', ...HIGH)!, low = s.place('pulse', ...OPEN)!;
  expect(TERRAIN.highRange).toBe(0.2);
  expect(s.stats(low).range).toBeCloseTo(TOWERS.pulse.levels[0].range, 6);
  expect(s.stats(high).range).toBeCloseTo(TOWERS.pulse.levels[0].range * 1.2, 6);
  s.upgrade(high.id);
  expect(s.stats(high).range).toBeCloseTo(TOWERS.pulse.levels[1].range * 1.2, 6);
  expect(s.stats(high).damage).toBe(TOWERS.pulse.levels[1].damage);
});

test('a direct-fire gun behind the wall does not shoot the bug it cannot see', () => {
  expect(hurts('pulse', BEHIND)).toBe(false);
  expect(hurts('rail', BEHIND)).toBe(false);
});

test('the same gun with a clear line shoots', () => {
  expect(hurts('pulse', OPEN)).toBe(true);
});

test('arcing fire goes over the wall', () => {
  expect(hurts('nova', BEHIND, 3)).toBe(true);
  expect(hurts('mortar', BEHIND, 4)).toBe(true);
});

test('a direct-fire gun on high ground shoots over the wall', () => {
  // Three tiles from the road: only the high ground's reach (2.6 x 1.2) gets there.
  expect(hurts('pulse', HIGH)).toBe(true);
});

test('once the bug walks out from behind the wall the gun picks it up', () => {
  const s = sim();
  // The Piercer reaches five tiles: far enough to see the road again two tiles past the wall.
  s.place('rail', ...BEHIND);
  run(s, 0.5);
  const e = bug(s);
  run(s, 1.4);
  expect(e.hp).toBe(e.maxHp);
  run(s, 2.5);
  expect(e.hp).toBeLessThan(e.maxHp);
});
