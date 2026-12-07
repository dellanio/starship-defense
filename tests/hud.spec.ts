import { expect, test, type Page } from '@playwright/test';

// The field panel: olive military skin, readable meters and nothing clipped on any screen size.

async function open(page: Page, state: string): Promise<void> {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
  await page.evaluate((s) => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__!;
    hooks.seed(7);
    hooks.setState(s);
    hooks.hideDebugUi(true);
    hooks.setPausedForScreenshot(true);
  }, state);
}

/** Text whose box is narrower than its content. */
const clipped = (page: Page, selector: string) => page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(q)]
  .filter((el) => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
  .map((el) => `${el.textContent} ${el.scrollWidth}/${el.clientWidth}`), selector);

test('every weapon name fits in the help list and on its card', async ({ page, isMobile }) => {
  await open(page, 'menu');
  const help = page.locator('section[data-screen="menu"] [data-act="help"]');
  if (isMobile) await help.tap(); else await help.click();
  await expect(page.locator('section[data-screen="help"]')).toHaveClass(/active/);
  expect(await clipped(page, '.roster b')).toEqual([]);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('active-play'));
  expect(await clipped(page, '.card b, .card span')).toEqual([]);
});

test('top bar buttons stay big enough to tap and the HUD stays on screen', async ({ page }) => {
  await open(page, 'active-play');
  await page.waitForTimeout(500); // The HUD slides into place.
  const boxes = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#topbar button, #console button')]
    .filter((b) => b.offsetParent !== null)
    .map((b) => { const r = b.getBoundingClientRect(); return { name: b.getAttribute('aria-label') ?? b.textContent!.trim(), w: r.width, h: r.height, right: r.right - innerWidth, bottom: r.bottom - innerHeight }; }));
  expect(boxes.length).toBeGreaterThan(6);
  for (const box of boxes) {
    expect(Math.min(box.w, box.h), box.name).toBeGreaterThanOrEqual(39.5);
    expect(box.right, box.name).toBeLessThanOrEqual(1);
    expect(box.bottom, box.name).toBeLessThanOrEqual(1);
  }
});

test('the wave meter and the strike charge follow the battle', async ({ page }) => {
  await open(page, 'active-play');
  const meter = () => page.evaluate(() => {
    const fill = document.querySelector<HTMLElement>('[data-el="waveFill"]')!;
    return { wave: fill.getBoundingClientRect().width / fill.parentElement!.getBoundingClientRect().width, charge: Number(getComputedStyle(document.querySelector('#strike')!).getPropertyValue('--charge')) };
  });
  // The meter slides to its width with a CSS transition: wait for it instead of catching it half way when the machine is busy.
  await expect.poll(async () => (await meter()).wave).toBeCloseTo(7 / 15, 1);
  const playing = await meter();
  expect(playing.charge).toBeGreaterThanOrEqual(0);
  expect(playing.charge).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('start'));
  await expect.poll(async () => (await meter()).wave).toBeCloseTo(0, 2);
});

test('panels wear olive drab, with amber for the main action', async ({ page }) => {
  await open(page, 'menu');
  const tone = (selector: string) => page.evaluate((q) => {
    const style = getComputedStyle(document.querySelector(q)!);
    const first = `${style.backgroundImage} ${style.backgroundColor}`.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/g)!
      .map((c) => c.match(/[\d.]+/g)!.map(Number)).find((c) => c.length < 4 || c[3] > 0)!;
    return { r: first[0], g: first[1], b: first[2] };
  }, selector);
  const panel = await tone('#wavepanel');
  expect(panel.g, 'olive: green over blue').toBeGreaterThan(panel.b + 10);
  expect(panel.g).toBeGreaterThanOrEqual(panel.r);
  const primary = await tone('section[data-screen="menu"] .primary');
  expect(primary.r, 'amber').toBeGreaterThan(200);
  expect(primary.r).toBeGreaterThan(primary.g);
  expect(primary.g).toBeGreaterThan(primary.b + 30);
});
