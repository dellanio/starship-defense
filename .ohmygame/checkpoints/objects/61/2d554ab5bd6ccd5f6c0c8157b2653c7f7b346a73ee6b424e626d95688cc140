import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.9: the Overclock rig (catalog #16), a support tower that also fights. It lobs an acid flask (10 / 16 / 26, blast 0.8 / 0.9 / 1.0 with the
 * Howitzer's falloff, thrown up to 3 tiles, 0.5 / 0.55 / 0.6 a second) whose acid eats 2 / 3 / 3 points of armor off every bug in the blast for 3 s. Its aura
 * lifts up to 3 fighting towers within 2 tiles, the strongest first: +20 / 25 / 30% rate and +1 / 2 / 3 damage a projectile, shard or tick (the Cryo and the
 * Polymer take the rate only; economy and support towers none). It rides on the aura hook (A5). Towers are placed on the free lane, stepped by hand.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const OC = 'overclock' as TowerKind;
const DT = 1 / 60;
const ARSENAL = [...TOWER_ORDER, OC, 'polymer', 'extractor', 'radar', 'flak'] as TowerKind[];

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'oc-test', arsenal: ARSENAL })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'oc-siege', arsenal: ARSENAL });
  sim.phase = 'running';
  sim.credits = 100_000;
  return sim;
}
function build(sim: CombatSim, kind: TowerKind, col: number, row: number): Tower {
  for (let c = col; c < col + 40; c++) for (const r of [row, row + 1, row - 1, row + 2, row - 2]) if (sim.canBuild(c, r)) {
    const t = sim.place(kind, c, r)!;
    t.age = 1; t.cooldown = 0;
    return t;
  }
  throw new Error('no pad');
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
const gap = (a: Tower, b: Tower) => Math.hypot(a.x - b.x, a.z - b.z);
function bug(sim: CombatSim, x: number, z: number, kind: EnemyKind = 'strider'): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = 1e6;
  // Held still, so the flask's lead lands on the spot it stands on.
  e.slow = 1;
  return e;
}
/** The rig alone for `seconds`: its mechanic and the flasks in the air are stepped, statuses are not. */
function run(sim: CombatSim, rig: Tower, seconds: number): void {
  const rounds = sim as unknown as { stepProjectiles(dt: number): void };
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    rig.cooldown -= DT;
    MECHANICS[OC]!.step(sim, rig, sim.stats(rig), DT);
    rounds.stepProjectiles(DT);
  }
}
const lay = (sim: CombatSim, rig: Tower) => MECHANICS[OC]!.step(sim, rig, sim.stats(rig), DT);

test('Overclock is catalog tower #16: third division, a support tower of the chemical kit that throws flasks', () => {
  const t = TOWERS[OC];
  expect(t.name).toBe('Overclock');
  expect(t.div).toBe(3);
  expect(t.roles).toEqual(['support']);
  expect(t.kit).toEqual(['chemical']);
  expect(t.levels.map((l) => l.cost)).toEqual([150, 130, 230]);
  expect(t.levels.map((l) => l.damage), 'flask').toEqual([10, 16, 26]);
  expect(t.levels.map((l) => l.range), 'throw').toEqual([3, 3, 3]);
  expect(t.levels.map((l) => l.rate)).toEqual([0.5, 0.55, 0.6]);
  expect(t.levels.map((l) => l.splash)).toEqual([0.8, 0.9, 1.0]);
  expect(t.levels.map((l) => l.corrode)).toEqual([2, 3, 3]);
  expect(t.levels.map((l) => l.dotTime), 'acid lasts').toEqual([3, 3, 3]);
  expect(t.levels.map((l) => l.aura)).toEqual([2, 2, 2]);
  expect(t.levels.map((l) => l.auraMax)).toEqual([3, 3, 3]);
  expect(t.levels.map((l) => l.auraRate)).toEqual([0.2, 0.25, 0.3]);
  expect(t.levels.map((l) => l.auraDamage)).toEqual([1, 2, 3]);
  expect(CATALOG_ORDER.indexOf('tesla')).toBeLessThan(CATALOG_ORDER.indexOf(OC));
  expect(CATALOG_ORDER.indexOf(OC)).toBeLessThan(CATALOG_ORDER.indexOf('extractor'));
  expect(MECHANICS[OC], 'registered').toBeDefined();
});

test('value per credit of its own flask reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.16, 0.07, 0.01, 0.06, 0.01, 0.04, 0.02], [0.14, 0.07, 0.03, 0.06, 0.02, 0.04, 0.02], [0.15, 0.07, 0.04, 0.06, 0.02, 0.04, 0.02]],
    siege: [[0.18, 0.09, 0.01, 0.08, 0.02, 0.05, 0.03], [0.18, 0.09, 0.03, 0.08, 0.02, 0.05, 0.03], [0.13, 0.09, 0.04, 0.08, 0.02, 0.05, 0.03]],
  } as const;
  // Level 3's flask is 26, not the table's 24 (ledger K2.13: at 24 it sits on the siege swarm's one-shot step and two Field Orders broke R2k); only
  // the siege L3 shielded cell moved past the tolerance (.07 -> .08).
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(OC, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('the aura lifts the three strongest fighting towers within 2 tiles: +20% rate and +1 damage', () => {
  const sim = field();
  // The open block of the free lane between columns 5 and 7 (no amp pads used): the rig in the middle, four towers next to it.
  const rig = build(sim, OC, 6, 4);
  const strong = build(sim, 'rail', 5, 4);
  const middle = build(sim, 'pulse', 7, 4);
  const plain = build(sim, 'pulse', 6, 3);
  const weakest = build(sim, 'pulse', 5, 3);
  const far = build(sim, 'pulse', 12, 3);
  lay(sim, rig);
  for (const t of [strong, middle, plain, weakest]) expect(gap(t, rig), 'test setup: inside the aura').toBeLessThanOrEqual(2);
  const base = (t: Tower) => TOWERS[t.kind].levels[t.level];
  // The Rail first (60 damage a second on paper), then three Sentinels tie: the two older ones (lower ids) are taken.
  for (const t of [strong, middle, plain]) {
    expect(sim.stats(t).rate, t.kind).toBeCloseTo(base(t).rate * 1.2, 9);
    expect(sim.stats(t).damage).toBe(base(t).damage + 1);
  }
  expect(sim.stats(weakest), 'the fourth is left out').toBe(base(weakest));
  expect(sim.stats(far)).toBe(base(far));
});

test('the Cryo and the Polymer take the rate only; economy and support towers nothing', () => {
  const sim = field();
  const rig = build(sim, OC, 6, 4);
  const cryo = build(sim, 'cryo', 5, 4);
  const goo = build(sim, 'polymer', 7, 4);
  const mine = build(sim, 'extractor', 6, 3);
  const radar = build(sim, 'radar', 5, 3);
  lay(sim, rig);
  expect(sim.stats(cryo).rate).toBeCloseTo(TOWERS.cryo.levels[0].rate * 1.2, 9);
  expect(sim.stats(cryo).damage).toBe(TOWERS.cryo.levels[0].damage);
  expect(sim.stats(goo).rate).toBeCloseTo(TOWERS.polymer.levels[0].rate * 1.2, 9);
  expect(sim.stats(goo).damage).toBe(TOWERS.polymer.levels[0].damage);
  expect(sim.stats(mine)).toBe(TOWERS.extractor.levels[0]);
  expect(sim.stats(radar)).toBe(TOWERS.radar.levels[0]);
});

test('the flask: thrown at a bug within 3 tiles, 10 at the centre of the blast less armor, and the acid eats 2 armor for 3 s', () => {
  const sim = field();
  const rig = build(sim, OC, 6, 4);
  const e = bug(sim, rig.x + 2, rig.z);
  const buried = bug(sim, rig.x + 2.2, rig.z, 'burrower');
  buried.underground = true;
  const far = bug(sim, rig.x - 3.6, rig.z);
  run(sim, rig, 1.2);
  // A Strider has armor 1: 10 - 1 = 9 for the first flask, at the centre of its blast.
  expect(e.maxHp - e.hp).toBeCloseTo(9, 6);
  expect(e.coat, 'acid on it').not.toBeNull();
  expect(e.coat!.corrode).toBe(2);
  expect(e.coat!.time).toBeGreaterThan(2);
  expect(buried.hp, 'a buried bug is out of reach').toBe(buried.maxHp);
  expect(buried.coat).toBeNull();
  expect(far.hp, 'beyond the throw').toBe(far.maxHp);
});

test('level 3: more acid (3 armor) and a stronger aura (+30% rate, +3 damage)', () => {
  const sim = field();
  const rig = build(sim, OC, 6, 4);
  const gun = build(sim, 'pulse', 5, 4);
  upgrade(sim, rig, 2);
  lay(sim, rig);
  expect(sim.stats(gun).rate).toBeCloseTo(TOWERS.pulse.levels[0].rate * 1.3, 9);
  expect(sim.stats(gun).damage).toBe(TOWERS.pulse.levels[0].damage + 3);
  const e = bug(sim, rig.x + 2, rig.z, 'bulwark');
  rig.cooldown = 0;
  run(sim, rig, 1.2);
  expect(e.coat!.corrode).toBe(3);
});

test('selling the rig takes the aura away in the same step', () => {
  const sim = field();
  const rig = build(sim, OC, 6, 4);
  const gun = build(sim, 'pulse', 5, 4);
  lay(sim, rig);
  expect(sim.stats(gun).damage).toBe(TOWERS.pulse.levels[0].damage + 1);
  expect(sim.sell(rig.id)).toBe(true);
  expect(sim.stats(gun)).toBe(TOWERS.pulse.levels[0]);
});

test('in the siege it throws and lifts just the same', () => {
  const sim = field('siege');
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const rig = sim.place(OC, ...open[Math.floor(open.length / 2)])!;
  rig.age = 1; rig.cooldown = 0;
  const e = bug(sim, rig.x + 1.5, rig.z);
  e.attacking = true;
  run(sim, rig, 1.2);
  expect(e.maxHp - e.hp).toBeGreaterThan(0);
  expect(e.coat).not.toBeNull();
});
