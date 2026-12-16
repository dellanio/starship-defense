import { expect, test } from '@playwright/test';
import { BURROWS, COLS, ROWS, START, buildable, isAmp, isRock } from '../src/sim/siege/map.ts';
import { FREE_SIEGE_MAP, SiegeMap, siegeMapFor } from '../src/sim/siege/siegeMap.ts';
import { SIEGE_WAVES, SWELL } from '../src/sim/siege/config.ts';
import { FREE_SIEGE_STAGE, type SiegeStage } from '../src/sim/stage.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';

// Pure rules; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const economy = (credits: number, lives: number) => ({ cadet: { credits, lives }, commander: { credits, lives }, ace: { credits, lives } });
const stage = (over: Partial<SiegeStage> = {}): SiegeStage => ({
  ...FREE_SIEGE_STAGE, id: 'test', rocks: [], burrows: ['N', 'S'],
  waves: [[{ side: 'N', kind: 'skitter', count: 6, gap: 0.5, delay: 0, hpScale: 1 }, { side: 'S', kind: 'skitter', count: 6, gap: 0.5, delay: 0, hpScale: 1 }]],
  swell: [1], soldiers: false, arsenal: ['pulse'], economy: economy(500, 100), ...over,
});

test('the default siege map is today\'s', () => {
  expect(FREE_SIEGE_STAGE.waves).toBe(SIEGE_WAVES);
  expect(FREE_SIEGE_STAGE.swell).toBe(SWELL);
  expect(Object.keys(FREE_SIEGE_MAP.burrows).sort()).toEqual(['E', 'N', 'S', 'W']);
  expect(FREE_SIEGE_MAP.burrows.N).toEqual(BURROWS.N);
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    expect(FREE_SIEGE_MAP.buildable(c, r), `${c},${r}`).toBe(buildable(c, r));
    expect(FREE_SIEGE_MAP.isRock(c, r)).toBe(isRock(c, r));
    expect(FREE_SIEGE_MAP.isAmp(c, r)).toBe(isAmp(c, r));
  }
  expect(START.length).toBe(40);
});

test('a stage without rocks and with two burrows', () => {
  const map = new SiegeMap(stage());
  expect(isRock(4, 3)).toBe(true);
  expect(map.isRock(4, 3)).toBe(false);
  expect(Object.keys(map.burrows).sort()).toEqual(['N', 'S']);
  expect(buildable(23, 9)).toBe(false);
  expect(map.buildable(23, 9)).toBe(true);
  expect(map.buildable(12, 1)).toBe(false);
});

test('bugs come only from the burrows that exist', () => {
  const sim = new SiegeSim('commander', 1, stage());
  sim.callWave();
  let widest = 0;
  for (let i = 0; i < 60 * 20; i++) {
    sim.step(1 / 60);
    for (const e of sim.enemies) widest = Math.max(widest, Math.abs(e.x));
  }
  expect(widest).toBeLessThan(6);
});

test('a stage\'s own swell scales its own waves', () => {
  const firstHp = (swell: number) => {
    const sim = new SiegeSim('commander', 1, stage({ swell: [swell], waves: [[{ side: 'N', kind: 'skitter', count: 1, gap: 1, delay: 0, hpScale: 1 }]] }));
    sim.callWave();
    for (let i = 0; i < 120 && !sim.enemies.length; i++) sim.step(1 / 60);
    return sim.enemies[0].maxHp;
  };
  expect(firstHp(4) / firstHp(1)).toBeCloseTo(4 ** -0.65, 3);
});

test('no soldiers: none at the start, none to hire, a full wave plays', () => {
  const sim = new SiegeSim('commander', 1, stage());
  expect(sim.squad.soldiers.length).toBe(0);
  const credits = sim.credits;
  expect(sim.hireSoldier()).toBeNull();
  expect(sim.credits).toBe(credits);
  sim.callWave();
  for (let i = 0; i < 60 * 25; i++) sim.step(1 / 60);
  expect(sim.squad.soldiers.length).toBe(0);
  expect(new SiegeSim('commander', 1).squad.soldiers.length).toBe(1);
});

test('the stage economy and arsenal apply', () => {
  const sim = new SiegeSim('ace', 1, stage({ economy: economy(777, 33) }));
  expect(sim.credits).toBe(777);
  expect(sim.lives).toBe(33);
  expect(sim.canUse('cryo')).toBe(false);
  expect(sim.place('cryo', 12, 6)).toBeNull();
  expect(sim.credits).toBe(777);
  expect(sim.place('pulse', 12, 6)).not.toBeNull();
});

test('no stage means exactly today\'s', () => {
  const run = (sim: SiegeSim) => {
    sim.credits = 10_000;
    sim.place('pulse', 12, 6);
    sim.wave = 2;
    sim.callWave();
    for (let i = 0; i < 600; i++) { sim.step(1 / 60); sim.events.length = 0; }
    return JSON.stringify({ e: sim.enemies.map((x) => [x.kind, x.hp, x.x, x.z]), c: sim.credits, l: sim.lives, k: sim.kills, s: sim.structures.length });
  };
  expect(run(new SiegeSim('commander', 3, FREE_SIEGE_STAGE))).toBe(run(new SiegeSim('commander', 3)));
});

test('a stage that keeps the free-play ground shares its map; others get one map each, made once', () => {
  expect(siegeMapFor(FREE_SIEGE_STAGE)).toBe(FREE_SIEGE_MAP);
  expect(siegeMapFor({ ...FREE_SIEGE_STAGE, id: 'copy', waves: [] })).toBe(FREE_SIEGE_MAP);
  const other = stage();
  expect(siegeMapFor(other)).toBe(siegeMapFor(other));
  expect(siegeMapFor(other)).not.toBe(FREE_SIEGE_MAP);
  expect(new SiegeSim('commander', 1, other).map).toBe(siegeMapFor(other));
});
