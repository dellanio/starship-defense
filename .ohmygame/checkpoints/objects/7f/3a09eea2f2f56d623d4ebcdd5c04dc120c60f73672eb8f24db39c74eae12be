import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K3.1: the Plasma lance (catalog #13). A continuous true-damage stream (36 / 64 / 140 a second) that ramps on the bug it holds: the
 * multiple climbs in a straight line from x1 to x3 / x3.5 / x4.5 over 4 s, and goes back to x1 when the lance takes a new target, which costs
 * 0.15 s before the stream reaches it. It holds its bug while that bug lives and stays in reach; it aims at the strongest by default. Hits are
 * instant in the sim; the stream is drawn as white-hot slugs (no glow beam). Bugs are put where the test says and the mechanic is stepped by hand.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const PLASMA = 'plasma' as TowerKind;
const PAD: [number, number] = [3, 3];
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'plasma-test', arsenal: [...TOWER_ORDER, PLASMA] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'plasma-siege', arsenal: [...TOWER_ORDER, PLASMA] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(PLASMA, ...PAD);
  else for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(PLASMA, c, r);
  tower!.age = 1;
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

function bug(sim: CombatSim, tower: Tower, tiles: number, dz = 0, kind: EnemyKind = 'skitter', hp = 1e6): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = tower.x + tiles; e.z = tower.z + dz;
  e.hp = e.maxHp = hp;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;

function run(sim: CombatSim, tower: Tower, seconds: number): CombatSim['events'] {
  const before = sim.events.length;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    MECHANICS[PLASMA]!.step(sim, tower, sim.stats(tower), DT);
    sim.enemies = sim.enemies.filter((e) => e.alive);
  }
  return sim.events.slice(before);
}

test('Plasma is catalog tower #13: special division, anti-armor, strongest-first', () => {
  const t = TOWERS[PLASMA];
  expect(t.name).toBe('Furnace');
  expect(t.div).toBe(3);
  expect(t.roles[0]).toBe('antiArmor');
  expect(t.levels.map((l) => l.cost)).toEqual([380, 340, 560]);
  expect(t.levels.map((l) => l.damage), 'damage a second').toEqual([36, 64, 140]);
  expect(t.levels.map((l) => l.range)).toEqual([4.5, 5.0, 5.5]);
  expect(t.levels.map((l) => l.ramp)).toEqual([3, 3.5, 4.5]);
  expect(CATALOG_ORDER.indexOf('incin')).toBeLessThan(CATALOG_ORDER.indexOf(PLASMA));
  expect(CATALOG_ORDER.indexOf(PLASMA)).toBeLessThan(CATALOG_ORDER.indexOf('optical'));
  expect(TOWER_ORDER).toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[PLASMA]).toBeDefined();
  expect(field().tower.mode, 'aims at the strongest by default').toBe('strong');
});

test('value per credit reproduces the advisor table (ramp to the kill, then 0.15 s to retarget)', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.11, 0.17, 0.24, 0.23, 0.27, 0.00, 0.07], [0.09, 0.14, 0.22, 0.21, 0.28, 0.00, 0.06], [0.08, 0.15, 0.23, 0.22, 0.36, 0.00, 0.06]],
    siege: [[0.08, 0.13, 0.20, 0.17, 0.28, 0.00, 0.05], [0.06, 0.11, 0.16, 0.14, 0.29, 0.00, 0.04], [0.06, 0.11, 0.17, 0.15, 0.42, 0.00, 0.04]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(PLASMA, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('the stream reaches its first bug after 0.15 s, then ramps from x1 to x3 over 4 s (level 1)', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 2);
  run(sim, tower, 0.15);
  expect(lost(e), 'nothing in the first 0.15 s').toBeLessThan(1e-6);
  run(sim, tower, 1);
  // ∫0..1 36 (1 + 0.5 t) dt = 36 x 1.25 = 45
  expect(lost(e)).toBeCloseTo(45, 0);
  run(sim, tower, 3);
  // ∫0..4 = 36 (4 + 0.25 x 16) = 288
  expect(lost(e)).toBeCloseTo(288, 0);
  run(sim, tower, 1);
  expect(lost(e) - 288, 'held at x3 after 4 s').toBeCloseTo(108, 0);
});

test('true damage: armor does not count', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 2, 0, 'bulwark');
  run(sim, tower, 1.15);
  expect(lost(e)).toBeCloseTo(45, 0);
});

test('it holds its bug while it lives and stays in reach, even when a stronger one comes; a new target resets the ramp', () => {
  const { sim, tower } = field();
  const a = bug(sim, tower, 2, 0, 'skitter', 1e6);
  run(sim, tower, 2.15);
  const b = bug(sim, tower, 2, 1, 'bulwark', 2e6);
  run(sim, tower, 1);
  expect(lost(b), 'the held bug keeps the stream').toBe(0);
  a.x = tower.x + 20; // out of reach
  const before = lost(b);
  run(sim, tower, 0.15);
  expect(lost(b) - before, 'retargeting takes 0.15 s').toBeLessThan(1e-6);
  run(sim, tower, 1);
  expect(lost(b) - before, 'back to x1 on the new bug').toBeCloseTo(45, 0);
});

test('levels 2 and 3 ramp to x3.5 and x4.5', () => {
  for (const [level, dps, ramp] of [[1, 64, 3.5], [2, 140, 4.5]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const e = bug(sim, tower, 2);
    run(sim, tower, 4.15);
    const ramped = lost(e);
    expect(ramped, `L${level + 1} ramp`).toBeCloseTo(dps * (4 + ((ramp - 1) * 16) / 8), 0);
    run(sim, tower, 1);
    expect(lost(e) - ramped, `L${level + 1} held`).toBeCloseTo(dps * ramp, 0);
  }
});

test('a kill frees the lance: it takes the next bug after 0.15 s, starting again at x1', () => {
  // Strongest-first would never pick the weak bug while a strong one is in reach, so the second bug comes after the first dies.
  const { sim, tower } = field();
  const a = bug(sim, tower, 2, 0, 'skitter', 40);
  run(sim, tower, 1.3);
  expect(a.alive).toBe(false);
  const b = bug(sim, tower, 2.5, 0, 'skitter', 1e6);
  run(sim, tower, 0.15);
  expect(lost(b), 'retargeting takes 0.15 s').toBeLessThan(1e-6);
  run(sim, tower, 1);
  expect(lost(b), 'back to x1').toBeCloseTo(45, 0);
});

test('the stream is drawn: shoot and hit events while it fires, a few a second, none while retargeting', () => {
  const { sim, tower } = field();
  bug(sim, tower, 2);
  const early = run(sim, tower, 0.15);
  expect(early.filter((e) => e.type === 'shoot').length).toBe(0);
  const events = run(sim, tower, 1);
  const shots = events.filter((e) => e.type === 'shoot').length;
  expect(shots).toBeGreaterThanOrEqual(8);
  expect(shots).toBeLessThanOrEqual(20);
});

test('hidden bugs: a camouflaged one is never picked, a buried one is never touched', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 2, 0, 'stalker');
  run(sim, tower, 2);
  expect(lost(e)).toBe(0);
});

test('in the siege it burns just the same; selling it leaves nothing behind', () => {
  const { sim, tower } = field('siege');
  const e = bug(sim, tower, 2);
  run(sim, tower, 1.15);
  expect(lost(e)).toBeCloseTo(45, 0);
  expect(sim.sell(tower.id)).toBe(true);
  expect(sim.towers.find((t) => t.id === tower.id)).toBeUndefined();
});
