import { expect, test } from '@playwright/test';

/**
 * The ground rules of phases 5, 7 and 9 on screen, on the three viewports: each phase says its rule before the first gun, and Ash Fields warns
 * of the vent one wave ahead, shows it burning, and the inspector says the gun beside it is down.
 */
test.describe.configure({ timeout: 90_000 });

for (const [stage, words] of [['grove', 'shed roof'], ['plateau', 'on ice'], ['ash', 'vents burn']] as const) {
  test(`${stage}: the hint names the rule of the ground before the first gun`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await page.evaluate((id) => window.__THREE_GAME_TEST_HOOKS__!.startStage(id), stage);
    await expect(page.locator('#hint')).toContainText(words);
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });
}

test('Ash Fields: the vent is announced a wave ahead, burns on wave 2 and shuts down the gun beside it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.startStage('ash'));
  // The pad at 6,5 stands beside the first vent (7,4).
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.placeAndSelect('pulse', 6, 5));
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.jumpToWave(1));
  await expect(page.locator('#hint')).toContainText('vent wakes next wave');
  await expect(page.locator('#inspector')).not.toContainText('Shut down');
  // Wave 1 is cleared, then the next call is wave 2.
  await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.wipeWave(); h.jumpToWave(2); });
  await expect(page.locator('#hint')).toContainText('Vent burning');
  await expect(page.locator('#inspector')).toContainText('Shut down this wave');
  expect(errors).toEqual([]);
});
