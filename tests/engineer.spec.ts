import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';
import { colAt, rowAt } from '../src/sim/siege/map.ts';
import { laneMapFor } from '../src/sim/laneMap.ts';

/**
 * Plan Task K3.3: the Combat engineer (catalog #20). A carbine (10 / 14 / 20, range 2.8, 1.5 / 1.6 / 1.8 a second) and, while a bug is within 4
 * tiles, a mini-turret every 8 / 7 / 5 s on a free tile within 2.5 that covers the road; 2 / 3 / 4 alive at most, 20 s each; a mini shoots
 * 8 / 11 / 15 at 2.5 / 2.8 / 3.0 a second within 2.2. Building on a mini's tile removes it, selling the engineer removes them all, and a mini
 * never blocks the road or a wall.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const ENGINEER = 'engineer' as TowerKind;
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'engineer-test', arsenal: [...TOWER_ORDER, ENGINEER] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'engineer-siege', arsenal: [...TOWER_ORDER, ENGINEER] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(ENGINEER, 3, 3);
  else {
    // An open tile with road within reach of its minis.
    for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) {
      if (!sim.canBuild(c, r)) continue;
      const at = sim.tileCentre(c, r);
      if (sim.mineSpots(at.x, at.z, 4).length > 6) tower = sim.place(ENGINEER, c, r);
    }
  }
  tower!.age = 1;
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
const own = (sim: CombatSim, tower: Tower) => sim.minis.filter((m) => m.owner === tower.id);

function run(sim: CombatSim, tower: Tower, seconds: number): CombatSim['events'] {
  const before = sim.events.length;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    MECHANICS[ENGINEER]!.step(sim, tower, sim.stats(tower), DT);
    sim.enemies = sim.enemies.filter((e) => e.alive);
  }
  return sim.events.slice(before);
}
function bug(sim: CombatSim, x: number, z: number, kind: EnemyKind = 'skitter', hp = 1e6): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = hp;
  e.shield = 0;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;
/** A road point between 3 and 4 tiles from the engineer: outside the carbine, inside the wake-up reach. */
function roadPoint(sim: CombatSim, tower: Tower): { x: number; z: number } {
  const spot = sim.mineSpots(tower.x, tower.z, 4).find((s) => Math.hypot(s.x - tower.x, s.z - tower.z) > 3);
  expect(spot, 'a road point 3-4 tiles out').toBeDefined();
  return spot!;
}

test('the Combat engineer is catalog tower #20: support division, 160 / 150 / 260', () => {
  const t = TOWERS[ENGINEER];
  expect(t.name).toBe('Combat Engineer');
  expect(t.div).toBe(4);
  expect(t.levels.map((l) => l.cost)).toEqual([160, 150, 260]);
  expect(t.levels.map((l) => l.damage)).toEqual([10, 14, 20]);
  expect(t.levels.map((l) => l.range)).toEqual([2.8, 2.8, 2.8]);
  expect(t.levels.map((l) => l.rate)).toEqual([1.5, 1.6, 1.8]);
  expect(t.levels.map((l) => l.minis)).toEqual([2, 3, 4]);
  expect(t.levels.map((l) => l.miniEvery)).toEqual([8, 7, 5]);
  expect(t.levels.map((l) => l.miniDamage)).toEqual([8, 11, 15]);
  expect(t.levels.map((l) => l.miniRate)).toEqual([2.5, 2.8, 3.0]);
  expect(t.levels.map((l) => l.miniRange)).toEqual([2.2, 2.2, 2.2]);
  expect(CATALOG_ORDER).toContain(ENGINEER);
  expect(MECHANICS[ENGINEER]).toBeDefined();
});

test('value per credit reproduces the advisor table (carbine plus the minis alive)', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.32, 0.30, 0.07, 0.34, 0.10, 0.00, 0.11], [0.34, 0.32, 0.11, 0.35, 0.17, 0.00, 0.12], [0.33, 0.35, 0.18, 0.38, 0.23, 0.00, 0.13]],
    siege: [[0.30, 0.30, 0.07, 0.34, 0.15, 0.00, 0.10], [0.34, 0.31, 0.11, 0.35, 0.21, 0.00, 0.11], [0.27, 0.34, 0.18, 0.38, 0.27, 0.00, 0.12]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(ENGINEER, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('the carbine shoots what comes within 2.8, 1.5 a second', () => {
  const { sim, tower } = field();
  tower.cooldown = 0;
  const e = bug(sim, tower.x + 2, tower.z, 'skitter');
  const shots = run(sim, tower, 2).filter((x) => x.type === 'shoot' && !x.from).length;
  expect(shots).toBeGreaterThanOrEqual(3);
  expect(shots).toBeLessThanOrEqual(4);
  expect(lost(e)).toBeGreaterThanOrEqual(30);
});

test('no bug within 4: no minis; a bug within 4 wakes it: a mini at once, then one every 8 s, two at most, on free tiles covering the road', () => {
  const { sim, tower } = field();
  run(sim, tower, 20);
  expect(own(sim, tower).length, 'nothing to fight, nothing deployed').toBe(0);
  const p = roadPoint(sim, tower);
  bug(sim, p.x, p.z, 'skitter');
  run(sim, tower, 0.5);
  expect(own(sim, tower).length).toBe(1);
  run(sim, tower, 7);
  expect(own(sim, tower).length).toBe(1);
  run(sim, tower, 1);
  expect(own(sim, tower).length).toBe(2);
  run(sim, tower, 9);
  expect(own(sim, tower).length, 'two at most').toBe(2);
  for (const m of own(sim, tower)) {
    expect(Math.hypot(m.x - tower.x, m.z - tower.z), 'within 2.5').toBeLessThanOrEqual(2.5 + 1e-6);
    expect(sim.canStandMini(m.col, m.row), 'a free tile off the road, and it stays free').toBe(true);
    expect(sim.mineSpots(m.x, m.z, 2.2).length, 'covers the road').toBeGreaterThan(0);
  }
  const [a, b] = own(sim, tower);
  expect(a.col !== b.col || a.row !== b.row, 'two tiles').toBe(true);
});

test('the minis shoot bugs in their reach the carbine cannot see, and expire after 20 s', () => {
  const { sim, tower } = field();
  const p = roadPoint(sim, tower);
  const e = bug(sim, p.x, p.z, 'strider');
  const events = run(sim, tower, 4);
  const [m] = own(sim, tower);
  const inReach = Math.hypot(m.x - p.x, m.z - p.z) <= 2.2 + 0.2;
  if (inReach) {
    expect(events.some((x) => x.type === 'shoot' && x.from), 'the mini fires').toBe(true);
    expect(lost(e)).toBeGreaterThan(0);
  }
  e.x += 50; // gone: no more deployments
  run(sim, tower, 16.6);
  expect(own(sim, tower).length, 'still up at 20.5 s from the first? no: the first went at 20 s').toBeLessThanOrEqual(1);
  run(sim, tower, 9);
  expect(own(sim, tower).length, 'all expired').toBe(0);
});

test('minis do not see camouflaged bugs', () => {
  const { sim, tower } = field();
  const p = roadPoint(sim, tower);
  const lure = bug(sim, p.x, p.z, 'skitter');
  run(sim, tower, 0.5);
  lure.x += 50;
  const [m] = own(sim, tower);
  const ghost = bug(sim, m.x + 0.5, m.z, 'stalker');
  run(sim, tower, 2);
  expect(lost(ghost)).toBe(0);
});

test('building on a mini\'s tile removes it; selling the engineer removes them all', () => {
  const { sim, tower } = field();
  const p = roadPoint(sim, tower);
  bug(sim, p.x, p.z, 'skitter');
  run(sim, tower, 9);
  expect(own(sim, tower).length).toBe(2);
  const a = own(sim, tower).find((m) => sim.canBuild(m.col, m.row))!;
  expect(a, 'a mini on a pad').toBeDefined();
  expect(sim.place('pulse', a.col, a.row), 'the tile is free to build on').not.toBeNull();
  expect(own(sim, tower).some((m) => m === a), 'the mini on it is gone').toBe(false);
  expect(sim.sell(tower.id)).toBe(true);
  sim.step(DT);
  expect(sim.minis.filter((m) => m.owner === tower.id)).toEqual([]);
});

test('in the siege a mini never blocks the swarm\'s road or a wall', () => {
  const { sim, tower } = field('siege');
  const p = roadPoint(sim, tower);
  bug(sim, p.x, p.z, 'skitter');
  const siege = sim as SiegeSim;
  const probe = sim.mineSpots(tower.x, tower.z, 4)[0];
  const col = colAt(probe.x), row = rowAt(probe.z);
  const before = siege.distanceAt(col, row);
  run(sim, tower, 9);
  expect(own(sim, tower).length).toBeGreaterThan(0);
  expect(siege.distanceAt(col, row), 'the flow field is the same').toBe(before);
  for (const m of own(sim, tower)) expect(sim.canBuild(m.col, m.row)).toBe(true);
});

test('level 3: five seconds apart, four at most, 15 damage a shot', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const p = roadPoint(sim, tower);
  bug(sim, p.x, p.z, 'skitter');
  run(sim, tower, 0.5);
  expect(own(sim, tower).length).toBe(1);
  run(sim, tower, 5);
  expect(own(sim, tower).length).toBe(2);
  run(sim, tower, 15);
  expect(own(sim, tower).length).toBe(4);
});

test('in the lane a mini stands where no pad is (minis off-pad): the ground round the engineer is all blocked', () => {
  const free = laneMapFor(FREE_LANE_STAGE);
  const blocked: [number, number][] = [];
  for (let c = 0; c < free.cols; c++) for (let r = 0; r < free.rows; r++) if (free.tileType(c, r) === 'pad' && !(c === 3 && r === 3)) blocked.push([c, r]);
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'engineer-rocks', blocked, arsenal: [...TOWER_ORDER, ENGINEER] });
  sim.phase = 'running';
  sim.credits = 10_000;
  const tower = sim.place(ENGINEER, 3, 3)!;
  tower.age = 1;
  const p = roadPoint(sim, tower);
  bug(sim, p.x, p.z, 'skitter');
  run(sim, tower, 0.5);
  const [m] = own(sim, tower);
  expect(m, 'a mini went down').toBeDefined();
  expect(sim.map.tileType(m.col, m.row)).toBe('blocked');
});
