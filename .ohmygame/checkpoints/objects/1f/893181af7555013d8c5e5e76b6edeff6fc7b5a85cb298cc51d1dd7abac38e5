import { expect, test } from '@playwright/test';
import { SOLDIER } from '../src/sim/siege/config.ts';
import { colAt, rowAt, tileX, tileZ } from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { HOME, WALKWAY, type Soldier } from '../src/sim/siege/soldiers.ts';
import type { EnemyKind } from '../src/sim/config.ts';
import { fight } from './soldier-helpers.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const put = (s: Soldier, col: number, row: number) => { s.x = tileX(col); s.z = tileZ(row); };
const bug = (sim: SiegeSim, col: number, row: number, kind: EnemyKind = 'mite', toughness = 1) =>
  sim.spawn(kind, toughness, { x: tileX(col), z: tileZ(row) });
const man = (sim: SiegeSim) => sim.squad.soldiers[0];
const walk = (sim: SiegeSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) { sim.squad.step(1 / 60); each?.(); sim.events.length = 0; }
};
const shots = (sim: SiegeSim) => sim.events.filter((e) => e.type === 'rifle').length;
/** Puts the first soldier on a wall tile and clears what that produced. */
const perch = (sim: SiegeSim, col = 9, row = 4) => {
  sim.squad.order(man(sim), { kind: 'wall', tile: { col, row } });
  walk(sim, 8);
  expect(man(sim).stance).toBe('wall');
  sim.projectiles.length = 0;
  return man(sim);
};

test('standing, he fires about four rounds a second; walking, he holds fire', () => {
  const sim = new SiegeSim('cadet', 1);
  bug(sim, 11, 5, 'bulwark', 1000);
  let fired = 0;
  walk(sim, 5, () => { fired += shots(sim); });
  expect(fired).toBeGreaterThanOrEqual(18);
  expect(fired).toBeLessThanOrEqual(22);
  sim.squad.order(man(sim), { kind: 'ground', tile: { col: 9, row: 11 } });
  let walking = 0, firedWalking = 0;
  walk(sim, 3, () => { if (man(sim).moving) { walking++; firedWalking += shots(sim); } });
  expect(walking).toBeGreaterThan(60);
  expect(firedWalking).toBe(0);
});

test('a round hurts what it was fired at', () => {
  const sim = new SiegeSim('cadet', 1);
  const target = bug(sim, 11, 5, 'bulwark', 1000);
  const full = target.hp;
  for (let i = 0; i < 120; i++) { sim.squad.step(1 / 60); sim['stepProjectiles'](1 / 60); }
  expect(target.hp).toBeLessThan(full);
});

test('base biters come first, then the nearest', () => {
  const sim = new SiegeSim('cadet', 1);
  put(man(sim), 11, 6);
  sim.squad.order(man(sim), { kind: 'ground', tile: { col: 11, row: 6 } });
  const near = bug(sim, 10, 6, 'bulwark', 1000);
  const biter = bug(sim, 13, 7.35, 'bulwark', 1000);
  biter.attacking = true;
  walk(sim, 0.05);
  expect(sim.projectiles.at(-1)!.target).toBe(biter.id);
  biter.attacking = false;
  walk(sim, 1);
  expect(sim.projectiles.at(-1)!.target).toBe(near.id);
});

test('climbing takes 0.6 s and ends on the walkway, with a longer reach', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.squad.order(man(sim), { kind: 'wall', tile: { col: 9, row: 4 } });
  let climbing = 0;
  walk(sim, 8, () => { if (man(sim).stance === 'climbing') climbing++; });
  const s = man(sim);
  expect(s.stance).toBe('wall');
  expect(climbing / 60).toBeGreaterThan(0.5);
  expect(climbing / 60).toBeLessThan(0.75);
  expect(s.y).toBeCloseTo(WALKWAY, 5);
  expect([colAt(s.x), rowAt(s.z)]).toEqual([9, 4]);
  bug(sim, 9, 0.6, 'bulwark', 1000);
  let fired = 0;
  walk(sim, 1, () => { fired += shots(sim); });
  expect(fired).toBeGreaterThan(0);

  const low = new SiegeSim('cadet', 1);
  put(man(low), 9, 5);
  low.squad.order(man(low), { kind: 'ground', tile: { col: 9, row: 5 } });
  bug(low, 9, 1.6, 'bulwark', 1000);
  fired = 0;
  walk(low, 1, () => { fired += shots(low); });
  expect(fired, 'the same distance is out of reach from the ground').toBe(0);
});

test('one soldier per wall tile; gates, posts and towers cannot be climbed', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.hireSoldier();
  for (const s of sim.squad.soldiers) sim.squad.order(s, { kind: 'wall', tile: { col: 9, row: 4 } });
  walk(sim, 15);
  expect(sim.squad.soldiers.filter((s) => s.stance === 'wall')).toHaveLength(1);
  expect(sim.squad.soldiers.filter((s) => s.stance === 'ground')).toHaveLength(1);
  const other = new SiegeSim('cadet', 1);
  expect(other.place('pulse', 9, 6)).not.toBeNull();
  for (const [col, row] of [[12, 4], [7, 4], [9, 6]]) {
    other.squad.order(man(other), { kind: 'wall', tile: { col, row } });
    walk(other, 6);
    expect(man(other).stance, `${col},${row}`).toBe('ground');
  }
});

test('ground bugs chew the wall, not the man on it', () => {
  const sim = new SiegeSim('cadet', 1);
  // Gates made unbreakable, so the swarm picks the wall he stands on.
  for (const gate of sim.structures.filter((x) => x.kind === 'gate')) gate.hp = gate.maxHp = 100_000;
  const s = perch(sim);
  const attacker = bug(sim, 9, 3.3, 'strider', 1000);
  const wall = sim.structureAt(9, 4)!;
  fight(sim, 10);
  expect(attacker.attacking).toBe(true);
  expect(wall.hp).toBeLessThan(wall.maxHp);
  expect(s.hp).toBe(s.maxHp);
});

test('a ground bug that reaches him stops and bites; a Flyer passes; the Queen hurts all around her', () => {
  const sim = new SiegeSim('cadet', 1);
  put(man(sim), 12, 2);
  sim.squad.order(man(sim), { kind: 'ground', tile: { col: 12, row: 2 } });
  const biter = bug(sim, 12, 1.65, 'strider', 1000);
  const where = { x: biter.x, z: biter.z };
  fight(sim, 1);
  expect(man(sim).hp).toBeLessThan(man(sim).maxHp);
  expect(Math.hypot(biter.x - where.x, biter.z - where.z)).toBeLessThan(0.01);

  const sky = new SiegeSim('cadet', 1);
  put(man(sky), 12, 2);
  sky.squad.order(man(sky), { kind: 'ground', tile: { col: 12, row: 2 } });
  bug(sky, 12, 1.7, 'warden', 1000);
  fight(sky, 2);
  expect(man(sky).hp).toBe(man(sky).maxHp);

  for (const up of [false, true]) {
    const court = new SiegeSim('cadet', 1);
    if (up) perch(court); else { put(man(court), 9, 2); court.squad.order(man(court), { kind: 'ground', tile: { col: 9, row: 2 } }); }
    bug(court, 9, up ? 2.8 : 0.8, 'leviathan', 1000);
    fight(court, 1);
    expect(man(court).hp, up ? 'on the wall' : 'on the ground').toBeLessThan(man(court).maxHp);
  }
});

test('a wall collapsing under him drops him inside with a quarter less life', () => {
  for (const midway of [false, true]) {
    const sim = new SiegeSim('cadet', 1);
    if (midway) {
      sim.squad.order(man(sim), { kind: 'wall', tile: { col: 9, row: 4 } });
      for (let i = 0; i < 600 && !(man(sim).stance === 'climbing' && man(sim).climb > 0.4); i++) sim.squad.step(1 / 60);
      expect(man(sim).stance).toBe('climbing');
    } else perch(sim);
    sim.events.length = 0;
    sim.damageStructure(sim.structureAt(9, 4)!, 1e9);
    const s = man(sim);
    expect(s.stance).toBe('ground');
    expect([colAt(s.x), rowAt(s.z)]).toEqual([9, 5]);
    expect(s.y).toBe(0);
    expect(s.hp).toBeCloseTo(s.maxHp * 0.75, 5);
    walk(sim, 0);
    sim.squad.step(1 / 60);
    expect(sim.events.filter((e) => e.type === 'soldier' && e.op === 'fall').length).toBeLessThanOrEqual(1);
    expect(s.hp).toBeCloseTo(s.maxHp * 0.75, 5);
  }
});

test('selling or losing his wall otherwise puts him on open ground, unhurt', () => {
  const sim = new SiegeSim('cadet', 1);
  const s = perch(sim);
  expect(sim.canBuild(9, 4), 'not under his feet').toBe(false);
  expect(sim.place('pulse', 9, 5), 'the foot of the wall is free ground').not.toBeNull();
  expect(sim.sellStructure(sim.structureAt(9, 4)!.id)).toBe(true);
  walk(sim, 1);
  expect(s.stance).toBe('ground');
  expect(s.hp).toBe(s.maxHp);
  const under = sim.structureAt(colAt(s.x), rowAt(s.z));
  expect(under === undefined || under.kind === 'gate').toBe(true);
});

test('a new order brings him down the wall before he walks off', () => {
  const sim = new SiegeSim('cadet', 1);
  const s = perch(sim);
  sim.squad.order(s, { kind: 'home' });
  walk(sim, 0.3);
  expect(s.stance).toBe('climbing');
  walk(sim, 8);
  expect(s.stance).toBe('ground');
  expect([colAt(s.x), rowAt(s.z)]).toEqual([HOME[0].col, HOME[0].row]);
});

test('at zero life he falls and returns from home after twenty seconds', () => {
  const sim = new SiegeSim('cadet', 1);
  const s = man(sim);
  put(s, 12, 2);
  sim.events.length = 0;
  sim.squad.hurt(s, 1e9);
  expect(s.stance).toBe('down');
  expect(sim.events.some((e) => e.type === 'soldier' && e.op === 'down')).toBe(true);
  const target = bug(sim, 12, 1.65, 'strider', 1000);
  expect(sim.squad.biteTarget(target, 1)).toBeNull();
  expect(sim.canBuild(12, 6)).toBe(true);
  let fired = 0;
  walk(sim, SOLDIER.respawn - 0.2, () => { fired += shots(sim); });
  expect(fired).toBe(0);
  expect(s.stance).toBe('down');
  let returned = 0;
  walk(sim, 0.4, () => { returned += sim.events.filter((e) => e.type === 'soldier' && e.op === 'return').length; });
  expect(returned).toBe(1);
  expect(s.stance).toBe('ground');
  expect(s.hp).toBe(s.maxHp);
  expect([colAt(s.x), rowAt(s.z)]).toEqual([HOME[0].col, HOME[0].row]);
});

test('the end of the wave brings the fallen back at once', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.squad.hurt(man(sim), 1e9);
  sim.squad.rest();
  expect(man(sim).stance).toBe('ground');
  expect(man(sim).hp).toBe(man(sim).maxHp);
});

test('the artillery does not hurt him', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.callWave();
  sim.clearIncoming();
  expect(sim.strike(man(sim).x, man(sim).z)).toBe(true);
  sim['stepStrikes'](3);
  expect(man(sim).hp).toBe(man(sim).maxHp);
});
