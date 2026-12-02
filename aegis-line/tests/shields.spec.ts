import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { parseBug, SWARM, type BugSet, type SwarmKind } from '../src/render/bugModels.ts';
import type { Materials } from '../src/render/kit.ts';
import { parseTowers, type TowerArt } from '../src/render/towerModels.ts';
import { Units } from '../src/render/units.ts';
import { ENEMIES, type EnemyKind } from '../src/sim/config.ts';
import { Sim, type Enemy } from '../src/sim/sim.ts';

// Shields must never hide the swarm: a ring on the ground at rest, a brief shell only when struck.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'instancing is platform independent'));

const bytes = (...path: string[]) => {
  const file = readFileSync(join(process.cwd(), 'src/assets', ...path));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const maps = () => ({ color: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture() });

let bugs: BugSet;
let towers: TowerArt;
test.beforeAll(async () => {
  bugs = {} as BugSet;
  for (const kind of Object.keys(SWARM) as SwarmKind[]) bugs[kind] = { ...await parseBug(bytes('swarm', SWARM[kind], 'model.glb'), kind), maps: maps() };
  towers = { skins: await parseTowers(bytes('towers', 'towers.glb')), maps: maps() };
});

function scene() {
  const materials: Materials = { hull: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial(), textures: [] };
  const units = new Units(materials, bugs, towers, true);
  const sim = new Sim('commander', 1);
  const mesh = (name: string) => units.group.getObjectByName(name) as THREE.InstancedMesh;
  const draw = () => units.update(sim, 1, null, new THREE.Vector3(0, 18, 12));
  const spawn = (kind: EnemyKind, dist: number, shield: number, hitFlash = 0): Enemy => {
    const e = sim.spawn(kind, 1, dist);
    e.shield = e.maxShield * shield;
    e.hitFlash = hitFlash;
    e.age = 2;
    return e;
  };
  return { sim, draw, spawn, mesh };
}

const fill = (mesh: THREE.InstancedMesh, i: number) => {
  const colour = new THREE.Color();
  mesh.getColorAt(i, colour);
  return colour;
};

test('a resting shield is only a ring under the bug, filled to what is left', () => {
  const { draw, spawn, mesh } = scene();
  spawn('warden', 3, 1);
  const worn = spawn('warden', 5, 0.25);
  draw();
  expect(mesh('shields').count, 'no shell over resting bugs').toBe(0);
  const rings = mesh('shield-rings');
  expect(rings.count).toBe(2);
  expect(fill(rings, 0).r).toBeCloseTo(1, 5);
  expect(fill(rings, 1).r).toBeCloseTo(0.25, 5);
  const at = new THREE.Vector3(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
  rings.getMatrixAt(1, matrix);
  matrix.decompose(at, new THREE.Quaternion(), scale);
  expect(at.x).toBeCloseTo(worn.x, 5);
  expect(at.z).toBeCloseTo(worn.z, 5);
  expect(at.y, 'on the ground, under the flyer').toBeLessThan(0.15);
  expect(scale.x).toBeGreaterThan(ENEMIES.warden.radius * 1.2);
});

test('the shell flashes only on the bugs being hit and fades with the hit', () => {
  const { draw, spawn, mesh } = scene();
  const pack = Array.from({ length: 8 }, (_, i) => spawn('warden', 3 + i * 0.5, 1, i === 2 ? 1 : 0));
  draw();
  expect(mesh('shields').count).toBe(1);
  const strong = fill(mesh('shields'), 0).g;
  expect(mesh('shield-rings').count).toBe(8);
  pack[2].hitFlash = 0.4;
  draw();
  expect(fill(mesh('shields'), 0).g).toBeLessThan(strong);
  pack[2].hitFlash = 0;
  draw();
  expect(mesh('shields').count).toBe(0);
});

test('a broken shield and an unshielded bug show neither', () => {
  const { draw, spawn, mesh } = scene();
  spawn('warden', 3, 0, 1);
  spawn('strider', 5, 0, 1);
  draw();
  expect(mesh('shields').count).toBe(0);
  expect(mesh('shield-rings').count).toBe(0);
});
