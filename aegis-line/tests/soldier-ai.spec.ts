import { expect, test } from '@playwright/test';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { START, inYard, rowAt, tileX, tileZ } from '../src/sim/siege/map.ts';
import { decide, sideAt } from '../src/sim/siege/orders.ts';
import type { Soldier } from '../src/sim/siege/soldiers.ts';
import type { EnemyKind } from '../src/sim/config.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const man = (sim: SiegeSim) => sim.squad.soldiers[0];
const bug = (sim: SiegeSim, col: number, row: number, kind: EnemyKind = 'strider', toughness = 1000) =>
  sim.spawn(kind, toughness, { x: tileX(col), z: tileZ(row) });
const pack = (sim: SiegeSim, count: number, col: number, row: number) =>
  Array.from({ length: count }, (_, i) => bug(sim, col - 1 + (i % 5) * 0.4, row - (Math.floor(i / 5) % 3) * 0.15));
/** Decisions and soldiers only: the bugs stay where the test put them. */
const think = (sim: SiegeSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) { decide(sim, 1 / 60); sim.squad.step(1 / 60); each?.(); sim.events.length = 0; }
};
const on = (s: Soldier, col: number, row: number) => Math.hypot(s.x - tileX(col), s.z - tileZ(row)) < 0.1;
const outside = (s: Soldier) => Math.max(Math.abs(s.x), Math.abs(s.z)) > 5.5;

test('a lone bug biting the base is hunted down', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.callWave();
  sim.clearIncoming();
  const lone = bug(sim, 13, 10.65, 'strider', 1);
  let cleared = false;
  for (let i = 0; i < 12 * 60; i++) {
    sim.step(1 / 60);
    cleared ||= sim.events.some((e) => e.type === 'waveClear');
    sim.events.length = 0;
  }
  expect(lone.alive).toBe(false);
  expect(cleared).toBe(true);
});

test('bugs in the yard come before any side', () => {
  const sim = new SiegeSim('cadet', 1);
  pack(sim, 15, 9, 3.3);
  const intruder = bug(sim, 15, 12);
  think(sim, 6);
  expect(sim.projectiles.at(-1)!.target).toBe(intruder.id);
  expect(inYard(man(sim).x, man(sim).z)).toBe(true);
});

test('an approaching side is met outside the wall', () => {
  const sim = new SiegeSim('cadet', 1);
  pack(sim, 8, 12, 0.1);
  think(sim, 12);
  expect(on(man(sim), 12, 2)).toBe(true);
  expect(outside(man(sim))).toBe(true);
});

test('bugs at the wall are shot from its walkway', () => {
  const sim = new SiegeSim('cadet', 1);
  pack(sim, 10, 9.5, 3.3);
  let fired = 0;
  think(sim, 12, () => { fired += sim.events.filter((e) => e.type === 'rifle').length; });
  expect(man(sim).stance).toBe('wall');
  expect(rowAt(man(sim).z)).toBe(4);
  expect(fired).toBeGreaterThan(10);
});

test('with no wall left to climb on that side he fires from the yard', () => {
  const sim = new SiegeSim('cadet', 1);
  for (const piece of START.filter((p) => p.kind === 'wall' && p.row === 4)) {
    sim.sellStructure(sim.structureAt(piece.col, piece.row)!.id);
  }
  pack(sim, 10, 9.5, 3.3);
  let fired = 0;
  think(sim, 10, () => { fired += sim.events.filter((e) => e.type === 'rifle').length; });
  expect(man(sim).stance).toBe('ground');
  expect(inYard(man(sim).x, man(sim).z)).toBe(true);
  expect(fired).toBeGreaterThan(10);
});

test('outside, a close bug sends him back to the wall and he stays there', () => {
  const sim = new SiegeSim('cadet', 1);
  pack(sim, 8, 12, 0.1);
  think(sim, 12);
  expect(outside(man(sim))).toBe(true);
  const close = bug(sim, 12, 0.7);
  const orders = new Set<string>();
  let changes = 0, last = JSON.stringify(man(sim).order), tick = 0;
  think(sim, 14, () => {
    // It dithers right at the retreat distance.
    if (tick++ < 120) close.z = man(sim).z - (tick % 2 ? 1.45 : 1.55);
    const now = JSON.stringify(man(sim).order);
    if (now !== last) { changes++; last = now; orders.add(now); }
  });
  expect(man(sim).stance).toBe('wall');
  expect(sideAt(man(sim).x, man(sim).z)).toBe('N');
  expect(changes).toBeLessThanOrEqual(3);
  close.alive = false;
  sim.enemies = sim.enemies.filter((e) => e.alive);
  think(sim, 8);
  expect(man(sim).stance, 'the side is still under attack').toBe('wall');
});

test('he changes side only for half as many bugs again', () => {
  const sim = new SiegeSim('cadet', 1);
  pack(sim, 10, 9.5, 3.3);
  think(sim, 4);
  expect(man(sim).side).toBe('N');
  pack(sim, 12, 12, 14.7);
  think(sim, 6);
  expect(man(sim).side).toBe('N');
  pack(sim, 4, 12, 14.7);
  think(sim, 6);
  expect(man(sim).side).toBe('S');

  const even = new SiegeSim('cadet', 1);
  pack(even, 8, 9.5, 3.3);
  pack(even, 8, 12, 14.7);
  let changes = 0, side = '';
  think(even, 30, () => { const s = man(even).side ?? ''; if (s && s !== side) { changes++; side = s; } });
  expect(changes).toBe(1);
});

test('several soldiers spread over two attacked sides', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.credits = 1000;
  for (let i = 0; i < 3; i++) sim.hireSoldier();
  pack(sim, 12, 9.5, 3.3);
  pack(sim, 12, 12, 14.7);
  think(sim, 15);
  const sides = sim.squad.soldiers.map((s) => s.side).sort();
  expect(sides).toEqual(['N', 'N', 'S', 'S']);
  const perches = sim.squad.soldiers.filter((s) => s.perch).map((s) => `${s.perch!.col},${s.perch!.row}`);
  expect(new Set(perches).size).toBe(perches.length);
});

test('with nothing near he waits inside, by the first side of the wave', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.wave = 2; // East comes first.
  think(sim, 12);
  expect(on(man(sim), 16, 9)).toBe(true);
});

test('the same seed plays the same', () => {
  const play = () => {
    const sim = new SiegeSim('cadet', 7);
    sim.hireSoldier();
    sim.wave = 3;
    sim.callWave();
    for (let i = 0; i < 90 * 60; i++) { sim.step(1 / 60); sim.events.length = 0; }
    return { credits: sim.credits, kills: sim.kills, men: sim.squad.soldiers.map((s) => [s.x, s.z, s.hp, s.stance]) };
  };
  const first = play();
  expect(play()).toEqual(first);
  expect(first.kills).toBeGreaterThan(0);
});

test('a swarm is answered as soon as it leaves a far burrow', () => {
  const sim = new SiegeSim('cadet', 1);
  pack(sim, 8, 23.6, 9);
  think(sim, 14);
  expect(man(sim).side).toBe('E');
  expect(on(man(sim), 19, 9)).toBe(true);
});

test('soldiers never share a standing spot', () => {
  const apart = (sim: SiegeSim) => {
    const spots = sim.squad.soldiers.map((s) => `${s.x.toFixed(1)},${s.z.toFixed(1)}`);
    expect(new Set(spots).size, spots.join(' ')).toBe(spots.length);
  };
  const squad = () => {
    const sim = new SiegeSim('cadet', 1);
    sim.credits = 1000;
    for (let i = 0; i < 3; i++) sim.hireSoldier();
    return sim;
  };
  const out = squad();
  pack(out, 8, 23.6, 9);
  think(out, 16);
  apart(out);
  const home = squad();
  const biter = bug(home, 13, 10.65);
  biter.attacking = true;
  think(home, 14);
  apart(home);
  const idle = squad();
  idle.wave = 2;
  think(idle, 14);
  apart(idle);
});

test('he never walks out of the wall to climb a stray one', () => {
  const sim = new SiegeSim('cadet', 1);
  sim.credits = 1000;
  for (const [col, row] of [[8, 2], [9, 2], [15, 2], [16, 2]]) expect(sim.placeWall(col, row)).toBe(true);
  man(sim).side = 'N';
  man(sim).holding = true;
  pack(sim, 10, 15.5, 1.2);
  let strayed = false;
  think(sim, 20, () => {
    const order = man(sim).order;
    strayed ||= outside(man(sim)) || (order.kind === 'wall' && order.tile.row === 2);
  });
  expect(strayed).toBe(false);
});
