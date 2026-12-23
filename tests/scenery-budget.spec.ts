import { expect, test, type Page } from '@playwright/test';

/**
 * How much each campaign phase 4-10 spends with the wave full, on every project: the headroom the new scenery may use
 * (docs/superpowers/plans/2026-12-08-cenarios-4-10.md, Task 0). Prints one SCENERY-BUDGET line per stage and holds the global caps.
 */
const STAGES = ['mine', 'grove', 'marsh', 'plateau', 'city', 'ash', 'nest'] as const;
const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);

for (const stage of STAGES) {
  test(`scenery budget: ${stage} with the wave full stays inside the global caps`, async ({ page, isMobile }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await hooks(page, 'seed', 7);
    await hooks(page, 'startStage', stage, true);
    await page.waitForTimeout(6000);
    const r = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.renderer);
    console.log(`SCENERY-BUDGET ${JSON.stringify({ stage, triangles: r.triangles, calls: r.calls, textures: r.textures })}`);
    expect(r.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
    expect(r.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
    expect(r.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
  });
}

/** The heaviest a phase gets: the whole arsenal standing, a late wave on the field and the shadow map being redrawn as the walls fall. */
for (const [stage, wave] of [['marsh', 6], ['grove', 7], ['plateau', 7], ['city', 7], ['nest', 7]] as const) {
  test(`wave budget: ${stage} armed in wave ${wave + 1} stays inside the global caps`, async ({ page, isMobile }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 3);
    await hooks(page, 'seed', 7);
    await hooks(page, 'startStage', stage, false, undefined, true, 0);
    await hooks(page, 'jumpToWave', wave);
    await hooks(page, 'fastForward', 8);
    const worst = { triangles: 0, calls: 0, textures: 0 };
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(900);
      const r = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.renderer);
      for (const key of ['triangles', 'calls', 'textures'] as const) worst[key] = Math.max(worst[key], r[key]);
      await hooks(page, 'fastForward', 6);
    }
    console.log(`WAVE-BUDGET ${JSON.stringify({ stage, ...worst })}`);
    expect(worst.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
    expect(worst.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
    expect(worst.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
  });
}
