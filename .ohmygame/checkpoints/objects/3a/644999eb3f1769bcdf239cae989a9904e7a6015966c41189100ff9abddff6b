import { expect, test, type Page } from '@playwright/test';

/** The Commander on screen (docs/superpowers/plans/2026-12-10-dinamica.md, phase 4), on the three viewports: the button arms the order and a tap on the field sends him. */
test.describe.configure({ timeout: 90_000 });

type Hero = { x: number; z: number; hp: number; stance: string; goal: { x: number; z: number } | null } | null;
const hero = (page: Page) => page.evaluate(() => (window.__THREE_GAME_DIAGNOSTICS__ as unknown as { commander: Hero }).commander);

test('the Commander button arms the order and a tap on the field sends him there', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.startStage('canyon'));
  const button = page.locator('#command');
  await expect(button).toBeVisible();
  // Fully on screen.
  const box = (await button.boundingBox())!;
  const view = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height);
  const start = (await hero(page))!;
  expect(start.stance).toBe('ground');
  const touch = info.project.name !== 'desktop-chrome';
  if (touch) await button.tap(); else await button.click();
  await expect(button).toHaveClass(/\bon\b/);
  // Somewhere in the middle of the field, well away from his post.
  const canvas = page.locator('canvas').first();
  const c = (await canvas.boundingBox())!;
  const at = { x: c.x + c.width * 0.42, y: c.y + c.height * 0.45 };
  if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
  await expect(button).not.toHaveClass(/\bon\b/);
  await expect.poll(async () => { const h = (await hero(page))!; return Math.hypot(h.x - start.x, h.z - start.z); }, { timeout: 15_000 }).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
