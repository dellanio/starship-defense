import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.4: the Tesla (catalog #15), Ricochet's successor in the campaign. A discharge is instant: it strikes the bug the tower picked, then hops
 * to the nearest bug it has not touched within 1.7 tiles, up to 5 / 7 / 10 bugs in all, each hit 0.8 of the one before and 1.5 times as hard against a
 * shield. Every 6th / 5th / 4th discharge is an EMP that stuns the bugs around the first strike (bosses are immune). Bugs are put on the road by hand and
 * frozen (a full slow), so where they stand is exactly where the chain goes.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const TESLA = 'tesla' as TowerKind;
const PAD: [number, number] = [3, 3];

function field() {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'tesla-test', arsenal: [...TOWER_ORDER, TESLA] });
  sim.phase = 'running';
  sim.credits = 100_000;
  const tower = sim.place(TESLA, ...PAD)!;
  tower.age = 1;
  return { sim, tower };
}
const upgrade = (sim: Sim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A frozen, near-unkillable bug on the road at a path distance. */
function onRoad(sim: Sim, dist: number, kind: EnemyKind = 'skitter'): Enemy {
  const e = sim.spawn(kind, 1, dist);
  e.slow = 1; e.slowTime = 1e6;
  e.hp = e.maxHp = 1e6;
  return e;
}
function posAt(sim: Sim, dist: number): { x: number; z: number } {
  const probe = { x: 0, z: 0, dx: 0, dz: 0 };
  sim.map.samplePath(dist, probe);
  return { x: probe.x, z: probe.z };
}
/** Path distances at which the road is between `lo` and `hi` tiles from the tower, in order. */
function reach(sim: Sim, tower: Tower, lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let d = 0; d < sim.map.pathLength; d += 0.1) {
    const g = gap(posAt(sim, d), tower);
    if (g >= lo && g <= hi) out.push(d);
  }
  return out;
}

type Chain = Extract<CombatSim['events'][number], { type: 'chain' }>;
/** One discharge now: the cooldown is cleared and the mechanic stepped once; returns the chain event it raised, if any. */
function discharge(sim: CombatSim, tower: Tower): Chain | undefined {
  tower.cooldown = 0;
  const before = sim.events.length;
  MECHANICS[TESLA]!.step(sim, tower, sim.stats(tower), 1 / 60);
  return sim.events.slice(before).find((e): e is Chain => e.type === 'chain');
}

// ------------------------------------------------------------------------------------------------ the record

test('Tesla is catalog tower #15: special division, an instant chain with an EMP every few discharges', () => {
  const t = TOWERS[TESLA];
  expect(t.name).toBe('Tesla');
  expect(t.div).toBe(3);
  expect(t.roles).toEqual(['core']);
  expect(t.levels.map((l) => l.cost)).toEqual([190, 180, 320]);
  expect(t.levels.map((l) => l.damage)).toEqual([30, 46, 70]);
  expect(t.levels.map((l) => l.range), 'range 2.8 / 3.0 / 3.2').toEqual([2.8, 3.0, 3.2]);
  expect(t.levels.map((l) => l.rate)).toEqual([0.9, 1.0, 1.1]);
  expect(t.levels.map((l) => l.chain), 'bugs struck in all: the first and its hops').toEqual([5, 7, 10]);
  expect(t.levels.map((l) => l.armorPierce)).toEqual([0.5, 0.5, 0.5]);
  expect(t.levels.map((l) => l.stun), 'EMP stun 0.5 / 0.7 / 1.0 s').toEqual([0.5, 0.7, 1.0]);
  expect(t.levels.map((l) => l.stunEvery), 'on every 6th / 5th / 4th discharge').toEqual([6, 5, 4]);
  expect(t.levels.map((l) => l.stunRadius)).toEqual([1.5, 1.5, 1.5]);
  expect(CATALOG_ORDER.indexOf('optical'), 'catalog number 15: after the Optical, #14').toBeLessThan(CATALOG_ORDER.indexOf(TESLA));
  expect(CATALOG_ORDER.indexOf(TESLA), 'and before the Extractor, #17').toBeLessThan(CATALOG_ORDER.indexOf('extractor'));
  expect(TOWER_ORDER, 'free play keeps its five, Ricochet included').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[TESLA], 'registered').toBeDefined();
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.40, 0.45, 0.38, 0.57, 0.13, 0.23, 0.18], [0.37, 0.47, 0.36, 0.58, 0.12, 0.23, 0.18], [0.40, 0.46, 0.34, 0.53, 0.11, 0.23, 0.16]],
    siege: [[0.36, 0.40, 0.37, 0.56, 0.14, 0.20, 0.17], [0.33, 0.40, 0.40, 0.54, 0.12, 0.20, 0.17], [0.27, 0.41, 0.41, 0.54, 0.11, 0.20, 0.16]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(TESLA, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the chain

/** A row of bugs 0.6 apart on the road around the middle of the tower's reach: every neighbour is well inside one hop. */
function row(sim: Sim, tower: Tower, count: number): Enemy[] {
  const window = reach(sim, tower, 0.5, 2.6);
  const d0 = window[Math.floor(window.length / 2)] - (count * 0.6) / 2;
  return Array.from({ length: count }, (_, k) => onRoad(sim, d0 + k * 0.6));
}
const lost = (e: Enemy) => e.maxHp - e.hp;

test('a discharge strikes 5 / 7 / 10 bugs, each hit 0.8 of the one before', () => {
  for (const level of [0, 1, 2]) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const bugs = row(sim, tower, 14);
    expect(discharge(sim, tower), 'a chain was raised').toBeDefined();
    const hits = bugs.filter((e) => lost(e) > 0).map(lost).sort((a, b) => b - a);
    const L = TOWERS[TESLA].levels[level];
    expect(hits.length, `level ${level + 1}: the first strike and its hops`).toBe(L.chain);
    hits.forEach((h, i) => expect(h, `hit ${i + 1}`).toBeCloseTo(L.damage * 0.8 ** i, 6));
  }
});

/** Two bugs `along` path-tiles apart on a stretch of road in reach of the tower (the road is straight there, so the gap is the same). */
function pair(sim: Sim, tower: Tower, along: number): Enemy[] {
  const window = reach(sim, tower, 0.5, 2.6);
  const d = window.find((s) => gap(posAt(sim, s + along), tower) <= 2.7 && Math.abs(gap(posAt(sim, s), posAt(sim, s + along)) - along) < 0.05);
  expect(d, `a straight stretch of ${along} tiles in reach`).toBeDefined();
  return [onRoad(sim, d!), onRoad(sim, d! + along)];
}

test('a hop is at most 1.7 tiles: a bug further than that is left alone', () => {
  const { sim, tower } = field();
  const bugs = pair(sim, tower, 2.2);
  discharge(sim, tower);
  expect(bugs.filter((e) => lost(e) > 0), 'only the bug it picked').toHaveLength(1);
});

test('a bug a short hop away is struck too', () => {
  const { sim, tower } = field();
  const bugs = pair(sim, tower, 1.4);
  discharge(sim, tower);
  expect(bugs.every((e) => lost(e) > 0), 'both bugs struck').toBe(true);
});

test('a bug is struck once however crowded the field, and a pair is only two hits', () => {
  const { sim, tower } = field();
  const bugs = row(sim, tower, 2);
  const chain = discharge(sim, tower)!;
  expect(bugs.map(lost).every((l) => l > 0)).toBe(true);
  expect(chain.points, 'two bugs, two points').toHaveLength(2);
  expect(lost(bugs[0]) + lost(bugs[1]), 'the first full, the second at 0.8').toBeCloseTo(30 + 24, 6);
});

test('against a shield it hits 1.5 times as hard, and it ignores half of the armor', () => {
  const { sim, tower } = field();
  const flyer = onRoad(sim, reach(sim, tower, 1, 2.4)[0], 'warden');
  flyer.shield = 160;
  discharge(sim, tower);
  expect(160 - flyer.shield, '30 x 1.5 on the shield').toBeCloseTo(45, 6);
  const sim2 = field();
  const bulwark = onRoad(sim2.sim, reach(sim2.sim, sim2.tower, 1, 2.4)[0], 'bulwark');
  discharge(sim2.sim, sim2.tower);
  expect(lost(bulwark), 'armor 8 halved: 30 - 4 = 26').toBeCloseTo(26, 6);
});

test('hidden bugs: a camouflaged one is struck by a hop but is never the first pick; a buried one is skipped, not counted', () => {
  const { sim, tower } = field();
  const [a, hole, b] = row(sim, tower, 3);
  // Only camouflaged bugs about: nothing to shoot at.
  a.camo = true; hole.camo = true; b.camo = true;
  expect(discharge(sim, tower), 'a lone camouflaged bug is not picked').toBeUndefined();
  // A visible bug among them: the chain runs on through the camouflaged ones.
  b.camo = false;
  expect(discharge(sim, tower)).toBeDefined();
  expect(lost(b) > 0 && lost(hole) > 0, 'the camouflaged neighbour took a hop').toBe(true);
  // A buried bug is no hop (only a detector hurts it) and does not use one up.
  const f = field();
  const [x, mid, y, z] = row(f.sim, f.tower, 4);
  mid.underground = true;
  discharge(f.sim, f.tower);
  expect(lost(mid), 'the buried bug is untouched').toBe(0);
  expect([x, y, z].filter((e) => lost(e) > 0), 'the chain went round it').toHaveLength(3);
});

// ------------------------------------------------------------------------------------------------ the EMP

test('every 6th / 5th / 4th discharge is an EMP: the bugs around the first strike are stunned, a boss is not', () => {
  for (const level of [0, 1, 2]) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const L = TOWERS[TESLA].levels[level];
    const window = reach(sim, tower, 0.5, 2.6);
    // Three bugs along the road: the first-picked one at the front, one 0.5 behind it (inside the 1.5 ring), one 1.6 behind it (a hop away, outside the ring).
    const d = window.find((s) => gap(posAt(sim, s + 1.6), tower) <= 2.7 && Math.abs(gap(posAt(sim, s + 1.6), posAt(sim, s)) - 1.6) < 0.05);
    expect(d, 'a straight stretch for the three bugs').toBeDefined();
    const [rear, middle, front] = [onRoad(sim, d!), onRoad(sim, d! + 0.5), onRoad(sim, d! + 1.6)];
    const boss = onRoad(sim, d! + 1.2, 'leviathan');
    const pattern: boolean[] = [];
    for (let n = 1; n <= L.stunEvery! * 2; n++) {
      for (const e of [rear, middle, front, boss]) e.stun = 0;
      const chain = discharge(sim, tower)!;
      pattern.push(front.stun > 0);
      expect(chain.emp, `discharge ${n}: the chain carries the EMP flag`).toBe(n % L.stunEvery! === 0);
      if (n % L.stunEvery! === 0) {
        expect(front.stun, 'the one it struck first').toBeCloseTo(L.stun!, 6);
        expect(middle.stun, 'a bug inside the ring').toBeCloseTo(L.stun!, 6);
        expect(rear.stun, 'a bug a hop away but outside the ring').toBe(0);
        expect(boss.stun, 'bosses are immune').toBe(0);
      }
    }
    expect(pattern, `level ${level + 1}: one in ${L.stunEvery}`).toEqual(Array.from({ length: L.stunEvery! * 2 }, (_, i) => (i + 1) % L.stunEvery! === 0));
  }
});

test('shots at nothing do not count towards the EMP', () => {
  const { sim, tower } = field();
  for (let i = 0; i < 20; i++) expect(discharge(sim, tower), 'no bug, no discharge').toBeUndefined();
  const [only] = row(sim, tower, 1);
  for (let n = 1; n <= 6; n++) { only.stun = 0; discharge(sim, tower); expect(only.stun > 0, `discharge ${n}`).toBe(n === 6); }
});

// ------------------------------------------------------------------------------------------------ events and the siege

test('the shot is drawn as a dart, a wire and sparks: a shoot event for the muzzle and a chain event with every bug struck', () => {
  const { sim, tower } = field();
  const bugs = row(sim, tower, 6);
  tower.cooldown = 0;
  const before = sim.events.length;
  MECHANICS[TESLA]!.step(sim, tower, sim.stats(tower), 1 / 60);
  const events = sim.events.slice(before);
  expect(events.some((e) => e.type === 'shoot' && e.tower === tower), 'the muzzle fires').toBe(true);
  const chain = events.find((e): e is Chain => e.type === 'chain')!;
  expect(chain.tower).toBe(tower);
  expect(chain.points, 'one point per bug struck, in the order of the hops').toHaveLength(5);
  for (let i = 1; i < chain.points.length; i++) expect(gap(chain.points[i], chain.points[i - 1]), `hop ${i} within reach`).toBeLessThanOrEqual(1.7 + 1e-9);
  expect(bugs.filter((e) => lost(e) > 0)).toHaveLength(5);
});

test('in the siege it chains just the same', () => {
  const sim = new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'tesla-siege', arsenal: [...TOWER_ORDER, TESLA] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(TESLA, c, r);
  expect(tower, 'a tile to build on').not.toBeNull();
  tower!.age = 1;
  const bugs = Array.from({ length: 8 }, (_, k) => {
    const e = sim.spawn('skitter', 1);
    e.x = tower!.x + 2 + k * 0.5; e.z = tower!.z; e.attacking = true;
    e.hp = e.maxHp = 1e6;
    return e;
  });
  discharge(sim, tower!);
  expect(bugs.filter((e) => lost(e) > 0), 'five bugs struck').toHaveLength(5);
});
