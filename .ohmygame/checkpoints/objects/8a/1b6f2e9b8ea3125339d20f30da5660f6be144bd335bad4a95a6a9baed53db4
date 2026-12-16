import { expect, test, type Page } from '@playwright/test';
import { CLEAR_BONUS, TOWER_ORDER, type TowerKind } from '../src/sim/config.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K1.4, the browser side: the card and the HUD ticker show the income, a second extractor fills the limit (the card says Max and
 * cannot be picked), the inspector reads as an income tower, and the model from the support division draws with no console error.
 */
const EXTRACTOR = 'extractor' as TowerKind;

/** Two pads a few tiles apart near the middle of the free-lane map (the page builds the same map): (3, 3) is on screen on every project. */
function twoPads(): [[number, number], [number, number]] {
  const sim = new Sim('commander', 1, { ...FREE_LANE_STAGE, arsenal: [...TOWER_ORDER, EXTRACTOR] });
  expect(sim.canBuild(3, 3), 'the pad the other browser specs use').toBe(true);
  const near: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) near.push([c, r]);
  const dist = ([c, r]: [number, number]) => Math.hypot(c - 3, r - 3);
  const second = near.filter((t) => dist(t) >= 3).sort((x, y) => dist(x) - dist(y))[0];
  return [[3, 3], second];
}

async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
  await page.evaluate(() => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__!;
    hooks.seed(7);
    hooks.hideDebugUi(true);
    hooks.startArsenal(['pulse', 'extractor', 'cryo'], 'lane');
  });
  return errors;
}

test('the card and the HUD ticker show the income, two fill the limit, and the model draws', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors = await open(page);
  const [a, b] = twoPads();
  const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const card = page.locator('#dock .card[data-kind="extractor"]');
  const ticker = page.locator('[data-el="income"]');
  const narrow = page.viewportSize()!.width <= 600; // the unit is dropped where the HUD has no room (styles.css, max-width 600)
  const tap = async (x: number, y: number) => { if (isMobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
  const at = (col: number, row: number) => page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), [col, row]);
  const deploy = async (col: number, row: number) => {
    // The tool stays in hand after a purchase when the credits allow another one: picking the card again would put it away.
    if (!(await card.evaluate((el) => el.classList.contains('on')))) { if (isMobile) await card.tap(); else await card.click(); }
    const p = await at(col, row);
    await tap(p.x, p.y);
    if (isMobile) await page.locator('#confirm [data-act="confirm"]').tap();
  };

  await expect(card).toBeVisible();
  await expect(card.locator('.yield'), 'the card says what it pays').toHaveText('+30');
  await expect(card).toHaveAttribute('aria-label', /pays 30 credits per wave cleared/);
  expect(await card.locator('b').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'the name fits its plate').toBe(true);
  await expect(ticker, 'no extractor, no ticker').toBeHidden();

  await deploy(...a);
  await expect.poll(async () => (await diag()).towers.map((t) => t.kind)).toEqual([EXTRACTOR]);
  await expect(ticker).toBeVisible();
  await expect(ticker, 'the unit goes only where there is room').toHaveText(narrow ? '+30' : '+30/wave', { useInnerText: true });
  await expect(card).not.toHaveClass(/capped/);

  await deploy(...b);
  await expect.poll(async () => (await diag()).towers.length).toBe(2);
  await expect(ticker).toHaveText(narrow ? '+60' : '+60/wave', { useInnerText: true });
  await expect(card, 'two stand: the card is spent').toHaveClass(/capped/);
  await expect(card).toBeDisabled();
  await expect(card.locator('span')).toHaveText('Max');

  // Select the first one: the inspector reads as an income tower, not a gun.
  const p = await at(...a);
  await tap(p.x, p.y);
  const stats = page.locator('[data-el="inStats"]');
  await expect(stats).toContainText('Income');
  await expect(stats).toContainText('+30/wave');
  await expect(stats).not.toContainText('Damage');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'the ticker keeps the HUD inside the screen').toBeLessThanOrEqual(0);
  // The wave counter is the box the ticker crowds on a phone: its number and its total must be whole.
  const wave = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.cluster.waves [data-t="wave"], .cluster.waves [data-t="total"], .cluster.credits [data-t="credits"]')]
    .map((el) => ({ text: el.textContent, right: el.getBoundingClientRect().right, parent: el.closest<HTMLElement>('.cluster')!.getBoundingClientRect().right })));
  for (const w of wave) expect(w.right, `${w.text} stays inside its box`).toBeLessThanOrEqual(w.parent - 1);

  await page.waitForTimeout(600);
  await page.screenshot({ path: `artifacts/previews/extractor-${info.project.name}.png` });
  expect((await diag()).renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('clearing a wave pays the extractor in a real game, and nothing is paid while the wave runs', async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  const errors = await open(page);
  const [a] = twoPads();
  const card = page.locator('#dock .card[data-kind="extractor"]');
  if (isMobile) await card.tap(); else await card.click();
  const p = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), a);
  if (isMobile) { await page.touchscreen.tap(p.x, p.y); await page.locator('#confirm [data-act="confirm"]').tap(); } else await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!)).towers.length).toBe(1);
  const credits = () => page.locator('[data-t="credits"]').evaluate((el) => Number(el.textContent));
  const before = await credits();
  await page.keyboard.press('Space');
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(3));
  await page.waitForTimeout(300);
  expect(await credits(), 'no income while the wave runs').toBe(before);
  // Nothing shoots, so the eight scouts walk to the base and leak: that ends the wave, and the extractor pays on top of the clear bonus.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(45));
  await expect.poll(credits).toBe(before + CLEAR_BONUS.base + CLEAR_BONUS.perWave + 30);
  expect(errors).toEqual([]);
});
