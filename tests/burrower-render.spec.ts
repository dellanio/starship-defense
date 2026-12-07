import { expect, test } from '@playwright/test';

/**
 * Plan Task K2.1, the browser side: the Burrower (a Hatchling stand-in, darker and bigger) is drawn on the surface and sunk into the sand while it
 * is underground, in the lane and in the siege, with no console error. The pictures are kept in artifacts/previews/.
 */
for (const mode of ['lane', 'siege'] as const) {
  test(`burrowers surface and dive in the ${mode} with nothing broken`, async ({ page }, info) => {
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
      hooks.spawnBugs('burrower', 6, 1e4);
      hooks.fastForward(1.0); // on the surface
      hooks.setPausedForScreenshot(true);
    }, mode);
    await page.waitForTimeout(500);
    const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
    expect((await diag()).enemies, 'six on the field').toBe(6);
    await page.screenshot({ path: `artifacts/previews/burrower-${mode}-surface-${info.project.name}.png` });
    await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.setPausedForScreenshot(false); h.fastForward(2.3); h.setPausedForScreenshot(true); }); // age 3.3: underground
    await page.waitForTimeout(500);
    const d = await diag();
    expect(d.enemies, 'still six, none was hurt underground').toBe(6);
    expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
    await page.screenshot({ path: `artifacts/previews/burrower-${mode}-underground-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
