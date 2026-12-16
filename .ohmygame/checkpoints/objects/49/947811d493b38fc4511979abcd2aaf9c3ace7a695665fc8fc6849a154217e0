import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { parseBug, pickDetail, SWARM, SWARM_TRIANGLES, type BugSet, type SwarmKind } from '../src/render/bugModels.ts';
import type { Materials } from '../src/render/kit.ts';
import { parseTowers, type TowerArt } from '../src/render/towerModels.ts';
import { Units } from '../src/render/units.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { MAX_ALIVE, SIEGE_WAVES } from '../src/sim/siege/config.ts';
import { colAt, rowAt } from '../src/sim/siege/map.ts';

// The swarm must stay light and complete: every bug drawn, few of them in full detail.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'instancing is platform independent'));

const KINDS = Object.keys(SWARM) as SwarmKind[];
const bytes = (...path: string[]) => {
  const file = readFileSync(join(process.cwd(), 'src/assets', ...path));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const maps = () => ({ color: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture() });
const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;

let bugs: BugSet;
let towers: TowerArt;
test.beforeAll(async () => {
  bugs = {} as BugSet;
  for (const kind of KINDS) bugs[kind] = { ...await parseBug(bytes('swarm', SWARM[kind], 'model.glb'), kind), maps: maps() };
  towers = { skins: await parseTowers(bytes('towers', 'towers.glb')), maps: maps() };
});

test('every kind but the Queen has a swarm level of a few hundred triangles with all its limbs', () => {
  for (const kind of KINDS) {
    const model = bugs[kind];
    if (kind === 'leviathan') { expect(model.swarm).toBeUndefined(); continue; }
    const level = model.swarm!;
    const parts = [level.body.hull!, level.body.glow!, ...Object.values(level.limbs)];
    const total = parts.reduce((sum, g) => sum + triangles(g), 0);
    expect(total, `${kind} total`).toBeLessThanOrEqual(SWARM_TRIANGLES[kind]! * 1.35);
    expect(total, `${kind} total`).toBeGreaterThanOrEqual(SWARM_TRIANGLES[kind]! * 0.5);
    expect(Object.keys(level.limbs).sort(), kind).toEqual(Object.keys(model.limbs).sort());
    for (const g of parts) expect(triangles(g), `${kind} part`).toBeGreaterThanOrEqual(4);
    // The silhouette keeps its size.
    const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()).length(); };
    expect(size(level.body.hull!) / size(model.far.body.hull!), `${kind} body size`).toBeGreaterThan(0.85);
  }
});

test('detail follows distance, and the crowd uses the light level', () => {
  expect(pickDetail(4, 'high')).toBe('near');
  expect(pickDetail(30, 'high')).toBe('far');
  expect(pickDetail(30, 'high', true)).toBe('swarm');
  expect(pickDetail(7, 'low', true)).toBe('swarm');
});

/** Instances of every bug body, split by how heavy the geometry is. */
function bodies(units: Units, kind: SwarmKind) {
  const model = bugs[kind];
  const counts = { near: 0, far: 0, swarm: 0 };
  units.group.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh) return;
    if (mesh.geometry === model.body.hull) counts.near = mesh.count;
    if (mesh.geometry === model.far.body.hull) counts.far = mesh.count;
    if (mesh.geometry === model.swarm?.body.hull) counts.swarm = mesh.count;
  });
  return counts;
}

test('two hundred bugs of one kind are all drawn, and only a few in full detail', () => {
  for (const quality of [true, false]) {
    const materials: Materials = { hull: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial(), textures: [] };
    const units = new Units(materials, bugs, towers, quality);
    const sim = new SiegeSim('commander', 1);
    for (let i = 0; i < 200; i++) sim.spawn('mite', 1, { x: (i % 20) * 0.1 - 1, z: -7 - Math.floor(i / 20) * 0.1 });
    // The camera in the middle of the pack: without a limit all of them would qualify for detail.
    units.update(sim, 1, null, new THREE.Vector3(0, 2, -7));
    const counts = bodies(units, 'mite');
    expect(counts.near).toBe(quality ? 12 : 6);
    expect(counts.far).toBe(quality ? 40 : 14);
    expect(counts.near + counts.far + counts.swarm).toBe(200);
    // From the tactical distance the whole swarm uses the light model.
    units.update(sim, 1, null, new THREE.Vector3(0, 24, 18));
    expect(bodies(units, 'mite')).toEqual({ near: 0, far: 0, swarm: 200 });
    // Detail goes to the nearest: a bug right under a camera at the far end of the pack gets it.
    const last = sim.enemies[199];
    units.update(sim, 1, null, new THREE.Vector3(last.x, 1, last.z - 0.5));
    expect(bodies(units, 'mite').near).toBeGreaterThan(0);
    expect(units.group.getObjectByName('shield-rings')).toBeTruthy();
  }
});

test('wave sizes climb from about thirty to about three hundred bugs', () => {
  const curve = [30, 50, 75, 100, 125, 155, 185, 220, 260, 300];
  const totals = SIEGE_WAVES.map((groups) => groups.reduce((n, g) => n + g.count, 0));
  totals.forEach((total, i) => {
    expect(total, `wave ${i + 1}`).toBeGreaterThanOrEqual(curve[i] * 0.9);
    expect(total, `wave ${i + 1}`).toBeLessThanOrEqual(curve[i] * 1.1);
  });
  expect(MAX_ALIVE).toBe(200);
});

test('a huge wave fills the field to the cap and no further, brood included, and pays whole credits', () => {
  const sim = new SiegeSim('cadet', 3);
  sim.lives = 1_000_000;
  sim.wave = 9;
  sim.callWave();
  let peak = 0, paid = 0, buried = 0;
  for (let i = 0; i < 60 * 60 && !sim.over; i++) {
    sim.step(1 / 60);
    // The walls are held up so the swarm piles against them.
    for (const s of sim.structures) s.hp = s.maxHp;
    peak = Math.max(peak, sim.enemies.length);
    // Even shoving each other against the wall, none ends up inside it.
    for (const e of sim.enemies) if (e.kind !== 'warden' && sim.structureAt(colAt(e.x), rowAt(e.z))) buried++;
    if (i === 40 * 60) for (const e of [...sim.enemies]) if (e.kind === 'leviathan') (sim as unknown as { damage(e: unknown, a: number, s: null, i: boolean): void }).damage(e, e.hp * 0.7 + e.shield, null, true);
    if (i % 600 === 599) {
      const victim = sim.enemies[0];
      if (victim) (sim as unknown as { damage(e: unknown, a: number, s: null, i: boolean): void }).damage(victim, 1e9, null, true);
    }
    for (const event of sim.events) if (event.type === 'kill') { expect(Number.isInteger(event.reward)).toBe(true); paid += event.reward; }
    sim.events.length = 0;
  }
  expect(peak).toBe(MAX_ALIVE);
  expect(buried).toBe(0);
  expect(Number.isInteger(sim.credits)).toBe(true);
  expect(paid).toBeGreaterThanOrEqual(0);
});

test('a simulation step with two hundred bugs stays cheap', () => {
  const sim = new SiegeSim('commander', 4);
  sim.credits = 100_000;
  for (const [col, row] of [[12, 5], [16, 9], [12, 13], [8, 9], [9, 6], [15, 6], [15, 12], [9, 12]]) sim.place('pulse', col, row);
  sim.lives = 1_000_000;
  sim.callWave();
  for (let i = 0; i < 200; i++) sim.spawn('strider', 500, { x: Math.cos(i) * 7.5, z: Math.sin(i) * 7.5 });
  const started = performance.now();
  for (let i = 0; i < 600; i++) { sim.step(1 / 60); sim.events.length = 0; }
  const perStep = (performance.now() - started) / 600;
  console.log('SIM-STEP', perStep.toFixed(2), 'ms with', sim.enemies.length, 'bugs');
  expect(perStep).toBeLessThan(4);
});
