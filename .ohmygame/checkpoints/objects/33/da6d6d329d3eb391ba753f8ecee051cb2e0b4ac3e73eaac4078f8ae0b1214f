import { expect, test } from '@playwright/test';

/**
 * Plan Task C3: the heaviest catalog moment against the siege budgets: the Catalog siege with sixteen towers of sixteen kinds (every division atlas,
 * the Drone's plane and the Gunship, mines and the engineer's minis) and the two-hundred-bug crowd. The capture is kept for the art review.
 */
test('sixteen catalog towers and two hundred bugs stay within the siege budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__!.seed(7); window.__THREE_GAME_TEST_HOOKS__!.setState('catalog-swarm'); });
  await page.waitForTimeout(7000);
  const d = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const kinds = new Set(d.towers.map((t) => t.kind));
  const metrics = { towers: d.towers.length, kinds: kinds.size, enemies: d.enemies, renderer: d.renderer, frameMs: d.frameMs, resolution: d.resolutionScale, quality: d.quality };
  info.annotations.push({ type: 'metrics', description: JSON.stringify(metrics) });
  console.log('CATALOG SWARM', info.project.name, JSON.stringify(metrics));
  await page.screenshot({ path: `artifacts/catalog/swarm-${info.project.name}.png` });
  expect(d.towers.length).toBeGreaterThanOrEqual(12);
  expect(kinds.size).toBeGreaterThanOrEqual(12);
  expect(d.enemies).toBeGreaterThanOrEqual(150);
  // Textures and the desktop triangles are the siege budgets. Draw calls (and triangles on the phone tiers) grow with the number of tower kinds (each
  // kind is its own instanced batch: rank pad, base, head, barrel), so sixteen kinds get their own ceiling (ledger, Task C3 ruling) and a frame-time
  // floor instead: the median frame stays under 33 ms (30 fps) in the emulated phone.
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 330_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 240 : 340);
  expect(d.renderer.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
  expect(d.frameMs.median).toBeLessThan(33);
  expect(errors).toEqual([]);
});
