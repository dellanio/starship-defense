import { expect, test } from '@playwright/test';
import { CATALOG_ORDER } from '../src/sim/config.ts';
import { COMMANDER, dynamicsFor } from '../src/sim/dynamics.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';
import { PHASES } from '../src/game/campaign.ts';

/** The Commander (docs/superpowers/plans/2026-12-10-dinamica.md, phase 4): one hero on foot in the lane campaign phases. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const STAGE: LaneStage = { ...FREE_LANE_STAGE, id: 'cmd', arsenal: CATALOG_ORDER, dynamics: { commander: true } };

function sim(stage: LaneStage = STAGE): Sim {
  const s = new Sim('commander', 1, stage);
  s.credits = 100_000;
  return s;
}
const run = (s: Sim, seconds: number, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) s.step(dt); };

test('the Commander stands at his post beside the trench, on the field', () => {
  const s = sim();
  const c = s.commander!;
  expect(c).toBeTruthy();
  expect(c.stance).toBe('ground');
  expect(c.hp).toBe(COMMANDER.hp);
  expect(Math.abs(c.x)).toBeLessThan(s.map.cols / 2);
  expect(Math.abs(c.z)).toBeLessThan(s.map.rows / 2);
});

test('free play has no Commander', () => {
  expect(new Sim('commander', 1, FREE_LANE_STAGE).commander).toBeNull();
});

test('an order walks him there at his speed, clamped to the field', () => {
  const s = sim();
  s.phase = 'running';
  const c = s.commander!;
  const from = { x: c.x, z: c.z };
  expect(s.commandTo(from.x + 2, from.z)).toBe(true);
  run(s, 0.5);
  expect(c.moving).toBe(true);
  expect(Math.hypot(c.x - from.x, c.z - from.z)).toBeCloseTo(COMMANDER.speed * 0.5, 0);
  run(s, 2);
  expect(c.x).toBeCloseTo(from.x + 2, 3);
  expect(s.commandTo(999, -999)).toBe(true);
  run(s, 20);
  expect(c.x).toBeLessThanOrEqual(s.map.tileX(s.map.cols - 1) + 0.5);
  expect(c.z).toBeGreaterThanOrEqual(s.map.tileZ(0) - 0.5);
});

test('he turns to watch the nearest bug in reach, and never fires', () => {
  const s = sim();
  s.phase = 'running';
  const c = s.commander!;
  const e = s.spawn('bulwark', 10, 0);
  s.events.length = 0;
  const before = e.hp;
  // The bugs are placed on their road every step, so he is the one held beside the bug.
  for (let i = 0; i < 60; i++) { c.x = e.x - 1.5; c.z = e.z; s.step(1 / 30); }
  expect(c.dx).toBeGreaterThan(0.9);
  expect(s.events.some((ev) => ev.type === 'rifle')).toBe(false);
  expect(e.hp).toBe(before);
});

test('bugs in reach bite him; at zero he is down, then back at his post', () => {
  const s = sim();
  s.phase = 'running';
  const c = s.commander!;
  const home = { x: c.x, z: c.z };
  s.commandTo(home.x + 1, home.z);
  run(s, 1);
  const e = s.spawn('bulwark', 1000, 0);
  for (let i = 0; i < 30; i++) { c.x = e.x; c.z = e.z; s.step(1 / 30); }
  expect(c.hp).toBeLessThan(COMMANDER.hp);
  for (let i = 0; i < 30 * 20 && c.stance !== 'down'; i++) { c.x = e.x; c.z = e.z; s.step(1 / 30); }
  expect(c.stance).toBe('down');
  e.alive = false;
  run(s, COMMANDER.respawn + 0.2);
  expect(c.stance).toBe('ground');
  expect(c.hp).toBe(COMMANDER.hp);
  expect(c.x).toBeCloseTo(home.x, 3);
  expect(c.z).toBeCloseTo(home.z, 3);
});

test('a down Commander takes no orders', () => {
  const s = sim();
  s.phase = 'running';
  s.commander!.hp = 1;
  const e = s.spawn('bulwark', 1000, 0);
  for (let i = 0; i < 30 && s.commander!.stance !== 'down'; i++) { s.commander!.x = e.x; s.commander!.z = e.z; s.step(1 / 30); }
  expect(s.commander!.stance).toBe('down');
  expect(s.commandTo(0, 0)).toBe(false);
});

test('he heals after a while without a bite', () => {
  const s = sim();
  s.phase = 'running';
  const c = s.commander!;
  c.hp = 50;
  run(s, COMMANDER.regenDelay + 2);
  expect(c.hp).toBeGreaterThan(50);
});

test('towers within his rally radius fire faster', () => {
  const s = sim();
  const c = s.commander!;
  let spot: [number, number] | null = null;
  for (let row = 0; row < s.map.rows && !spot; row++) for (let col = 0; col < s.map.cols && !spot; col++) {
    if (s.canBuild(col, row) && Math.hypot(s.map.tileX(col) - c.x, s.map.tileZ(row) - c.z) < COMMANDER.rally - 0.2) spot = [col, row];
  }
  expect(spot).not.toBeNull();
  const t = s.place('pulse', spot![0], spot![1])!;
  const near = s.stats(t).rate;
  expect(s.rallied(t)).toBe(true);
  s.commandTo(c.x + 50, c.z + 50);
  s.phase = 'running';
  run(s, 20);
  expect(s.rallied(t)).toBe(false);
  expect(near).toBeCloseTo(s.stats(t).rate * (1 + COMMANDER.rallyRate), 6);
});

test('the Commander joins the lane phases from 3, never the siege ones', () => {
  expect(dynamicsFor(1, 10).commander).toBeFalsy();
  expect(dynamicsFor(3, 10).commander).toBe(true);
  for (const phase of PHASES) {
    if (phase.n < 3 || phase.mode !== 'lane') continue;
    expect(phase.stage.dynamics?.commander, `phase ${phase.n}`).toBe(true);
    // Only the lane mode fields him.
    expect(new Sim('commander', 1, phase.stage as LaneStage).commander, `phase ${phase.n}`).not.toBeNull();
  }
});

test('he can take up his position before the first wave', () => {
  const s = sim();
  const c = s.commander!;
  expect(s.phase).toBe('ready');
  const from = c.x;
  s.commandTo(c.x - 1, c.z);
  run(s, 1);
  expect(c.x).toBeCloseTo(from - 1, 3);
});

test('he pays no mind to bugs out of reach', () => {
  const s = sim();
  s.phase = 'running';
  const c = s.commander!;
  const e = s.spawn('bulwark', 10, 0);
  c.dx = 0; c.dz = 1;
  for (let i = 0; i < 30; i++) { c.x = e.x - COMMANDER.range - 1.5; c.z = e.z; s.step(1 / 30); }
  expect(c.dx).toBe(0);
  expect(c.dz).toBe(1);
});
