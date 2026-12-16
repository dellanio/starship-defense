import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';
import { tileX, tileZ } from '../src/sim/siege/map.ts';

/**
 * Plan Task K3.2: the Mine seeder (catalog #18, ground effects B4). It plants a mine within 2.2 tiles every 2.5 / 2.0 / 1.6 s, up to 6 / 8 / 10
 * alive; a mine goes off under a ground bug, camouflaged and burrowed ones included, never under a flyer; 60 / 100 / 170 damage in a blast of
 * .7 / .8 / .9 with the Howitzer's falloff. Level 1-2 mines are cleared when a wave is; level 3 mines stay (still capped at 10) and ignore armor.
 * In the siege it plants on the tiles the swarm crosses most. Selling the seeder takes its mines away.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const MINES = 'mines' as TowerKind;
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'mines-test', arsenal: [...TOWER_ORDER, MINES] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'mines-siege', arsenal: [...TOWER_ORDER, MINES] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(MINES, 3, 3);
  else {
    // The open tile nearest a burrow's line to the base, so the swarm's road is in reach.
    const spots: [number, number][] = [];
    for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) spots.push([c, r]);
    const best = spots.map(([c, r]) => ({ c, r, n: sim.mineSpots(tileX(c), tileZ(r), 2.2).length })).sort((a, b) => b.n - a.n)[0];
    tower = sim.place(MINES, best.c, best.r);
  }
  tower!.age = 1;
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
const own = (sim: CombatSim, tower: Tower) => sim.mines.filter((m) => m.owner === tower.id);

function run(sim: CombatSim, tower: Tower, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    MECHANICS[MINES]!.step(sim, tower, sim.stats(tower), DT);
    sim.enemies = sim.enemies.filter((e) => e.alive);
  }
}
test('final review: calling the next lane wave early keeps the minefield under the live wave (it is not a clear)', () => {
  const { sim, tower } = field();
  run(sim, tower, 10);
  const down = own(sim, tower).length;
  expect(down).toBeGreaterThan(0);
  // A wave being fought: its queue spent, a bug still walking.
  (sim as unknown as { waveActive: boolean }).waveActive = true;
  sim.wave = 1;
  sim.spawn('mite', 1);
  expect(sim.canCallWave).toBe(true);
  expect(sim.callWave()).toBe(true);
  expect(own(sim, tower).length, 'the mines stay down').toBe(down);
});

test('final review: mine ids stay unique however many a seeder has planted (they were tower id x 1000 + count)', () => {
  const { sim, tower } = field();
  const other = sim.place(MINES, 3, 4) ?? sim.place(MINES, 4, 3)!;
  other.age = 1;
  // The first seeder has already planted its thousandth mine: its next ids ran into the second seeder's.
  tower.planted = (other.id - tower.id) * 1000 - 1;
  run(sim, tower, 3);
  for (let i = 0; i < Math.round(3 / DT); i++) { other.cooldown -= DT; MECHANICS[MINES]!.step(sim, other, sim.stats(other), DT); }
  const ids = sim.mines.map((m) => m.id);
  expect(ids.length).toBeGreaterThan(2);
  expect(new Set(ids).size).toBe(ids.length);
});

/** A bug standing right on a mine, with as much health as the test says. */
function onMine(sim: CombatSim, x: number, z: number, kind: EnemyKind, hp = 1e6): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = hp;
  e.shield = 0;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;

test('the Mine seeder is catalog tower #18: support division, 130 / 120 / 210', () => {
  const t = TOWERS[MINES];
  expect(t.name).toBe('Minelayer');
  expect(t.div).toBe(4);
  expect(t.levels.map((l) => l.cost)).toEqual([130, 120, 210]);
  expect(t.levels.map((l) => l.damage)).toEqual([60, 100, 170]);
  expect(t.levels.map((l) => l.splash)).toEqual([0.7, 0.8, 0.9]);
  expect(t.levels.map((l) => l.mines)).toEqual([6, 8, 10]);
  expect(t.levels.map((l) => +(1 / l.rate).toFixed(2)), 'seconds between plantings').toEqual([2.5, 2.0, 1.6]);
  expect(t.levels.map((l) => l.range)).toEqual([2.2, 2.2, 2.2]);
  expect(t.levels.map((l) => l.armorPierce ?? 0), 'level 3 ignores armor').toEqual([0, 0, 1]);
  expect(CATALOG_ORDER).toContain(MINES);
  expect(MECHANICS[MINES]).toBeDefined();
});

test('value per credit reproduces the advisor table (sustained: one blast per planting)', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.52, 0.35, 0.27, 0.33, 0.16, 0.41, 0.32], [0.63, 0.38, 0.33, 0.37, 0.19, 0.41, 0.38], [0.48, 0.50, 0.43, 0.42, 0.23, 0.50, 0.39]],
    siege: [[0.45, 0.38, 0.31, 0.39, 0.17, 0.38, 0.37], [0.33, 0.45, 0.36, 0.39, 0.19, 0.55, 0.33], [0.25, 0.53, 0.45, 0.53, 0.23, 0.41, 0.49]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(MINES, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('it plants one mine every 2.5 s on the road within 2.2 tiles, up to 6 (level 1)', () => {
  const { sim, tower } = field();
  run(sim, tower, 2.4);
  expect(own(sim, tower).length, 'the first goes in at once').toBe(1);
  run(sim, tower, 2.5);
  expect(own(sim, tower).length).toBe(2);
  run(sim, tower, 30);
  const mines = own(sim, tower);
  expect(mines.length, 'capped at 6').toBe(6);
  for (const m of mines) expect(Math.hypot(m.x - tower.x, m.z - tower.z)).toBeLessThanOrEqual(2.2 + 1e-6);
  // On the road: each mine is on one of the stage's road samples.
  const spots = sim.mineSpots(tower.x, tower.z, 2.2);
  for (const m of mines) expect(spots.some((s) => Math.hypot(s.x - m.x, s.z - m.z) < 1e-6)).toBe(true);
  // Spread out: no two mines on the same spot.
  for (let i = 0; i < mines.length; i++) for (let j = i + 1; j < mines.length; j++) expect(Math.hypot(mines[i].x - mines[j].x, mines[i].z - mines[j].z)).toBeGreaterThan(0.4);
});

test('a ground bug sets it off: full damage at the centre, less at the edge, and the mine is gone', () => {
  const { sim, tower } = field();
  run(sim, tower, 0.3);
  const [m] = own(sim, tower);
  const centre = onMine(sim, m.x, m.z, 'skitter');
  const edge = onMine(sim, m.x + 0.6, m.z, 'skitter');
  const far = onMine(sim, m.x + 2, m.z, 'skitter');
  run(sim, tower, DT);
  expect(lost(centre)).toBeCloseTo(60, 5);
  const reach = 0.7 + ENEMIES.skitter.radius * 0.5;
  expect(lost(edge)).toBeCloseTo(60 * (1 - 0.45 * (0.6 / reach)), 5);
  expect(lost(far)).toBe(0);
  expect(own(sim, tower).some((x) => x === m), 'spent').toBe(false);
});

test('camouflaged and burrowed bugs set it off and take the blast; a flyer passes over', () => {
  for (const kind of ['stalker', 'burrower'] as const) {
    const { sim, tower } = field();
    run(sim, tower, 0.3);
    const [m] = own(sim, tower);
    const e = onMine(sim, m.x, m.z, kind);
    if (kind === 'burrower') { e.age = 2.2; e.underground = true; }
    run(sim, tower, DT);
    expect(lost(e), kind).toBeGreaterThan(0);
  }
  const { sim, tower } = field();
  run(sim, tower, 0.3);
  const [m] = own(sim, tower);
  const flyer = onMine(sim, m.x, m.z, 'warden');
  run(sim, tower, 0.5);
  expect(lost(flyer), 'the Flyer is above it').toBe(0);
  expect(own(sim, tower).length).toBeGreaterThan(0);
});

test('levels 1-2: armor counts and the mines are cleared with the wave; level 3: armor does not, they stay, capped at 10', () => {
  const { sim, tower } = field();
  run(sim, tower, 0.3);
  const [m] = own(sim, tower);
  const tank = onMine(sim, m.x, m.z, 'bulwark');
  run(sim, tower, DT);
  expect(lost(tank)).toBeCloseTo(60 - 8, 5);
  tank.x += 50; // off the field, so the next mines stay down
  run(sim, tower, 10);
  expect(own(sim, tower).length).toBeGreaterThan(0);
  MECHANICS[MINES]!.clear!(sim, tower, sim.stats(tower));
  expect(own(sim, tower).length, 'cleared with the wave').toBe(0);

  const l3 = field();
  upgrade(l3.sim, l3.tower, 2);
  run(l3.sim, l3.tower, 0.3);
  const [n] = own(l3.sim, l3.tower);
  const heavy = onMine(l3.sim, n.x, n.z, 'bulwark');
  run(l3.sim, l3.tower, DT);
  expect(lost(heavy), 'ignores armor').toBeCloseTo(170, 5);
  heavy.x += 50;
  run(l3.sim, l3.tower, 30);
  expect(own(l3.sim, l3.tower).length, 'capped at 10').toBe(10);
  MECHANICS[MINES]!.clear!(l3.sim, l3.tower, l3.sim.stats(l3.tower));
  expect(own(l3.sim, l3.tower).length, 'level 3 mines stay').toBe(10);
});

test('selling the seeder takes its mines away', () => {
  const { sim, tower } = field();
  run(sim, tower, 6);
  expect(own(sim, tower).length).toBeGreaterThan(0);
  expect(sim.sell(tower.id)).toBe(true);
  sim.step(DT);
  expect(sim.mines.filter((m) => m.owner === tower.id)).toEqual([]);
});

test('in the siege it plants on the tiles the swarm crosses most', () => {
  const { sim, tower } = field('siege');
  const spots = sim.mineSpots(tower.x, tower.z, 2.2);
  expect(spots.length, 'some of the swarm\'s road is in reach').toBeGreaterThan(0);
  run(sim, tower, 0.3);
  const [m] = own(sim, tower);
  const top = Math.max(...spots.map((s) => s.weight));
  const at = spots.find((s) => Math.hypot(s.x - m.x, s.z - m.z) < 1e-6);
  expect(at?.weight, 'the first mine is on the busiest tile').toBe(top);
  const e = onMine(sim, m.x, m.z, 'strider');
  run(sim, tower, DT);
  expect(lost(e)).toBeGreaterThan(0);
});
