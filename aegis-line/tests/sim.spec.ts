import { expect, test } from '@playwright/test';
import { STRIKE, TOWERS } from '../src/sim/config.ts';
import { Sim } from '../src/sim/sim.ts';

// Pure rules checks; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const run = (sim: Sim, seconds: number) => { for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60); };

test('building respects tiles, credits and refunds', () => {
  const sim = new Sim('commander');
  expect(sim.place('pulse', 4, 5)).toBeNull(); // lane
  expect(sim.place('pulse', 0, 0)).toBeNull(); // structure
  const tower = sim.place('rail', 3, 3)!;
  expect(sim.credits).toBe(260 - TOWERS.rail.levels[0].cost);
  expect(sim.place('pulse', 3, 3)).toBeNull(); // occupied
  expect(sim.place('rail', 3, 4)).toBeNull(); // unaffordable
  expect(sim.sell(tower.id)).toBe(true);
  expect(sim.credits).toBe(260 - 200 + 140);
});

test('calling a wave while hostiles are alive pays the pending clear bonus', () => {
  const sim = new Sim('commander');
  sim.callWave();
  run(sim, 8); // all spawned, still marching
  expect(sim.canCallWave).toBe(true);
  expect(sim.enemies.length).toBeGreaterThan(0);
  const before = sim.credits;
  expect(sim.earlyBonus).toBeGreaterThanOrEqual(35);
  const expected = sim.earlyBonus;
  sim.callWave();
  expect(sim.credits).toBe(before + expected);
});

test('strike needs a running battle and then cools down', () => {
  const sim = new Sim('commander');
  expect(sim.strike(0, 0)).toBe(false);
  sim.callWave();
  expect(sim.strike(0, 0)).toBe(true);
  expect(sim.strike(0, 0)).toBe(false);
  run(sim, 2);
  expect(sim.strikeCooldown).toBeLessThan(STRIKE.cooldown);
});

test('the same seed and inputs reproduce the same battle', () => {
  const battle = () => {
    const sim = new Sim('commander', 42);
    sim.place('pulse', 3, 3);
    sim.callWave();
    run(sim, 20);
    return [sim.kills, sim.lives, sim.credits, sim.enemies.map((e) => e.dist)];
  };
  expect(battle()).toEqual(battle());
});
