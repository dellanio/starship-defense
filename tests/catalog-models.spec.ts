import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import * as THREE from 'three';
import { parseSkins, STAND_IN_TOWER, type TowerSkin } from '../src/render/towerModels.ts';
import { CATALOG_ORDER, TOWER_ART, TOWER_SCALE } from '../src/sim/config.ts';

/**
 * Plan Task A10: the catalog turrets cut by tools/blender/catalog_towers.py, one folder per division in src/assets/towers/<division>/ with
 * <division>.glb, three atlas webps and an index.json of what the script measured. The checks run over every tower in every index, so each
 * tower that is processed adds its own rows; no browser needed.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'assets are platform independent'));

interface Row {
  slug: string; cell: [number, number]; triangles: number; parts: { base: number; head: number | null; barrel: number | null };
  scale: number; footprint: number; height: number; muzzleHeight: number; muzzleReach: number;
}
interface Index { division: number; name: string; atlas: { columns: number; rows: number; cell: number }; towers: Record<string, Row> }

const ROOT = join(process.cwd(), 'src/assets/towers');
const folders = readdirSync(ROOT).filter((d) => existsSync(join(ROOT, d, 'index.json')));
const box = (g: THREE.BufferGeometry) => (g.computeBoundingBox(), g.boundingBox!);
const triangles = (g: THREE.BufferGeometry | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);

/** Everything a processed tower must satisfy; returns the violations so the checks themselves can be proven to fail. */
function violations(kind: string, skin: TowerSkin, row: Row, atlas: Index['atlas']): string[] {
  const out: string[] = [];
  // An aircraft pad (the Drone's strip, the Gunship's heliport) is all base: the craft flies above it, so index.json has no head.
  const pad = row.parts.head === null;
  if (pad && skin.head.attributes.position) out.push(`${kind}: a head in the file, none in index.json`);
  const parts = [skin.base, pad ? null : skin.head, skin.barrel].filter((g): g is THREE.BufferGeometry => !!g);
  for (const g of parts) for (const name of ['position', 'normal', 'uv']) if (!g.attributes[name]) out.push(`${kind}: a part has no ${name}`);
  const total = parts.reduce((sum, g) => sum + triangles(g), 0);
  if (total > 5200) out.push(`${kind}: ${total} triangles > 5200`);
  if (total !== row.triangles) out.push(`${kind}: ${total} triangles in the file, ${row.triangles} in index.json`);
  if ((skin.barrel !== null) !== (row.parts.barrel !== null)) out.push(`${kind}: barrel presence differs from index.json`);

  const base = box(skin.base);
  if (base.min.y < -0.01 || base.min.y > 0.03) out.push(`${kind}: base floor at y ${base.min.y.toFixed(3)}, not on the pad`);
  const width = Math.max(base.max.x - base.min.x, base.max.z - base.min.z);
  if (width >= 0.95) out.push(`${kind}: footprint ${width.toFixed(2)} does not fit a tile`);
  if (Math.abs(width - row.footprint) > 0.02) out.push(`${kind}: footprint ${width.toFixed(3)} vs index.json ${row.footprint}`);
  if (!pad && box(skin.head).max.y <= base.max.y) out.push(`${kind}: the head is not above the base`);

  if (skin.barrel) {
    const gun = box(skin.barrel);
    if (gun.max.z <= Math.abs(gun.min.z) * 1.2) out.push(`${kind}: the barrel does not point forward (+Z)`);
    const centre = gun.getCenter(new THREE.Vector3());
    if (Math.abs(centre.y - row.muzzleHeight) > 0.05) out.push(`${kind}: barrel centre ${centre.y.toFixed(3)} vs muzzle height ${row.muzzleHeight}`);
    if (Math.abs(gun.max.z - row.muzzleReach) > 0.05) out.push(`${kind}: barrel tip ${gun.max.z.toFixed(3)} vs muzzle reach ${row.muzzleReach}`);
  } else {
    // A tower that shoots all round: its reach is how far the head (a pad's: the base) sticks out from the axis.
    const position = (pad ? skin.base : skin.head).attributes.position;
    let radius = 0;
    for (let i = 0; i < position.count; i++) radius = Math.max(radius, Math.hypot(position.getX(i), position.getZ(i)));
    if (Math.abs(radius - row.muzzleReach) > 0.03) out.push(`${kind}: head reach ${radius.toFixed(3)} vs muzzle reach ${row.muzzleReach}`);
  }

  // Every texture coordinate lies in the tower's own cell of the atlas (glTF's V runs top down).
  const [column, line] = row.cell;
  const slack = 0.003;
  for (const g of parts) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      if (u < column / atlas.columns - slack || u > (column + 1) / atlas.columns + slack || v < line / atlas.rows - slack || v > (line + 1) / atlas.rows + slack) {
        out.push(`${kind}: texture coordinate (${u.toFixed(3)}, ${v.toFixed(3)}) outside cell ${column},${line}`);
        return out;
      }
    }
  }
  return out;
}

for (const folder of folders) {
  const index = JSON.parse(readFileSync(join(ROOT, folder, 'index.json'), 'utf8')) as Index;
  const kinds = Object.keys(index.towers);

  test(`division ${folder}: the atlas fits its budget and every tower has its own cell`, () => {
    for (const name of ['color.webp', 'normal.webp', 'orm.webp']) {
      const bytes = statSync(join(ROOT, folder, name)).size;
      expect(bytes, `${folder}/${name}`).toBeGreaterThan(10_000);
      expect(bytes, `${folder}/${name}`).toBeLessThan(1_100_000);
    }
    expect(statSync(join(ROOT, folder, `${folder}.glb`)).size).toBeLessThan(2_000_000);
    const cells = kinds.map((k) => index.towers[k].cell.join(','));
    expect(new Set(cells).size, 'one cell per tower').toBe(kinds.length);
    expect(kinds.length).toBeLessThanOrEqual(index.atlas.columns * index.atlas.rows);
  });

  for (const kind of kinds) {
    test(`a processed tower has base head and barrel, <= 5200 triangles, stands on its pad, barrel forward at muzzle height: ${kind}`, async () => {
      const file = readFileSync(join(ROOT, folder, `${folder}.glb`));
      const skins = await parseSkins(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, kinds);
      expect(violations(kind, skins[kind], index.towers[kind], index.atlas)).toEqual([]);
    });
  }
}

test('at least the proof tower (flak) has been processed', () => {
  const index = JSON.parse(readFileSync(join(ROOT, 'light', 'index.json'), 'utf8')) as Index;
  expect(Object.keys(index.towers)).toContain('flak');
  expect(index.towers.flak.slug).toBe('02-flak-360');
});

test('the Polymer (K1.2) has been processed with a recoiling barrel', () => {
  const index = JSON.parse(readFileSync(join(ROOT, 'light', 'index.json'), 'utf8')) as Index;
  expect(Object.keys(index.towers)).toContain('polymer');
  expect(index.towers.polymer.slug).toBe('04-polymer-acid');
  expect(index.towers.polymer.parts.barrel, 'the muzzle tube recoils').not.toBeNull();
  expect(new Set(Object.values(index.towers).map((t) => t.cell.join(','))).size, 'its own atlas cell').toBe(Object.keys(index.towers).length);
});

test('the Disc launcher (K1.3) has been processed with a recoiling launcher front', () => {
  const index = JSON.parse(readFileSync(join(ROOT, 'light', 'index.json'), 'utf8')) as Index;
  expect(Object.keys(index.towers)).toContain('disc');
  expect(index.towers.disc.slug).toBe('03-disc-launcher');
  expect(index.towers.disc.parts.barrel, 'the front of the launcher box recoils').not.toBeNull();
});

test('the Ore extractor (K1.4) has been processed into the support division, with a fixed head and no barrel', () => {
  const index = JSON.parse(readFileSync(join(ROOT, 'support', 'index.json'), 'utf8')) as Index;
  expect(Object.keys(index.towers)).toContain('extractor');
  expect(index.towers.extractor.slug).toBe('17-extractor');
  expect(index.towers.extractor.parts.barrel, 'it never fires, so nothing recoils').toBeNull();
});

test('C3: every catalog tower wears its own model (the aircraft pads since 2026-12-08), and its muzzle is the measured one times TOWER_SCALE', () => {
  const own = new Map<string, Row>();
  for (const f of folders) for (const [kind, row] of Object.entries((JSON.parse(readFileSync(join(ROOT, f, 'index.json'), 'utf8')) as Index).towers)) own.set(kind, row);
  const missing = CATALOG_ORDER.filter((k) => !own.has(k) && !['pulse', 'cryo', 'arc', 'nova', 'rail'].includes(k));
  expect(missing, 'no catalog tower keeps a stand-in').toEqual([]);
  expect(Object.keys(STAND_IN_TOWER), 'no stand-in row left').toEqual([]);
  for (const [kind, row] of own) {
    const art = TOWER_ART[kind as keyof typeof TOWER_ART];
    expect(art.muzzleHeight, `${kind} muzzle height`).toBeCloseTo(row.muzzleHeight * TOWER_SCALE, 2);
    expect(art.muzzleReach, `${kind} muzzle reach`).toBeCloseTo(row.muzzleReach * TOWER_SCALE, 2);
  }
});

test('meta: the checks fail on a tower that floats, is too big, or reads the wrong cell', async () => {
  const index = JSON.parse(readFileSync(join(ROOT, 'light', 'index.json'), 'utf8')) as Index;
  const file = readFileSync(join(ROOT, 'light', 'light.glb'));
  const skins = await parseSkins(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, Object.keys(index.towers));
  const row = index.towers.flak;
  const clone = (): TowerSkin => ({ base: skins.flak.base.clone(), head: skins.flak.head.clone(), barrel: skins.flak.barrel?.clone() ?? null });
  expect(violations('flak', clone(), row, index.atlas), 'the real tower is clean').toEqual([]);
  const floating = clone();
  floating.base.translate(0, 0.2, 0);
  expect(violations('flak', floating, row, index.atlas).join(';')).toContain('not on the pad');
  const huge = clone();
  huge.base.scale(1.5, 1, 1.5);
  expect(violations('flak', huge, row, index.atlas).join(';')).toContain('does not fit a tile');
  expect(violations('flak', clone(), { ...row, cell: [2, 1] }, index.atlas).join(';')).toContain('outside cell 2,1');
});
