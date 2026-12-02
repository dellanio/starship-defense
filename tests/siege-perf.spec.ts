import { expect, test } from '@playwright/test';

// The heaviest siege moment, two hundred bugs on the wall, against the render budgets of the design.
test('two hundred bugs stay within the siege budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__!.seed(7); window.__THREE_GAME_TEST_HOOKS__!.setState('siege-swarm'); });
  // Long enough for the dynamic resolution to settle and for the frame times to fill with this scene.
  await page.waitForTimeout(7000);
  const d = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const metrics = { enemies: d.enemies, renderer: d.renderer, frameMs: d.frameMs, resolution: d.resolutionScale, quality: d.quality };
  info.annotations.push({ type: 'metrics', description: JSON.stringify(metrics) });
  console.log('SWARM', info.project.name, JSON.stringify(metrics));
  await page.screenshot({ path: `artifacts/siege/enxame-${info.project.name}.png` });
  expect(d.enemies).toBeGreaterThanOrEqual(150);
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(d.renderer.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
  expect(errors).toEqual([]);
});
