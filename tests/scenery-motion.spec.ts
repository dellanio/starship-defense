import { expect, test, type Page } from '@playwright/test';

/**
 * Plan 2026-12-08-cenarios-4-10, Review Focus 4 (final review, Important 1): with reduced motion on, the scenery of the campaign phases (wind,
 * weather, fans, steam, veins, lava, the antenna light) runs on a clock that nearly stands still; off, it runs at the game's pace.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'clock logic is platform independent'));

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const sceneryTime = (page: Page) => page.evaluate(() => Number(window.__THREE_GAME_DIAGNOSTICS__!.field.sceneryTime));

test('reduced motion nearly stops the scenery clock, and it runs again when turned off', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'startStage', 'marsh');
  await page.waitForTimeout(500);
  let t0 = await sceneryTime(page);
  await page.waitForTimeout(1000);
  expect(await sceneryTime(page) - t0, 'runs at the game pace').toBeGreaterThan(0.6);
  await hooks(page, 'setReducedMotion', true);
  await page.waitForTimeout(100);
  t0 = await sceneryTime(page);
  await page.waitForTimeout(1000);
  expect(await sceneryTime(page) - t0, 'nearly still under reduced motion').toBeLessThan(0.25);
  await hooks(page, 'setReducedMotion', false);
  await page.waitForTimeout(100);
  t0 = await sceneryTime(page);
  await page.waitForTimeout(1000);
  const back = await sceneryTime(page) - t0;
  expect(back, 'runs again, with no jump').toBeGreaterThan(0.6);
  expect(back).toBeLessThan(1.6);
});
