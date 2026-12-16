import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, ENEMIES, TOWER_ART, TOWER_ORDER, TOWER_SCALE, TOWERS, type TowerKind } from '../src/sim/config.ts';
import { ARCHETYPES, perCredit } from '../src/sim/economics.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import type { SimEvent, Tower } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K1.1: Flak 360, a short-range turret that fires a ring of hitscan shards. The shards are geometry, not dice: they are evenly
 * spaced, the ring turns 22.5 degrees every burst, and each ray stops at the first bug it crosses. Most tests call the mechanic directly
 * so the bugs stay exactly where the test puts them.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const FLAK = 'flak' as TowerKind;
const ARSENAL = [...TOWER_ORDER, FLAK];
const SPIN = Math.PI / 8;
/** The pad with the most path inside a 1.6 tile ring (4.5 tiles of it), two pads from the cryo pad used below. */
const PAD: [number, number] = [3, 3];
type Shoot = Extract<SimEvent, { type: 'shoot' }>;

function field() {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'flak-test', arsenal: ARSENAL });
  sim.phase = 'running';
  sim.credits = 100_000;
  const tower = sim.place(FLAK, ...PAD)!;
  tower.age = 1;
  return { sim, tower };
}
/** Puts a bug at an offset from the tower, with enough health to survive the whole test. */
function bug(sim: Sim, tower: Tower, kind: keyof typeof ENEMIES, dx: number, dz: number) {
  const e = sim.spawn(kind, 1, 3);
  e.x = tower.x + dx; e.z = tower.z + dz;
  e.hp = e.maxHp = 1e6;
  return e;
}
/** One burst now, whatever the cooldown; returns the shoot event, or undefined when the tower held fire. */
function burst(sim: Sim, tower: Tower): Shoot | undefined {
  sim.events.length = 0;
  tower.cooldown = 0;
  MECHANICS[FLAK]!.step(sim, tower, sim.stats(tower), 0.05);
  return sim.events.find((e): e is Shoot => e.type === 'shoot');
}
const upgrade = (sim: Sim, tower: Tower, to: number) => { while (tower.level < to) expect(sim.upgrade(tower.id)).toBe(true); };
/** Direction of each ray in degrees, 0 = straight ahead (+Z), growing towards +X, folded into [0, 360). */
const angles = (event: Shoot, tower: Tower) => event.rays!.map((r) => ((Math.atan2(r.x - tower.x, r.z - tower.z) * 180) / Math.PI + 360) % 360);
const fold = (degrees: number) => ((degrees % 360) + 360) % 360;

// ------------------------------------------------------------------------------------------------ the record

test('Flak 360 is catalog tower #2: cheap, short, light division, area role', () => {
  const t = TOWERS[FLAK];
  expect(t.name).toBe('Flak 360');
  expect(t.div).toBe(1);
  expect(t.roles).toEqual(['aoe']);
  expect(t.levels.map((l) => l.cost)).toEqual([80, 80, 140]);
  expect(t.levels.map((l) => l.damage)).toEqual([12, 15, 19]);
  expect(t.levels.map((l) => l.range)).toEqual([1.6, 1.7, 1.8]);
  expect(t.levels.map((l) => l.rate)).toEqual([1.2, 1.3, 1.4]);
  expect(t.levels.map((l) => l.shards)).toEqual([8, 12, 16]);
  expect(t.levels.map((l) => l.dot ?? 0)).toEqual([0, 0, 5]);
  expect(t.levels[2].dotTime).toBe(2);
  expect(CATALOG_ORDER.slice(0, 2), 'catalog number 2, right after the Sentinel').toEqual(['pulse', FLAK]);
  expect(TOWER_ORDER, 'free play keeps its five').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(MECHANICS[FLAK], 'registered').toBeDefined();
});

test('the muzzle numbers are the ones the Blender cut measured, in world units (model size times the presentation scale)', () => {
  const index = JSON.parse(readFileSync(join(process.cwd(), 'src/assets/towers/light/index.json'), 'utf8')) as { towers: Record<string, { muzzleHeight: number; muzzleReach: number }> };
  expect(TOWER_ART[FLAK].muzzleHeight).toBeCloseTo(index.towers.flak.muzzleHeight * TOWER_SCALE, 2);
  expect(TOWER_ART[FLAK].muzzleReach).toBeCloseTo(index.towers.flak.muzzleReach * TOWER_SCALE, 2);
});

test('value per credit reproduces the advisor table (lane and siege, every archetype)', () => {
  // Rows of docs/superpowers/specs/2026-12-06-torres-advisor-notes.md B4: swarm line armored shielded boss camo burrow.
  const order = ['swarm', 'line', 'armored', 'shielded', 'boss', 'camo', 'burrow'] as const;
  const table = {
    lane: [[0.57, 0.59, 0.21, 0.61, 0.18, 0.32, 0.21], [0.58, 0.61, 0.31, 0.56, 0.22, 0.31, 0.18], [0.71, 0.68, 0.43, 0.62, 0.26, 0.36, 0.22]],
    siege: [[0.59, 0.58, 0.21, 0.64, 0.21, 0.29, 0.2], [0.48, 0.61, 0.3, 0.65, 0.24, 0.29, 0.22], [0.49, 0.66, 0.44, 0.68, 0.28, 0.33, 0.25]],
  } as const;
  for (const mode of ['lane', 'siege'] as const) {
    table[mode].forEach((row, level) => row.forEach((want, i) => {
      const got = perCredit(FLAK, level as 0 | 1 | 2, ARCHETYPES[mode][order[i]], mode);
      expect(Math.abs(got - want), `${mode} L${level + 1} ${order[i]}: ${got.toFixed(3)} vs ${want}`).toBeLessThanOrEqual(0.011);
    }));
  }
});

// ------------------------------------------------------------------------------------------------ the mechanic

test('fires only with a bug in range', () => {
  const { sim, tower } = field();
  expect(burst(sim, tower), 'nothing to shoot').toBeUndefined();
  bug(sim, tower, 'strider', 2.6, 0);
  expect(burst(sim, tower), 'a bug beyond 1.6 tiles').toBeUndefined();
  const near = bug(sim, tower, 'strider', 1.0, 0.3);
  const shot = burst(sim, tower);
  expect(shot, 'a bug inside the ring').toBeDefined();
  expect(shot!.rays!.length).toBe(8);
  near.alive = false;
  expect(burst(sim, tower), 'a dead bug does not count').toBeUndefined();
});

test('it also waits for its cooldown, 1.2 / 1.3 / 1.4 bursts per second', () => {
  const { sim, tower } = field();
  bug(sim, tower, 'strider', 1.0, 0);
  upgrade(sim, tower, 1);
  sim.events.length = 0;
  tower.cooldown = 0;
  MECHANICS[FLAK]!.step(sim, tower, sim.stats(tower), 0.05);
  expect(tower.cooldown).toBeCloseTo(1 / 1.3, 9);
  sim.events.length = 0;
  MECHANICS[FLAK]!.step(sim, tower, sim.stats(tower), 0.05);
  expect(sim.events.some((e) => e.type === 'shoot'), 'still cooling down').toBe(false);
});

test('8/12/16 rays evenly spaced, rotated 22.5 degrees per burst (deterministic)', () => {
  for (const [level, count] of [[0, 8], [1, 12], [2, 16]] as const) {
    const { sim, tower } = field();
    upgrade(sim, tower, level);
    bug(sim, tower, 'strider', 0.8, 0.2);
    const spacing = 360 / count;
    let previous: number | undefined;
    for (let k = 0; k < 6; k++) {
      const shot = burst(sim, tower)!;
      const got = angles(shot, tower);
      expect(got.length, `L${level + 1} burst ${k}`).toBe(count);
      const base = got[0];
      expect(Math.abs(fold(base - k * 22.5)), `L${level + 1} burst ${k} starts ${k * 22.5} degrees round`).toBeLessThan(1e-6);
      got.forEach((a, i) => expect(Math.abs(fold(a - base - i * spacing + 180) - 180), `L${level + 1} ray ${i} of burst ${k}`).toBeLessThan(1e-6));
      if (previous !== undefined) expect(fold(base - previous), 'the ring turns 22.5 degrees').toBeCloseTo(22.5, 6);
      previous = base;
    }
  }
});

test('the same ring comes out whatever the seed: no dice involved', () => {
  const rings = [1, 99].map((seed) => {
    const sim = new Sim('commander', seed, { ...FREE_LANE_STAGE, id: 'flak-test', arsenal: ARSENAL });
    sim.phase = 'running'; sim.credits = 10_000;
    const tower = sim.place(FLAK, ...PAD)!; tower.age = 1;
    bug(sim, tower, 'strider', 0.8, 0.2);
    return [0, 1, 2].map(() => angles(burst(sim, tower)!, tower));
  });
  expect(rings[0]).toEqual(rings[1]);
});

test('each ray hits the first bug it crosses', () => {
  const { sim, tower } = field();
  // The first ray of the first burst points straight ahead (+Z) and the third points at +X: put two bugs in a row on the +X ray.
  const front = bug(sim, tower, 'strider', 0.9, 0);
  const behind = bug(sim, tower, 'strider', 1.4, 0);
  const shot = burst(sim, tower)!;
  const ray = shot.rays!.find((r) => Math.abs(r.z - tower.z) < 1e-9 && r.x > tower.x)!;
  expect(front.maxHp - front.hp, 'one shard, armor 1').toBeCloseTo(12 - 1, 6);
  expect(behind.hp, 'shielded by the bug in front').toBe(behind.maxHp);
  expect(ray.x - tower.x, 'the ray stops where it enters the first bug').toBeCloseTo(0.9 - ENEMIES.strider.radius, 6);
  expect(ray.hit).toBe(true);
  // A ray that crosses nothing runs the full range; one aimed at a bug beyond the range hits nothing.
  const free = shot.rays!.filter((r) => !r.hit);
  expect(free.length).toBe(7);
  for (const r of free) expect(Math.hypot(r.x - tower.x, r.z - tower.z)).toBeCloseTo(1.6, 6);
});

test('a bug behind the tower or just outside the ring is untouched, one beside the ray is missed', () => {
  const { sim, tower } = field();
  const radius = ENEMIES.strider.radius;
  bug(sim, tower, 'strider', 0.9, 0);
  // Straight ahead (+Z) a bug whose near edge is just inside the range is hit; straight behind, one whose near edge is just outside is not.
  const edge = bug(sim, tower, 'strider', 0, 1.6 + radius - 0.05);
  const outside = bug(sim, tower, 'strider', 0, -(1.6 + radius + 0.05));
  const aside = bug(sim, tower, 'mite', 0.9, 0.9 * Math.tan(SPIN));
  burst(sim, tower);
  expect(edge.hp, 'near edge inside the range').toBeLessThan(edge.maxHp);
  expect(outside.hp, 'out of reach').toBe(outside.maxHp);
  // A hatchling sitting on the bisector between two rays slips between them.
  expect(aside.hp, 'between rays').toBe(aside.maxHp);
});

test('it hits air-flagged bugs: the Flyer is in the line of fire like any other', () => {
  const { sim, tower } = field();
  const flyer = bug(sim, tower, 'warden', 0.9, 0);
  flyer.shield = flyer.maxShield = 1e6;
  burst(sim, tower);
  expect(ENEMIES.warden.hover, 'a flying bug').toBeGreaterThan(0.45);
  expect(flyer.maxShield - flyer.shield, 'the shard went into the shield').toBeCloseTo(12, 6);
});

test('hidden bugs: a camouflaged bug in the ring is hit, an underground one is not', () => {
  const { sim, tower } = field();
  const seen = bug(sim, tower, 'strider', 1.0, 0.2);
  const camo = bug(sim, tower, 'strider', 0.9, 0);
  camo.camo = true;
  const buried = bug(sim, tower, 'strider', 0, 0.9);
  buried.underground = true;
  expect(burst(sim, tower), 'a visible bug is in range').toBeDefined();
  expect(camo.hp, 'incidental hit on the camouflaged bug').toBeLessThan(camo.maxHp);
  expect(buried.hp, 'nothing reaches underground').toBe(buried.maxHp);
  seen.alive = false; camo.alive = false;
  expect(burst(sim, tower), 'only a buried bug: nothing to fire at').toBeUndefined();
});

test('L3 shards set the bug alight: 5 damage per second for 2 s, true damage', () => {
  const { sim, tower } = field();
  const first = bug(sim, tower, 'bulwark', 0.9, 0);
  burst(sim, tower);
  expect(first.burn, 'L1 does not burn').toBeNull();
  upgrade(sim, tower, 1);
  burst(sim, tower);
  expect(first.burn, 'L2 does not burn').toBeNull();
  upgrade(sim, tower, 2);
  const shot = burst(sim, tower)!;
  expect(shot.rays!.length).toBe(16);
  expect(first.burn).toEqual({ dps: 5, time: 2, owner: tower.id });
  // With the tower gone nothing else shoots: the burn alone ticks 5 per second through armor 8, which would eat most of a 5 damage shot.
  expect(sim.sell(tower.id)).toBe(true);
  const hp = first.hp;
  for (let i = 0; i < 20; i++) sim.step(0.05);
  expect(hp - first.hp, 'one second of burn').toBeCloseTo(5, 1);
  for (let i = 0; i < 40; i++) sim.step(0.05);
  expect(hp - first.hp, 'it stops after 2 s').toBeCloseTo(10, 1);
  expect(first.burn).toBeNull();
});

test('with an aura the shards pierce armor', () => {
  const { sim, tower } = field();
  const e = bug(sim, tower, 'bulwark', 0.9, 0);
  burst(sim, tower);
  const plain = e.maxHp - e.hp;
  e.hp = e.maxHp;
  sim.auras.push({ owner: sim.place('cryo', 2, 3)!.id, radius: 3, max: 3, rate: 0, damage: 0, range: 0, armorPierce: 0.5 });
  burst(sim, tower);
  expect(e.maxHp - e.hp, 'armor 8 halved by the aura').toBeGreaterThan(plain);
});

// ------------------------------------------------------------------------------------------------ in the full sim

test('selling and placing work like any tower and the tower fires inside a real wave', () => {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, id: 'flak-test', arsenal: ARSENAL });
  const tower = sim.place(FLAK, ...PAD)!;
  expect(tower, 'in the arsenal, so it can be built').toBeTruthy();
  expect(sim.callWave()).toBe(true);
  let fired = 0, landed = 0;
  for (let i = 0; i < 20 * 40; i++) {
    sim.step(0.05);
    for (const e of sim.events) { if (e.type === 'shoot') fired++; else if (e.type === 'hit' && e.kind === FLAK) landed++; }
    sim.events.length = 0;
  }
  expect(fired, 'it shot at the first wave').toBeGreaterThan(0);
  expect(landed, 'and the shards landed').toBeGreaterThan(0);
  expect(sim.sell(tower.id)).toBe(true);
  expect(new Sim('commander', 1).canUse(FLAK), 'free play cannot build it').toBe(false);
});

test('siege: 200 bugs at a wall cost under 1 ms per step for six Flak towers firing every step (measured)', () => {
  const sim = new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, id: 'flak-test', arsenal: ARSENAL });
  sim.phase = 'running';
  sim.credits = 1_000_000;
  const towers = [[10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [12, 5]].map(([c, r]) => {
    const t = sim.place(FLAK, c, r)!;
    t.age = 1;
    for (let i = 0; i < 2; i++) sim.upgrade(t.id);
    return t;
  });
  expect(towers.length).toBe(6);
  // A tight crowd: 200 hatchlings in a 1.4 x 1.4 tile patch right in front of the towers.
  for (let i = 0; i < 200; i++) {
    const e = sim.spawn('mite', 1, { x: -0.7 + (i % 14) * 0.1, z: -3.7 + Math.floor(i / 14) * 0.1 });
    e.hp = e.maxHp = 1e9;
  }
  expect(sim.enemies.length).toBe(200);
  const mechanic = MECHANICS[FLAK]!;
  const run = (rounds: number) => {
    const start = performance.now();
    for (let r = 0; r < rounds; r++) {
      sim.events.length = 0;
      for (const t of towers) { t.cooldown = 0; mechanic.step(sim, t, sim.stats(t), 0.016); }
    }
    return (performance.now() - start) / rounds;
  };
  run(30); // warm up
  const ms = run(300);
  console.log(`FLAK siege step, six L3 towers x 200 bugs: ${ms.toFixed(3)} ms`);
  test.info().annotations.push({ type: 'metrics', description: `flak siege six towers, 200 bugs: ${ms.toFixed(3)} ms per step` });
  expect(ms).toBeLessThan(1);
  // The front of the crowd shields the rest, so far fewer than 200 bugs are struck: but the rays did land, every round.
  const landed = sim.events.filter((e) => e.type === 'hit').length;
  expect(landed, 'shards landed in the last round').toBeGreaterThan(30);
  expect(sim.enemies.filter((e) => e.hp < e.maxHp).length, 'bugs struck so far').toBeGreaterThan(20);
});
