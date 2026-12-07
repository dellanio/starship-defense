import { expect, test } from '@playwright/test';
import { ENEMIES, TOWERS, TOWER_ORDER, type EnemyKind } from '../src/sim/config.ts';
import type { Enemy } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { SIEGE_ENEMIES } from '../src/sim/siege/config.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.1: the Burrower (notes D1). It walks 2.0 s on the surface and 2.5 s underground, faster below (1.1 / 1.5 tiles per second), and
 * underground nothing but a detector reaches it and nothing slows it. In the siege it has to surface to bite a wall, like every bug that chews.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const BURROWER = 'burrower' as EnemyKind;
const DT = 1 / 60;

function lane(waves = FREE_LANE_STAGE.waves) {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'burrower-test', waves });
  sim.phase = 'running';
  return sim;
}
/** A burrower that survives whatever the test does to it. */
function burrower(sim: Sim | SiegeSim, age = 0): Enemy {
  const e = sim.spawn(BURROWER, 1);
  e.hp = e.maxHp = 1e6;
  e.age = age;
  return e;
}

test('its numbers are the notes D1 row (lane) and the siege row', () => {
  const e = ENEMIES[BURROWER];
  expect([e.hp, e.armor, e.shield, e.speed, e.reward, e.leak, e.radius, e.hover]).toEqual([120, 2, 0, 1.1, 12, 1, 0.3, 0.1]);
  expect(e.burrow, 'marked as a burrowing kind').toBe(true);
  const s = SIEGE_ENEMIES[BURROWER];
  expect([s.hp, s.structure, s.base, s.reward]).toEqual([0.65, 3, 0.5, 6]);
});

test('the cycle is 2.0 s on the surface and 2.5 s underground, then it starts again', () => {
  const sim = lane();
  const e = burrower(sim);
  const down: number[] = [];
  const up: number[] = [];
  let was = e.underground;
  let t = 0;
  for (let i = 0; i < 12 / DT; i++) {
    sim.step(DT);
    t += DT;
    if (e.underground !== was) { (e.underground ? down : up).push(t); was = e.underground; }
  }
  expect(down.length, 'dives at least twice in 12 s').toBeGreaterThanOrEqual(2);
  expect(down[0], 'first dive after 2.0 s').toBeCloseTo(2.0, 1);
  expect(up[0], 'first rise after 4.5 s').toBeCloseTo(4.5, 1);
  expect(down[1], 'second dive after 6.5 s').toBeCloseTo(6.5, 1);
});

test('it walks at 1.1 tiles per second on the surface and 1.5 underground, and a slow touches it only on the surface', () => {
  const sim = lane();
  const e = burrower(sim);
  const move = (age: number, slow: number): number => {
    e.age = age; e.slow = slow; e.slowTime = 5;
    const from = e.dist;
    sim.step(DT);
    return (e.dist - from) / DT;
  };
  expect(move(0.5, 0)).toBeCloseTo(1.1, 2);
  expect(move(0.5, 0.5), 'surfaced: slowed').toBeCloseTo(0.55, 2);
  expect(move(3.0, 0), 'underground').toBeCloseTo(1.5, 2);
  expect(move(3.0, 0.5), 'underground: no slow').toBeCloseTo(1.5, 2);
});

test('underground only a detector can pick it or hurt it; on the surface everybody can', () => {
  const sim = lane();
  sim.credits = 10_000;
  const gun = sim.place(TOWER_ORDER[0], 3, 3)!;
  gun.age = 1;
  const e = burrower(sim);
  e.x = gun.x + 0.8; e.z = gun.z; // inside the range of the gun
  // Pin the cycle to a moment and read the state the step leaves behind (the cycle is computed from the bug's age).
  const at = (age: number) => { e.age = age; e.hp = e.maxHp; sim.step(0.001); e.x = gun.x + 0.8; e.z = gun.z; };
  at(0.5);
  expect(e.underground, 'surfaced').toBe(false);
  expect(sim.pickTarget(gun, 3), 'a gun sees a surfaced one').toBe(e);
  sim.damage(e, 50, gun, false);
  expect(e.hp, 'and hurts it').toBeLessThan(e.maxHp);
  at(3.0);
  expect(e.underground, 'underground').toBe(true);
  expect(sim.pickTarget(gun, 3), 'a gun cannot pick it').toBeNull();
  sim.damage(e, 500, gun, false);
  sim.damage(e, 500, null, true); // a strike
  expect(e.hp, 'no damage from an ordinary tower or a strike').toBe(e.maxHp);
  // A detector reaches it (the Optical of K2.2 carries this role; the pulse gun borrows it here).
  const roles = TOWERS[gun.kind].roles as unknown as string[];
  roles.push('detect');
  try {
    expect(sim.pickTarget(gun, 3), 'a detector picks it').toBe(e);
    sim.damage(e, 50, gun, false);
    expect(e.hp, 'a detector hurts it').toBeLessThan(e.maxHp);
  } finally { roles.pop(); }
});

test('killing one pays 12 credits and a leak costs one life', () => {
  const sim = lane();
  const e = sim.spawn(BURROWER, 1);
  const credits = sim.credits;
  e.hp = 1;
  e.age = 0.5;
  sim.damage(e, 100, null, true);
  expect(e.alive).toBe(false);
  expect(sim.credits - credits).toBe(12);
  const leaker = sim.spawn(BURROWER, 1, sim.map.pathLength - 0.01);
  const lives = sim.lives;
  sim.step(0.5);
  expect(leaker.alive).toBe(false);
  expect(lives - sim.lives).toBe(1);
});

test('a wave of burrowers against plain guns still ends: they surface for 44% of their walk', () => {
  const waves = [[{ kind: BURROWER, count: 8, gap: 0.9, delay: 0, hpScale: 1 }]];
  const sim = lane(waves);
  sim.credits = 10_000;
  for (const [c, r] of [[3, 3], [5, 4], [7, 4]] as const) sim.place('pulse', c, r)!.age = 1;
  sim.callWave();
  for (let i = 0; i < 150 / DT && sim.phase === 'running'; i++) sim.step(DT);
  expect(sim.phase, 'the wave was fought to its end').not.toBe('running');
  expect(sim.enemies.length, 'nobody left on the field').toBe(0);
  expect(sim.kills + sim.leaked, 'all eight were killed or got through').toBe(8);
  expect(sim.kills, 'the guns did hit them').toBeGreaterThan(0);
});

test('siege: it surfaces to bite a wall and stays up while it chews', () => {
  const sim = new SiegeSim('commander', 3, { ...FREE_SIEGE_STAGE, id: 'burrower-siege' });
  sim.phase = 'running';
  const e = burrower(sim);
  let sawUnder = false;
  let sawChew = false;
  let chewedLast = false;
  const hp = () => sim.structures.reduce((sum, s) => sum + s.hp, 0);
  const before = hp();
  for (let i = 0; i < 90 / DT && e.alive; i++) {
    sim.step(DT);
    if (e.underground) sawUnder = true;
    // A bug that chewed on the step before is on the surface on this one.
    if (chewedLast) expect(e.underground, `surfaced while chewing (t=${(i * DT).toFixed(2)})`).toBe(false);
    chewedLast = e.attacking;
    if (e.attacking) sawChew = true;
  }
  expect(sawUnder, 'it dived somewhere on the way').toBe(true);
  expect(sawChew, 'it reached the wall and chewed').toBe(true);
  expect(hp(), 'and the wall lost hit points').toBeLessThan(before);
});
