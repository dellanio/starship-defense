import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { atlasCell, SWARM } from '../src/render/bugModels.ts';
import { towerModel } from '../src/render/models.ts';
import { parseTowers, SKINNED, type TowerSkins } from '../src/render/towerModels.ts';
import { TOWER_ORDER } from '../src/sim/config.ts';
import { muzzleHeight } from '../src/sim/sim.ts';

// The Meshy turrets as cut by tools/blender/meshy_towers.py, plus the level add-ons; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'assets are platform independent'));

const asset = (...path: string[]) => join(process.cwd(), 'src/assets', ...path);
let skins: TowerSkins;
test.beforeAll(async () => {
  const file = readFileSync(asset('towers', 'towers.glb'));
  skins = await parseTowers(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
});

const box = (g: THREE.BufferGeometry) => (g.computeBoundingBox(), g.boundingBox!);
const triangles = (g: THREE.BufferGeometry | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);

test('all five turrets share one atlas and stay light enough for a full board', () => {
  expect(SKINNED).toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  for (const kind of SKINNED) {
    const skin = skins[kind]!;
    const parts = [skin.base, skin.head, skin.barrel].filter((g): g is THREE.BufferGeometry => !!g);
    for (const g of parts) for (const name of ['position', 'normal', 'uv']) expect(g.attributes[name], `${kind} ${name}`).toBeTruthy();
    expect(parts.reduce((sum, g) => sum + triangles(g), 0), kind).toBeLessThanOrEqual(5200);
  }
  for (const name of ['color.webp', 'normal.webp', 'orm.webp']) {
    const bytes = statSync(asset('towers', name)).size;
    expect(bytes, name).toBeGreaterThan(10_000);
    expect(bytes, name).toBeLessThan(1_100_000);
  }
});

test('turrets stand on their pad with the barrel forward at muzzle height', () => {
  for (const kind of SKINNED) {
    const skin = skins[kind]!;
    const base = box(skin.base);
    expect(base.min.y, kind).toBeGreaterThan(-0.01);
    expect(base.min.y, kind).toBeLessThan(0.03);
    // Footprint fits the tile once the presentation scale of 1.2 is applied.
    expect(base.max.x - base.min.x, kind).toBeLessThan(0.95);
    const gun = box((skin.barrel ?? skin.head)!);
    expect(gun.max.z, `${kind} points forward`).toBeGreaterThan(Math.abs(gun.min.z) * 1.2);
    expect(box(skin.head!).max.y, kind).toBeGreaterThan(base.max.y);
    if (skin.barrel) {
      const centre = gun.getCenter(new THREE.Vector3());
      expect(centre.y * 1.2, `${kind} muzzle height`).toBeCloseTo(muzzleHeight(kind), 1);
      expect(Math.abs(centre.x), `${kind} barrel centred`).toBeLessThan(0.12);
    }
  }
  expect(skins.cryo!.barrel).toBeNull();
});

test('every tower kind and level has a model, and upgrades show', () => {
  for (const kind of TOWER_ORDER) {
    let last = 0, scale = 0;
    for (let level = 0; level < 3; level++) {
      const model = towerModel(kind, level);
      const count = [model.base, model.head, model.barrel].reduce((sum, part) => sum + triangles(part?.hull ?? null), 0);
      expect(count, `${kind} ${level} adds detail`).toBeGreaterThan(last);
      expect(model.levelScale, `${kind} ${level} grows`).toBeGreaterThan(scale);
      // No energy glow left on military hardware.
      for (const part of [model.base, model.head, model.barrel]) expect(part?.glow ?? null).toBeNull();
      last = count;
      scale = model.levelScale;
    }
  }
});

test('bug textures are packed four by three, one cell per kind', () => {
  const kinds = Object.keys(SWARM) as (keyof typeof SWARM)[];
  const cells = kinds.map((kind) => atlasCell(kind));
  expect(new Set(cells.map((c) => `${c.column},${c.row}`)).size).toBe(12);
  for (const c of cells) {
    expect(c.column).toBeLessThan(4);
    expect(c.row).toBeLessThan(3);
  }
  for (const name of ['atlas-color.webp', 'atlas-normal.webp', 'atlas-orm.webp', 'atlas-glow.webp']) {
    const bytes = statSync(asset('swarm', name)).size;
    expect(bytes, name).toBeGreaterThan(5_000);
    expect(bytes, name).toBeLessThan(1_500_000);
  }
});
