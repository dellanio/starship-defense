import { expect, test } from '@playwright/test';

/**
 * The flying towers' aircraft are the Meshy models cut by tools/blender/aircraft.py (src/assets/aircraft/), not the box stand-ins: the Drone's
 * fighter-bomber and the Gunship with its two rotors, which turn against each other while it flies. Read from the diagnostics of the catalog
 * swarm (both aircraft up), on every project.
 */
test('the drone and the gunship fly their own models and the gunship rotors turn', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => { window.__THREE_GAME_TEST_HOOKS__!.seed(7); window.__THREE_GAME_TEST_HOOKS__!.setState('catalog-swarm'); });
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.aircraft ?? []).length >= 2, null, { timeout: 20_000 });
  const first = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.aircraft);
  await page.waitForTimeout(500);
  const later = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.aircraft);
  const kinds = new Set(first.map((a) => a.kind));
  expect(kinds).toEqual(new Set(['drone', 'gunship']));
  for (const a of later) expect(a.model, `${a.kind} wears its Meshy model`).toBe('meshy');
  const gun0 = first.find((a) => a.kind === 'gunship')!, gun1 = later.find((a) => a.kind === 'gunship')!;
  expect(gun1.rotors.length, 'two rotors').toBe(2);
  for (let i = 0; i < 2; i++) expect(Math.abs(gun1.rotors[i] - gun0.rotors[i]), `rotor ${i} turns`).toBeGreaterThan(0.1);
  expect(Math.sign(gun1.rotors[0] - gun0.rotors[0]), 'the rotors turn against each other').toBe(-Math.sign(gun1.rotors[1] - gun0.rotors[1]));
  expect(errors).toEqual([]);
});
