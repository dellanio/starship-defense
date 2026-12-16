import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { parseBase } from '../src/render/baseModel.ts';
import { SIEGE_BOARD } from '../src/render/board.ts';
import { Structures, CAPACITY, wallLinks } from '../src/render/structures.ts';
import { groundHeight } from '../src/render/terrain.ts';
import * as siege from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'geometry is platform independent'));

const buffer = () => {
  const file = readFileSync(join(process.cwd(), 'src/assets/base/base.glb'));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

test('the siege field is flat out to the burrows, with dunes beyond', () => {
  for (let col = 0; col < siege.COLS; col++) for (let row = 0; row < siege.ROWS; row++) {
    expect(groundHeight(siege.tileX(col), siege.tileZ(row), SIEGE_BOARD), `tile ${col},${row}`).toBe(0);
  }
  for (const side of siege.SIDES) {
    const b = siege.BURROWS[side];
    expect(groundHeight(siege.tileX(b.col) * 1.1, siege.tileZ(b.row) * 1.15, SIEGE_BOARD), side).toBe(0);
  }
  expect(groundHeight(30, 22, SIEGE_BOARD)).toBeGreaterThan(0.5);
});

test('the base model is light and covers the 3 x 3 footprint', async () => {
  const geometry = await parseBase(buffer());
  const triangles = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  expect(triangles).toBeLessThanOrEqual(14_000);
  const box = geometry.boundingBox!;
  expect(Math.max(box.max.x - box.min.x, box.max.z - box.min.z)).toBeGreaterThan(2.4);
  expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z)).toBeLessThanOrEqual(1.5);
  expect(box.min.y).toBeCloseTo(0, 2);
  expect(box.max.y).toBeLessThan(3);
});

test('wall pieces join their neighbours and ignore towers', () => {
  const sim = new SiegeSim('commander', 1);
  const at = (c: number, r: number) => sim.structureAt(c, r);
  expect(wallLinks(at, 7, 4).sort()).toEqual(['E', 'S']);
  expect(wallLinks(at, 9, 4).sort()).toEqual(['E', 'W']);
  expect(wallLinks(at, 17, 7).sort()).toEqual(['N', 'S']);
  sim.credits = 500;
  sim.placeWall(4, 9);
  expect(wallLinks(at, 4, 9), 'a lone piece still reads as wall').toEqual(['E', 'W']);
  sim.place('pulse', 5, 9);
  expect(wallLinks(at, 4, 9)).toEqual(['E', 'W']);
});

test('a field full of walls fits in the instance pools', async () => {
  expect(CAPACITY).toBeGreaterThanOrEqual(475);
  const sim = new SiegeSim('commander', 1);
  sim.credits = 100_000;
  for (let col = 0; col < siege.COLS; col++) for (let row = 0; row < siege.ROWS; row++) sim.placeWall(col, row);
  const maps = { color: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture(), glow: new THREE.Texture() };
  const view = new Structures({ hull: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial(), textures: [] }, { geometry: await parseBase(buffer()), maps });
  view.update(sim, 1, 0);
  let arms = 0;
  view.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count); arms = Math.max(arms, m.count); } });
  expect(arms).toBeGreaterThan(sim.structures.length);
  const arrows = view.group.getObjectByName('wave-arrows') as THREE.InstancedMesh;
  expect(arrows.count, 'three chevrons on the one side of the first wave').toBe(3);
});
