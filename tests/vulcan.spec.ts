import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.5: the Vulcan gatling (catalog #9). Auto-aim, hitscan with a drawn tracer stream. It spins up for 2 s from 25% to full speed (so the first
 * second of a fight is slow), holds full speed through 1.5 s without a target and then spins down at the rate it spun up. Its rate (12 / 14 / 16 a second) is
 * the full-spin rate. A round hits for certain up to 2 tiles and less and less beyond, down to 60% at the end of its reach, on a fixed cycle (no dice); a round
 * that misses runs on into the pack and strikes the nearest bug beside the target on every other miss. Level 3 ignores 60% of armor.
 * Bugs are put where the test says and the mechanic is stepped by hand, so the geometry and the cycle are exactly what the test reads.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const VULCAN = 'vulcan' as TowerKind;
const PAD: [number, number] = [3, 3];
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'vulcan-test', arsenal: [...TOWER_ORDER, VULCAN] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'vulcan-siege', arsenal: [...TOWER_ORDER, VULCAN] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(VULCAN, ...PAD);
  else for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(VULCAN, c, r);
  tower!.age = 1;
  tower!.mode = 'close';
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

/** A bug a given number of tiles from the tower along +x (and `dz` to the side), with health that survives. It never moves: the sim is not stepped, only the gun. */
function bug(sim: CombatSim, tower: Tower, tiles: number, dz = 0, kind: EnemyKind = 'skitter'): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = tower.x + tiles; e.z = tower.z + dz;
  e.hp = e.maxHp = 1e6;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;

/** What the sim does for a tower each step, for `seconds`: the cooldown runs down and the mechanic is stepped. Returns the events raised. */
function run(sim: CombatSim, tower: Tower, seconds: number): CombatSim['events'] {
  const before = sim.events.length;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    MECHANICS[VULCAN]!.step(sim, tower, sim.stats(tower), DT);
  }
  return sim.events.slice(before);
}
const rounds = (events: CombatSim['events']) => events.filter((e) => e.type === 'shoot').length;

// ------------------------------------------------------------------------------------------------ the record

test('Vulcan is catalog tower #9: heavy division, a core gun that spins up', () => {
  const t = TOWERS[VULCAN];
  expect(t.name).toBe('Vulcan');
  expect(t.div).toBe(2);
  expect(t.roles).toEqual(['core']);
  expect(t.levels.map((l) => l.cost)).toEqual([220, 200, 360]);
  expect(t.levels.map((l) => l.damage)).toEqual([8, 13, 24]);
  expect(t.levels.map((l) => l.range), 'range 4.0 / 4.4 / 4.8').toEqual([4.0, 4.4, 4.8]);
  expect(t.levels.map((l) => l.rate), 'at full spin').toEqual([12, 14, 16]);
  expect(t.levels.map((l) => l.armorPierce ?? 0), 'only level 3 pierces, 60%').toEqual([0, 0, 0.6]);
  expect(CATALOG_ORDER.indexOf('mortar'), 'catalog number 9: after the Mortar, #8').toBeLessThan(CATALOG_ORDER.indexOf(VULCAN));
  expect(CATALOG_ORDER.indexOf(VULCAN), 'and before the Optical, #14').toBeLessThan(CATALOG_ORDER.indexOf('optical'));
  expect(TOWER_ORDER, 'free play keeps its five').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[VULCAN], 'registered').toBeDefined();
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.31, 0.29, 0.07, 0.33, 0.09, 0.00, 0.10], [0.27, 0.31, 0.13, 0.33, 0.19, 0.00, 0.11], [0.28, 0.36, 0.33, 0.38, 0.35, 0.00, 0.14]],
    siege: [[0.31, 0.29, 0.07, 0.33, 0.14, 0.00, 0.10], [0.28, 0.28, 0.13, 0.32, 0.23, 0.00, 0.10], [0.35, 0.31, 0.33, 0.37, 0.36, 0.00, 0.14]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(VULCAN, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the spin

test('it spins up from 25% to full over 2 s: 15 rounds in the first 2 s, then 12 a second', () => {
  const { sim, tower } = field();
  bug(sim, tower, 1.2);
  run(sim, tower, DT);
  expect(tower.spin, 'starts at a quarter').toBeCloseTo(0.25, 1);
  const first = rounds(run(sim, tower, 2 - DT));
  expect(first, 'a quarter rising to full in 2 s: 12 x (0.25 + 1.0) / 2 x 2 s').toBeGreaterThanOrEqual(14);
  expect(first).toBeLessThanOrEqual(16);
  expect(tower.spin, 'full after 2 s').toBeCloseTo(1, 2);
  expect(rounds(run(sim, tower, 1)), 'then the full rate').toBeGreaterThanOrEqual(11);
  expect(rounds(run(sim, tower, 1))).toBeLessThanOrEqual(13);
});

test('a second without a target costs nothing; after 1.5 s the barrels slow at the rate they sped up, down to a quarter', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 1.2);
  run(sim, tower, 3);
  expect(tower.spin).toBeCloseTo(1, 2);
  e.x = tower.x + 50; // out of reach
  run(sim, tower, 1.4);
  expect(tower.spin, 'idle for 1.4 s: still full').toBeCloseTo(1, 2);
  run(sim, tower, 1.1);
  expect(tower.spin, 'idle for 2.5 s: one second of spin-down, 0.375 lost').toBeCloseTo(0.625, 1);
  run(sim, tower, 3);
  expect(tower.spin, 'never below a quarter').toBeCloseTo(0.25, 2);
  // A short gap does not reset the fight: back in reach after 1 s, it fires at the full rate at once.
  const f = field();
  const target = bug(f.sim, f.tower, 1.2);
  run(f.sim, f.tower, 3);
  target.x = f.tower.x + 50;
  run(f.sim, f.tower, 1);
  target.x = f.tower.x + 1.2;
  expect(rounds(run(f.sim, f.tower, 1)), 'full rate straight away').toBeGreaterThanOrEqual(11);
});

// ------------------------------------------------------------------------------------------------ accuracy

/** The hit/miss sequence of `n` rounds at full spin on a lone bug `tiles` away. */
function sequence(tiles: number, n: number, level = 0): boolean[] {
  const { sim, tower } = field();
  upgrade(sim, tower, level);
  bug(sim, tower, tiles);
  tower.spin = 1;
  const out: boolean[] = [];
  for (let i = 0; i < n; i++) {
    tower.cooldown = 0;
    const events = run(sim, tower, DT);
    expect(rounds(events), 'one round per step at most').toBe(1);
    out.push(events.some((e) => e.type === 'hit'));
  }
  return out;
}
const share = (s: boolean[]) => s.filter(Boolean).length / s.length;

test('up to 2 tiles every round hits; the chance falls in a straight line to 60% at the end of the reach', () => {
  expect(share(sequence(1.0, 100)), 'close').toBe(1);
  expect(share(sequence(2.0, 100)), 'two tiles').toBe(1);
  expect(share(sequence(3.0, 200)), 'half way: 1 - 0.4 x 0.5').toBeCloseTo(0.8, 2);
  expect(share(sequence(3.9, 200)), 'at the end of a 4.0 reach').toBeCloseTo(1 - 0.4 * (1.9 / 2), 2);
  expect(share(sequence(3.4, 200, 2)), 'level 3 reaches 4.8: 3.4 is half way').toBeCloseTo(0.8, 2);
});

test('the hit cycle is deterministic and evenly spread: no dice, no streaks', () => {
  const a = sequence(3.0, 200), b = sequence(3.0, 200);
  expect(a, 'the same fight, the same rounds').toEqual(b);
  for (let i = 0; i + 5 <= a.length; i++) {
    const hits = a.slice(i, i + 5).filter(Boolean).length;
    expect(hits, `rounds ${i}..${i + 4}: four in five at 80%`).toBeGreaterThanOrEqual(3);
    expect(hits).toBeLessThanOrEqual(5);
  }
});

test('a round that misses runs on into the pack: every other miss strikes the nearest bug beside the target', () => {
  const { sim, tower } = field();
  const front = bug(sim, tower, 3.0);
  const behind = bug(sim, tower, 3.5);
  const far = bug(sim, tower, 3.0, 1.9); // further than the spill reaches
  tower.spin = 1;
  for (let i = 0; i < 200; i++) { tower.cooldown = 0; run(sim, tower, DT); }
  expect(Math.abs(lost(front) / 8 - 160), 'the target: 80% of 200 rounds, on the cycle, give or take one').toBeLessThanOrEqual(1);
  expect(Math.abs(lost(behind) / 8 - 20), 'half of the 40 misses').toBeLessThanOrEqual(1);
  expect(lost(far), 'a bug 1.9 tiles from the target is not in the way').toBe(0);
});

test('a lone bug at the end of the reach takes only its share; the misses fly on past it', () => {
  const { sim, tower } = field();
  const only = bug(sim, tower, 3.9);
  tower.spin = 1;
  let misses = 0;
  for (let i = 0; i < 100; i++) {
    tower.cooldown = 0;
    const events = run(sim, tower, DT);
    const shot = events.find((e) => e.type === 'shoot') as Extract<CombatSim['events'][number], { type: 'shoot' }>;
    if (!events.some((e) => e.type === 'hit')) {
      misses++;
      expect(Math.hypot(shot.tx - tower.x, shot.tz - tower.z), 'the tracer runs on past the bug').toBeGreaterThan(3.9 + 0.5);
    }
  }
  expect(Math.abs(lost(only) / 8 - (100 - misses)), 'every round that hit, 8 damage').toBeLessThan(1e-6);
  expect(misses, 'about 40% of 100, a little less (60.5% at 3.9 of 4.0)').toBeGreaterThanOrEqual(38);
  expect(misses).toBeLessThanOrEqual(41);
});

// ------------------------------------------------------------------------------------------------ damage

test('level 3 ignores 60% of armor: a Bulwark (armor 8) loses 24 - 8 x 0.4 = 20.8 a round', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const wall = bug(sim, tower, 1.2, 0, 'bulwark');
  tower.spin = 1;
  tower.cooldown = 0;
  run(sim, tower, DT);
  expect(lost(wall)).toBeCloseTo(20.8, 6);
});

test('the shot is a hitscan: a shoot event per round for the tracer, a hit event only where it landed, nothing in flight', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 1.2);
  tower.spin = 1;
  tower.cooldown = 0;
  const events = run(sim, tower, DT);
  const shoot = events.find((x) => x.type === 'shoot') as Extract<CombatSim['events'][number], { type: 'shoot' }>;
  expect(shoot.tower).toBe(tower);
  expect(shoot.tx).toBeCloseTo(e.x, 6);
  expect(events.filter((x) => x.type === 'hit')).toHaveLength(1);
  expect(sim.projectiles, 'nothing flies').toHaveLength(0);
});

test('hidden bugs: a camouflaged one is never picked but a round may run into it; a buried one is never touched', () => {
  const { sim, tower } = field();
  const only = bug(sim, tower, 1.2);
  only.camo = true;
  tower.spin = 1;
  tower.cooldown = 0;
  expect(rounds(run(sim, tower, DT)), 'a lone camouflaged bug is not a target').toBe(0);
  only.camo = false;
  // A buried bug beside the target takes none of the misses.
  const f = field();
  const target = bug(f.sim, f.tower, 3.0);
  const buried = bug(f.sim, f.tower, 3.5);
  buried.underground = true;
  f.tower.spin = 1;
  for (let i = 0; i < 100; i++) { f.tower.cooldown = 0; run(f.sim, f.tower, DT); }
  expect(lost(buried), 'only a detector reaches a buried bug').toBe(0);
  expect(lost(target)).toBeGreaterThan(0);
});

test('in the siege it fires just the same', () => {
  const { sim, tower } = field('siege');
  const e = bug(sim, tower, 1.2);
  e.attacking = true;
  tower.spin = 1;
  tower.cooldown = 0; // past the 0.25 s every new tower waits before its first round
  const fired = rounds(run(sim, tower, 1));
  expect(fired, 'twelve rounds in a second at full spin').toBeGreaterThanOrEqual(11);
  expect(lost(e), 'all at point blank').toBeCloseTo(fired * 8, 6);
});
