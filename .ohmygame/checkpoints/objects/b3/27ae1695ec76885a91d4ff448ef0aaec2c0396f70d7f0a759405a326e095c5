import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { Vfx } from '../src/render/vfx.ts';
import { ENEMIES, TOWER_ORDER, TOWERS } from '../src/sim/config.ts';
import { Sim, type Enemy, type SimEvent } from '../src/sim/sim.ts';
import { createSeededRandom } from '../src/utils/random.ts';

// Every weapon throws something that travels and hits; nothing is a beam. No browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const STEP = 1 / 60;

/** A battle with one tower and hand-placed, nearly motionless targets right next to it. */
function range(kind: 'pulse' | 'arc' | 'rail', targets: { dist: number; kind?: 'strider' | 'warden' | 'bulwark' }[]) {
  const sim = new Sim('commander', 3);
  const tower = sim.place(kind, 3, 3)!;
  sim.phase = 'running';
  tower.age = 1;
  tower.cooldown = 0;
  const enemies: Enemy[] = targets.map((t) => {
    const e = sim.spawn(t.kind ?? 'strider', 50, t.dist);
    e.lane = 0;
    return e;
  });
  sim.events.length = 0;
  return { sim, tower, enemies };
}

/** Steps until the tower fires, keeping the targets pinned in place. */
function untilFire(sim: Sim, enemies: Enemy[], limit = 240): void {
  const pinned = enemies.map((e) => e.dist);
  for (let i = 0; i < limit && !sim.events.some((e) => e.type === 'shoot'); i++) {
    sim.step(STEP);
    enemies.forEach((e, k) => { e.dist = pinned[k]; });
  }
  expect(sim.events.some((e) => e.type === 'shoot'), 'tower fired').toBe(true);
}

const health = (e: Enemy) => e.hp + e.shield;
const hits = (events: SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit');

/** Finds a path distance whose position is within `reach` of the tower. */
function nearTower(offset = 0): number {
  const sim = new Sim('commander', 1);
  const tower = sim.place('pulse', 3, 3)!;
  let best = 0, bestD = Infinity;
  for (let d = 0; d < 12; d += 0.1) {
    const e = sim.spawn('strider', 1, d);
    const gap = Math.hypot(e.x - tower.x, e.z - tower.z);
    if (gap < bestD) { bestD = gap; best = d; }
  }
  return best + offset;
}

for (const kind of ['pulse', 'arc', 'rail'] as const) {
  test(`${TOWERS[kind].name}: damage arrives with the projectile, not at the muzzle`, () => {
    const { sim, enemies } = range(kind, [{ dist: nearTower() }]);
    const before = health(enemies[0]);
    untilFire(sim, enemies);
    expect(sim.projectiles.map((p) => p.kind)).toEqual([kind]);
    expect(health(enemies[0]), 'untouched while the round is in flight').toBe(before);
    for (let i = 0; i < 60 && health(enemies[0]) === before; i++) sim.step(STEP);
    expect(health(enemies[0])).toBeLessThan(before);
  });
}

test('Piercer: one slug passes through the line, hits each bug once and ignores armour', () => {
  const at = nearTower();
  const { sim, enemies } = range('rail', [{ dist: at, kind: 'bulwark' }, { dist: at + 0.55, kind: 'bulwark' }]);
  const before = enemies.map(health);
  // Line the two up with the tower so a straight slug crosses both.
  untilFire(sim, enemies);
  const slug = sim.projectiles[0];
  const nx = slug.tx - slug.sx, nz = slug.tz - slug.sz, len = Math.hypot(nx, nz);
  const [first, second] = enemies;
  const along = Math.hypot(first.x - slug.sx, first.z - slug.sz);
  const place = (e: Enemy, d: number) => { e.x = slug.sx + (nx / len) * d; e.z = slug.sz + (nz / len) * d; };
  for (let i = 0; i < 30 && sim.projectiles.length; i++) {
    sim.step(STEP);
    place(first, along);
    place(second, along + 0.9);
  }
  expect(sim.projectiles).toHaveLength(0);
  for (const [i, e] of enemies.entries()) expect(before[i] - health(e)).toBeCloseTo(TOWERS.rail.levels[0].damage, 5);
  expect(hits(sim.events).filter((h) => h.kind === 'rail')).toHaveLength(2);
});

test('Ricochet: the slug hops bug to bug with falloff and doubles against shields', () => {
  const at = nearTower();
  const { sim, enemies } = range('arc', [{ dist: at }, { dist: at - 0.7, kind: 'warden' }, { dist: at - 1.4 }]);
  const before = enemies.map(health);
  untilFire(sim, enemies);
  const order: number[] = [];
  for (let i = 0; i < 120 && (sim.projectiles.length || !order.length); i++) {
    sim.step(STEP);
    const struck = hits(sim.events).filter((h) => h.kind === 'arc').length;
    if (struck > order.length) order.push(i);
    if (sim.projectiles.length > 1) break;
  }
  expect(order.length, 'one hop at a time').toBe(3);
  expect(order[2]).toBeGreaterThan(order[0]);
  const lost = enemies.map((e, i) => before[i] - health(e));
  const base = TOWERS.arc.levels[0].damage;
  const armour = ENEMIES.strider.armor;
  // Targets are struck in hop order starting from the one the tower picked (furthest along).
  expect(lost[0]).toBeCloseTo(base - armour, 5);
  expect(lost[1]).toBeCloseTo(base * 0.78 * 2, 5);
  expect(lost[2]).toBeCloseTo(base * 0.78 ** 2 - armour, 5);
});

test('no beam or lightning events remain', () => {
  const { sim, enemies } = range('rail', [{ dist: nearTower() }]);
  untilFire(sim, enemies);
  for (let i = 0; i < 60; i++) sim.step(STEP);
  expect(sim.events.map((e) => e.type)).not.toContain('chain' as never);
  expect(sim.events.map((e) => e.type)).not.toContain('rail' as never);
});

const quiet = { shake: () => {}, shockwave: () => {}, flash: () => {}, hitStop: () => {} };
const mesh = (vfx: Vfx, name: string) => vfx.group.getObjectByName(name) as THREE.InstancedMesh;
const frame = (vfx: Vfx, sim: Sim, seconds: number) => {
  const camera = new THREE.PerspectiveCamera();
  for (let t = 0; t < seconds; t += STEP) vfx.update(STEP, camera, sim.projectiles);
};

test('every round in flight is drawn as a solid object', () => {
  for (const kind of ['pulse', 'arc', 'rail'] as const) {
    const { sim, enemies } = range(kind, [{ dist: nearTower() }]);
    const vfx = new Vfx(createSeededRandom(1), quiet, false);
    expect(vfx.group.getObjectByName('beams')).toBeUndefined();
    untilFire(sim, enemies);
    frame(vfx, sim, STEP);
    expect(mesh(vfx, `round-${kind}`).count, kind).toBe(1);
    expect(mesh(vfx, `tracer-${kind}`).count, kind).toBe(1);
    const scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
    mesh(vfx, `tracer-${kind}`).getMatrixAt(0, matrix);
    matrix.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
    expect(scale.z, 'the streak is shorter than a tile').toBeLessThan(1);
  }
});

test('machine guns eject brass that falls to the deck', () => {
  const { sim, enemies, tower } = range('pulse', [{ dist: nearTower() }]);
  const vfx = new Vfx(createSeededRandom(1), quiet, false);
  expect(mesh(vfx, 'casings').count).toBe(0);
  untilFire(sim, enemies);
  for (const event of sim.events) vfx.handle(event);
  frame(vfx, sim, STEP);
  expect(mesh(vfx, 'casings').count).toBeGreaterThan(0);
  frame(vfx, sim, 1);
  const at = new THREE.Vector3(), matrix = new THREE.Matrix4();
  mesh(vfx, 'casings').getMatrixAt(0, matrix);
  at.setFromMatrixPosition(matrix);
  expect(at.y).toBeLessThan(0.12);
  expect(Math.hypot(at.x - tower.x, at.z - tower.z)).toBeLessThan(1.5);
  vfx.clear();
  expect(mesh(vfx, 'casings').count).toBe(0);
});

test('the coolant spray throws ice shards and the strike drops bombs that land on time', () => {
  const sim = new Sim('commander', 1);
  const tower = sim.place('cryo', 3, 3)!;
  const vfx = new Vfx(createSeededRandom(1), quiet, false);
  vfx.handle({ type: 'cryo', tower, radius: 2 });
  frame(vfx, sim, STEP);
  expect(mesh(vfx, 'shards').count).toBeGreaterThan(10);
  vfx.handle({ type: 'strikeMark', x: 1, z: -1 });
  frame(vfx, sim, 0.4);
  const bombs = mesh(vfx, 'bombs');
  expect(bombs.count).toBeGreaterThan(3);
  const at = new THREE.Vector3(), matrix = new THREE.Matrix4();
  bombs.getMatrixAt(0, matrix);
  expect(at.setFromMatrixPosition(matrix).y, 'still falling').toBeGreaterThan(0.5);
  frame(vfx, sim, 0.55);
  expect(bombs.count, 'all landed').toBe(0);
});

test('weapon names are our own', () => {
  // The five free-play guns keep their names; the catalog towers added since only have to be as original and as physical.
  expect(TOWER_ORDER.map((k) => TOWERS[k].name)).toEqual(['Sentinel', 'Cryo', 'Ricochet', 'Artillery', 'Piercer']);
  expect(Object.values(TOWERS).map((t) => `${t.name} ${t.role}`).join(' ')).not.toMatch(/laser|beam|lightning|lance|plasma/i);
});
