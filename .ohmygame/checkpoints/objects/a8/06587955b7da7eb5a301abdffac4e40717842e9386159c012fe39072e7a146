import { expect, test } from '@playwright/test';
import { AIMED, CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K3.4: the Gunship (catalog #11, aircraft B5). The tower is a heliport; its gunship flies at 2.4 / 2.6 / 2.8 tiles a second and either
 * chases the lead bug or holds over the reticle (the card's mode toggle, the shared reticle of the Mortar and the Drone). Cannons 14 / 20 / 30 at
 * 6 / 7 / 8 a second within 2.2 of the airframe, level 3 ignoring 40% of armor; from level 2 two missiles of 50 / 90 every 3 / 2.5 s with a blast of
 * .6 / .7. Selling the heliport takes the gunship away in the same step.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const GUNSHIP = 'gunship' as TowerKind;
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'gunship-test', arsenal: [...TOWER_ORDER, GUNSHIP] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'gunship-siege', arsenal: [...TOWER_ORDER, GUNSHIP] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(GUNSHIP, 3, 3);
  else for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(GUNSHIP, c, r);
  tower!.age = 1;
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

function run(sim: CombatSim, tower: Tower, seconds: number): CombatSim['events'] {
  const before = sim.events.length;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    MECHANICS[GUNSHIP]!.step(sim, tower, sim.stats(tower), DT);
    (sim as unknown as { stepProjectiles(dt: number): void }).stepProjectiles(DT);
    sim.enemies = sim.enemies.filter((e) => e.alive);
  }
  return sim.events.slice(before);
}
function bug(sim: CombatSim, x: number, z: number, kind: EnemyKind = 'skitter', hp = 1e6): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = hp;
  e.shield = 0;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;
const craftGap = (t: Tower, x: number, z: number) => Math.hypot(t.craft!.x - x, t.craft!.z - z);

test('the Gunship is catalog tower #11: heavy division, 320 / 300 / 520, aimed with the reticle', () => {
  const t = TOWERS[GUNSHIP];
  expect(t.name).toBe('Gunship');
  expect(t.div).toBe(2);
  expect(t.levels.map((l) => l.cost)).toEqual([320, 300, 520]);
  expect(t.levels.map((l) => l.damage), 'cannon round').toEqual([14, 20, 30]);
  expect(t.levels.map((l) => l.rate), 'cannon rounds a second').toEqual([6, 7, 8]);
  expect(t.levels.map((l) => l.range), 'from the airframe').toEqual([2.2, 2.2, 2.2]);
  expect(t.levels.map((l) => l.speed)).toEqual([2.4, 2.6, 2.8]);
  expect(t.levels.map((l) => l.missiles ?? 0)).toEqual([0, 2, 2]);
  expect(t.levels.map((l) => l.missileDamage ?? 0)).toEqual([0, 50, 90]);
  expect(t.levels.map((l) => l.missileEvery ?? 0)).toEqual([0, 3, 2.5]);
  expect(t.levels.map((l) => l.splash ?? 0), 'missile blast').toEqual([0, 0.6, 0.7]);
  expect(t.levels.map((l) => l.armorPierce ?? 0)).toEqual([0, 0, 0.4]);
  expect(AIMED).toContain(GUNSHIP);
  expect(CATALOG_ORDER).toContain(GUNSHIP);
  expect(MECHANICS[GUNSHIP]).toBeDefined();
});

test('value per credit reproduces the advisor table (uptime 0.9 x cannons and missiles)', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.22, 0.21, 0.10, 0.23, 0.14, 0.00, 0.08], [0.30, 0.27, 0.19, 0.28, 0.18, 0.00, 0.11], [0.35, 0.29, 0.24, 0.29, 0.22, 0.00, 0.11]],
    siege: [[0.19, 0.21, 0.10, 0.23, 0.16, 0.00, 0.08], [0.24, 0.28, 0.19, 0.29, 0.20, 0.00, 0.10], [0.23, 0.26, 0.26, 0.30, 0.23, 0.00, 0.11]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(GUNSHIP, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('auto: it flies at its airspeed to the lead bug, holds over it and fires 6 rounds a second', () => {
  const { sim, tower } = field();
  const far = bug(sim, tower.x + 8, tower.z, 'skitter');
  run(sim, tower, 1);
  expect(Math.hypot(tower.craft!.x - tower.x, tower.craft!.z - tower.z), 'one second at 2.4').toBeCloseTo(2.4, 0);
  run(sim, tower, 3);
  expect(craftGap(tower, far.x, far.z), 'over the bug').toBeLessThanOrEqual(1.2);
  const events = run(sim, tower, 2);
  const rounds = events.filter((e) => e.type === 'shoot').length;
  expect(rounds).toBeGreaterThanOrEqual(11);
  expect(rounds).toBeLessThanOrEqual(13);
  expect(lost(far)).toBeGreaterThan(0);
});

test('it chases the lead bug: the one closest to the base', () => {
  const { sim, tower } = field();
  const a = bug(sim, tower.x + 3, tower.z, 'skitter');
  const b = bug(sim, tower.x - 3, tower.z, 'skitter');
  const lead = (sim as Sim).progressOf(a) >= (sim as Sim).progressOf(b) ? a : b;
  run(sim, tower, 3);
  expect(craftGap(tower, lead.x, lead.z)).toBeLessThanOrEqual(1.2);
});

test('reticle: it holds over the reticle and shoots only what comes within 2.2 of it', () => {
  const { sim, tower } = field();
  sim.setAim(tower.id, tower.x - 4, tower.z + 1);
  const away = bug(sim, tower.x + 5, tower.z, 'skitter');
  run(sim, tower, 4);
  expect(craftGap(tower, tower.x - 4, tower.z + 1), 'on the reticle').toBeLessThanOrEqual(0.6);
  expect(lost(away), 'out of reach of the airframe').toBe(0);
  const near = bug(sim, tower.x - 4 + 1, tower.z + 1, 'skitter');
  run(sim, tower, 1);
  expect(lost(near)).toBeGreaterThan(0);
  sim.setAim(tower.id, 0, null);
  run(sim, tower, 4);
  expect(craftGap(tower, away.x, away.z) <= 1.2 || craftGap(tower, near.x, near.z) <= 1.2, 'back to the chase').toBe(true);
});

test('level 2: two missiles every 3 s that blast the pack round the bug', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 1);
  const a = bug(sim, tower.x + 1, tower.z, 'strider');
  const b = bug(sim, tower.x + 1.3, tower.z, 'strider');
  const events = run(sim, tower, 3.2);
  expect(events.filter((e) => e.type === 'blast').length, 'two missiles in the first volley, at most one volley more').toBeGreaterThanOrEqual(2);
  expect(lost(a)).toBeGreaterThan(0);
  expect(lost(b)).toBeGreaterThan(0);
});

test('level 3: cannon rounds ignore 40% of armor', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 2);
  const tank = bug(sim, tower.x + 0.5, tower.z, 'bulwark');
  // Missiles off for the count: only the cannons.
  tower.craft = { x: tower.x, y: 1.4, z: tower.z, yaw: 0, phase: 0, gun: 0, bomb: 0, missile: 1e9 };
  const events = run(sim, tower, 1);
  const rounds = events.filter((e) => e.type === 'shoot').length;
  expect(lost(tank) / rounds).toBeCloseTo(30 - 8 * 0.6, 5);
});

test('camouflaged bugs are not chased or shot; selling the heliport takes the gunship away', () => {
  const { sim, tower } = field();
  const ghost = bug(sim, tower.x + 1, tower.z, 'stalker');
  run(sim, tower, 2);
  expect(lost(ghost)).toBe(0);
  expect(sim.sell(tower.id)).toBe(true);
  expect(sim.towers.some((t) => t.craft)).toBe(false);
});

test('in the siege it chases just the same', () => {
  const { sim, tower } = field('siege');
  const e = bug(sim, tower.x + 3, tower.z, 'strider');
  run(sim, tower, 3);
  expect(lost(e)).toBeGreaterThan(0);
});
