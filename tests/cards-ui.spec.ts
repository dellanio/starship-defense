import { expect, test, type Page } from '@playwright/test';
import { CARDS, type CardId } from '../src/sim/cards.ts';

/**
 * Field Orders on screen (docs/superpowers/specs/2026-12-07-cartas-design.md 5.6), on the three viewports of the suite: the offer appears
 * after the marked wave, a pick is made with real input (keys 1-3 or a click on desktop, a tap then Confirm on touch), the active orders show
 * in the HUD, the inspector shows the boosted numbers, and nothing of the offer is off screen, covered or clipped.
 */
test.describe.configure({ timeout: 120_000 });

type Diag = { screen: string; credits: number; orders: { offer: string[] | null; cards: string[]; prototypes: string[] } };
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__ as unknown as Diag);
const hooks = (page: Page) => page.evaluate(() => Object.keys(window.__THREE_GAME_TEST_HOOKS__!));

async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  return errors;
}

/** Phase 4 (Mine Seven) from wave 2, its marked wave, played out at once: the offer opens on the real clear. */
async function toOffer(page: Page, stage: 'mine' | 'grove' = 'mine', wave = 2): Promise<void> {
  await page.evaluate(([id, n]) => {
    const h = window.__THREE_GAME_TEST_HOOKS__!;
    h.startStage(id as string);
    h.jumpToWave(n as number);
    h.wipeWave();
  }, [stage, wave] as const);
  await expect(page.locator('#orders')).toBeVisible();
  // Picks are refused for the first 0.4 s of the offer, so a key or click meant for the build menu cannot take a card unread.
  await page.waitForTimeout(450);
}

const take = async (page: Page, index: number, touch: boolean) => {
  const card = page.locator('#orders .order').nth(index);
  if (touch) {
    await card.tap();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    expect((await diag(page)).orders.cards, 'a tap only highlights').toEqual([]);
    await page.locator('#orders [data-act="takeCard"]').tap();
  } else {
    await card.click();
  }
};

test('phase 4: after wave 2 the offer shows three cards with rarity, family, name and effect', async ({ page }) => {
  const errors = await boot(page);
  expect(await hooks(page)).toContain('wipeWave');
  await toOffer(page);
  const cards = page.locator('#orders .order');
  await expect(cards).toHaveCount(3);
  const offer = (await diag(page)).orders.offer!;
  expect(offer).toHaveLength(3);
  for (let i = 0; i < 3; i++) {
    const card = cards.nth(i);
    await expect(card.locator('.rarity')).not.toBeEmpty();
    await expect(card.locator('.family')).not.toBeEmpty();
    await expect(card.locator('.name')).not.toBeEmpty();
    await expect(card.locator('.effect')).not.toBeEmpty();
    await expect(card).toHaveAttribute('data-card', offer[i]);
  }
  await expect(page.locator('#orders h2')).toHaveText('Select one');
  expect(errors).toEqual([]);
});

test('desktop: key 2 takes the middle card and builds nothing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keys are a desktop input');
  await boot(page);
  await toOffer(page);
  const before = await diag(page);
  const towers = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.towers.length);
  await page.keyboard.press('Digit2');
  await expect(page.locator('#orders')).toBeHidden();
  const after = await diag(page);
  expect(after.orders.cards).toEqual([before.orders.offer![1]]);
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.towers.length)).toBe(towers);
  await expect(page.locator('#dock .card.on'), 'no build tool picked').toHaveCount(0);
});

test('a pick with the real input appears in the active orders and the inspector shows the boosted number', async ({ page, isMobile }) => {
  await boot(page);
  await toOffer(page);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setOffer([{ id: 'targeting-uplink' }, { id: 'supply-drop' }, { id: 'rapid-feed' }]));
  await take(page, 0, isMobile);
  await expect(page.locator('#orders')).toBeHidden();
  await expect(page.locator('#active-orders .chip')).toHaveCount(1);
  await expect(page.locator('#active-orders .chip').first()).toHaveAttribute('aria-label', /Targeting Uplink/);
  // A Sentinel bought now reaches 10% farther: the inspector says so and marks the row.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.placeAndSelect('pulse'));
  const range = page.locator('#inspector dl div', { hasText: 'Range' });
  await expect(range).toContainText('2.9');
  await expect(range.locator('.order-up')).toHaveCount(1);
});

test('pause and resume keep the same offer; restart clears the orders', async ({ page, isMobile }) => {
  await boot(page);
  await toOffer(page);
  const offer = (await diag(page)).orders.offer;
  if (isMobile) await page.locator('#topbar [data-act="pause"]').tap(); else await page.keyboard.press('Escape');
  await expect.poll(async () => (await diag(page)).screen).toBe('paused');
  await expect(page.locator('#orders')).toBeHidden();
  const resume = page.locator('section[data-screen="paused"] [data-act="resume"]');
  if (isMobile) await resume.tap(); else await resume.click();
  await expect(page.locator('#orders')).toBeVisible();
  expect((await diag(page)).orders.offer).toEqual(offer);
  await page.waitForTimeout(450); // the grace counts again from the resume
  await take(page, 0, isMobile);
  await expect(page.locator('#active-orders .chip')).toHaveCount(1);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.startStage('mine'));
  await expect(page.locator('#active-orders .chip')).toHaveCount(0);
  expect((await diag(page)).orders).toEqual({ offer: null, cards: [], prototypes: [] });
});

test('nothing on the offer screen is off screen, covered or clipped', async ({ page }) => {
  await boot(page);
  await toOffer(page);
  // The longest texts of the deck on show.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setOffer([{ id: 'reinforced-bulkheads' }, { id: 'prototype-clearance', prototype: 'rail' }, { id: 'depleted-uranium' }]));
  const viewport = page.viewportSize()!;
  const cards = page.locator('#orders .order');
  // setOffer draws on the next frame: wait for the new cards before measuring them.
  await expect(cards.nth(1)).toHaveAttribute('data-card', 'prototype-clearance');
  for (let i = 0; i < 3; i++) {
    const card = cards.nth(i);
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    expect(box.x, `card ${i} left`).toBeGreaterThanOrEqual(0);
    expect(box.y, `card ${i} top`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `card ${i} right`).toBeLessThanOrEqual(viewport.width + 0.5);
    expect(box.y + box.height, `card ${i} bottom`).toBeLessThanOrEqual(viewport.height + 0.5);
    expect(Math.min(box.width, box.height), `card ${i} is touch sized`).toBeGreaterThanOrEqual(44);
    // The middle of the card is the card, not something on top of it.
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.order')?.getAttribute('data-card') ?? null, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(top, `card ${i} is not covered`).toBe(await card.getAttribute('data-card'));
    for (const part of ['.name', '.effect']) {
      const clipped = await card.locator(part).evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
      expect(clipped, `card ${i} ${part} is whole`).toBe(false);
    }
  }
  await page.screenshot({ path: `artifacts/previews/cards-${test.info().project.name}.png` });
});

test('a Prototype card shows its tower picture and that tower joins the dock after the pick', async ({ page, isMobile }) => {
  await boot(page);
  await toOffer(page);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setOffer([{ id: 'prototype-clearance', prototype: 'rail' }, { id: 'supply-drop' }, { id: 'rapid-feed' }]));
  const card = page.locator('#orders .order').first();
  await expect(card.locator('img')).toHaveAttribute('src', /rail/);
  await expect(card.locator('.effect')).toContainText('Piercer');
  await take(page, 0, isMobile);
  expect((await diag(page)).orders.prototypes).toEqual(['rail']);
  // Six towers now: the dock groups them into division tabs, and the Piercer is a heavy gun.
  await page.locator('#dock .tab', { hasText: /Heavy|HVY/ }).first().evaluate((b) => (b as HTMLButtonElement).click());
  await expect(page.locator('#dock .card[data-kind="rail"]')).toBeVisible();
});

test('a key pressed as the offer opens, or held down, takes nothing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keys are a desktop input');
  await boot(page);
  await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.startStage('mine'); h.jumpToWave(2); });
  // A fresh stage takes keys only once it has settled; let it settle, so only the offer's own grace is under test.
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.wipeWave());
  await page.waitForFunction(() => !!(window.__THREE_GAME_DIAGNOSTICS__ as unknown as Diag).orders.offer);
  // Dispatched in the page, so the key lands in the same breath the offer opens.
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2', bubbles: true })));
  await page.waitForTimeout(600); // long enough for the diagnostics to catch up; an ignored key stays ignored
  expect((await diag(page)).orders.cards, 'a key in the first moment of the offer').toEqual([]);
  await page.waitForTimeout(450);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2', repeat: true, bubbles: true })));
  await page.waitForTimeout(600);
  expect((await diag(page)).orders.cards, 'a held key').toEqual([]);
  await page.keyboard.press('Digit2');
  await expect.poll(async () => (await diag(page)).orders.cards.length).toBe(1);
});

test('an active order shows its effect on hover or tap', async ({ page, isMobile }) => {
  await boot(page);
  await toOffer(page);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setOffer([{ id: 'targeting-uplink' }, { id: 'supply-drop' }, { id: 'rapid-feed' }]));
  await expect(page.locator('#orders .order').first()).toHaveAttribute('data-card', 'targeting-uplink');
  await take(page, 0, isMobile);
  const chip = page.locator('#active-orders .chip').first();
  if (isMobile) await chip.tap(); else await chip.hover();
  await expect.poll(() => chip.evaluate((el) => getComputedStyle(el, '::after').content)).toContain('Every tower reaches 10% farther');
  await expect.poll(() => chip.evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('1');
});

test('every card shows its art loaded (no fallback), and the active orders wear the painted emblems', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the art is the same on every viewport; one pass is enough');
  await boot(page);
  await toOffer(page);
  const ids = Object.keys(CARDS) as CardId[];
  for (let i = 0; i < ids.length; i += 3) {
    const offer = ids.slice(i, i + 3).map((id) => (id === 'prototype-clearance' ? { id, prototype: 'rail' } : { id }));
    await page.evaluate((o) => window.__THREE_GAME_TEST_HOOKS__!.setOffer(o), offer);
    const cards = page.locator('#orders .order');
    await expect(cards.first()).toHaveAttribute('data-card', offer[0].id);
    for (let k = 0; k < offer.length; k++) {
      const img = cards.nth(k).locator('.art img');
      await expect(img, `${offer[k].id} has a picture`).toHaveCount(1);
      await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth), `${offer[k].id} loaded`).toBeGreaterThan(0);
    }
  }
  await take(page, 0, false);
  await expect.poll(() => page.locator('#active-orders .chip img').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});
