import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';

// Phase 2's scenery through the real renderer: Salt Flats.
test.describe.configure({ timeout: 90_000 });

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  return errors;
}

/** Mean luminance 0..1 of a band of the screenshot, in sRGB. */
function band(png: PNG, top: number, bottom: number): number {
  let sum = 0, n = 0;
  for (let y = Math.floor(png.height * top); y < Math.floor(png.height * bottom); y++) {
    for (let x = Math.floor(png.width * 0.3); x < Math.floor(png.width * 0.7); x++) {
      const i = (y * png.width + x) * 4;
      sum += (0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]) / 255;
      n++;
    }
  }
  return sum / n;
}

test('Salt Flats has its own look, landmark, two burrows and no rock outcrops', async ({ page }) => {
  const errors = await boot(page);
  await hooks(page, 'startStage', 'salt');
  await page.waitForTimeout(800);
  const d = await diag(page);
  expect(d.look).toBe('salt');
  expect(d.mode).toBe('siege');
  expect(d.field).toMatchObject({ burrows: 2, rocks: 0, landmark: 'pump' });
  expect(errors).toEqual([]);
});

test('the flats are pale under the floodlights, clearly lighter than the night desert of free play', async ({ page }) => {
  await boot(page);
  await hooks(page, 'startStage', 'salt');
  await hooks(page, 'zoomCamera', 0.0001);
  await hooks(page, 'setPausedForScreenshot', true);
  await page.waitForTimeout(1200);
  const salt = PNG.sync.read(await page.screenshot());
  const saltHaze = band(salt, 0.2, 0.26), saltGround = band(salt, 0.45, 0.55);
  await hooks(page, 'setPausedForScreenshot', false);
  await hooks(page, 'setState', 'siege-start');
  expect((await diag(page)).look).toBe('aurora');
  await hooks(page, 'zoomCamera', 0.0001);
  await hooks(page, 'setPausedForScreenshot', true);
  await page.waitForTimeout(1200);
  const night = PNG.sync.read(await page.screenshot());
  // The haze above the field and the ground in the middle. The campaign is fought at night since 2026-12-22 (campaignLooks.ts), so the salt is no longer
  // day-bright (it was over .4, .2 above free play): it stays the palest ground, and the lighter of the two.
  const nightHaze = band(night, 0.2, 0.26), nightGround = band(night, 0.45, 0.55);
  expect(saltHaze).toBeGreaterThan(0.3);
  expect(saltGround).toBeGreaterThan(0.33);
  expect(saltHaze - nightHaze).toBeGreaterThan(0.06);
  expect(saltGround - nightGround).toBeGreaterThan(0.08);
});

test('two hundred bugs on the salt flats stay within the siege budgets', async ({ page, isMobile }, info) => {
  const errors = await boot(page);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'salt', true);
  await page.waitForTimeout(7000);
  const d = await diag(page);
  info.annotations.push({ type: 'metrics', description: JSON.stringify({ enemies: d.enemies, renderer: d.renderer, frameMs: d.frameMs }) });
  console.log('SALT', info.project.name, JSON.stringify({ enemies: d.enemies, renderer: d.renderer, frameMs: d.frameMs }));
  await page.screenshot({ path: `artifacts/campaign/salt-swarm-${info.project.name}.png` });
  expect(d.enemies).toBeGreaterThanOrEqual(150);
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(d.renderer.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
  expect(errors).toEqual([]);
});
