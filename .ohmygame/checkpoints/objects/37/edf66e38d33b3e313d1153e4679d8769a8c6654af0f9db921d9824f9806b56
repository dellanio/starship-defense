import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K1.2: the Polymer cannon. It throws a glob of foam that coats the most advanced bug that is not coated yet: the coat slows
 * it, from level 2 it eats at it with acid (true damage) and spreads to its neighbours, and from level 3 it corrodes armor. The cannon
 * itself does no damage. Bugs are frozen with a long stun so they stay exactly where the test put them; the stun does not touch coats.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const POLYMER = 'polymer' as TowerKind;
const PAD: [number, number] = [3, 3];

function field() {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'polymer-test', arsenal: [...TOWER_ORDER, POLYMER] });
  sim.phase = 'running';
  sim.credits = 100_000;
  const tower = sim.place(POLYMER, ...PAD)!;
  tower.age = 1;
  return { sim, tower };
}
const upgrade = (sim: Sim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

/** The path distance of a straight stretch whose middle is within 1.5 tiles of the tower: bugs placed there are 1 tile of distance = 1 tile of space. */
function straight(sim: Sim, tower: Tower): number {
  const a = { x: 0, z: 0, dx: 0, dz: 0 }, b = { x: 0, z: 0, dx: 0, dz: 0 }, m = { x: 0, z: 0, dx: 0, dz: 0 };
  for (let d = 1.2; d < sim.map.pathLength - 1.2; d += 0.05) {
    sim.map.samplePath(d - 1.1, a); sim.map.samplePath(d + 1.1, b); sim.map.samplePath(d, m);
    if (Math.abs(a.dx - b.dx) < 1e-9 && Math.abs(a.dz - b.dz) < 1e-9 && Math.hypot(m.x - tower.x, m.z - tower.z) < 1.5) return d;
  }
  throw new Error('no straight stretch beside the pad');
}
/** A frozen bug at a path distance, with health that survives the test. */
function bug(sim: Sim, kind: EnemyKind, dist: number): Enemy {
  const e = sim.spawn(kind, 1, dist);
  sim.applyStun(e, 999);
  e.hp = e.maxHp = 1e6;
  return e;
}
const gap = (a: Enemy, b: Enemy) => Math.hypot(a.x - b.x, a.z - b.z);
/** Fires one glob now and steps until it has landed. */
function volley(sim: Sim, tower: Tower, seconds = 3): void {
  tower.cooldown = 0;
  for (let t = 0, fired = false; t < seconds; t += 0.02) {
    sim.step(0.02);
    if (sim.projectiles.some((p) => p.kind === (POLYMER as string))) fired = true;
    else if (fired) return;
  }
}
const coated = (e: Enemy) => e.coat !== null;

// ------------------------------------------------------------------------------------------------ the record

test('Polymer is catalog tower #4: light division, control and anti-armor, no direct damage', () => {
  const t = TOWERS[POLYMER];
  expect(t.name).toBe('Polymer');
  expect(t.div).toBe(1);
  expect(t.roles).toEqual(['control', 'antiArmor']);
  expect(t.levels.map((l) => l.cost)).toEqual([100, 100, 170]);
  expect(t.levels.map((l) => l.damage)).toEqual([0, 0, 0]);
  expect(t.levels.map((l) => l.range)).toEqual([2.8, 3.0, 3.2]);
  expect(t.levels.map((l) => l.rate)).toEqual([0.8, 0.85, 0.9]);
  expect(t.levels.map((l) => l.slow)).toEqual([0.45, 0.5, 0.55]);
  expect(t.levels.map((l) => l.dot ?? 0)).toEqual([0, 6, 14]);
  expect(t.levels.map((l) => l.dotTime)).toEqual([4, 4, 4]);
  expect(t.levels.map((l) => l.splash ?? 0)).toEqual([0, 0.6, 0.8]);
  expect(t.levels.map((l) => l.corrode ?? 0)).toEqual([0, 0, 3]);
  // Catalog number 4: after the Flak (and the Disc, #3), before the Cryo; towers that are not built yet do not move it.
  const placed = (k: string) => CATALOG_ORDER.indexOf(k as TowerKind);
  expect(placed(POLYMER)).toBeGreaterThan(placed('flak'));
  expect(placed(POLYMER)).toBeLessThan(placed('cryo'));
  expect(MECHANICS[POLYMER]).toBeDefined();
});

test('value per credit reproduces the advisor table (DoT only; the slow is a control value)', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0, 0, 0, 0, 0, 0, 0], [0.4, 0.2, 0.15, 0.17, 0.03, 0.11, 0.07], [0.66, 0.31, 0.19, 0.26, 0.04, 0.18, 0.11]],
    siege: [[0, 0, 0, 0, 0, 0, 0], [0.48, 0.26, 0.2, 0.21, 0.03, 0.15, 0.09], [0.81, 0.42, 0.31, 0.32, 0.04, 0.24, 0.14]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(POLYMER, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the mechanic

test('it throws a glob that takes time to land, and does no damage itself', () => {
  const { sim, tower } = field();
  const d = straight(sim, tower);
  const e = bug(sim, 'strider', d);
  tower.cooldown = 0;
  sim.step(0.02);
  const glob = sim.projectiles.find((p) => p.kind === (POLYMER as string));
  expect(glob, 'a glob is in the air').toBeDefined();
  expect(glob!.owner).toBe(tower.id);
  expect(e.coat, 'not instantly').toBeNull();
  volley(sim, tower);
  expect(coated(e), 'coated on landing').toBe(true);
  expect(e.hp, 'a level 1 coat only slows').toBe(e.maxHp);
});

test('final review: a glob that lands on a bug which went underground in flight leaves it uncoated', () => {
  const { sim, tower } = field();
  const e = bug(sim, 'strider', straight(sim, tower));
  tower.cooldown = 0;
  sim.step(0.02);
  const glob = sim.projectiles.find((p) => p.kind === (POLYMER as string))!;
  expect(glob).toBeDefined();
  e.underground = true;
  MECHANICS[POLYMER]!.land!(sim, glob, tower);
  expect(e.coat, 'a buried bug is not coated').toBeNull();
});

test('it only fires with a bug in range', () => {
  const { sim, tower } = field();
  tower.cooldown = 0;
  sim.step(0.02);
  expect(sim.projectiles, 'nothing in range').toEqual([]);
  const far = bug(sim, 'strider', 0.5);
  expect(Math.hypot(far.x - tower.x, far.z - tower.z), 'the probe is out of reach').toBeGreaterThan(TOWERS[POLYMER].levels[0].range + ENEMIES.strider.radius * 0.5 + 0.05);
  sim.step(0.02);
  expect(sim.projectiles, 'a bug beyond 2.8 tiles').toEqual([]);
});

test('coats the most advanced uncoated bug', () => {
  const { sim, tower } = field();
  const d = straight(sim, tower);
  const back = bug(sim, 'strider', d - 0.8);
  const front = bug(sim, 'strider', d + 0.8);
  volley(sim, tower);
  expect(coated(front), 'the one furthest along first').toBe(true);
  expect(coated(back)).toBe(false);
  volley(sim, tower);
  expect(coated(back), 'then the next one, not the coated one again').toBe(true);
  // With everything coated it keeps the most advanced one topped up.
  front.coat!.time = 0.5;
  back.coat!.time = 3;
  volley(sim, tower);
  expect(front.coat!.time, 'refreshed').toBeGreaterThan(3.5);
});

test('splash coat reaches 0 / 0.6 / 0.8 tiles round the target', () => {
  for (const [level, reach] of [[0, 0], [1, 0.6], [2, 0.8]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const d = straight(sim, tower);
    const target = bug(sim, 'strider', d + 0.5);
    const inside = bug(sim, 'strider', d + 0.5 - Math.max(0.2, reach - 0.12));
    const outside = bug(sim, 'strider', d + 0.5 - (reach + ENEMIES.strider.radius * 0.5 + 0.3));
    expect(gap(target, inside), 'test geometry').toBeLessThan(Math.max(0.5, reach));
    volley(sim, tower);
    expect(coated(target), `L${level + 1} target`).toBe(true);
    expect(coated(inside), `L${level + 1} neighbour ${gap(target, inside).toFixed(2)} away`).toBe(level > 0);
    expect(coated(outside), `L${level + 1} bug ${gap(target, outside).toFixed(2)} away`).toBe(false);
  }
});

test('slow .45 / .50 / .55 for 4 s, and a boss slows by half (the pace rule)', () => {
  for (const [level, slow] of [[0, 0.45], [1, 0.5], [2, 0.55]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const e = bug(sim, 'strider', straight(sim, tower));
    volley(sim, tower);
    expect(e.coat!.slow, `L${level + 1}`).toBe(slow);
    expect(e.coat!.time, 'coat lasts 4 s from landing').toBeGreaterThan(3.4);
    expect(e.coat!.time).toBeLessThanOrEqual(4);
  }
  // The pace rule itself: a slow of 0.45 holds a Strider to 55% of its speed and the Queen to 77.5%.
  const sim = new Sim('commander', 1);
  sim.phase = 'running';
  const strider = sim.spawn('strider', 1, 3), queen = sim.spawn('leviathan', 1, 8);
  for (const e of [strider, queen]) sim.applyCoat(e, { slow: 0.45, dot: 0, corrode: 0 }, 4);
  const from = [strider.dist, queen.dist];
  for (let i = 0; i < 20; i++) sim.step(0.05);
  expect((strider.dist - from[0]) / ENEMIES.strider.speed, 'Strider').toBeCloseTo(0.55, 1);
  expect((queen.dist - from[1]) / ENEMIES.leviathan.speed, 'Queen').toBeCloseTo(0.775, 1);
});

test('acid: 0 / 6 / 14 damage per second, true damage, whatever the armor', () => {
  for (const [level, dps] of [[0, 0], [1, 6], [2, 14]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const e = bug(sim, 'bulwark', straight(sim, tower));
    volley(sim, tower);
    // The tower would keep refreshing the coat: take it away so only the coat already on the bug acts.
    expect(sim.sell(tower.id)).toBe(true);
    const hp = e.hp;
    for (let i = 0; i < 20; i++) sim.step(0.05);
    expect(hp - e.hp, `L${level + 1} one second of acid on armor 8`).toBeCloseTo(dps, 1);
  }
});

test('L3 corrodes 3 armor while the coat lasts, never below 0, and does not stack with another source', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const d = straight(sim, tower);
  const tank = bug(sim, 'bulwark', d);
  const light = bug(sim, 'strider', d + 1.4);
  volley(sim, tower); volley(sim, tower);
  expect(coated(tank) && coated(light)).toBe(true);
  const hit = (e: Enemy) => { const before = e.hp; sim.damage(e, 10, null, false); return before - e.hp; };
  expect(hit(tank), 'armor 8 less 3: 10 does 5, not 2').toBeCloseTo(5, 6);
  expect(hit(light), 'armor 1 stops at 0: 10 does 10').toBeCloseTo(10, 6);
  // Another corrosive source (the Overclock cloud, later) takes the stronger value, it never adds.
  sim.applyCoat(tank, { slow: 0, dot: 0, corrode: 2 }, 3);
  expect(tank.coat!.corrode).toBe(3);
  expect(hit(tank)).toBeCloseTo(5, 6);
  // Lower levels do not corrode.
  const low = field();
  const e = bug(low.sim, 'bulwark', straight(low.sim, low.tower));
  volley(low.sim, low.tower);
  const before = e.hp;
  low.sim.damage(e, 10, null, false);
  expect(before - e.hp, 'L1 leaves armor alone').toBeCloseTo(2, 6);
});

test('the coat expires after 4 s and a new glob refreshes it', () => {
  const { sim, tower } = field();
  const e = bug(sim, 'strider', straight(sim, tower));
  volley(sim, tower);
  tower.cooldown = 999; // hold fire
  for (let i = 0; i < 70; i++) sim.step(0.05);
  expect(e.coat, 'still there at 3.5 s').not.toBeNull();
  for (let i = 0; i < 15; i++) sim.step(0.05);
  expect(e.coat, 'gone after four seconds').toBeNull();
  for (let i = 0; i < 40; i++) sim.step(0.05);
  expect(e.slow, 'and the slow wears off with it').toBe(0);
  volley(sim, tower);
  expect(e.coat).not.toBeNull();
  tower.cooldown = 999;
  for (let i = 0; i < 60; i++) sim.step(0.05);
  expect(e.coat!.time, 'one second of 4 left').toBeLessThan(1.2);
  tower.cooldown = 0;
  volley(sim, tower);
  expect(e.coat!.time, 'refreshed to a full coat').toBeGreaterThan(3.4);
});

test('camouflaged bugs are not targeted, an underground one is not coated by the splash', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 1);
  const d = straight(sim, tower);
  const hidden = bug(sim, 'strider', d);
  hidden.camo = true;
  tower.cooldown = 0;
  sim.step(0.02);
  expect(sim.projectiles, 'nothing it can see').toEqual([]);
  hidden.camo = false;
  const target = bug(sim, 'strider', d + 0.4);
  const buried = bug(sim, 'strider', d + 0.1);
  buried.underground = true;
  volley(sim, tower);
  expect(coated(target)).toBe(true);
  expect(coated(buried), 'nothing reaches underground').toBe(false);
});
