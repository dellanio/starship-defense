import { expect, test, type Page } from '@playwright/test';
import * as THREE from 'three';
import { ramParts } from '../src/render/ramModel.ts';

// The Ram on screen: its warning on the ground, its pose, its bar and its effects, through the real renderer.
const triangles = (g: THREE.BufferGeometry | null) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);

test('the stand-in Ram is a few thousand triangles with a head and plates of their own', ({}, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'geometry is platform independent');
  const parts = ramParts();
  expect(Object.keys(parts).sort()).toEqual(['body', 'head', 'leg', 'plate']);
  const one = (p: { hull: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }) => triangles(p.hull) + triangles(p.glow);
  // One body, one head, two plates and six legs make the whole beetle.
  const total = one(parts.body) + one(parts.head) + one(parts.plate) * 2 + one(parts.leg) * 6;
  expect(total).toBeGreaterThan(400);
  expect(total).toBeLessThanOrEqual(6000);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
const phase = (page: Page, want: string, timeout = 20_000) => page.waitForFunction((p) => window.__THREE_GAME_DIAGNOSTICS__?.boss?.phase === p, want, { timeout, polling: 50 });

async function boot(page: Page) {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 5);
  await hooks(page, 'startStage', 'canyon');
  return errors;
}

test('the warned stretch is lit on the ground during the warning and gone after the charge', async ({ page }, info) => {
  const errors = await boot(page);
  await hooks(page, 'spawnBoss', 'ram', true);
  await phase(page, 'warn');
  const warn = await diag(page);
  expect(warn.boss!.strip).toBeGreaterThan(0);
  await page.screenshot({ path: `artifacts/ram/warn-${info.project.name}.png` });
  await phase(page, 'charge');
  expect((await diag(page)).boss!.strip).toBeGreaterThan(0);
  await page.screenshot({ path: `artifacts/ram/charge-${info.project.name}.png` });
  await phase(page, 'stun');
  await page.waitForTimeout(700);
  expect((await diag(page)).boss!.strip).toBe(0);
  await page.screenshot({ path: `artifacts/ram/stun-${info.project.name}.png` });
  expect(errors).toEqual([]);
});

test('the boss bar names the Ram and shows its health', async ({ page }) => {
  await boot(page);
  await hooks(page, 'spawnBoss', 'ram', true);
  await page.waitForTimeout(500);
  const bar = page.locator('#boss');
  await expect(bar).toBeVisible();
  await expect(bar.locator('label')).toHaveText('Ram');
  const width = await page.locator('#boss [data-el="boss"]').evaluate((el) => (el as HTMLElement).style.width);
  expect(parseFloat(width)).toBeGreaterThan(95);
});

test('the impact shakes the camera once; reduced motion keeps it still', async ({ page }) => {
  await boot(page);
  await hooks(page, 'spawnBoss', 'ram', true);
  await phase(page, 'charge');
  const before = (await diag(page)).shakes;
  await phase(page, 'stun');
  expect((await diag(page)).shakes - before).toBe(1);
  await hooks(page, 'startStage', 'canyon');
  await hooks(page, 'setReducedMotion', true);
  await hooks(page, 'spawnBoss', 'ram', true);
  await phase(page, 'charge');
  const still = (await diag(page)).shakes;
  await phase(page, 'stun');
  expect((await diag(page)).shakes).toBe(still);
});

test('a full fight on the last straight draws every pose inside the budget without errors', async ({ page, isMobile }, info) => {
  const errors = await boot(page);
  await hooks(page, 'spawnBoss', 'ram', true, 'last');
  for (const name of ['warn', 'charge', 'stun', 'base']) {
    await phase(page, name);
    await page.waitForTimeout(name === 'charge' ? 150 : 600);
    await page.screenshot({ path: `artifacts/ram/${name}-last-${info.project.name}.png` });
    const d = await diag(page);
    expect(d.renderer.triangles, name).toBeLessThanOrEqual(isMobile ? 300_000 : 750_000);
    expect(d.renderer.calls, name).toBeLessThanOrEqual(isMobile ? 160 : 300);
  }
  await page.waitForTimeout(2500);
  expect(errors).toEqual([]);
});
