import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES } from '../src/sim/config.ts';
import { TERRAIN } from '../src/sim/dynamics.ts';
import { BASE_TILES, BURROWS, START, colAt, rowAt, tileX, tileZ } from '../src/sim/siege/map.ts';
import { siegeGroup as g } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_SIEGE_MAP, siegeMapFor } from '../src/sim/siege/siegeMap.ts';
import { FREE_SIEGE_STAGE, type SiegeGround, type SiegeStage } from '../src/sim/stage.ts';
import { PHASES } from '../src/game/campaign.ts';
import { siegeLayout } from '../src/game/stages/siegeLayout.ts';
import { PHASE4_SHAFTS } from '../src/game/stages/phase4.ts';
import { PHASE8_STREETS } from '../src/game/stages/phase8.ts';
import { PHASE10_HOLES } from '../src/game/stages/phase10.ts';
import { PHASE2_PUMP } from '../src/game/stages/phase2.ts';

/** Ground rules of the redesigned sieges (phases 2, 4, 6, 8, 10): acid, mud, barren ground, dug holes, the outpost, the escort, tall rock. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const WAVES = [[g('E', 'skitter', 6, 0.5)], [g('E', 'skitter', 6, 0.5)], [g('E', 'skitter', 9, 0.3)]];
const stage = (ground: SiegeGround, more: Partial<SiegeStage> = {}): SiegeStage => ({
  ...FREE_SIEGE_STAGE, id: 'siege-ground-test', burrows: ['E'], rocks: [], waves: WAVES, swell: [1, 1, 1], arsenal: CATALOG_ORDER, dynamics: undefined, cards: undefined, ground, ...more,
});
const make = (ground: SiegeGround, more: Partial<SiegeStage> = {}, seed = 1): SiegeSim => {
  const s = new SiegeSim('commander', seed, stage(ground, more));
  s.credits = 100_000;
  return s;
};
const run = (s: SiegeSim, seconds: number, each?: () => void, dt = 1 / 30) => { for (let t = 0; t < seconds && !s.over; t += dt) { s.step(dt); each?.(); } };

test('free play keeps its ground: no rules, and the shared map', () => {
  expect(FREE_SIEGE_STAGE.ground).toBeUndefined();
  expect(siegeMapFor(FREE_SIEGE_STAGE)).toBe(FREE_SIEGE_MAP);
  expect(FREE_SIEGE_MAP.acidList.length + FREE_SIEGE_MAP.mudList.length + FREE_SIEGE_MAP.barrenList.length + FREE_SIEGE_MAP.tallList.length).toBe(0);
  const s = new SiegeSim('commander', 1);
  expect(s.outpost).toBeNull();
  expect(s.holeNext).toBeNull();
  expect(s.escortNext).toBeNull();
});

test('nothing is built on acid or barren ground; a bug walks round acid and over barren ground', () => {
  // A wall of acid across the east approach with one gap at row 3, and a strip of rails in the gap's way.
  const acid: [number, number][] = [], barren: [number, number][] = [[19, 3], [19, 4]];
  for (let row = 0; row < 19; row++) if (row !== 3) acid.push([20, row]);
  const s = make({ acid, barren });
  expect(s.canBuild(20, 9)).toBe(false);
  expect(s.canBuild(19, 3)).toBe(false);
  expect(s.canBuild(19, 9)).toBe(true);
  expect(s.place('pulse', 20, 12)).toBeNull();
  s.phase = 'running';
  const e = s.spawn('skitter', 1e6, { x: tileX(23), z: tileZ(9) });
  let inAcid = false, onRails = false, crossed = false;
  run(s, 30, () => {
    const c = colAt(e.x), r = rowAt(e.z);
    inAcid ||= s.map.isAcid(c, r);
    onRails ||= s.map.isBarren(c, r);
    crossed ||= c <= 18;
  });
  expect(inAcid).toBe(false);
  expect(crossed).toBe(true);
  expect(onRails).toBe(true);
});

test('the Burrower crosses under the acid in a straight line', () => {
  const acid: [number, number][] = [];
  for (let row = 0; row < 19; row++) if (row !== 3) acid.push([20, row]);
  const s = make({ acid });
  s.phase = 'running';
  const e = s.spawn('burrower', 1e6, { x: tileX(23), z: tileZ(9) });
  let inAcid = false;
  run(s, 12, () => { inAcid ||= s.map.isAcid(colAt(e.x), rowAt(e.z)); });
  expect(inAcid).toBe(true);
  expect(Math.abs(rowAt(e.z) - 9)).toBeLessThanOrEqual(1);
  expect(colAt(e.x)).toBeLessThan(20);
});

test('mud takes a third of a ground bug\'s pace and none of a Flyer\'s', () => {
  const mud: [number, number][] = [];
  for (let col = 18; col <= 23; col++) for (let row = 7; row <= 11; row++) mud.push([col, row]);
  const travel = (ground: SiegeGround, kind: 'skitter' | 'warden') => {
    const s = make(ground);
    s.phase = 'running';
    const e = s.spawn(kind, 1e6, { x: tileX(23), z: tileZ(9) });
    run(s, 2);
    return tileX(23) - e.x;
  };
  expect(travel({ mud }, 'skitter') / travel({}, 'skitter')).toBeCloseTo(1 - TERRAIN.mudSlow, 1);
  expect(travel({ mud }, 'warden') / travel({}, 'warden')).toBeCloseTo(1, 2);
});

test('a hole is marked one wave ahead, takes what stands on it, and then part of every wave comes out of it', () => {
  const holes = { spots: [[10, 6], [14, 12]] as [number, number][], waves: [2] };
  const s = make({ holes });
  expect(s.holeNext).toBeNull();
  s.callWave();
  s.clearIncoming();
  run(s, 1);
  // Wave 1 is over; wave 2 digs, and the spot is known now.
  const spot = s.holeNext!;
  expect(holes.spots).toContainEqual([spot.col, spot.row]);
  expect(s.place('pulse', spot.col, spot.row)).toBeTruthy();
  expect(s.place('pulse', spot.col + 1, spot.row + 1)).toBeTruthy();
  expect(s.place('pulse', spot.col + 3, spot.row)).toBeTruthy();
  const before = s.towers.length;
  s.callWave();
  expect(s.holes).toEqual([spot]);
  expect(s.towers.length).toBe(before - 2);
  expect(s.structureAt(spot.col, spot.row)).toBeUndefined();
  expect(s.canBuild(spot.col, spot.row)).toBe(false);
  expect(s.canBuild(spot.col + 1, spot.row)).toBe(false);
  expect(s.holeNext).toBeNull();
  // One bug in three of this wave is born at the hole, the rest at the burrow.
  const born: { x: number; z: number }[] = [];
  run(s, 6, () => { for (const e of s.events) if (e.type === 'spawn') born.push({ x: e.x, z: e.z }); s.events.length = 0; });
  const atHole = born.filter((b) => Math.hypot(b.x - tileX(spot.col), b.z - tileZ(spot.row)) < 1).length;
  expect(born.length).toBe(6);
  expect(atHole).toBe(2);
});

test('the same seed digs the same holes, without repeating a spot', () => {
  const holes = { spots: [[10, 6], [14, 12], [9, 11]] as [number, number][], waves: [1, 2] };
  const dug = (seed: number) => { const s = make({ holes }, {}, seed); s.callWave(); s.clearIncoming(); run(s, 1); s.callWave(); return s.holes.map((h) => `${h.col},${h.row}`); };
  expect(dug(3)).toEqual(dug(3));
  for (const seed of [1, 2, 3, 4, 5]) expect(new Set(dug(seed)).size).toBe(2);
  expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => dug(seed)[0])).size).toBeGreaterThan(1);
});

test('the bugs nearest the outpost go for it, and the run is lost when it falls', () => {
  const s = make({ outpost: { tile: [20, 13], hp: 3, name: 'Pump' } });
  expect(s.canBuild(20, 13)).toBe(false);
  expect(s.place('pulse', 20, 13)).toBeNull();
  s.phase = 'running';
  for (let i = 0; i < 4; i++) s.spawn('strider', 1e6, { x: tileX(23), z: tileZ(10 + i * 0.3) });
  const lives = s.lives;
  run(s, 40);
  expect(s.outpost!.hp).toBe(0);
  expect(s.phase).toBe('lost');
  expect(s.lives).toBe(lives);
});

test('with no outpost in reach the swarm still goes for the base', () => {
  const s = make({ outpost: { tile: [2, 2], hp: 3, name: 'Pump' } });
  s.phase = 'running';
  const e = s.spawn('strider', 1e6, { x: tileX(23), z: tileZ(9) });
  run(s, 40);
  // It is at the east gate, chewing its way in.
  expect(s.outpost!.hp).toBe(3);
  expect(colAt(e.x)).toBeLessThanOrEqual(18);
  expect(Math.abs(rowAt(e.z) - 9)).toBeLessThanOrEqual(2);
});

test('a transport that arrives pays, and the wave waits for it', () => {
  const escort = { waves: [1], routes: [[[3, 2], [12, 2], [12, 6]]] as [number, number][][], hp: 100, pay: 70, lose: 2 };
  const s = make({ escort });
  expect(s.escortNext).toEqual([{ col: 3, row: 2 }, { col: 12, row: 2 }, { col: 12, row: 6 }]);
  s.callWave();
  s.clearIncoming();
  expect(s.convoy).not.toBeNull();
  expect(s.escortNext).toBeNull();
  const credits = s.credits;
  run(s, 5);
  // No bug is left, but the wave is not over while the transport drives.
  expect(s.fighting).toBe(true);
  run(s, 20);
  expect(s.convoy).toBeNull();
  expect(s.saved).toBe(1);
  expect(s.credits).toBeGreaterThanOrEqual(credits + 70);
  expect(s.fighting).toBe(false);
});

test('bugs near the transport turn on it, and the second one lost ends the run', () => {
  const escort = { waves: [1, 2], routes: [[[22, 3], [22, 15]]] as [number, number][][], hp: 4, pay: 70, lose: 2 };
  const s = make({ escort });
  for (const wave of [1, 2]) {
    s.callWave();
    s.clearIncoming();
    for (let i = 0; i < 3; i++) s.spawn('strider', 1e6, { x: tileX(23), z: tileZ(5 + i * 0.4) });
    run(s, 15);
    expect(s.lost, `wave ${wave}`).toBe(wave);
    if (wave === 1) { expect(s.over).toBe(false); s.enemies.length = 0; run(s, 1); }
  }
  expect(s.phase).toBe('lost');
});

test('a gun does not see past a building, and one that fires in an arc does', () => {
  const tall: [number, number][] = [[19, 8], [19, 9], [19, 10]];
  const s = make({ tall }, { rocks: tall });
  s.phase = 'running';
  const flat = s.place('pulse', 17, 9)!, arc = s.place('mortar', 16, 8)!;
  const hidden = s.spawn('strider', 1e6, { x: tileX(21), z: tileZ(9) });
  const open = s.spawn('strider', 1e6, { x: tileX(18), z: tileZ(12) });
  expect(s.sight(flat, hidden)).toBe(false);
  expect(s.sight(flat, open)).toBe(true);
  expect(s.sight(arc, hidden)).toBe(true);
});

test('a siege layout that moves the wall, the building or a burrow, or crowds a burrow, is refused', () => {
  const rows = (PHASES[5].stage as SiegeStage) && [
    '............O............', '.........................', '.........................', '.........................',
    '.......WWWWWWWWWWW.......', '.......W.........W.......', '.......W.A.....A.W.......', '.......W.........W.......',
    '.......W...BBB...W.......', '.......W...BBB...W.......', '.......W...BBB...W.......', '.......W.........W.......',
    '.......W.A.....A.W.......', '.......W.........W.......', '.......WWWWWWWWWWW.......', '.........................',
    '.........................', '.........................', '.........................',
  ];
  expect(siegeLayout(rows, ['N']).amps).toHaveLength(4);
  const swap = (r: number, c: number, ch: string) => rows.map((row, i) => (i === r ? row.slice(0, c) + ch + row.slice(c + 1) : row));
  expect(() => siegeLayout(swap(4, 7, '.'), ['N'])).toThrow(/out of place/);
  expect(() => siegeLayout(swap(9, 12, '.'), ['N'])).toThrow(/out of place/);
  expect(() => siegeLayout(rows, ['N', 'S'])).toThrow(/out of place/);
  expect(() => siegeLayout(swap(1, 12, '~'), ['N'])).toThrow(/burrow's mouth/);
  expect(() => siegeLayout(swap(2, 2, '?'), ['N'])).toThrow(/unknown/);
});

// ----------------------------------------------------------------- the five maps

const siege = (n: number) => PHASES[n - 1].stage as SiegeStage;

test('every redesigned siege keeps a way from each burrow to the base, and its wall on plain ground', () => {
  for (const n of [2, 4, 6, 8, 10]) {
    const st = siege(n), s = new SiegeSim('commander', 1, st);
    for (const side of st.burrows) expect(Number.isFinite(s.distanceAt(BURROWS[side].col, BURROWS[side].row)), `phase ${n} ${side}`).toBe(true);
    const special = new Set([...(st.ground?.acid ?? []), ...(st.ground?.barren ?? []), ...(st.ground?.mud ?? []), ...st.rocks].map(([c, r]) => `${c},${r}`));
    for (const t of [...START, ...BASE_TILES]) expect(special.has(`${t.col},${t.row}`), `phase ${n} ${t.col},${t.row}`).toBe(false);
    for (const [c, r] of st.amps) expect(s.map.buildable(c, r), `phase ${n} amp ${c},${r}`).toBe(true);
  }
});

test('phase 2: the pump stands outside the south-west corner, nearer the south burrow than the base is', () => {
  const st = siege(2), s = new SiegeSim('commander', 1, st);
  expect(st.ground?.outpost?.tile).toEqual(PHASE2_PUMP);
  expect(s.outpost!.maxHp).toBe(st.ground!.outpost!.hp);
  // South of the wall and left of it; the south burrow's bugs have less ground to cover to it than to the south gate.
  expect(PHASE2_PUMP[0]).toBeLessThan(7);
  expect(PHASE2_PUMP[1]).toBeGreaterThan(14);
  expect(s.distanceAt(12, 18)).toBeLessThan(8);
  expect(s.distanceAt(12, 0)).toBeGreaterThan(8);
});

test('phase 4: rails and pits take a quarter of the yard and its aprons, and two of three shafts open on waves 3 and 6', () => {
  const st = siege(4), s = new SiegeSim('commander', 1, st);
  expect(st.ground!.barren!.length).toBeGreaterThanOrEqual(100);
  expect(st.ground!.holes).toEqual({ spots: PHASE4_SHAFTS, waves: [3, 6] });
  // The four tiles behind the gates, where a first gun would go, are rails.
  for (const [c, r] of [[12, 5], [16, 9], [12, 13], [8, 9]]) expect(s.canBuild(c, r), `${c},${r}`).toBe(false);
  for (const [c, r] of PHASE4_SHAFTS) { expect(s.map.isRock(c, r)).toBe(false); expect(Math.abs(c - 12) > 4.5 || Math.abs(r - 9) > 4.5, 'outside the wall').toBe(true); }
});

test('phase 6: acid covers two fifths of the field, mud lies before each burrow, and the south is a lake', () => {
  const st = siege(6), s = new SiegeSim('commander', 1, st);
  expect(st.ground!.acid!.length / (25 * 19)).toBeGreaterThanOrEqual(0.38);
  expect(st.ground!.acid!.length / (25 * 19)).toBeLessThanOrEqual(0.42);
  expect(st.ground!.mud!.length).toBeGreaterThanOrEqual(15);
  for (let col = 0; col < 25; col++) expect(s.map.isAcid(col, 17)).toBe(true);
  // The gates stay clear on both sides.
  for (const [c, r] of [[8, 9], [16, 9], [12, 5], [6, 9], [18, 9], [12, 3]]) expect(s.map.isAcid(c, r), `${c},${r}`).toBe(false);
});

test('phase 8: the streets of the four transports are clear of buildings and end inside the wall', () => {
  const st = siege(8), s = new SiegeSim('commander', 1, st);
  expect(st.ground!.tall!.length).toBeGreaterThanOrEqual(60);
  expect(st.ground!.escort!.waves).toHaveLength(4);
  expect(st.ground!.escort!.lose).toBe(2);
  for (const street of PHASE8_STREETS) {
    for (let i = 0; i < street.length - 1; i++) {
      const [c0, r0] = street[i], [c1, r1] = street[i + 1], steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
      expect(c0 === c1 || r0 === r1, 'streets run straight').toBe(true);
      for (let k = 0; k <= steps; k++) expect(s.map.isRock(c0 + Math.sign(c1 - c0) * k, r0 + Math.sign(r1 - r0) * k)).toBe(false);
    }
    const [c, r] = street[street.length - 1];
    expect(Math.abs(c - 12) < 4.5 && Math.abs(r - 9) < 4.5, 'ends in the yard').toBe(true);
  }
});

test('phase 10: two of four holes open inside the wall on waves 4 and 7, clear of the wall and the building', () => {
  const st = siege(10);
  expect(st.ground!.holes).toEqual({ spots: PHASE10_HOLES, waves: [4, 7] });
  for (const [c, r] of PHASE10_HOLES) {
    expect(Math.abs(c - 12) < 4.5 && Math.abs(r - 9) < 4.5).toBe(true);
    for (const t of [...START, ...BASE_TILES]) expect(Math.max(Math.abs(t.col - c), Math.abs(t.row - r)), `${c},${r}`).toBeGreaterThan(1);
  }
  expect(ENEMIES.leviathan).toBeTruthy();
});
