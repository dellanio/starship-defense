import { expect, type Page } from '@playwright/test';
import { readability } from './readability.ts';

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);

/**
 * The render check every campaign look shares (plan 2026-12-08-cenarios-4-10, Tasks 7-11): the stage with a crowd wears its look, its Meshy
 * landmark, the signature element of its biome, inside the global caps, with the swarm readable, and leaves a capture.
 * Readability floors as ruled in Tasks 4 and 7 (median 9, 10th percentile 0.5, over up to 80 bugs), unless the phase asks for more.
 */
export async function checkCampaignLook(page: Page, o: {
  stage: string; look: string; landmark: string; signature: string; min: number; isMobile: boolean; project: string;
  burrows?: number; median?: number; worst10?: number;
}): Promise<void> {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', o.stage, true);
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.field?.landmarkModel === 'meshy', null, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  const d = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  expect(d.look).toBe(o.look);
  expect(d.field.landmark).toBe(o.landmark);
  expect(d.field.landmarkArt, 'its own Meshy model').toBe(o.look);
  expect(Number(d.field[o.signature]), o.signature).toBeGreaterThanOrEqual(o.min);
  if (o.burrows !== undefined) expect(d.field.burrows).toBe(o.burrows);
  expect(d.enemies, 'a crowd is on the field').toBeGreaterThanOrEqual(60);
  expect(d.renderer.triangles).toBeLessThanOrEqual(o.isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(o.isMobile ? 160 : 300);
  expect(d.renderer.textures).toBeLessThanOrEqual(o.isMobile ? 40 : 60);
  await hooks(page, 'setPausedForScreenshot', true);
  await page.waitForTimeout(200);
  const read = await readability(page);
  console.log(`LOOK-READ ${o.look} ${o.project} ${JSON.stringify(read)} ${JSON.stringify(d.renderer)}`);
  expect(read.samples, 'enough bugs on screen to judge').toBeGreaterThanOrEqual(10);
  expect(read.median, 'the swarm stands off the ground').toBeGreaterThanOrEqual(o.median ?? 9);
  expect(read.worst10).toBeGreaterThanOrEqual(o.worst10 ?? 0.5);
  await page.screenshot({ path: `artifacts/campaign/${o.stage}-swarm-${o.project}.png` });
  expect(errors).toEqual([]);
}
