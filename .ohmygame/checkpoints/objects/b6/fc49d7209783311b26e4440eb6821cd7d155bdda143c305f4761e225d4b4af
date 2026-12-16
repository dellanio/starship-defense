import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.6: the Incinerator (catalog #12). A flame jet: a 50-degree cone 2.2 / 2.4 / 2.8 tiles long, aimed at the bug it picks, that ticks five times a
 * second on everything inside it (2.5 / 5 / 8 a tick, half of the armor ignored) and sets it burning: 5 / 9 / 14 true damage a second for 3 s, the timer
 * refreshed by every tick and never stacking with another flame. It reaches ground and hovering bugs; a buried one is out of its reach, and a camouflaged one
 * is never picked but burns if it walks in the flame. Bugs are put where the test says and the mechanic is stepped by hand.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const INCIN = 'incin' as TowerKind;
const PAD: [number, number] = [3, 3];
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'incin-test', arsenal: [...TOWER_ORDER, INCIN] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'incin-siege', arsenal: [...TOWER_ORDER, INCIN] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(INCIN, ...PAD);
  else for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(INCIN, c, r);
  tower!.age = 1;
  tower!.cooldown = 0;
  tower!.mode = 'close';
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

/** A bug `tiles` from the tower at `deg` degrees off the +x axis, with health that survives. */
function bug(sim: CombatSim, tower: Tower, tiles: number, deg = 0, kind: EnemyKind = 'strider'): Enemy {
  const e = sim.spawn(kind, 1, 3);
  const a = (deg * Math.PI) / 180;
  e.x = tower.x + tiles * Math.cos(a); e.z = tower.z + tiles * Math.sin(a);
  e.hp = e.maxHp = 1e6;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;

/** The gun alone, for `seconds`: cooldown down, mechanic stepped. Statuses are not ticked, so `lost` counts the flame's ticks only. */
function run(sim: CombatSim, tower: Tower, seconds: number): CombatSim['events'] {
  const before = sim.events.length;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    MECHANICS[INCIN]!.step(sim, tower, sim.stats(tower), DT);
  }
  return sim.events.slice(before);
}

test('Incinerator is catalog tower #12: support division, an area weapon of the chemical kit', () => {
  const t = TOWERS[INCIN];
  expect(t.name).toBe('Incinerator');
  expect(t.div).toBe(3);
  expect(t.roles).toEqual(['aoe']);
  expect(t.kit).toEqual(['chemical']);
  expect(t.levels.map((l) => l.cost)).toEqual([130, 120, 210]);
  expect(t.levels.map((l) => l.damage), 'a tick').toEqual([2.5, 5, 8]);
  expect(t.levels.map((l) => l.range), 'cone length').toEqual([2.2, 2.4, 2.8]);
  expect(t.levels.map((l) => l.rate), 'five ticks a second').toEqual([5, 5, 5]);
  expect(t.levels.map((l) => l.armorPierce)).toEqual([0.5, 0.5, 0.5]);
  expect(t.levels.map((l) => l.dot), 'burn').toEqual([5, 9, 14]);
  expect(t.levels.map((l) => l.dotTime)).toEqual([3, 3, 3]);
  expect(t.levels.map((l) => l.cone)).toEqual([50, 50, 50]);
  expect(CATALOG_ORDER.indexOf('vulcan')).toBeLessThan(CATALOG_ORDER.indexOf(INCIN));
  expect(CATALOG_ORDER.indexOf(INCIN)).toBeLessThan(CATALOG_ORDER.indexOf('optical'));
  expect(MECHANICS[INCIN], 'registered').toBeDefined();
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.76, 0.30, 0.12, 0.29, 0.06, 0.20, 0.09], [0.82, 0.35, 0.12, 0.31, 0.08, 0.22, 0.11], [0.80, 0.34, 0.18, 0.29, 0.08, 0.21, 0.11]],
    siege: [[0.95, 0.41, 0.15, 0.36, 0.06, 0.27, 0.11], [0.96, 0.47, 0.15, 0.39, 0.09, 0.30, 0.14], [0.97, 0.48, 0.22, 0.37, 0.09, 0.27, 0.15]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(INCIN, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('the cone: 25 degrees either side of the aim and as long as the reach, five ticks a second on every bug in it', () => {
  const { sim, tower } = field();
  const aim = bug(sim, tower, 1.5, 0);
  const side = bug(sim, tower, 1.8, 20);
  const wide = bug(sim, tower, 1.6, 35); // a little further, so the aim stays on the first bug
  const far = bug(sim, tower, 2.5, 0);
  run(sim, tower, 1);
  // A Strider has armor 1, half of it ignored: 2.5 - 0.5 = 2 a tick, five ticks in the second.
  expect(lost(aim), 'on the aim').toBeCloseTo(10, 6);
  expect(lost(side), '20 degrees off, inside the cone').toBeCloseTo(10, 6);
  expect(lost(wide), '35 degrees off: outside').toBe(0);
  expect(lost(far), 'past the end of the flame').toBe(0);
});

test('half the armor is ignored: a Bulwark (armor 8) loses 8 - 4 = 4 a tick at level 3', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const wall = bug(sim, tower, 1.2, 0, 'bulwark');
  tower.cooldown = 0;
  run(sim, tower, DT);
  expect(lost(wall)).toBeCloseTo(4, 6);
});

test('every bug the flame touches burns: 5 true damage a second for 3 s, refreshed, never stacked', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 1.2);
  run(sim, tower, DT);
  expect(e.burn, 'burning').not.toBeNull();
  expect(e.burn!.dps).toBe(5);
  expect(e.burn!.time).toBeCloseTo(3, 6);
  run(sim, tower, 0.5);
  expect(e.burn!.time, 'every tick refreshes it').toBeCloseTo(3, 1);
  // A second Incinerator at level 3 on the same bug: the stronger flame wins, the two never add up.
  const other = sim.place(INCIN, PAD[0], PAD[1] + 1)!;
  other.age = 1; other.cooldown = 0; other.mode = 'close';
  upgrade(sim, other, 2);
  MECHANICS[INCIN]!.step(sim, other, sim.stats(other), DT);
  expect(e.burn!.dps, 'the stronger burn, alone').toBe(14);
});

test('ground and hovering bugs burn; a buried one is out of reach; a camouflaged one is never aimed at but burns in the flame', () => {
  const { sim, tower } = field();
  const flyer = bug(sim, tower, 1.4, 0, 'warden');
  flyer.shield = 0; // so the hull counts every tick
  const buried = bug(sim, tower, 1.4, 10, 'burrower');
  buried.underground = true;
  run(sim, tower, 0.4);
  expect(lost(flyer), 'a hovering Flyer is in the flame').toBeGreaterThan(0);
  expect(lost(buried), 'only a detector reaches a buried bug').toBe(0);
  expect(buried.burn).toBeNull();
  // A lone camouflaged bug: no aim, no flame.
  const f = field();
  const hidden = bug(f.sim, f.tower, 1.2);
  hidden.camo = true;
  expect(run(f.sim, f.tower, 0.4).filter((x) => x.type === 'shoot'), 'nothing to aim at').toHaveLength(0);
  expect(lost(hidden)).toBe(0);
  // Beside a visible bug, inside the cone, it burns.
  const visible = bug(f.sim, f.tower, 1.4, 5);
  run(f.sim, f.tower, 0.4);
  expect(lost(visible)).toBeGreaterThan(0);
  expect(lost(hidden), 'in the flame, seen or not').toBeGreaterThan(0);
});

test('in the siege it burns just the same', () => {
  const { sim, tower } = field('siege');
  const e = bug(sim, tower, 1.2);
  e.attacking = true;
  run(sim, tower, 1);
  expect(lost(e)).toBeGreaterThan(0);
  expect(e.burn).not.toBeNull();
});
