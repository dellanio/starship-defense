import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES, TOWER_ART, TOWER_ORDER, TOWER_SCALE, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { Enemy, Projectile, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K1.3: the Magnetic disc launcher. It throws a blade along a straight line to the end of its range and the blade comes back the
 * same way at 8 tiles per second. On each leg every bug is hit at most once, and the blade stops hitting after 3 / 4 / 6 bugs on that leg.
 * Bugs are placed by hand and the projectiles are stepped on their own, so the geometry is exactly what the test says.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const DISC = 'disc' as TowerKind;
const PAD: [number, number] = [3, 3];
const SPEED = 8;

function field() {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'disc-test', arsenal: [...TOWER_ORDER, DISC] });
  sim.phase = 'running';
  sim.credits = 100_000;
  const tower = sim.place(DISC, ...PAD)!;
  tower.age = 1;
  tower.mode = 'close';
  return { sim, tower };
}
const upgrade = (sim: Sim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

/** A bug put where the test says, relative to the tower (+Z is straight ahead of a disc aimed down the line), with health that survives. */
function bug(sim: Sim, tower: Tower, kind: EnemyKind, dx: number, dz: number): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = tower.x + dx; e.z = tower.z + dz;
  e.hp = e.maxHp = 1e6;
  return e;
}
const discs = (sim: Sim): Projectile[] => sim.projectiles.filter((p) => p.kind === (DISC as string));
/** Advances the projectiles alone: the bugs do not walk, so the line of fire stays where the test put it. */
const fly = (sim: Sim, dt: number) => (sim as unknown as { stepProjectiles(dt: number): void }).stepProjectiles(dt);
function launch(sim: Sim, tower: Tower): Projectile {
  tower.cooldown = 0;
  MECHANICS[DISC]!.step(sim, tower, sim.stats(tower), 0.02);
  const [disc] = discs(sim);
  expect(disc, 'a disc is in the air').toBeDefined();
  return disc;
}
/** Flies the disc home in 5 ms steps, calling `each` after every step. */
function flight(sim: Sim, each: (p: Projectile, t: number) => void = () => {}): number {
  let t = 0;
  while (discs(sim).length > 0 && t < 5) {
    fly(sim, 0.005);
    t += 0.005;
    const [p] = discs(sim);
    if (p) each(p, t);
  }
  return t;
}
/** What one hit does to a bug of this kind with this much raw damage. */
function perHit(sim: Sim, tower: Tower, kind: EnemyKind, damage: number, pierce = 0): number {
  const ref = bug(sim, tower, kind, 9, 9);
  sim.damage(ref, damage, null, false, pierce);
  const lost = ref.maxHp - ref.hp;
  ref.alive = false;
  return lost;
}
const hits = (e: Enemy, per: number) => Math.round((e.maxHp - e.hp) / per);

// ------------------------------------------------------------------------------------------------ the record

test('Disc launcher is catalog tower #3: light division, core role, three bugs per leg at level 1', () => {
  const t = TOWERS[DISC];
  expect(t.name).toBe('Disc Launcher');
  expect(t.div).toBe(1);
  expect(t.roles).toEqual(['core']);
  expect(t.levels.map((l) => l.cost)).toEqual([100, 100, 170]);
  expect(t.levels.map((l) => l.damage)).toEqual([14, 24, 40]);
  expect(t.levels.map((l) => l.range)).toEqual([3.0, 3.2, 3.4]);
  expect(t.levels.map((l) => l.rate)).toEqual([0.7, 0.75, 0.8]);
  expect(t.levels.map((l) => l.hits)).toEqual([3, 4, 6]);
  expect(t.levels.map((l) => l.armorPierce ?? 0)).toEqual([0, 0, 0.5]);
  expect(CATALOG_ORDER.slice(0, 3), 'catalog number 3, between the Flak and the Polymer').toEqual(['pulse', 'flak', DISC]);
  expect(TOWER_ORDER, 'free play keeps its five').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[DISC], 'registered').toBeDefined();
});

test('the muzzle numbers are the ones the Blender cut measured, in world units', () => {
  const index = JSON.parse(readFileSync(join(process.cwd(), 'src/assets/towers/light/index.json'), 'utf8')) as { towers: Record<string, { muzzleHeight: number; muzzleReach: number }> };
  expect(index.towers.disc, 'the model is in the light division').toBeDefined();
  expect(TOWER_ART[DISC].muzzleHeight).toBeCloseTo(index.towers.disc.muzzleHeight * TOWER_SCALE, 2);
  expect(TOWER_ART[DISC].muzzleReach).toBeCloseTo(index.towers.disc.muzzleReach * TOWER_SCALE, 2);
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.55, 0.40, 0.16, 0.37, 0.11, 0.25, 0.13], [0.53, 0.43, 0.24, 0.37, 0.13, 0.26, 0.13], [0.68, 0.42, 0.33, 0.38, 0.16, 0.23, 0.15]],
    siege: [[0.46, 0.51, 0.18, 0.44, 0.13, 0.27, 0.16], [0.66, 0.49, 0.28, 0.46, 0.15, 0.31, 0.15], [0.57, 0.52, 0.40, 0.48, 0.16, 0.30, 0.19]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(DISC, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the flight

test('it only throws with a bug in range', () => {
  const { sim, tower } = field();
  tower.cooldown = 0;
  MECHANICS[DISC]!.step(sim, tower, sim.stats(tower), 0.02);
  expect(discs(sim), 'nothing in range').toEqual([]);
  bug(sim, tower, 'strider', 0, 3.0 + ENEMIES.strider.radius * 0.5 + 0.1);
  MECHANICS[DISC]!.step(sim, tower, sim.stats(tower), 0.02);
  expect(discs(sim), 'a bug just beyond reach').toEqual([]);
  bug(sim, tower, 'strider', 0, 2.5);
  MECHANICS[DISC]!.step(sim, tower, sim.stats(tower), 0.02);
  expect(discs(sim)).toHaveLength(1);
});

test('the disc flies straight to max range and back at 8 tiles per second', () => {
  for (const [level, range] of [[0, 3.0], [1, 3.2], [2, 3.4]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    bug(sim, tower, 'strider', 0.9, 1.2);
    const aim = Math.atan2(0.9, 1.2);
    launch(sim, tower);
    let farthest = 0, lastD = 0, outTime = 0, maxOff = 0, speedSum = 0, speedN = 0, prev = { x: tower.x, z: tower.z };
    const total = flight(sim, (p, t) => {
      const d = Math.hypot(p.x - tower.x, p.z - tower.z);
      // Distance from the line through the tower along the aim.
      maxOff = Math.max(maxOff, Math.abs((p.x - tower.x) * Math.cos(aim) - (p.z - tower.z) * Math.sin(aim)));
      if (d > farthest) { farthest = d; outTime = t; } else if (d < lastD && speedN > -1) { /* on the way back */ }
      if (t < range / SPEED - 0.05) { speedSum += Math.hypot(p.x - prev.x, p.z - prev.z) / 0.005; speedN++; }
      prev = { x: p.x, z: p.z };
      lastD = d;
    });
    expect(farthest, `L${level + 1} reaches the end of its range`).toBeCloseTo(range, 1);
    expect(outTime, 'the turn is half way').toBeCloseTo(range / SPEED, 1);
    expect(total, 'out and back').toBeCloseTo((2 * range) / SPEED, 1);
    expect(maxOff, 'a straight line, no ellipse').toBeLessThan(0.01);
    expect(speedSum / speedN, 'tiles per second out').toBeCloseTo(SPEED, 0);
    expect(discs(sim), 'gone once home').toEqual([]);
  }
});

test('each bug is hit once per leg, and the disc hits at most 3 / 4 / 6 bugs on each leg', () => {
  for (const [level, cap] of [[0, 3], [1, 4], [2, 6]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    const line = Array.from({ length: 8 }, (_, i) => bug(sim, tower, 'skitter', 0, 0.6 + i * 0.3));
    const per = perHit(sim, tower, 'skitter', TOWERS[DISC].levels[level].damage, TOWERS[DISC].levels[level].armorPierce ?? 0);
    launch(sim, tower);
    flight(sim);
    const counts = line.map((e) => hits(e, per));
    expect(Math.max(...counts), `L${level + 1}: no bug twice on one leg, so at most one hit per leg`).toBeLessThanOrEqual(2);
    expect(counts.reduce((a, b) => a + b, 0), `L${level + 1} total hits: ${cap} out + ${cap} back`).toBe(2 * cap);
    // Out: the first `cap` bugs of the line, in the order the blade meets them. Back: the last `cap`.
    const outHit = line.map((_, i) => i < cap), backHit = line.map((_, i) => i >= line.length - cap);
    line.forEach((_, i) => expect(counts[i], `L${level + 1} bug ${i + 1}`).toBe((outHit[i] ? 1 : 0) + (backHit[i] ? 1 : 0)));
  }
});

test('a bug beside the line is hit only if the blade passes within its body', () => {
  const { sim, tower } = field();
  // The nearest bug sets the line (the tower is on 'close'), so it is the one straight ahead.
  const lead = bug(sim, tower, 'skitter', 0, 0.8);
  const near = bug(sim, tower, 'strider', ENEMIES.strider.radius + 0.1, 1.5);
  const far = bug(sim, tower, 'strider', ENEMIES.strider.radius + 0.45, 2.0);
  const per = { skitter: perHit(sim, tower, 'skitter', 14), strider: perHit(sim, tower, 'strider', 14) };
  launch(sim, tower);
  flight(sim);
  expect(hits(lead, per.skitter), 'on the line').toBe(2);
  expect(hits(near, per.strider), 'grazed on both legs').toBe(2);
  expect(far.hp, 'too far to the side').toBe(far.maxHp);
});

test('L3 shears half the armor: 40 damage on a Bulwark does 36, not 32', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const tank = bug(sim, tower, 'bulwark', 0, 1.5);
  launch(sim, tower);
  flight(sim);
  expect(tank.maxHp - tank.hp, 'two passes of 40 at armor 8, half ignored').toBeCloseTo(2 * 36, 6);
  const low = field();
  const e = bug(low.sim, low.tower, 'bulwark', 0, 1.5);
  launch(low.sim, low.tower);
  flight(low.sim);
  expect(e.maxHp - e.hp, 'level 1: 14 less 8 is 6, twice').toBeCloseTo(2 * 6, 6);
});

test('a disc whose tower is sold finishes its flight and still hits (ruling: the disc is its own round)', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 'skitter', 0, 1.5);
  const per = perHit(sim, tower, 'skitter', 14);
  launch(sim, tower);
  for (let i = 0; i < 20; i++) fly(sim, 0.005);
  expect(sim.sell(tower.id)).toBe(true);
  expect(discs(sim), 'still in the air after the sale').toHaveLength(1);
  const total = flight(sim);
  expect(total, 'it flew the rest of the way home').toBeGreaterThan(0.4);
  expect(hits(e, per), 'both legs landed, the second one with no tower behind it').toBe(2);
  expect(discs(sim)).toEqual([]);
});

test('hidden bugs: the blade strikes a camouflaged bug on its line, never one that is underground', () => {
  const { sim, tower } = field();
  const seen = bug(sim, tower, 'skitter', 0, 2.4);
  const hidden = bug(sim, tower, 'skitter', 0, 1.2);
  hidden.camo = true;
  const buried = bug(sim, tower, 'skitter', 0, 1.8);
  buried.underground = true;
  const per = perHit(sim, tower, 'skitter', 14);
  launch(sim, tower);
  flight(sim);
  expect(hits(seen, per)).toBe(2);
  expect(hits(hidden, per), 'camouflaged bugs are hit incidentally').toBe(2);
  expect(buried.hp, 'nothing reaches underground').toBe(buried.maxHp);
  // And a lone camouflaged bug is not a reason to throw.
  const lone = field();
  const camo = bug(lone.sim, lone.tower, 'skitter', 0, 1.0);
  camo.camo = true;
  lone.tower.cooldown = 0;
  MECHANICS[DISC]!.step(lone.sim, lone.tower, lone.sim.stats(lone.tower), 0.02);
  expect(discs(lone.sim)).toEqual([]);
});

test('in a real wave the tower keeps throwing, the discs land hits and none is left in the air afterwards', () => {
  const { sim, tower } = field();
  tower.mode = 'first';
  expect(sim.callWave()).toBe(true);
  let thrown = 0, landed = 0;
  const seen = new Set<number>();
  for (let t = 0; t < 40; t += 0.02) {
    sim.step(0.02);
    for (const p of discs(sim)) seen.add(p.id);
    thrown = seen.size;
    landed += sim.events.filter((e) => e.type === 'hit' && e.kind === DISC).length;
    sim.events.length = 0;
  }
  expect(thrown, 'discs thrown').toBeGreaterThan(3);
  expect(landed, 'hits landed').toBeGreaterThan(thrown);
  // Selling the tower stops the throwing; whatever is in the air finishes its flight (longest one: 2 x 3 tiles at 8 per second).
  expect(sim.sell(tower.id)).toBe(true);
  for (let i = 0; i < 100; i++) sim.step(0.02);
  expect(discs(sim), 'none left in the air').toEqual([]);
});
