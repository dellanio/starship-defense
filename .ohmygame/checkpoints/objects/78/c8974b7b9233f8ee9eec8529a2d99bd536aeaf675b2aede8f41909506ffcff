import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import * as THREE from 'three';
import { parseBase } from '../src/render/baseModel.ts';
import type { Materials } from '../src/render/kit.ts';
import { parseSoldier, type SoldierParts } from '../src/render/soldierModel.ts';
import { SoldierView } from '../src/render/soldiers.ts';
import { Structures } from '../src/render/structures.ts';
import { SOLDIER } from '../src/sim/siege/config.ts';
import { tileX, tileZ } from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';

// The soldiers as seen and bought: asset, drawing, the card and what is left behind.
test.describe.configure({ timeout: 90_000 });

const bytes = (...path: string[]) => {
  const file = readFileSync(join(process.cwd(), 'src/assets', ...path));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const maps = () => ({ color: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture() });
const materials = (): Materials => ({ hull: new THREE.MeshStandardMaterial(), glow: new THREE.MeshBasicMaterial(), textures: [] });
const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;

test.describe('asset and drawing', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'geometry is platform independent'));
  let parts: SoldierParts;
  test.beforeAll(async () => { parts = await parseSoldier(bytes('soldier', 'soldier.glb')); });

  test('the soldier asset stays within budget and walks on hip pivots', () => {
    for (const [level, budget] of [['near', 3000], ['far', 800]] as const) {
      const set = parts[level];
      expect(triangles(set.torso) + triangles(set.legL) + triangles(set.legR), level).toBeLessThanOrEqual(budget);
    }
    expect(parts.pivots.legL.x).toBeGreaterThan(0);
    expect(parts.pivots.legR.x).toBeLessThan(0);
    for (const pivot of [parts.pivots.legL, parts.pivots.legR]) {
      expect(pivot.y).toBeGreaterThan(0.2);
      expect(pivot.y).toBeLessThan(0.3);
    }
    const box = new THREE.Box3();
    for (const name of ['torso', 'legL', 'legR'] as const) {
      const g = parts.near[name].clone();
      if (name !== 'torso') g.translate(parts.pivots[name].x, parts.pivots[name].y, parts.pivots[name].z);
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    expect(Math.abs(box.min.y)).toBeLessThan(0.01);
    expect(Math.abs(box.max.y - 0.55)).toBeLessThan(0.02);
    expect(box.max.z, 'the rifle points to +Z').toBeGreaterThan(-box.min.z);
  });

  const instances = (view: SoldierView, name: string) => (view.group.getObjectByName(name) as THREE.InstancedMesh).count;

  test('everyone standing is drawn, in detail only up close, and the fallen disappear', () => {
    const view = new SoldierView(parts, maps(), false);
    const sim = new SiegeSim('cadet', 1);
    sim.credits = 1000;
    for (let i = 0; i < 3; i++) sim.hireSoldier();
    const first = sim.squad.soldiers[0];
    view.update(sim.squad.soldiers, 1, new THREE.Vector3(first.x, 1.5, first.z + 1));
    expect(instances(view, 'soldier-near-torso')).toBeGreaterThan(0);
    expect(instances(view, 'soldier-near-torso') + instances(view, 'soldier-far-torso')).toBe(4);
    expect(instances(view, 'soldier-bars')).toBe(0);
    view.update(sim.squad.soldiers, 2, new THREE.Vector3(0, 24, 18));
    expect([instances(view, 'soldier-near-torso'), instances(view, 'soldier-far-torso'), instances(view, 'soldier-far-legL'), instances(view, 'soldier-rings')]).toEqual([0, 4, 4, 4]);
    first.hp = first.maxHp / 2;
    sim.squad.hurt(sim.squad.soldiers[1], 1e9);
    view.update(sim.squad.soldiers, 3, new THREE.Vector3(0, 24, 18));
    expect(instances(view, 'soldier-bars')).toBe(1);
    expect(instances(view, 'soldier-far-torso'), 'still seen falling').toBe(4);
    expect(instances(view, 'soldier-rings')).toBe(3);
    sim.squad.soldiers[1].respawnIn = SOLDIER.respawn - 3;
    view.update(sim.squad.soldiers, 6, new THREE.Vector3(0, 24, 18));
    expect(instances(view, 'soldier-far-torso')).toBe(3);
    view.dispose();
  });

  test('a gate drops its leaves while a soldier passes', async () => {
    const base = { geometry: await parseBase(bytes('base', 'base.glb')), maps: { ...maps(), glow: new THREE.Texture() } };
    const structures = new Structures(materials(), base);
    const sim = new SiegeSim('cadet', 1);
    const lowest = () => {
      const mesh = structures.group.getObjectByName('gate-leaves') as THREE.InstancedMesh;
      const m = new THREE.Matrix4(), scale = new THREE.Vector3();
      return Math.min(...Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, m); m.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale); return scale.y; }));
    };
    structures.update(sim, 1, 0);
    expect(lowest()).toBeGreaterThan(0.9);
    const s = sim.squad.soldiers[0];
    s.x = tileX(12); s.z = tileZ(4);
    for (let t = 1.1; t < 2; t += 0.05) structures.update(sim, t, 0);
    expect(lowest()).toBeLessThan(0.35);
    s.x = tileX(12); s.z = tileZ(7);
    for (let t = 2; t < 3; t += 0.05) structures.update(sim, t, 0);
    expect(lowest()).toBeGreaterThan(0.9);
    structures.dispose();
  });
});

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

async function startSiege(page: Page, isMobile: boolean) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await press(page, '[data-set="mode"][data-value="siege"]', isMobile);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  await page.waitForTimeout(2200);
  return errors;
}

async function press(page: Page, selector: string, isMobile: boolean) {
  const target = page.locator(selector).first();
  if (isMobile) await target.tap(); else await target.click();
}

test('the card buys soldiers, by touch, click or key 7, up to four', async ({ page, isMobile }) => {
  const errors = await startSiege(page, isMobile);
  const card = page.locator('.card[data-kind="soldier"]');
  await expect(card).toBeVisible();
  await expect(card.locator('[data-t="soldierCount"]')).toHaveText('1/4');
  await expect(card.locator('span')).toHaveText(String(SOLDIER.cost));
  const credits = (await diag(page)).credits;
  await press(page, '.card[data-kind="soldier"]', isMobile);
  await expect(card.locator('[data-t="soldierCount"]')).toHaveText('2/4');
  expect((await diag(page)).credits).toBe(credits - SOLDIER.cost);
  if (isMobile) await press(page, '.card[data-kind="soldier"]', isMobile); else await page.keyboard.press('Digit7');
  await expect(card.locator('[data-t="soldierCount"]')).toHaveText('3/4');
  await press(page, '.card[data-kind="soldier"]', isMobile);
  await expect(card.locator('[data-t="soldierCount"]')).toHaveText('4/4');
  await expect(card).toBeDisabled();
  const spent = (await diag(page)).credits;
  for (let i = 0; i < 10; i++) await page.keyboard.press('Digit7');
  await page.waitForTimeout(200);
  expect((await diag(page)).credits).toBe(spent);
  expect((await diag(page)).soldiers).toHaveLength(4);
  expect(errors).toEqual([]);
});

test('without credits the card is off and key 7 does nothing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'spending is done with the keyboard');
  await startSiege(page, isMobile);
  // The Piercer stays in hand while another can be afforded.
  await page.keyboard.press('Digit5');
  for (const [col, row] of [[12, 6], [14, 6]]) {
    const p = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), [col, row]);
    await page.mouse.click(p.x, p.y);
  }
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await diag(page)).towers.length).toBe(2);
  const left = (await diag(page)).credits;
  expect(left).toBeLessThan(SOLDIER.cost);
  await expect(page.locator('.card[data-kind="soldier"]')).toBeDisabled();
  await page.keyboard.press('Digit7');
  await page.waitForTimeout(200);
  expect((await diag(page)).credits).toBe(left);
  expect((await diag(page)).soldiers).toHaveLength(1);
});

test('the fallen are counted down on the card, and nothing of the squad outlives the siege', async ({ page, isMobile }, info) => {
  const errors = await startSiege(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-soldiers'));
  await page.waitForTimeout(600);
  const stances = (await diag(page)).soldiers.map((s) => s.stance).sort();
  expect(stances).toEqual(['climbing', 'down', 'ground', 'wall']);
  await expect(page.locator('[data-t="soldierBack"]')).toBeVisible();
  await expect(page.locator('[data-t="soldierBack"]')).toHaveText(/^\d+s$/);
  const boxes = await page.locator('.card:visible').evaluateAll((cards) => cards.map((c) => c.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes).toHaveLength(7);
  const view = page.viewportSize()!;
  boxes.forEach((a, i) => {
    expect(a.left >= -1 && a.top >= -1 && a.right <= view.width + 1 && a.bottom <= view.height + 1, `card ${i} on screen`).toBe(true);
    boxes.slice(i + 1).forEach((b) => expect(Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2, `card ${i} overlaps`).toBe(false));
  });
  // The count and the countdown never sit on top of the card's name or price.
  const clashes = await page.locator('.card[data-kind="soldier"]').evaluate((card) => {
    // The ink of the text, not the stretched box of the label.
    const ink = (selector: string) => { const range = document.createRange(); range.selectNodeContents(card.querySelector(selector)!); return range.getBoundingClientRect(); };
    return ['[data-t="soldierCount"]', '[data-t="soldierBack"]'].flatMap((mark) => ['b', 'span'].filter((other) => {
      const a = ink(mark), b = ink(other);
      return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    }).map((other) => `${mark} on ${other}`));
  });
  expect(clashes).toEqual([]);
  await page.screenshot({ path: `artifacts/soldier/cerco-${info.project.name}.png` });

  await press(page, '[data-act="pause"]', isMobile);
  await press(page, 'section[data-screen="paused"] [data-act="menu"]', isMobile);
  await press(page, '[data-set="mode"][data-value="lane"]', isMobile);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  expect((await diag(page)).soldiers).toEqual([]);
  await expect(page.locator('.card[data-kind="soldier"]')).toBeHidden();
  await press(page, '[data-act="pause"]', isMobile);
  await press(page, 'section[data-screen="paused"] [data-act="menu"]', isMobile);
  await press(page, '[data-set="mode"][data-value="siege"]', isMobile);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).mode).toBe('siege');
  await expect.poll(async () => (await diag(page)).soldiers.length).toBe(1);
  await expect(page.locator('[data-t="soldierBack"]')).toBeHidden();
  expect(errors).toEqual([]);
});
