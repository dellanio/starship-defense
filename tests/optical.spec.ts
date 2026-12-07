import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.2: the Optical turret (catalog #14). A precision gun: an instant-hit tracer, 8 / 12 / 18 damage, with a critical hit on a fixed
 * cycle (every 5th / every 4th / 3 of every 10 hits, times 2.5 / 3 / 3). It is a detector: camouflaged and burrowed bugs are in its reach. From
 * level 2 a hit also marks the bug, and every tower sees it for 3 seconds.
 * Bugs are put where the test says and the mechanic is stepped by hand, so the geometry and the cycle are exactly what the test reads.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const OPTICAL = 'optical' as TowerKind;
const PAD: [number, number] = [3, 3];

function field() {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'optical-test', arsenal: [...TOWER_ORDER, OPTICAL] });
  sim.phase = 'running';
  sim.credits = 100_000;
  const tower = sim.place(OPTICAL, ...PAD)!;
  tower.age = 1;
  tower.mode = 'close';
  return { sim, tower };
}
const upgrade = (sim: Sim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

/** A bug put where the test says, relative to the tower, with health that survives. */
function bug(sim: Sim, tower: Tower, kind: EnemyKind, dx: number, dz: number): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = tower.x + dx; e.z = tower.z + dz;
  e.hp = e.maxHp = 1e6;
  return e;
}
/** One shot: the cooldown is cleared and the mechanic stepped once. */
function shoot(sim: Sim, tower: Tower): void {
  tower.cooldown = 0;
  MECHANICS[OPTICAL]!.step(sim, tower, sim.stats(tower), 0.02);
}
/** The damage each of `n` shots dealt to a bug with no armor and no shield. */
function volley(sim: Sim, tower: Tower, target: Enemy, n: number): number[] {
  const dealt: number[] = [];
  for (let i = 0; i < n; i++) {
    const before = target.hp;
    shoot(sim, tower);
    dealt.push(Math.round((before - target.hp) * 1000) / 1000);
  }
  return dealt;
}

// ------------------------------------------------------------------------------------------------ the record

test('Optical is catalog tower #14: special division, a core gun and a detector', () => {
  const t = TOWERS[OPTICAL];
  expect(t.name).toBe('Optical');
  expect(t.div).toBe(3);
  expect(t.roles).toEqual(['core', 'detect']);
  expect(t.levels.map((l) => l.cost)).toEqual([140, 130, 230]);
  expect(t.levels.map((l) => l.damage)).toEqual([8, 12, 18]);
  expect(t.levels.map((l) => l.range), 'range 3.0 / 3.2 / 3.5').toEqual([3.0, 3.2, 3.5]);
  expect(t.levels.map((l) => l.rate)).toEqual([4.5, 5, 5.5]);
  expect(t.levels.map((l) => l.crit), 'cycle of 5, 4 and 10 hits').toEqual([5, 4, 10]);
  expect(t.levels.map((l) => l.critHits ?? 1), 'one in five, one in four, three in ten').toEqual([1, 1, 3]);
  expect(t.levels.map((l) => l.critMul)).toEqual([2.5, 3, 3]);
  expect(t.levels.map((l) => l.reveal ?? 0), 'marks the bug from level 2').toEqual([0, 3, 3]);
  const order = CATALOG_ORDER;
  expect(order.indexOf('rail'), 'catalog number 14: after the Sniper').toBeLessThan(order.indexOf(OPTICAL));
  expect(order.indexOf(OPTICAL), 'and before the Extractor, #17').toBeLessThan(order.indexOf('extractor'));
  expect(TOWER_ORDER, 'free play keeps its five').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[OPTICAL], 'registered').toBeDefined();
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.31, 0.30, 0.12, 0.33, 0.14, 0.33, 0.27], [0.27, 0.30, 0.18, 0.33, 0.22, 0.32, 0.29], [0.31, 0.30, 0.23, 0.31, 0.25, 0.27, 0.28]],
    siege: [[0.26, 0.28, 0.12, 0.33, 0.18, 0.29, 0.25], [0.25, 0.30, 0.18, 0.32, 0.25, 0.30, 0.26], [0.16, 0.29, 0.22, 0.28, 0.27, 0.23, 0.25]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(OPTICAL, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the critical hit

test('crit x2.5 on every 5th hit at level 1, and the cycle starts again', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 'skitter', 0, 1.5);
  expect(volley(sim, tower, e, 12)).toEqual([8, 8, 8, 8, 20, 8, 8, 8, 8, 20, 8, 8]);
});

test('crit x3 on every 4th hit at level 2', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 1);
  const e = bug(sim, tower, 'skitter', 0, 1.5);
  expect(volley(sim, tower, e, 9)).toEqual([12, 12, 12, 36, 12, 12, 12, 36, 12]);
});

test('crit x3 on 3 of every 10 hits at level 3, spread over the cycle', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const e = bug(sim, tower, 'skitter', 0, 1.5);
  const dealt = volley(sim, tower, e, 20);
  const crits = dealt.map((d, i) => (d === 54 ? i + 1 : 0)).filter(Boolean);
  expect(dealt.every((d) => d === 18 || d === 54), 'only plain and critical hits').toBe(true);
  expect(crits, 'hits 4, 7 and 10 of each ten').toEqual([4, 7, 10, 14, 17, 20]);
});

test('the count belongs to the tower: it carries over a kill and does not depend on which bug is hit', () => {
  const { sim, tower } = field();
  tower.mode = 'first';
  const a = bug(sim, tower, 'skitter', 0, 1.5);
  const b = bug(sim, tower, 'skitter', 0, 1.2);
  const first = volley(sim, tower, a, 3);
  a.alive = false;
  const rest = volley(sim, tower, b, 3);
  expect(first, 'three plain hits on the first bug').toEqual([8, 8, 8]);
  expect(rest, 'the 5th hit overall lands on the second bug and is the crit').toEqual([8, 20, 8]);
});

// ------------------------------------------------------------------------------------------------ the shot

test('it fires an instant tracer: one shoot event (flagged on a crit) and one hit event, nothing in the air', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 'skitter', 0, 1.5);
  const kinds: string[] = [];
  for (let i = 0; i < 5; i++) {
    sim.events.length = 0;
    shoot(sim, tower);
    const shot = sim.events.filter((ev) => ev.type === 'shoot');
    const hits = sim.events.filter((ev) => ev.type === 'hit');
    expect(shot, `shot ${i + 1}`).toHaveLength(1);
    expect(hits, `shot ${i + 1}`).toHaveLength(1);
    expect((hits[0] as { kind: string }).kind).toBe(OPTICAL);
    kinds.push((shot[0] as { crit?: boolean }).crit ? 'crit' : 'plain');
  }
  expect(kinds).toEqual(['plain', 'plain', 'plain', 'plain', 'crit']);
  expect(sim.projectiles, 'a hitscan round never flies').toHaveLength(0);
  expect(e.alive).toBe(true);
});

test('it respects its cooldown and fires only at a bug in range: 3.0 / 3.2 / 3.5', () => {
  for (const [level, range] of [[0, 3.0], [1, 3.2], [2, 3.5]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const reach = range + ENEMIES.skitter.radius * 0.5;
    const far = bug(sim, tower, 'skitter', 0, reach + 0.05);
    shoot(sim, tower);
    expect(far.hp, `L${level + 1}: just beyond ${range}`).toBe(far.maxHp);
    const near = bug(sim, tower, 'skitter', 0, reach - 0.05);
    shoot(sim, tower);
    expect(near.hp, `L${level + 1}: just inside ${range}`).toBeLessThan(near.maxHp);
    const hp = near.hp;
    MECHANICS[OPTICAL]!.step(sim, tower, sim.stats(tower), 0.02);
    expect(near.hp, 'cooling down: no second shot at once').toBe(hp);
  }
});

test('it fires at the shots per second of its level', () => {
  for (const [level, rate] of [[0, 4.5], [1, 5], [2, 5.5]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    bug(sim, tower, 'skitter', 0, 1.5);
    tower.cooldown = 0;
    let shots = 0;
    for (let i = 0; i < 600; i++) {
      sim.events.length = 0;
      tower.cooldown -= 0.01;
      MECHANICS[OPTICAL]!.step(sim, tower, sim.stats(tower), 0.01);
      shots += sim.events.filter((ev) => ev.type === 'shoot').length;
    }
    expect(shots / 6, `L${level + 1}: shots per second`).toBeCloseTo(rate, 0);
  }
});

// ------------------------------------------------------------------------------------------------ detection

test('it picks and hurts a camouflaged bug and an underground one; a Sentinel next to it cannot', () => {
  const { sim, tower } = field();
  const gun = sim.place('pulse', 5, 3)!;
  gun.age = 1;
  const camo = bug(sim, tower, 'strider', 0, 1.5);
  camo.camo = true;
  expect(sim.canTarget(camo, gun), 'the Sentinel cannot see the camouflaged one').toBe(false);
  expect(sim.canTarget(camo, tower), 'the Optical can').toBe(true);
  shoot(sim, tower);
  expect(camo.hp, 'and hurts it').toBeLessThan(camo.maxHp);
  camo.alive = false;

  const buried = bug(sim, tower, 'strider', 0, 1.5);
  buried.underground = true;
  expect(sim.canTarget(buried, gun), 'the Sentinel cannot reach the buried one').toBe(false);
  expect(sim.canTarget(buried, tower)).toBe(true);
  shoot(sim, tower);
  expect(buried.hp, 'the Optical hurts it').toBeLessThan(buried.maxHp);
});

// ------------------------------------------------------------------------------------------------ the mark

test('from level 2 a hit marks the bug for 3 s and every tower sees it; level 1 does not mark', () => {
  const { sim, tower } = field();
  const gun = sim.place('pulse', 5, 3)!;
  gun.age = 1;
  const e = bug(sim, tower, 'strider', 0, 1.5);
  e.camo = true;
  shoot(sim, tower);
  expect(e.reveal, 'level 1: no mark').toBe(0);
  expect(sim.canTarget(e, gun)).toBe(false);
  upgrade(sim, tower, 1);
  shoot(sim, tower);
  expect(e.reveal, 'level 2: marked for 3 s').toBeCloseTo(3, 5);
  expect(sim.canTarget(e, gun), 'the Sentinel can now shoot it').toBe(true);
  // With no tower left to renew it, the mark runs out after three seconds.
  sim.towers.length = 0;
  for (let i = 0; i < 290; i++) sim.step(0.01);
  expect(e.reveal, 'still marked at 2.9 s').toBeGreaterThan(0);
  expect(e.reveal).toBeLessThan(0.2);
  for (let i = 0; i < 30; i++) sim.step(0.01);
  expect(e.reveal, 'gone after 3.2 s').toBe(0);
});

test('a mark does not bring an underground bug within reach of the others', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 1);
  const gun = sim.place('pulse', 5, 3)!;
  gun.age = 1;
  const e = bug(sim, tower, 'strider', 0, 1.5);
  e.underground = true;
  shoot(sim, tower);
  expect(e.hp, 'the Optical did hurt it').toBeLessThan(e.maxHp);
  expect(sim.canTarget(e, gun), 'but the Sentinel still cannot').toBe(false);
});

// ------------------------------------------------------------------------------------------------ the Burrower

test('a wave of burrowers against only Opticals ends, and it kills more of them than plain guns do', () => {
  const waves = [[{ kind: 'burrower' as EnemyKind, count: 8, gap: 0.9, delay: 0, hpScale: 1 }]];
  const fight = (kind: TowerKind) => {
    const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'optical-burrow', waves, arsenal: [kind] });
    sim.phase = 'running';
    sim.credits = 10_000;
    for (const [c, r] of [[3, 3], [5, 4], [7, 4]] as const) sim.place(kind, c, r)!.age = 1;
    sim.callWave();
    for (let i = 0; i < 150 / (1 / 60) && sim.phase === 'running'; i++) sim.step(1 / 60);
    return sim;
  };
  const plain = fight('pulse');
  const optical = fight(OPTICAL);
  expect(optical.phase, 'the wave was fought to its end').not.toBe('running');
  expect(optical.enemies.length, 'nobody left on the field').toBe(0);
  expect(optical.kills + optical.leaked, 'all eight were killed or got through').toBe(8);
  expect(optical.kills, `Opticals kill more burrowers (${optical.kills}) than Sentinels (${plain.kills})`).toBeGreaterThan(plain.kills);
});
