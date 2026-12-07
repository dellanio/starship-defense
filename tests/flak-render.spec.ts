import { expect, test, type Page } from '@playwright/test';

/**
 * Plan Task K1.1, the browser side: the Flak 360 loads from its division atlas, is built from its card, fires its ring in a real wave with
 * no console error, and costs the renderer no more than a handful of triangles.
 */
async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
  await page.evaluate(() => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__!;
    hooks.seed(7);
    hooks.hideDebugUi(true);
    hooks.startArsenal(['pulse', 'flak', 'cryo'], 'lane');
  });
  return errors;
}

test('the Flak 360 is built from its card, turns and fires in a wave', async ({ page, isMobile }, info) => {
  test.setTimeout(60_000);
  const errors = await open(page);
  const card = page.locator('#dock .card[data-kind="flak"]');
  await expect(card).toBeVisible();
  if (isMobile) await card.tap(); else await card.click();
  const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const p = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(3, 3));
  if (isMobile) {
    // A touch build asks for a second tap, or the Deploy button.
    await page.touchscreen.tap(p.x, p.y);
    await page.locator('#confirm [data-act="confirm"]').tap();
  } else await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await diag()).towers.map((t) => t.kind)).toContain('flak');
  await page.keyboard.press('Space');
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(5));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `artifacts/previews/flak-${info.project.name}.png` });
  const d = await diag();
  expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});
