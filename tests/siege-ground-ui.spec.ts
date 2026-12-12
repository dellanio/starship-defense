import { expect, test, type Page } from '@playwright/test';

/** What the redesigned sieges show on screen: the rule of the ground in the first hint, the new ground itself, and the marks a wave ahead. */
const hooks = (page: Page) => page.evaluate(() => !!window.__THREE_GAME_TEST_HOOKS__);
async function start(page: Page, id: string) {
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  expect(await hooks(page)).toBe(true);
  await page.evaluate((stage) => { window.__THREE_GAME_TEST_HOOKS__!.seed(3); window.__THREE_GAME_TEST_HOOKS__!.startStage(stage); }, id);
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__!.screen === 'playing');
}
const hint = (page: Page) => page.locator('#hint').innerText();
const diag = <K extends 'field' | 'siegeFx' | 'siegeGround'>(page: Page, key: K) => page.evaluate((k) => JSON.parse(JSON.stringify(window.__THREE_GAME_DIAGNOSTICS__![k as 'field'])), key) as Promise<NonNullable<Window['__THREE_GAME_DIAGNOSTICS__']>[K]>;

test('each redesigned siege says the rule of its ground before the first tower', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [id, rule] of [['salt', /pump outside the wall/], ['mine', /rails and pits take no tower/], ['marsh', /nothing is built on acid/], ['city', /survivors will drive in/], ['nest', /break through inside the wall/]] as const) {
    await start(page, id);
    await expect.poll(() => hint(page), { message: id }).toMatch(rule);
  }
  expect(errors).toEqual([]);
});

test('the marsh draws its acid and mud, the mine its rails, the city its blocks, the flats their pump', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, 'marsh');
  expect(await diag(page, 'field')).toMatchObject({ acid: 190, mud: 17 });
  await start(page, 'mine');
  expect((await diag(page, 'field')).barren).toBeGreaterThanOrEqual(100);
  await start(page, 'city');
  expect((await diag(page, 'field')).buildings).toBeGreaterThanOrEqual(60);
  await start(page, 'salt');
  expect((await diag(page, 'field')).outpost).toBe('6,15');
  expect((await diag(page, 'siegeGround'))!.outpost).toEqual({ hp: 60, maxHp: 60 });
});

test('the mine marks the next shaft a wave ahead and opens it when the wave is called', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, 'mine');
  expect((await diag(page, 'siegeFx'))!.warning).toBe(false);
  await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.jumpToWave(2); h.wipeWave(); });
  await expect.poll(async () => (await diag(page, 'siegeGround'))!.holeNext, { timeout: 15_000 }).not.toBeNull();
  await expect.poll(async () => (await diag(page, 'siegeFx'))!.warning).toBe(true);
  await expect.poll(() => hint(page)).toMatch(/ground opens at the ring next wave/);
  // A card is on offer between the waves, and no wave is called over it: the first one is taken, as a player would.
  await expect.poll(async () => {
    if (await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.orders.offer)) await page.keyboard.press('1');
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.jumpToWave(3));
    return (await diag(page, 'siegeGround'))!.holes;
  }, { timeout: 15_000 }).toBe(1);
  await expect.poll(async () => (await diag(page, 'siegeFx'))!.holes).toBe(1);
  expect((await diag(page, 'siegeFx'))!.warning).toBe(false);
});

test('the city shows the street of the next transport, then the transport on it', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, 'city');
  await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.jumpToWave(1); h.wipeWave(); });
  await expect.poll(async () => (await diag(page, 'siegeFx'))!.trail, { timeout: 15_000 }).toBeGreaterThan(10);
  await expect.poll(() => hint(page)).toMatch(/Survivors drive in next wave/);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.jumpToWave(2));
  await expect.poll(async () => (await diag(page, 'siegeFx'))!.convoy).toBe(true);
  const a = (await diag(page, 'siegeGround'))!.convoy!;
  await page.waitForTimeout(1500);
  const b = (await diag(page, 'siegeGround'))!.convoy!;
  expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.3);
});
