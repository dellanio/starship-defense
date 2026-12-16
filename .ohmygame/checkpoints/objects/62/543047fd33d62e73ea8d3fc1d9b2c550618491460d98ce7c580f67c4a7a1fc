import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, TOWER_ORDER, TOWERS, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { CombatSim, Enemy, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.7: the Drone fighter-bomber (catalog #10). The tower is its airstrip; its airframe flies a circle 2.5 tiles wide round the strip, or round
 * the reticle the player sets anywhere on the field, at 2.5 / 2.8 / 3.0 tiles a second. Nothing can shoot it. From the air it fires a gun (10 / 15 / 20,
 * 6 / 7 / 8 rounds a second, 1.2 tiles from the plane), drops a bomb (45 / 70 / 100, blast 1.0 / 1.1 / 1.2) every 1.8 / 1.6 / 1.4 s while a bug it can see
 * is under it, and at level 3 fires two homing missiles (70, half the armor ignored) every 2.5 s at bugs within 3 tiles. Selling the strip takes the
 * plane with it. Bugs are put where the test says, the mechanic and the rounds are stepped by hand.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const DRONE = 'drone' as TowerKind;
const PAD: [number, number] = [3, 3];
const DT = 1 / 60;

function field(mode: 'lane' | 'siege' = 'lane') {
  const sim: CombatSim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'drone-test', arsenal: [...TOWER_ORDER, DRONE] })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'drone-siege', arsenal: [...TOWER_ORDER, DRONE] });
  sim.phase = 'running';
  sim.credits = 100_000;
  let tower: Tower | null = null;
  if (mode === 'lane') tower = sim.place(DRONE, ...PAD);
  else for (let c = 0; c < 40 && !tower; c++) for (let r = 0; r < 40 && !tower; r++) if (sim.canBuild(c, r)) tower = sim.place(DRONE, c, r);
  tower!.age = 1;
  tower!.cooldown = 0;
  return { sim, tower: tower! };
}
const upgrade = (sim: CombatSim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };

/** A sturdy bug of this kind, put at (x, z). */
function bug(sim: CombatSim, x: number, z: number, kind: EnemyKind = 'strider'): Enemy {
  const e = sim.spawn(kind, 1, 3);
  e.x = x; e.z = z;
  e.hp = e.maxHp = 1e6;
  return e;
}
const lost = (e: Enemy) => e.maxHp - e.hp;
const craft = (t: Tower) => t.craft!;

/**
 * The strip alone for `seconds`: the mechanic and the rounds in the air are stepped, statuses are not. `glue` lists bugs that ride along at a fixed
 * offset from the plane (dx, dz), so a bug stays under it or beside it however it turns.
 */
function run(sim: CombatSim, tower: Tower, seconds: number, glue: [Enemy, number, number][] = []): CombatSim['events'] {
  const before = sim.events.length;
  const mech = MECHANICS[DRONE]!;
  const rounds = sim as unknown as { stepProjectiles(dt: number): void };
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tower.cooldown -= DT;
    mech.step(sim, tower, sim.stats(tower), DT);
    for (const [e, dx, dz] of glue) if (tower.craft) { e.x = tower.craft.x + dx; e.z = tower.craft.z + dz; }
    rounds.stepProjectiles(DT);
  }
  return sim.events.slice(before);
}
const gunShots = (events: CombatSim['events']) => events.filter((e) => e.type === 'shoot' && 'from' in e && e.from);
const blasts = (events: CombatSim['events']) => events.filter((e) => e.type === 'blast');

test('Drone is catalog tower #10: second division, an area weapon that reaches the whole field, of the ballistic kit', () => {
  const t = TOWERS[DRONE];
  expect(t.name).toBe('Drone');
  expect(t.div).toBe(2);
  expect(t.roles).toEqual(['aoe', 'global']);
  expect(t.kit).toEqual(['ballistic']);
  expect(t.levels.map((l) => l.cost)).toEqual([240, 220, 380]);
  expect(t.levels.map((l) => l.damage), 'gun').toEqual([10, 15, 20]);
  expect(t.levels.map((l) => l.range), 'gun reach from the plane').toEqual([1.2, 1.2, 1.2]);
  expect(t.levels.map((l) => l.rate), 'gun rounds a second').toEqual([6, 7, 8]);
  expect(t.levels.map((l) => l.speed), 'tiles a second').toEqual([2.5, 2.8, 3.0]);
  expect(t.levels.map((l) => l.orbit)).toEqual([2.5, 2.5, 2.5]);
  expect(t.levels.map((l) => l.bomb)).toEqual([45, 70, 100]);
  expect(t.levels.map((l) => l.splash)).toEqual([1.0, 1.1, 1.2]);
  expect(t.levels.map((l) => l.bombEvery)).toEqual([1.8, 1.6, 1.4]);
  expect(t.levels.map((l) => l.missiles ?? 0)).toEqual([0, 0, 2]);
  expect(t.levels[2]).toMatchObject({ missileDamage: 70, missileEvery: 2.5, missileReach: 3, missilePierce: 0.5 });
  expect(CATALOG_ORDER.indexOf('vulcan')).toBeLessThan(CATALOG_ORDER.indexOf(DRONE));
  expect(CATALOG_ORDER.indexOf(DRONE)).toBeLessThan(CATALOG_ORDER.indexOf('incin'));
  expect(MECHANICS[DRONE], 'registered').toBeDefined();
});

test('value per credit reproduces the advisor table', () => {
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.30, 0.21, 0.10, 0.21, 0.09, 0.12, 0.08], [0.38, 0.23, 0.14, 0.22, 0.11, 0.11, 0.08], [0.32, 0.24, 0.20, 0.25, 0.16, 0.12, 0.09]],
    siege: [[0.29, 0.25, 0.11, 0.23, 0.10, 0.14, 0.08], [0.23, 0.26, 0.16, 0.23, 0.12, 0.12, 0.08], [0.17, 0.24, 0.20, 0.26, 0.17, 0.15, 0.09]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(DRONE, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

test('with no reticle the plane circles its strip 2.5 tiles out at 2.5 tiles a second', () => {
  const { sim, tower } = field();
  run(sim, tower, 2); // takes off and reaches the circle
  const samples: { x: number; z: number }[] = [];
  for (let i = 0; i < 6; i++) { run(sim, tower, 0.5); samples.push({ x: craft(tower).x, z: craft(tower).z }); }
  for (const p of samples) expect(Math.hypot(p.x - tower.x, p.z - tower.z), 'on the circle').toBeCloseTo(2.5, 1);
  let path = 0;
  for (let i = 1; i < samples.length; i++) path += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
  // Chords of a circle are a little shorter than the arc: 2.5 s of flight is 6.25 tiles of arc.
  expect(path).toBeGreaterThan(5.9);
  expect(path).toBeLessThan(6.3);
});

test('a reticle anywhere on the field moves the circle there; clearing it brings the plane home', () => {
  const { sim, tower } = field();
  const far = { x: tower.x + 9, z: tower.z + 2 }; // well past any gun's reach from the strip
  sim.setAim(tower.id, far.x, far.z);
  run(sim, tower, 8);
  expect(Math.hypot(craft(tower).x - far.x, craft(tower).z - far.z), 'circling the reticle').toBeCloseTo(2.5, 1);
  expect(tower.aim, 'a drone keeps its reticle at any distance').toEqual(far);
  sim.setAim(tower.id, 0, null);
  run(sim, tower, 8);
  expect(Math.hypot(craft(tower).x - tower.x, craft(tower).z - tower.z), 'back round the strip').toBeCloseTo(2.5, 1);
});

test('the gun: 6 rounds a second at a bug within 1.2 tiles of the plane, none at one further off', () => {
  const { sim, tower } = field();
  run(sim, tower, 2);
  const near = bug(sim, 0, 0);
  const shots = gunShots(run(sim, tower, 1, [[near, 0.9, 0]]));
  expect(shots.length).toBeGreaterThanOrEqual(5);
  expect(shots.length).toBeLessThanOrEqual(7);
  near.alive = false;
  const away = bug(sim, 0, 0);
  expect(gunShots(run(sim, tower, 1, [[away, 1.8, 0]])), 'out of the gun\'s reach').toHaveLength(0);
  expect(lost(away)).toBe(0);
});

test('bombs fall only while a bug it can see is under the plane: every 1.8 s at level 1, 45 at the centre', () => {
  const { sim, tower } = field();
  expect(blasts(run(sim, tower, 4)), 'bare ground: no bombs').toHaveLength(0);
  const under = bug(sim, 0, 0);
  // Dropped at 0, 1.8 and 3.6 s, each landing 0.45 s later; the next would fall at 5.4 s.
  const events = run(sim, tower, 4.2, [[under, 0, 0]]);
  expect(blasts(events), 'three bombs').toHaveLength(3);
  // The numbers a bomb carries, from the first drop of a fresh run.
  const f = field();
  run(f.sim, f.tower, 2);
  bug(f.sim, craft(f.tower).x, craft(f.tower).z);
  f.tower.craft!.bomb = 0;
  MECHANICS[DRONE]!.step(f.sim, f.tower, f.sim.stats(f.tower), DT);
  const dropped = f.sim.projectiles.find((p) => p.kind === 'drone' && p.role === 'bomb');
  expect(dropped, 'a bomb is in the air').toBeDefined();
  expect(dropped!.damage).toBe(45);
  expect(dropped!.splash).toBe(1.0);
});

test('a bomb hits a camouflaged bug beside the one it fell on, and never a buried one', () => {
  const { sim, tower } = field();
  run(sim, tower, 2);
  const seen = bug(sim, 0, 0);
  const hidden = bug(sim, 0, 0);
  hidden.camo = true;
  const buried = bug(sim, 0, 0, 'burrower');
  buried.underground = true;
  run(sim, tower, 2, [[seen, 0, 0], [hidden, 0.4, 0], [buried, -0.4, 0]]);
  expect(lost(hidden), 'in the blast, seen or not').toBeGreaterThan(0);
  expect(lost(buried)).toBe(0);
  // A camouflaged bug alone under the plane is not seen, so nothing is dropped on it.
  const f = field();
  run(f.sim, f.tower, 2);
  const lone = bug(f.sim, 0, 0);
  lone.camo = true;
  expect(blasts(run(f.sim, f.tower, 2, [[lone, 0, 0]]))).toHaveLength(0);
});

test('level 3: two homing missiles every 2.5 s at bugs within 3 tiles, 70 each with half the armor ignored', () => {
  const { sim, tower } = field();
  upgrade(sim, tower, 1);
  run(sim, tower, 2);
  const wall = bug(sim, 0, 0, 'bulwark');
  run(sim, tower, 2, [[wall, 2.4, 0]]);
  expect(lost(wall), 'no missiles before level 3').toBe(0);
  upgrade(sim, tower, 2);
  run(sim, tower, 2, [[wall, 2.4, 0]]);
  // A Bulwark has armor 8, half of it ignored: 70 - 4 = 66 a missile, one volley of two in the first 2 s.
  expect(lost(wall)).toBeCloseTo(132, 6);
  run(sim, tower, 2.5, [[wall, 2.4, 0]]);
  expect(lost(wall), 'the next volley').toBeCloseTo(264, 6);
});

test('the airframe cannot be shot and leaves with its strip: selling it removes the plane in the same step', () => {
  const { sim, tower } = field();
  run(sim, tower, 2);
  expect(tower.craft, 'airborne').toBeDefined();
  expect(TOWERS[DRONE].roles).not.toContain('detect');
  expect(sim.sell(tower.id)).toBe(true);
  expect(sim.towers.some((t) => t.craft), 'no plane without a strip').toBe(false);
});

test('the same fight flies the same way twice', () => {
  const trace = () => {
    const { sim, tower } = field();
    const e = bug(sim, 0, 0);
    run(sim, tower, 5, [[e, 0.3, 0.2]]);
    return [craft(tower).x, craft(tower).z, lost(e)];
  };
  expect(trace()).toEqual(trace());
});

test('in the siege it flies and bombs just the same', () => {
  const { sim, tower } = field('siege');
  run(sim, tower, 2);
  const e = bug(sim, 0, 0);
  e.attacking = true;
  run(sim, tower, 2, [[e, 0, 0]]);
  expect(lost(e)).toBeGreaterThan(0);
});
