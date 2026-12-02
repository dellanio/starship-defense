import { expect, test } from '@playwright/test';
import { SOLDIER } from '../src/sim/siege/config.ts';
import { START, colAt, inYard, rowAt, tileX, tileZ } from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { HOME, type Soldier } from '../src/sim/siege/soldiers.ts';
import { fight } from './soldier-helpers.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const GATES = START.filter((s) => s.kind === 'gate');
/** Moves the squad alone, so no decision overrides the order under test. */
const walk = (sim: SiegeSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) { sim.squad.step(1 / 60); each?.(); sim.events.length = 0; }
};
const on = (s: Soldier, col: number, row: number) => Math.hypot(s.x - tileX(col), s.z - tileZ(row)) < 0.1;
const put = (s: Soldier, col: number, row: number) => { s.x = tileX(col); s.z = tileZ(row); };
/** A bug standing still at fractional tile coordinates. */
const bug = (sim: SiegeSim, col: number, row: number) => sim.spawn('mite', 1, { x: tileX(col), z: tileZ(row) });
const go = (sim: SiegeSim, col: number, row: number) => sim.squad.order(sim.squad.soldiers[0], { kind: 'ground', tile: { col, row } });
const onGate = (s: Soldier) => GATES.find((g) => g.col === colAt(s.x) && g.row === rowAt(s.z));
const gateSide = (g: { col: number; row: number }) => (g.row === 4 ? 'N' : g.row === 14 ? 'S' : g.col === 7 ? 'W' : 'E');

test('a run starts with one soldier; hiring costs 90 and stops at four', () => {
  const sim = new SiegeSim('cadet', 1);
  expect(sim.squad.soldiers).toHaveLength(1);
  expect(on(sim.squad.soldiers[0], HOME[0].col, HOME[0].row)).toBe(true);
  const before = sim.credits;
  for (let i = 0; i < 3; i++) expect(sim.hireSoldier()).not.toBeNull();
  expect(before - sim.credits).toBe(3 * SOLDIER.cost);
  expect(SOLDIER.cost).toBe(90);
  sim.credits = 10_000;
  expect(sim.hireSoldier()).toBeNull();
  expect(sim.credits).toBe(10_000);
  expect(sim.squad.soldiers).toHaveLength(4);
  const poor = new SiegeSim('cadet', 1);
  poor.credits = SOLDIER.cost - 1;
  expect(poor.hireSoldier()).toBeNull();
  expect(poor.credits).toBe(SOLDIER.cost - 1);
  poor.credits = 500;
  poor.phase = 'lost';
  expect(poor.hireSoldier()).toBeNull();
  expect(poor.credits).toBe(500);
});

test('he leaves through a free gate and reaches the sortie tile', () => {
  const sim = new SiegeSim('cadet', 1);
  const wall = () => sim.structures.filter((s) => s.kind === 'gate').map((s) => `${s.col},${s.row},${s.hp}`).join(' ');
  const gates = wall();
  let opened = false, walked = false;
  go(sim, 12, 2);
  walk(sim, 12, () => {
    const s = sim.squad.soldiers[0];
    if (GATES.some((g) => sim.squad.gateOpen(g.col, g.row))) opened = true;
    if (s.moving) walked = true;
    const standing = sim.structureAt(colAt(s.x), rowAt(s.z));
    expect(standing === undefined || standing.kind === 'gate', 'never inside masonry').toBe(true);
  });
  const s = sim.squad.soldiers[0];
  expect(on(s, 12, 2)).toBe(true);
  expect(s.moving).toBe(false);
  expect(walked).toBe(true);
  expect(opened).toBe(true);
  expect(wall()).toBe(gates);
});

test('a gate with bugs within three tiles is not used to go out', () => {
  const sim = new SiegeSim('cadet', 1);
  bug(sim, 12, 2);
  const used = new Set<string>();
  go(sim, 12, 2);
  walk(sim, 25, () => { const g = onGate(sim.squad.soldiers[0]); if (g) used.add(gateSide(g)); });
  expect(on(sim.squad.soldiers[0], 12, 2)).toBe(true);
  expect(used.size).toBe(1);
  expect(used.has('N')).toBe(false);

  const shut = new SiegeSim('cadet', 1);
  for (const [c, r] of [[12, 2], [12, 16], [19, 9], [5, 9]]) bug(shut, c, r);
  go(shut, 12, 2);
  walk(shut, 10);
  const s = shut.squad.soldiers[0];
  expect(inYard(s.x, s.z)).toBe(true);
  expect(s.moving).toBe(false);
});

test('coming home with no free gate he takes the one farthest from the bugs', () => {
  const sim = new SiegeSim('cadet', 1);
  put(sim.squad.soldiers[0], 12, 2);
  for (const [c, r] of [[12, 3], [5.8, 9], [18.8, 9], [12, 16.6]]) bug(sim, c, r);
  const used = new Set<string>();
  sim.squad.order(sim.squad.soldiers[0], { kind: 'home' });
  walk(sim, 30, () => { const g = onGate(sim.squad.soldiers[0]); if (g) used.add(gateSide(g)); });
  expect([...used]).toEqual(['S']);
  expect(on(sim.squad.soldiers[0], HOME[0].col, HOME[0].row)).toBe(true);
});

test('bugs never pass an open gate', () => {
  const sim = new SiegeSim('cadet', 2);
  const s = sim.squad.soldiers[0];
  put(s, 12, 4);
  sim.squad.order(s, { kind: 'ground', tile: { col: 12, row: 4 } });
  for (let i = 0; i < 30; i++) bug(sim, 11 + (i % 5) * 0.5, 2 + (i % 3) * 0.3);
  let opened = false, through = 0;
  fight(sim, 10, () => {
    s.hp = s.maxHp;
    for (const piece of sim.structures) piece.hp = piece.maxHp;
    if (sim.squad.gateOpen(12, 4)) opened = true;
    for (const e of sim.enemies) if (inYard(e.x, e.z) || sim.structureAt(colAt(e.x), rowAt(e.z))) through++;
  });
  expect(opened).toBe(true);
  expect(through).toBe(0);
});

test('a destroyed gate is a passage; a sealed wall keeps him inside', () => {
  const sim = new SiegeSim('cadet', 1);
  for (const g of GATES) expect(sim.placeWall(g.col, g.row)).toBe(true);
  go(sim, 12, 2);
  walk(sim, 10);
  const s = sim.squad.soldiers[0];
  expect(inYard(s.x, s.z)).toBe(true);
  expect(s.moving).toBe(false);
  sim.damageStructure(sim.structureAt(12, 4)!, 1e9);
  walk(sim, 12);
  expect(on(s, 12, 2)).toBe(true);
});

test('sealed outside, he is home when the wave ends, healed', () => {
  const sim = new SiegeSim('cadet', 1);
  for (const g of GATES) sim.placeWall(g.col, g.row);
  const s = sim.squad.soldiers[0];
  put(s, 12, 2);
  s.hp = 5;
  sim.callWave();
  sim.clearIncoming();
  sim.step(1 / 60);
  expect(sim.events.some((e) => e.type === 'waveClear')).toBe(true);
  expect(on(s, HOME[0].col, HOME[0].row)).toBe(true);
  expect(s.hp).toBe(s.maxHp);
  expect(s.order.kind).toBe('home');
});

test('in the break he walks home through a gate instead of jumping', () => {
  const sim = new SiegeSim('cadet', 1);
  const s = sim.squad.soldiers[0];
  put(s, 12, 2);
  sim.callWave();
  sim.clearIncoming();
  sim.step(1 / 60);
  expect(on(s, HOME[0].col, HOME[0].row)).toBe(false);
  expect(Math.hypot(s.x - tileX(12), s.z - tileZ(2))).toBeLessThan(0.2);
  for (let i = 0; i < 600; i++) sim.step(1 / 60);
  expect(on(s, HOME[0].col, HOME[0].row)).toBe(true);
});

test('nothing is built on the tile a soldier stands on', () => {
  const sim = new SiegeSim('cadet', 1);
  const s = sim.squad.soldiers[0];
  expect(sim.canBuild(HOME[0].col, HOME[0].row)).toBe(false);
  expect(sim.placeWall(HOME[0].col, HOME[0].row)).toBe(false);
  put(s, 9, 7);
  expect(sim.canBuild(HOME[0].col, HOME[0].row)).toBe(true);
  expect(sim.canBuild(9, 7)).toBe(false);
});

test('a soldier never turns up in a walled-off pocket', () => {
  for (const how of ['revived', 'hired', 'rested'] as const) {
    const sim = new SiegeSim('cadet', 1);
    sim.credits = 5000;
    // Towers close the first home tile in against the building.
    sim.squad.hurt(sim.squad.soldiers[0], 1e9);
    for (const [col, row] of [[10, 7], [12, 7], [11, 6]]) expect(sim.place('pulse', col, row), `${col},${row}`).not.toBeNull();
    if (how === 'revived') walk(sim, SOLDIER.respawn + 0.1);
    else if (how === 'rested') sim.squad.rest();
    else { sim.squad.soldiers.length = 0; sim.hireSoldier(); }
    go(sim, 12, 5);
    walk(sim, 12);
    expect(on(sim.squad.soldiers[0], 12, 5), how).toBe(true);
  }
});

test('gates sealed during the break still bring him home', () => {
  const sim = new SiegeSim('cadet', 1);
  const s = sim.squad.soldiers[0];
  put(s, 12, 2);
  sim.callWave();
  sim.clearIncoming();
  sim.step(1 / 60);
  expect(inYard(s.x, s.z)).toBe(false);
  for (const g of GATES) expect(sim.placeWall(g.col, g.row)).toBe(true);
  for (let i = 0; i < 120; i++) sim.step(1 / 60);
  expect(inYard(s.x, s.z)).toBe(true);
});

test('looking for a way that does not exist is cheap', () => {
  const sim = new SiegeSim('cadet', 1);
  for (const g of GATES) sim.placeWall(g.col, g.row);
  const s = sim.squad.soldiers[0];
  let found = 0;
  const started = performance.now();
  // Counted outside the assertion library, which costs more than the search itself.
  for (let i = 0; i < 2000; i++) if (sim.squad.canReach(s, { col: 12, row: 2 })) found++;
  const took = performance.now() - started;
  console.log('NO-WAY', (took / 2000).toFixed(3), 'ms a search');
  expect(found).toBe(0);
  expect(took).toBeLessThan(200);
});
