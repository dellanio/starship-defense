import { expect, test, type Page } from '@playwright/test';

/**
 * Campaign landmarks and the swap between phase fields (plan 2026-12-08-cenarios-4-10, Task 2): a look without its Meshy model plays
 * with the block stand-in, and moving from field to field frees what the last one held.
 */
const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'one project is enough'));

async function boot(page: Page, errors: string[]) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
}

test('every campaign phase dresses its own Meshy landmark', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  await boot(page, errors);
  for (const [stage, kind] of [['mine', 'headframe'], ['grove', 'sheds'], ['marsh', 'station'], ['plateau', 'antenna'], ['city', 'plaza'], ['ash', 'chimney-trunk'], ['nest', 'nest-chimney']] as const) {
    await hooks(page, 'startStage', stage, false, stage);
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.field?.landmarkModel === 'meshy', null, { timeout: 20_000 });
    const d = await diag(page);
    expect(d.look, stage).toBe(stage);
    expect(d.field.landmark, stage).toBe(kind);
    expect(d.field.landmarkArt, `${stage} wears its own model`).toBe(stage);
  }
  expect(errors).toEqual([]);
});

test('a landmark that fails to load leaves the block, with no page error', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  await page.route('**/assets/landmarks/mine/**', (route) => route.abort());
  await boot(page, errors);
  await hooks(page, 'startStage', 'mine', false, 'mine');
  await page.waitForTimeout(4000);
  const d = await diag(page);
  expect(d.field.landmark).toBe('headframe');
  expect(d.field.landmarkModel, 'the block stands in').toBe('block');
  // The aborted requests log as failed loads; nothing else may.
  expect(errors.filter((e) => !/Failed to load resource|net::ERR_FAILED/.test(e))).toEqual([]);
});

test('switching phases frees the old scenery', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  await boot(page, errors);
  const visit = async (stage: string) => {
    await hooks(page, 'startStage', stage, false, stage);
    // The landmark loads after the field: counted before it lands, the first visit would come out three textures short.
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.field?.landmarkModel === 'meshy', null, { timeout: 20_000 });
    await page.waitForTimeout(2500);
    return (await diag(page)).renderer;
  };
  const first = await visit('marsh');
  await visit('plateau');
  await visit('city');
  await visit('nest');
  const again = await visit('marsh');
  expect(again.geometries, 'geometries come back to the first visit').toBeLessThanOrEqual(first.geometries + 2);
  expect(again.textures, 'textures come back to the first visit').toBeLessThanOrEqual(first.textures + 2);
  expect(errors).toEqual([]);
});

test('a late landmark never lands on another phase', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  // Hold the phase 6 station back, as a slow phone network would.
  await page.route('**/assets/landmarks/marsh/**', async (route) => { await new Promise((r) => setTimeout(r, 5000)); await route.continue(); });
  await boot(page, errors);
  await hooks(page, 'startStage', 'marsh', false, 'marsh');
  await page.waitForTimeout(300);
  await hooks(page, 'startStage', 'city', false, 'city');
  await page.waitForTimeout(8000);
  const d = await diag(page);
  expect(d.look).toBe('city');
  expect(d.field.landmark).toBe('plaza');
  expect(d.field.landmarkArt ?? 'block', 'the station that arrived late stays out of the city').not.toBe('marsh');
  await hooks(page, 'startStage', 'marsh', false, 'marsh');
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.field?.landmarkModel === 'meshy', null, { timeout: 15_000 });
  expect(errors).toEqual([]);
});
