import { expect, test } from '@playwright/test';
import { playSiege } from '../scripts/siege-bot.ts';
import { MAX_ALIVE, SIEGE_BREAK, SIEGE_WAVES } from '../src/sim/siege/config.ts';
import { BASE_TILES, BURROWS, START, colAt, isBase, isRock, rowAt, tileX, tileZ } from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 240_000 });

const run = (sim: SiegeSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60 && !sim.over; i++) { sim.step(1 / 60); each?.(); sim.events.length = 0; }
};
const empty = (sim: SiegeSim) => { (sim as unknown as { queue: unknown[] }).queue.length = 0; sim.enemies = []; };

test('the first wave waits, later ones start thirty seconds after the field is clear', () => {
  const sim = new SiegeSim('commander', 1);
  run(sim, 40);
  expect(sim.wave).toBe(0);
  expect(sim.callWave()).toBe(true);
  expect(sim.callWave(), 'no overlapping waves').toBe(false);
  empty(sim);
  sim.step(1 / 60);
  expect(sim.nextWaveIn).toBeCloseTo(SIEGE_BREAK, 0);
  expect(sim.earlyBonus).toBe(SIEGE_BREAK * 2);
  run(sim, SIEGE_BREAK - 1);
  expect(sim.wave).toBe(1);
  run(sim, 2);
  expect(sim.wave).toBe(2);
});

test('bugs come out of the burrows the preview announces', () => {
  expect(SIEGE_WAVES.length).toBe(10);
  const sim = new SiegeSim('commander', 3);
  sim.wave = 1;
  const sides = new Set(sim.preview(1).map((p) => p.side));
  expect([...sides]).toEqual(['E']);
  sim.callWave();
  const born: { x: number; z: number }[] = [];
  for (let i = 0; i < 600; i++) {
    sim.step(1 / 60);
    for (const e of sim.events) if (e.type === 'spawn') born.push({ x: e.x, z: e.z });
    sim.events.length = 0;
  }
  expect(born.length).toBeGreaterThan(5);
  for (const p of born) {
    expect(p.x).toBeCloseTo(tileX(BURROWS.E.col), 5);
    expect(Math.abs(p.z - tileZ(BURROWS.E.row))).toBeLessThanOrEqual(1.2);
  }
});

test('ground bugs never stand on a structure, rock or the base, and never exceed the cap', () => {
  const sim = new SiegeSim('cadet', 5);
  sim.wave = 7;
  sim.callWave();
  let worst = 0, inside = 0;
  run(sim, 90, () => {
    worst = Math.max(worst, sim.enemies.length);
    for (const e of sim.enemies) {
      if (e.kind === 'warden') continue;
      const col = colAt(e.x), row = rowAt(e.z);
      if (sim.structureAt(col, row) || isRock(col, row) || isBase(col, row)) inside++;
    }
  });
  expect(inside).toBe(0);
  expect(worst).toBeLessThanOrEqual(MAX_ALIVE);
  expect(worst).toBeGreaterThan(20);
});

test('a base sealed all round is broken into', () => {
  const sim = new SiegeSim('commander', 2);
  sim.credits = 10_000;
  for (const s of START) sim.placeWall(s.col, s.row);
  sim.squad.soldiers.length = 0; // Undefended: this is about the route through masonry.
  sim.callWave();
  let down = 0;
  for (let i = 0; i < 60 * 120 && !down; i++) {
    sim.step(1 / 60);
    down += sim.events.filter((e) => e.type === 'wall' && e.op === 'down').length;
    sim.events.length = 0;
  }
  expect(down).toBeGreaterThan(0);
});

test('bugs already on their way change route when the wall changes', () => {
  const sim = new SiegeSim('commander', 2);
  sim.credits = 10_000;
  sim.callWave();
  empty(sim);
  (sim as unknown as { queue: unknown[] }).queue.push({ time: 1e9, kind: 'mite', side: 'N', hpScale: 1 });
  const bug = sim.spawn('strider', 1, { x: 0, z: -9 });
  run(sim, 1);
  sim.sellStructure(sim.structureAt(7, 9)!.id);
  for (let col = 9; col <= 15; col++) sim.placeWall(col, 2 + 1);
  run(sim, 12);
  expect(sim.structureAt(colAt(bug.x), rowAt(bug.z))).toBeUndefined();
  expect(Math.hypot(bug.x, bug.z)).toBeLessThan(9);
});

test('flyers pass over the wall and bite the base', () => {
  const sim = new SiegeSim('commander', 2);
  sim.squad.soldiers.length = 0; // Undefended: this is about the flight path.
  sim.callWave();
  empty(sim);
  (sim as unknown as { queue: unknown[] }).queue.push({ time: 1e9, kind: 'mite', side: 'N', hpScale: 1 });
  sim.spawn('warden', 1, { x: 0, z: -9 });
  const walls = sim.structures.map((s) => s.hp);
  run(sim, 15);
  expect(sim.structures.map((s) => s.hp)).toEqual(walls);
  expect(sim.lives).toBeLessThan(sim.maxLives);
  expect(BASE_TILES.length).toBe(9);
});

test('the same seed and inputs give the same battle', () => {
  const state = () => {
    const sim = new SiegeSim('commander', 42);
    sim.place('pulse', 12, 6);
    sim.callWave();
    run(sim, 30);
    return [sim.kills, sim.lives, sim.credits, sim.enemies.map((e) => [e.x, e.z]), sim.structures.map((s) => s.hp)];
  };
  expect(state()).toEqual(state());
});

test('building nothing or only walls loses; walls with towers win on Cadet', () => {
  expect(playSiege('cadet', 'idle', 1).won).toBe(false);
  expect(playSiege('cadet', 'walls', 1).won).toBe(false);
  const run = playSiege('cadet', 'defence', 1);
  expect(run.won, JSON.stringify(run)).toBe(true);
});

for (const difficulty of ['cadet', 'commander', 'ace'] as const) {
  test(`${difficulty}: nothing, walls or soldiers alone lose; towers still win`, () => {
    let won = 0;
    for (const seed of [1, 2, 3]) {
      for (const plan of ['idle', 'walls', 'soldiers'] as const) {
        const lost = playSiege(difficulty, plan, seed);
        expect(lost.won, `${plan} ${JSON.stringify(lost)}`).toBe(false);
      }
      if (playSiege(difficulty, 'defence', seed).won) won++;
    }
    expect(won).toBeGreaterThanOrEqual(difficulty === 'ace' ? 2 : 3);
  });
}

test('soldiers are worth having, and hiring them is a fair buy', () => {
  // Measured on Ace, where the base is hurt enough for the difference to show.
  let hired = 0, free = 0, none = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const run = playSiege('ace', 'defence', seed);
    expect(run.soldiers, JSON.stringify(run)).toBeGreaterThan(1);
    hired += run.lives;
    free += playSiege('ace', 'defence', seed, { hire: false }).lives;
    none += playSiege('ace', 'defence', seed, { hire: false, free: false }).lives;
  }
  console.log('SOLDIER-WORTH', JSON.stringify({ hired, free, none }));
  expect(free).toBeGreaterThan(none);
  expect(hired).toBeGreaterThanOrEqual(free * 0.95);
});
