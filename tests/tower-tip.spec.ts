import { expect, test, type Page } from '@playwright/test';
import { TOWERS } from '../src/sim/config.ts';

/** User request 2026-12-08: hovering a tower card shows a popup that explains what the tower does. Keyboard focus shows it too. */
async function open(page: Page): Promise<void> {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
  await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.seed(7); h.hideDebugUi(true); });
}
const start = (page: Page, arsenal: string[], mode: 'lane' | 'siege' = 'lane') => page.evaluate(([a, m]) => {
  window.__THREE_GAME_TEST_HOOKS__!.startArsenal(a as string[], m as 'lane' | 'siege');
}, [arsenal, mode] as const);
const tip = (page: Page) => page.locator('#towerTip');

test('hovering a tower card explains the tower: name, what it does, cost and its numbers', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chrome', 'no mouse on a phone');
  await open(page);
  await start(page, ['pulse', 'cryo', 'nova', 'rail', 'flak']);
  await expect(tip(page)).toBeHidden();
  await page.locator('#dock .card[data-kind="rail"]').hover();
  await expect(tip(page)).toBeVisible();
  const spec = TOWERS.rail;
  await expect(tip(page)).toContainText(spec.name);
  await expect(tip(page)).toContainText(spec.role);
  await expect(tip(page)).toContainText(String(spec.levels[0].cost));
  await expect(tip(page)).toContainText(String(spec.levels[0].damage));
  await expect(tip(page)).toContainText('Anti-armor');
  // It sits above the card, inside the screen, and does not cover the card itself.
  const [t, c, vw] = await Promise.all([tip(page).boundingBox(), page.locator('#dock .card[data-kind="rail"]').boundingBox(), page.evaluate(() => innerWidth)]);
  expect(t!.y + t!.height).toBeLessThanOrEqual(c!.y + 1);
  expect(t!.x).toBeGreaterThanOrEqual(0);
  expect(t!.x + t!.width).toBeLessThanOrEqual(vw);
  await page.mouse.move(5, 5);
  await expect(tip(page)).toBeHidden();
});

test('moving to another card swaps the text; the wall card explains itself in a siege', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile-chrome', 'no mouse on a phone');
  await open(page);
  await start(page, ['pulse', 'cryo'], 'siege');
  await page.locator('#dock .card[data-kind="cryo"]').hover();
  await expect(tip(page)).toContainText(TOWERS.cryo.role);
  await page.locator('#dock .card[data-kind="wall"]').hover();
  await expect(tip(page)).toContainText('Wall');
  await expect(tip(page)).not.toContainText(TOWERS.cryo.role);
});

test('keyboard focus on a card shows the popup too', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'keyboard');
  await open(page);
  await start(page, ['pulse', 'cryo']);
  await page.locator('#dock .card[data-kind="pulse"]').focus();
  await expect(tip(page)).toContainText(TOWERS.pulse.name);
  await page.locator('#dock .card[data-kind="pulse"]').blur();
  await expect(tip(page)).toBeHidden();
});
