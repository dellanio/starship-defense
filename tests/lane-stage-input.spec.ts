import { expect, test, type Page } from '@playwright/test';

// A lane stage with other waypoints, driven through real input: picking and placing read that stage's own map.
test.describe.configure({ timeout: 90_000 });

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
const at = (page: Page, col: number, row: number) => page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r, true), [col, row]);

test('placing a tower uses the stage\'s own lane map', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => (window.__THREE_GAME_TEST_HOOKS__ as unknown as { startLaneStage: (w: number[][]) => void }).startLaneStage([[0, 5], [17, 5]]));
  await page.waitForTimeout(800);
  const card = page.locator('.card[data-kind="pulse"]');
  if (isMobile) await card.tap(); else await card.click();
  const tap = async (col: number, row: number) => {
    const p = await at(page, col, row);
    for (let i = 0; i < (isMobile ? 2 : 1); i++) { if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); }
  };
  // (8,5) is the new path: nothing may be built there, although the free-play map calls it a pad.
  await tap(8, 5);
  await page.waitForTimeout(400);
  expect((await diag(page)).towers).toEqual([]);
  // (8,2) is a pad here, although the free-play map calls it path.
  await tap(8, 2);
  await expect.poll(async () => (await diag(page)).towers.map((t) => `${t.col},${t.row}`)).toEqual(['8,2']);
  expect(errors).toEqual([]);
});
