import { expect, test } from '@playwright/test';
import { TOWERS } from '../src/sim/config.ts';
import { START_HP, TOWER_HP, WALL } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const fresh = () => new SiegeSim('commander', 1);

test('the run starts behind a weak wall that pays nothing back', () => {
  const sim = fresh();
  expect(sim.structures.length).toBe(40);
  const gate = sim.structureAt(12, 4)!;
  expect([gate.kind, gate.hp, gate.starting]).toEqual(['gate', START_HP.gate, true]);
  expect(sim.structureValue(gate)).toBe(0);
  const before = sim.credits;
  expect(sim.sellStructure(gate.id)).toBe(true);
  expect(sim.credits).toBe(before);
  expect(sim.structureAt(12, 4)).toBeUndefined();
});

test('a new wall costs credits and replaces a starting piece', () => {
  const sim = fresh();
  const before = sim.credits;
  expect(sim.placeWall(12, 4)).toBe(true);
  expect(sim.credits).toBe(before - WALL.cost);
  expect(sim.structureAt(12, 4)).toMatchObject({ kind: 'wall', hp: WALL.hp, starting: false });
  expect(sim.placeWall(12, 4), 'occupied by the player\'s own wall').toBe(false);
  expect(sim.placeWall(12, 9), 'the base').toBe(false);
  expect(sim.placeWall(12, 1), 'the burrow strip').toBe(false);
  expect(sim.placeWall(4, 3), 'rock').toBe(false);
});

test('selling returns 70% of the price in proportion to the health left', () => {
  const sim = fresh();
  sim.placeWall(5, 9);
  const wall = sim.structureAt(5, 9)!;
  wall.hp = wall.maxHp / 2;
  const before = sim.credits;
  sim.sellStructure(wall.id);
  expect(sim.credits).toBe(before + 3);
});

test('towers are structures: health grows with upgrades and they can be sold', () => {
  const sim = fresh();
  sim.credits = 1000;
  const tower = sim.place('pulse', 12, 6)!;
  expect(sim.structureAt(12, 6)).toMatchObject({ kind: 'tower', hp: TOWER_HP[0], tower: tower.id });
  sim.structureAt(12, 6)!.hp -= 50;
  expect(sim.upgrade(tower.id)).toBe(true);
  expect(sim.structureAt(12, 6)).toMatchObject({ hp: TOWER_HP[1] - 50, maxHp: TOWER_HP[1] });
  expect(sim.sellValue(tower)).toBe(Math.floor((TOWERS.pulse.levels[0].cost + TOWERS.pulse.levels[1].cost) * 0.7 * ((TOWER_HP[1] - 50) / TOWER_HP[1])));
  expect(sim.sell(tower.id)).toBe(true);
  expect(sim.towers.length).toBe(0);
  expect(sim.structureAt(12, 6)).toBeUndefined();
});

test('repairs happen only between waves and never overdraw', () => {
  const sim = fresh();
  sim.credits = 1000;
  sim.placeWall(5, 9);
  const wall = sim.structureAt(5, 9)!;
  wall.hp = wall.maxHp / 2;
  expect(sim.repairCost(wall)).toBe(3);
  sim.callWave();
  expect(sim.canRepair).toBe(false);
  expect(sim.repair(wall.id)).toBe(false);

  const other = fresh();
  for (const s of other.structures) s.hp = 1;
  other.credits = 20;
  expect(other.repairAll()).toBe(true);
  expect(other.credits).toBeGreaterThanOrEqual(0);
  expect(other.structures.filter((s) => s.hp === s.maxHp).length).toBeGreaterThan(0);
  expect(other.structures.some((s) => s.hp < s.maxHp)).toBe(true);
});

test('a destroyed structure leaves rubble that holds the tile until the wave is over', () => {
  const sim = fresh();
  sim.credits = 1000;
  const tower = sim.place('pulse', 12, 6)!;
  sim.damageStructure(sim.structureAt(12, 6)!, 10_000);
  expect(sim.towers.find((t) => t.id === tower.id)).toBeUndefined();
  expect(sim.structureAt(12, 6)).toBeUndefined();
  expect(sim.rubble).toEqual([{ col: 12, row: 6 }]);
  expect(sim.canBuild(12, 6)).toBe(false);
  expect(sim.events.some((e) => e.type === 'wall' && e.op === 'down')).toBe(true);
  // Clearing the wave sweeps it away.
  sim.callWave();
  (sim as unknown as { queue: unknown[] }).queue.length = 0;
  sim.step(1 / 60);
  expect(sim.rubble).toEqual([]);
  expect(sim.canBuild(12, 6)).toBe(true);
});

test('nothing is built right next to a bug', () => {
  const sim = fresh();
  sim.callWave();
  sim.spawn('strider', 1, { x: -6, z: 0 });
  expect(sim.canBuild(6, 9)).toBe(false);
  expect(sim.canBuild(3, 9)).toBe(true);
});

test('a dragged row builds in order as far as the credits reach', () => {
  expect(SiegeSim.row({ col: 2, row: 6 }, { col: 5, row: 7 })).toEqual([{ col: 2, row: 6 }, { col: 3, row: 6 }, { col: 4, row: 6 }, { col: 5, row: 6 }]);
  expect(SiegeSim.row({ col: 3, row: 7 }, { col: 3, row: 5 }).map((t) => t.row)).toEqual([7, 6, 5]);
  const sim = fresh();
  sim.credits = 35;
  expect(sim.placeRow(SiegeSim.row({ col: 8, row: 3 }, { col: 17, row: 3 }))).toBe(3);
  expect(sim.credits).toBe(5);
  expect([8, 9, 10, 11].map((c) => !!sim.structureAt(c, 3))).toEqual([true, true, true, false]);
});
