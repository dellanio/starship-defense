import { expect, test, type Page } from '@playwright/test';
import { parseSave } from '../src/game/storage.ts';
import { CATALOG_ORDER } from '../src/sim/config.ts';

/**
 * Plan Task C1: the free-play switch "Arsenal: Classic | Catalog". Classic is the default and plays the five classic guns; Catalog deploys with all twenty
 * catalog towers. The choice is kept across a reload inside the same save (key aegis-line:v1), and old saves without it load as Classic.
 */
const press = async (page: Page, selector: string, isMobile: boolean) => { const el = page.locator(selector); if (isMobile) await el.tap(); else await el.click(); };
const visibleCards = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.card[data-kind]')].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none').map((c) => c.dataset.kind!));
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

async function dockKinds(page: Page, isMobile: boolean): Promise<string[]> {
  const tabs = await page.locator('[data-act="division"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.div!));
  // Walls and soldiers have cards in the siege too; only the towers are counted.
  const towers = (kinds: string[]) => kinds.filter((k) => k !== 'wall' && k !== 'soldier');
  if (!tabs.length) return towers(await visibleCards(page));
  const seen = new Set<string>();
  for (const div of tabs) { await press(page, `[data-act="division"][data-div="${div}"]`, isMobile); for (const k of await visibleCards(page)) seen.add(k); }
  return towers([...seen]);
}

test('an old save without the arsenal choice loads as Classic; a damaged value too', () => {
  expect(parseSave({ settings: { mode: 'siege' } }, false).settings.arsenal).toBe('classic');
  expect(parseSave({ settings: { arsenal: 'everything' } }, false).settings.arsenal).toBe('classic');
  expect(parseSave({ settings: { arsenal: 'catalog' } }, false).settings.arsenal).toBe('catalog');
});

for (const mode of ['lane', 'siege'] as const) {
  test(`free play ${mode}: Classic by default, Catalog deploys every catalog tower and survives a reload`, async ({ page, isMobile }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await expect(page.locator('[data-set="arsenal"][data-value="classic"]')).toHaveAttribute('aria-checked', 'true');
    await press(page, `[data-set="mode"][data-value="${mode}"]`, isMobile);
    await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
    await expect.poll(async () => (await diag(page)).screen).toBe('playing');
    expect((await dockKinds(page, isMobile)).sort(), 'classic five').toEqual(['arc', 'cryo', 'nova', 'pulse', 'rail']);

    await page.evaluate(() => (window.__THREE_GAME_TEST_HOOKS__ as unknown as { menu?: () => void }).menu?.());
    await page.reload();
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await press(page, '[data-set="arsenal"][data-value="catalog"]', isMobile);
    await page.reload();
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await expect(page.locator('[data-set="arsenal"][data-value="catalog"]'), 'the choice is kept').toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => Object.keys(localStorage)), 'one save key').toEqual(['aegis-line:v1']);
    await press(page, `[data-set="mode"][data-value="${mode}"]`, isMobile);
    await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
    await expect.poll(async () => (await diag(page)).screen).toBe('playing');
    expect((await dockKinds(page, isMobile)).sort(), 'all twenty').toEqual([...CATALOG_ORDER].sort());
    expect(errors).toEqual([]);
  });
}
