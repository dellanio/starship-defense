import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Projectile, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.3: the Mortar battery (catalog #8). A lob of 1.6 s with a big blast and a long reach (7 / 7.5 / 8 tiles, nothing closer than 1.5).
 * It aims by itself at the densest cluster of bugs it can see, or at the reticle the player sets (`setAim`); at level 3 each shell leaves a pool
 * of napalm on the ground. Bugs are put on the road by hand and frozen (a full slow), so where they are is exactly where the shell is aimed.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const MORTAR = 'mortar' as TowerKind;
const PAD: [number, number] = [3, 3];
const DT = 1 / 60;

function field() {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'mortar-test', arsenal: [...TOWER_ORDER, MORTAR] });
  sim.phase = 'running';
  sim.credits = 100_000;
  const tower = sim.place(MORTAR, ...PAD)!;
  tower.age = 1;
  return { sim, tower };
}
const upgrade = (sim: Sim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A frozen bug on the road at a path distance: a full slow means the shell's lead puts it where it stands. */
function onRoad(sim: Sim, dist: number, kind: EnemyKind = 'strider'): Enemy {
  const e = sim.spawn(kind, 1, dist);
  e.slow = 1; e.slowTime = 1e6;
  e.hp = e.maxHp = 1e6;
  return e;
}
/** Path distances at which the road is between `lo` and `hi` tiles from the tower, in order. */
function reach(sim: Sim, tower: Tower, lo: number, hi: number): number[] {
  const out: number[] = [];
  const probe = { x: 0, z: 0, dx: 0, dz: 0 };
  for (let d = 0; d < sim.map.pathLength; d += 0.1) {
    sim.map.samplePath(d, probe);
    const g = gap(probe, tower);
    if (g >= lo && g <= hi) out.push(d);
  }
  return out;
}
/** Where the road is at a path distance. */
function posAt(sim: Sim, dist: number): { x: number; z: number } {
  const probe = { x: 0, z: 0, dx: 0, dz: 0 };
  sim.map.samplePath(dist, probe);
  return { x: probe.x, z: probe.z };
}
const shells = (sim: CombatSim): Projectile[] => sim.projectiles.filter((p) => p.kind === (MORTAR as string));
function fire(sim: CombatSim, tower: Tower): Projectile | undefined {
  tower.cooldown = 0;
  const before = shells(sim).length;
  MECHANICS[MORTAR]!.step(sim, tower, sim.stats(tower), DT);
  return shells(sim).length > before ? shells(sim)[shells(sim).length - 1] : undefined;
}
/** Flies every shell home in 1/60 s steps (the bugs are not stepped, so they stay where they were put). */
function land(sim: CombatSim): void {
  for (let i = 0; i < 200 && shells(sim).length > 0; i++) (sim as unknown as { stepProjectiles(dt: number): void }).stepProjectiles(DT);
}

// ------------------------------------------------------------------------------------------------ the record

test('Mortar is catalog tower #8: heavy division, area damage over a long reach, napalm at level 3', () => {
  const t = TOWERS[MORTAR];
  expect(t.name).toBe('Mortar');
  expect(t.div).toBe(2);
  expect(t.roles).toEqual(['aoe', 'global']);
  expect(t.levels.map((l) => l.cost)).toEqual([170, 160, 280]);
  expect(t.levels.map((l) => l.damage)).toEqual([40, 70, 120]);
  expect(t.levels.map((l) => l.range), 'range 7 / 7.5 / 8').toEqual([7, 7.5, 8]);
  expect(t.levels.map((l) => l.minRange), 'nothing closer than 1.5').toEqual([1.5, 1.5, 1.5]);
  expect(t.levels.map((l) => l.rate)).toEqual([0.33, 0.36, 0.4]);
  expect(t.levels.map((l) => l.splash)).toEqual([1.6, 1.8, 2.0]);
  expect(t.levels.map((l) => l.flight), 'a lob of 1.6 s').toEqual([1.6, 1.6, 1.6]);
  expect(t.levels.map((l) => l.dot ?? 0), 'napalm 10 dps at level 3 only').toEqual([0, 0, 10]);
  expect(t.levels.map((l) => l.dotTime ?? 0)).toEqual([0, 0, 3]);
  const order = CATALOG_ORDER;
  expect(order.indexOf('rail'), 'catalog number 8: after the Sniper').toBeLessThan(order.indexOf(MORTAR));
  expect(order.indexOf(MORTAR), 'and before the Optical, #14').toBeLessThan(order.indexOf('optical'));
  expect(TOWER_ORDER, 'free play keeps its five').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[MORTAR], 'registered').toBeDefined();
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.45, 0.20, 0.16, 0.17, 0.07, 0.12, 0.07], [0.56, 0.22, 0.19, 0.18, 0.07, 0.11, 0.07], [0.48, 0.27, 0.25, 0.24, 0.08, 0.17, 0.08]],
    siege: [[0.47, 0.25, 0.19, 0.23, 0.07, 0.13, 0.09], [0.30, 0.30, 0.24, 0.22, 0.07, 0.13, 0.08], [0.34, 0.28, 0.28, 0.28, 0.08, 0.19, 0.10]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(MORTAR, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the aim

test('auto: it aims at the densest cluster it can see, not at the bug in front', () => {
  const { sim, tower } = field();
  const window = reach(sim, tower, 2.5, 6.5);
  expect(window.length, 'the road passes within reach of the pad').toBeGreaterThan(40);
  const d0 = window[Math.floor(window.length / 2)];
  // A lone bug further along the road (the one a gun would shoot), and four bugs bunched up behind it.
  const pack = [0, 0.25, 0.5, 0.75].map((k) => onRoad(sim, d0 + k));
  const centre = { x: pack.reduce((s, e) => s + e.x, 0) / 4, z: pack.reduce((s, e) => s + e.z, 0) / 4 };
  const loneAt = window.find((d) => gap(posAt(sim, d), centre) > 2.2);
  expect(loneAt, 'a spot in reach, well away from the bunch').toBeDefined();
  const lone = onRoad(sim, loneAt!);
  const shell = fire(sim, tower)!;
  expect(shell, 'a shell is in the air').toBeDefined();
  const toPack = Math.min(...pack.map((e) => gap({ x: shell.tx, z: shell.tz }, e)));
  expect(toPack, 'aimed on the bunch').toBeLessThan(0.3);
  expect(gap({ x: shell.tx, z: shell.tz }, lone), 'not on the lone bug').toBeGreaterThan(1.2);
  expect(gap({ x: shell.tx, z: shell.tz }, centre)).toBeLessThan(1.0);
});

test('it flies for 1.6 s and lands where it was aimed; the blast falls off like the Howitzer\'s', () => {
  const { sim, tower } = field();
  const d0 = reach(sim, tower, 3, 5)[10];
  const centre = onRoad(sim, d0);
  const shell = fire(sim, tower)!;
  expect(shell.duration, 'flight time').toBeCloseTo(1.6, 5);
  const splash = 1.6;
  // A second bug a known distance from the impact.
  const aim = { x: shell.tx, z: shell.tz };
  const off = onRoad(sim, d0 + 0.8);
  const offGap = gap(off, aim);
  expect(offGap, 'inside the blast').toBeLessThan(splash);
  let flown = 0;
  while (shells(sim).length > 0 && flown < 3) { (sim as unknown as { stepProjectiles(dt: number): void }).stepProjectiles(DT); flown += DT; }
  expect(flown, 'landed after 1.6 s').toBeCloseTo(1.6, 1);
  const reachOf = (e: Enemy) => splash + ENEMIES[e.kind].radius * 0.5;
  // The Howitzer's falloff, then the game's armor rule (a hit never does less than a fifth of itself).
  const want = (e: Enemy) => {
    const raw = 40 * (1 - 0.45 * (gap(e, aim) / reachOf(e)));
    return Math.max(0.2 * raw, raw - ENEMIES[e.kind].armor);
  };
  expect(centre.maxHp - centre.hp, 'the bug under the shell').toBeCloseTo(want(centre), 0);
  expect(off.maxHp - off.hp, 'the bug off to one side takes less').toBeCloseTo(want(off), 0);
  expect(off.maxHp - off.hp).toBeLessThan(centre.maxHp - centre.hp);
});

test('nothing closer than 1.5 tiles is shot, and a bug that is out of reach is ignored', () => {
  const { sim, tower } = field();
  const close = reach(sim, tower, 0.2, 1.4);
  const far = reach(sim, tower, 7.2, 12);
  const a = onRoad(sim, close[0]);
  const b = onRoad(sim, far[0]);
  expect(gap(a, tower), 'one is inside the minimum range').toBeLessThan(1.5);
  expect(gap(b, tower), 'one is beyond the reach').toBeGreaterThan(7.05);
  expect(fire(sim, tower), 'no target: no shell').toBeUndefined();
  const mid = onRoad(sim, reach(sim, tower, 4, 5)[0]);
  const shell = fire(sim, tower)!;
  expect(gap({ x: shell.tx, z: shell.tz }, mid), 'it shoots the one it can').toBeLessThan(0.3);
});

// ------------------------------------------------------------------------------------------------ the reticle

test('a reticle is kept shot after shot while bugs are under it, until it is cleared', () => {
  const { sim, tower } = field();
  const d = reach(sim, tower, 3, 5);
  const spot = onRoad(sim, d[0]);
  // A much bigger bunch somewhere else in reach, which auto would prefer.
  for (let k = 0; k < 5; k++) onRoad(sim, d[d.length - 1] - k * 0.2);
  sim.setAim(tower.id, spot.x, spot.z);
  expect(tower.aim).toEqual({ x: spot.x, z: spot.z });
  for (let i = 0; i < 3; i++) {
    const shell = fire(sim, tower)!;
    expect(gap({ x: shell.tx, z: shell.tz }, spot), `shell ${i + 1} on the reticle`).toBeLessThan(1e-9);
    land(sim);
  }
  expect(tower.aim, 'still set').not.toBeNull();
  sim.setAim(tower.id, 0, null);
  expect(tower.aim, 'cleared').toBeNull();
  const auto = fire(sim, tower)!;
  expect(gap({ x: auto.tx, z: auto.tz }, spot), 'back on auto').toBeGreaterThan(1.0);
});

test('with a reticle set the battery holds fire until a bug is under it', () => {
  const { sim, tower } = field();
  const d = reach(sim, tower, 3, 5);
  const there = onRoad(sim, d[0]);
  const elsewhere = onRoad(sim, d[d.length - 1]);
  sim.setAim(tower.id, there.x, there.z);
  there.alive = false;
  expect(fire(sim, tower), 'the reticle is on bare ground').toBeUndefined();
  expect(elsewhere.alive).toBe(true);
  const back = onRoad(sim, d[0]);
  expect(fire(sim, tower), 'a bug walks into it').toBeDefined();
  expect(back.alive).toBe(true);
});

test('a reticle out of range is dropped, and so is one inside the minimum range', () => {
  const { sim, tower } = field();
  onRoad(sim, reach(sim, tower, 3, 5)[0]);
  sim.setAim(tower.id, tower.x + 9, tower.z);
  expect(tower.aim, 'it is stored when it is set').not.toBeNull();
  const shell = fire(sim, tower);
  expect(tower.aim, 'out of range: dropped at the next shot').toBeNull();
  expect(shell, 'and the battery went on to auto').toBeDefined();
  land(sim);
  sim.setAim(tower.id, tower.x + 0.8, tower.z);
  fire(sim, tower);
  expect(tower.aim, 'inside the minimum range: dropped').toBeNull();
});

test('selling the tower takes its reticle and its napalm with it', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const e = onRoad(sim, reach(sim, tower, 3, 5)[0]);
  fire(sim, tower);
  land(sim);
  expect(sim.zones.length, 'a pool is burning').toBe(1);
  expect(sim.sell(tower.id)).toBe(true);
  sim.step(DT);
  expect(sim.zones, 'the pool went with the tower').toHaveLength(0);
  expect(e.alive).toBe(true);
});

// ------------------------------------------------------------------------------------------------ napalm

test('level 3: each shell leaves a pool of 0.6 x splash for 3 s that burns 10 dps true to the bugs in it; levels 1 and 2 leave none', () => {
  for (const level of [0, 1]) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    onRoad(sim, reach(sim, tower, 3, 5)[0]);
    fire(sim, tower);
    land(sim);
    expect(sim.zones, `level ${level + 1}: no pool`).toHaveLength(0);
  }
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const e = onRoad(sim, reach(sim, tower, 3, 5)[0], 'bulwark');
  const shell = fire(sim, tower)!;
  land(sim);
  expect(sim.zones).toHaveLength(1);
  const [zone] = sim.zones;
  expect(zone.radius, '0.6 x the level-3 splash of 2.0').toBeCloseTo(1.2, 5);
  expect(zone.time).toBeCloseTo(3, 5);
  expect(gap(zone, { x: shell.tx, z: shell.tz })).toBeLessThan(1e-9);
  // True damage: a Bulwark's armor (8) does not touch it. Measure one second of standing in the pool, with the tower out of the way.
  tower.cooldown = 1e9;
  const before = e.hp;
  for (let i = 0; i < 60; i++) sim.step(DT);
  const burned = before - e.hp;
  expect(burned, 'about 10 damage in a second, armor ignored').toBeGreaterThan(9);
  expect(burned).toBeLessThan(10.5);
  for (let i = 0; i < 150; i++) sim.step(DT);
  expect(sim.zones, 'the pool is out after 3 s').toHaveLength(0);
});

test('napalm shows a camouflaged bug that stands in it for 3 s', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const hidden = onRoad(sim, reach(sim, tower, 3, 5)[0]);
  const bunch = onRoad(sim, reach(sim, tower, 3, 5)[0] + 0.2);
  fire(sim, tower);
  hidden.camo = true;
  land(sim);
  // The camouflaged one could not be picked, so the shell went to the visible one; the pool is wide enough to cover both.
  expect(bunch.alive).toBe(true);
  tower.cooldown = 1e9;
  sim.step(DT);
  expect(hidden.reveal, 'marked while it stands in the fire').toBeGreaterThan(2.9);
});

// ------------------------------------------------------------------------------------------------ the siege

test('in the siege it lobs at the densest cluster just the same', () => {
  const sim = new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'mortar-siege', arsenal: [...TOWER_ORDER, MORTAR] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(MORTAR, c, r);
  expect(tower, 'a tile to build on').not.toBeNull();
  tower!.age = 1;
  const make = (dx: number, dz: number) => {
    const e = sim.spawn('strider', 1);
    e.x = tower!.x + dx; e.z = tower!.z + dz; e.attacking = true;
    e.hp = e.maxHp = 1e6;
    return e;
  };
  make(0, 5.5);
  const pack = [make(4, 0), make(4.2, 0.3), make(4.4, -0.2), make(4.1, -0.4)];
  const shell = fire(sim, tower!)!;
  expect(shell).toBeDefined();
  expect(Math.min(...pack.map((e) => gap({ x: shell.tx, z: shell.tz }, e))), 'aimed into the bunch').toBeLessThan(0.5);
  land(sim);
  expect(pack.every((e) => e.hp < e.maxHp), 'the whole bunch took the blast').toBe(true);
});
