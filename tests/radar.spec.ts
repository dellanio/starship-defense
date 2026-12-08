import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.8: Radar HQ (catalog #19), a support tower that never fires. Every fighting tower within its aura (3.0 / 3.2 / 3.5 tiles; economy and support
 * towers are left out, and there is no cap on how many) gets +15 / +15 / +20% range. From level 2, thermal vision: those towers target camouflaged and
 * buried bugs in their own range, as a detector does. At level 3 the ballistic towers in it also get +15% rate and ignore a quarter of the armor.
 * It rides on the aura hook (A5). Towers are placed on the free lane; the guns and their rounds are stepped by hand.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const RADAR = 'radar' as TowerKind;
const DT = 1 / 60;
const ARSENAL = [...TOWER_ORDER, RADAR, 'vulcan', 'extractor'] as TowerKind[];

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'radar-test', arsenal: ARSENAL })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'radar-siege', arsenal: ARSENAL });
  sim.phase = 'running';
  sim.credits = 100_000;
  return sim;
}
/** Builds on the first free pad from (col, row) going right, so a test can ask for "next to it". */
function build(sim: CombatSim, kind: TowerKind, col: number, row: number): Tower {
  for (let c = col; c < col + 40; c++) for (const r of [row, row + 1, row - 1, row + 2, row - 2]) if (sim.canBuild(c, r)) {
    const t = sim.place(kind, c, r)!;
    t.age = 1; t.cooldown = 0;
    return t;
  }
  throw new Error('no pad');
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
/** The radar's own step, which keeps its aura in line with its level. */
const tick = (sim: CombatSim, radar: Tower) => MECHANICS[RADAR]!.step(sim, radar, sim.stats(radar), DT);
const gap = (a: Tower, b: Tower) => Math.hypot(a.x - b.x, a.z - b.z);

function bug(sim: CombatSim, x: number, z: number, kind: EnemyKind = 'strider'): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = 1e6;
  return e;
}

test('Radar HQ is catalog tower #19: fourth division, a support tower with no damage of its own and no card group', () => {
  const t = TOWERS[RADAR];
  expect(t.name).toBe('Radar HQ');
  expect(t.div).toBe(4);
  expect(t.roles).toEqual(['support']);
  expect(t.kit).toBeUndefined();
  expect(t.levels.map((l) => l.cost)).toEqual([200, 180, 300]);
  expect(t.levels.map((l) => l.damage)).toEqual([0, 0, 0]);
  expect(t.levels.map((l) => l.rate)).toEqual([0, 0, 0]);
  expect(t.levels.map((l) => l.aura), 'aura radius').toEqual([3.0, 3.2, 3.5]);
  expect(t.levels.map((l) => l.auraRange), 'range given').toEqual([0.15, 0.15, 0.2]);
  expect(t.levels.map((l) => !!l.thermal), 'thermal vision').toEqual([false, true, true]);
  expect(t.levels.map((l) => l.auraRate ?? 0), 'rate given to ballistic towers').toEqual([0, 0, 0.15]);
  expect(t.levels.map((l) => l.auraPierce ?? 0), 'armor ignored by ballistic towers').toEqual([0, 0, 0.25]);
  expect(CATALOG_ORDER.indexOf('extractor')).toBeLessThan(CATALOG_ORDER.indexOf(RADAR));
  expect(MECHANICS[RADAR], 'registered').toBeDefined();
});

test('it is judged by detection, not damage: its value per credit is zero on every archetype', () => {
  for (const mode of ['lane', 'siege'] as const) for (const a of Object.values(ARCHETYPES[mode])) for (const l of [0, 1, 2] as const) {
    expect(perCredit(RADAR, l, a, mode)).toBe(0);
  }
});

test('every fighting tower in the aura gets +15% range, however many; one outside does not', () => {
  const sim = field();
  const radar = build(sim, RADAR, 4, 3);
  const guns = [build(sim, 'pulse', 2, 3), build(sim, 'pulse', 5, 3), build(sim, 'pulse', 6, 3), build(sim, 'cryo', 3, 1), build(sim, 'rail', 5, 1)];
  const far = build(sim, 'pulse', 14, 3);
  tick(sim, radar);
  for (const g of guns) {
    expect(gap(g, radar), 'test setup: inside the aura').toBeLessThanOrEqual(3);
    expect(sim.stats(g).range, `${g.kind} #${g.id}`).toBeCloseTo(TOWERS[g.kind].levels[0].range * 1.15, 9);
  }
  expect(gap(far, radar)).toBeGreaterThan(3.5);
  expect(sim.stats(far)).toBe(TOWERS.pulse.levels[0]);
});

test('economy and support towers in the aura are left alone, and the radar does not lift itself', () => {
  const sim = field();
  const radar = build(sim, RADAR, 4, 3);
  const mine = build(sim, 'extractor', 5, 3);
  const other = build(sim, RADAR, 3, 3);
  tick(sim, radar); tick(sim, other);
  expect(sim.stats(mine)).toBe(TOWERS.extractor.levels[0]);
  expect(sim.stats(other)).toBe(TOWERS[RADAR].levels[0]);
  expect(sim.stats(radar)).toBe(TOWERS[RADAR].levels[0]);
});

test('level 2 thermal vision: a gun in the aura targets and hurts camouflaged and buried bugs; at level 1 it cannot', () => {
  const sim = field();
  const radar = build(sim, RADAR, 4, 3);
  const gun = build(sim, 'pulse', 5, 3);
  tick(sim, radar);
  const hidden = bug(sim, gun.x + 1, gun.z);
  hidden.camo = true;
  const buried = bug(sim, gun.x - 1, gun.z, 'burrower');
  buried.underground = true;
  expect(sim.canTarget(hidden, gun), 'level 1: no thermal').toBe(false);
  expect(sim.canTarget(buried, gun)).toBe(false);
  sim.damage(buried, 10, gun, true);
  expect(buried.hp, 'only a detector reaches a buried bug').toBe(buried.maxHp);
  upgrade(sim, radar, 1);
  tick(sim, radar);
  expect(sim.canTarget(hidden, gun), 'level 2: thermal').toBe(true);
  expect(sim.canTarget(buried, gun)).toBe(true);
  expect(sim.pickTarget(gun, sim.stats(gun).range), 'picked in its own range').not.toBeNull();
  sim.damage(buried, 10, gun, true);
  expect(buried.maxHp - buried.hp).toBeCloseTo(10, 6);
  // Thermal reaches the towers in the aura only.
  const far = build(sim, 'pulse', 14, 3);
  const lone = bug(sim, far.x + 1, far.z);
  lone.camo = true;
  expect(sim.canTarget(lone, far)).toBe(false);
});

test('level 3: ballistic towers in the aura also fire 15% faster and ignore a quarter of the armor; others get the range only', () => {
  const sim = field();
  const radar = build(sim, RADAR, 4, 3);
  const pulse = build(sim, 'pulse', 5, 3);
  const vulcan = build(sim, 'vulcan', 3, 3);
  const cryo = build(sim, 'cryo', 3, 1);
  upgrade(sim, radar, 2);
  tick(sim, radar);
  for (const t of [pulse, vulcan]) {
    const base = TOWERS[t.kind].levels[0];
    expect(sim.stats(t).rate, t.kind).toBeCloseTo(base.rate * 1.15, 9);
    expect(sim.stats(t).range).toBeCloseTo(base.range * 1.2, 9);
    expect(sim.stats(t).armorPierce).toBe(0.25);
  }
  expect(sim.stats(cryo).rate).toBe(TOWERS.cryo.levels[0].rate);
  expect(sim.stats(cryo).range).toBeCloseTo(TOWERS.cryo.levels[0].range * 1.2, 9);
  expect(sim.stats(cryo).armorPierce ?? 0).toBe(0);
});

test('a Sentinel round under a level 3 radar ignores a quarter of a Bulwark\'s armor: 11 - 8 x 0.75 = 5 instead of 3', () => {
  const hitOnce = (withRadar: boolean) => {
    const sim = field();
    const gun = build(sim, 'pulse', 5, 3);
    if (withRadar) { const radar = build(sim, RADAR, 4, 3); upgrade(sim, radar, 2); tick(sim, radar); }
    const wall = bug(sim, gun.x + 1, gun.z, 'bulwark');
    const inner = sim as unknown as { stepTowers(dt: number): void; stepProjectiles(dt: number): void };
    for (let i = 0; i < 120 && wall.hp === wall.maxHp; i++) { gun.age = 1; inner.stepTowers(DT); inner.stepProjectiles(DT); }
    return wall.maxHp - wall.hp;
  };
  expect(hitOnce(false)).toBeCloseTo(3, 6);
  expect(hitOnce(true)).toBeCloseTo(5, 6);
});

test('upgrading the radar widens its aura at once, and selling it takes every bonus away in the same step', () => {
  const sim = field();
  const radar = build(sim, RADAR, 4, 3);
  const gun = build(sim, 'pulse', 5, 3);
  tick(sim, radar);
  expect(sim.stats(gun).range).toBeCloseTo(2.6 * 1.15, 9);
  upgrade(sim, radar, 2);
  tick(sim, radar);
  expect(sim.stats(gun).range).toBeCloseTo(2.6 * 1.2, 9);
  expect(sim.sell(radar.id)).toBe(true);
  expect(sim.stats(gun)).toBe(TOWERS.pulse.levels[0]);
  const hidden = bug(sim, gun.x + 1, gun.z);
  hidden.camo = true;
  expect(sim.canTarget(hidden, gun), 'no thermal without the radar').toBe(false);
});

test('in the siege its thermal vision works just the same', () => {
  const sim = field('siege');
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const radar: Tower | null = sim.place(RADAR, ...open[Math.floor(open.length / 2)]);
  radar!.age = 1;
  // The gun on the free pad nearest the radar.
  const rest = open.filter(([c, r]) => sim.canBuild(c, r)).sort((a, b) => Math.hypot(a[0] - radar!.col, a[1] - radar!.row) - Math.hypot(b[0] - radar!.col, b[1] - radar!.row));
  const gun: Tower | null = sim.place('pulse', ...rest[0]);
  upgrade(sim, radar!, 1);
  tick(sim, radar!);
  expect(gap(radar!, gun!)).toBeLessThanOrEqual(3.2);
  const hidden = bug(sim, gun!.x + 0.5, gun!.z);
  hidden.camo = true;
  expect(sim.canTarget(hidden, gun!)).toBe(true);
});

test('final review: thermal vision works out who an aura reaches once per step, not once per hidden bug a tower looks at', () => {
  const sim = field();
  const radar = build(sim, RADAR, 4, 3);
  upgrade(sim, radar, 1);
  tick(sim, radar);
  const guns = [5, 6, 7, 3, 2, 8].map((c) => build(sim, 'pulse', c, 3));
  for (let i = 0; i < 40; i++) { const b = bug(sim, guns[i % guns.length].x + 0.5, guns[0].z + (i % 5) * 0.2); b.camo = true; }
  const internals = sim as unknown as { auraTargets: (...a: unknown[]) => number[] };
  const real = internals.auraTargets.bind(sim);
  let calls = 0;
  internals.auraTargets = (...a: unknown[]) => { calls++; return real(...a); };
  sim.step(DT);
  expect(sim.auras.length).toBeGreaterThan(0);
  expect(calls, 'one layout per aura per step').toBeLessThanOrEqual(sim.auras.length);
  // And it still sees: a gun in the aura picks a camouflaged bug.
  expect(sim.pickTarget(guns[0], sim.stats(guns[0]).range)).not.toBeNull();
});
