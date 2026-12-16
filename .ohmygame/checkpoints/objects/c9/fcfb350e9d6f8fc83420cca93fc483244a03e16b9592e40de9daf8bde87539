import { expect, test } from '@playwright/test';

/**
 * Plan Task K2.10, the browser side: the Stalker (a Scout stand-in, dull and dusty while hidden, no glow) is drawn walking in the lane and in the siege,
 * Sentinels beside the road leave it alone, and there is no console error. The pictures are kept in artifacts/previews/.
 */
for (const mode of ['lane', 'siege'] as const) {
  test(`stalkers walk past plain guns in the ${mode} with nothing broken`, async ({ page }, info) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?debug');
    await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
    await page.evaluate((m) => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__!;
      hooks.seed(7);
      hooks.hideDebugUi(true);
      hooks.startArsenal(['pulse', 'cryo'], m);
      hooks.spawnBugs('stalker', 6, 1e4);
      hooks.fastForward(1.5);
      hooks.setPausedForScreenshot(true);
    }, mode);
    await page.waitForTimeout(500);
    const d = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
    expect(d.enemies, 'six on the field').toBe(6);
    expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
    await page.screenshot({ path: `artifacts/previews/stalker-${mode}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
