import { expect, test, type Page } from '@playwright/test';
import { CATALOG_ORDER, TOWERS, TOWER_ORDER, type Division, type TowerKind } from '../src/sim/config.ts';
import { activeOf, digitKind, dockOf, neighbour, shown } from '../src/ui/arsenal.ts';
import { ICONS } from '../src/ui/icons.ts';

/**
 * Plan Task A9: the build cards come from the stage arsenal. Up to five towers keep today's single row and hotkeys; more towers are grouped
 * into four division tabs (a tab with no tower is hidden) and the digit keys follow the active tab. Twenty cards must fit a phone.
 */

// ---------------------------------------------------------------------------------------------- the layout rules, pure

const K = (...names: string[]) => names as TowerKind[];
const fixture = (names: string[], div: (i: number) => Division) => {
  const table = TOWERS as unknown as Record<string, unknown>;
  names.forEach((n, i) => { table[n] = { ...TOWERS.pulse, name: n, div: div(i) }; });
  return () => names.forEach((n) => { delete table[n]; });
};

test.describe('layout', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'pure rules are platform independent'));

  test('five towers or fewer are one row numbered by arsenal order', () => {
    const dock = dockOf(TOWER_ORDER);
    expect(dock.tabbed).toBe(false);
    expect(shown(dock, TOWER_ORDER, 1)).toEqual(TOWER_ORDER);
    expect(digitKind(dock, TOWER_ORDER, 1, 3)).toBe('arc');
    expect(digitKind(dock, TOWER_ORDER, 1, 5)).toBe('rail');
    expect(digitKind(dock, K('pulse', 'cryo'), 1, 2)).toBe('cryo');
    expect(digitKind(dockOf(K('pulse')), K('pulse'), 1, 2), 'a digit past the last card does nothing').toBeUndefined();
  });

  test('more than five towers group by division, empty divisions drop out and digits follow the active tab', () => {
    const undo = fixture(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6'], (i) => (i < 6 ? 2 : 4));
    try {
      const arsenal = K('a1', 'b1', 'a2', 'b2', 'a3', 'b3', 'a4', 'b4', 'a5', 'b5', 'a6', 'b6');
      const dock = dockOf(arsenal);
      expect(dock.tabbed).toBe(true);
      expect(dock.tabs, 'divisions 1 and 3 have no tower').toEqual([2, 4]);
      expect(shown(dock, arsenal, 2)).toEqual(K('a1', 'a2', 'a3', 'a4', 'a5', 'a6'));
      expect(shown(dock, arsenal, 4)).toEqual(K('b1', 'b2', 'b3', 'b4', 'b5', 'b6'));
      expect(digitKind(dock, arsenal, 2, 1)).toBe('a1');
      expect(digitKind(dock, arsenal, 4, 5)).toBe('b5');
      expect(activeOf(dock, null), 'the first tab with a tower').toBe(2);
      expect(activeOf(dock, 3), 'a remembered tab that vanished falls back').toBe(2);
      expect(activeOf(dock, 4)).toBe(4);
      expect(neighbour(dock, 2, 1)).toBe(4);
      expect(neighbour(dock, 4, 1), 'wraps').toBe(2);
      expect(neighbour(dock, 2, -1)).toBe(4);
    } finally {
      undo();
    }
  });

  test('every tower of the catalog has an icon for its card', () => {
    for (const kind of CATALOG_ORDER) expect(ICONS[kind as keyof typeof ICONS], `${kind} needs an icon in ui/icons.ts`).toBeDefined();
  });
});

// ---------------------------------------------------------------------------------------------- the real dock

async function open(page: Page): Promise<void> {
  await page.goto('/?debug');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
  await page.evaluate(() => {
    const hooks = window.__THREE_GAME_TEST_HOOKS__!;
    hooks.seed(7);
    hooks.hideDebugUi(true);
  });
}
const start = (page: Page, arsenal: string[], mode: 'lane' | 'siege' = 'lane') => page.evaluate(([a, m]) => {
  window.__THREE_GAME_TEST_HOOKS__!.startArsenal(a as string[], m as 'lane' | 'siege');
}, [arsenal, mode] as const);
/** The visible tower cards, as the player reads them: kind and the number on the card. */
const cards = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#dock .card[data-act="build"]')]
  .filter((c) => c.offsetParent !== null && c.dataset.kind !== 'wall')
  .map((c) => ({ kind: c.dataset.kind!, key: c.querySelector('kbd')?.textContent ?? '', on: c.classList.contains('on') })));
/** The kind in hand (the lit card), once the next frame has drawn it. */
const inHand = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>('#dock .card.on')?.dataset.kind);
const tabs = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#dock .tabs [role="tab"]')]
  .filter((t) => t.offsetParent !== null)
  .map((t) => ({ name: t.dataset.div!, selected: t.getAttribute('aria-selected') === 'true' })));

const TWELVE = ['pulse', 'flak', 'disc', 'cryo', 'polymer', 'nova', 'rail', 'mortar', 'vulcan', 'incin', 'tesla', 'extractor'];
/** Names that are not towers of the game yet get a stand-in that copies the Sentinel, so the menu can be proven with the whole catalog. */
const NEEDS_FIXTURE = (names: string[]) => names.filter((n) => !(['pulse', 'cryo', 'arc', 'nova', 'rail'] as string[]).includes(n));

test.describe('dock', () => {
  test('five towers show one row and Digit1-5 as today', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chrome', 'keyboard');
    await open(page);
    await start(page, ['pulse', 'cryo', 'arc', 'nova', 'rail']);
    expect(await tabs(page), 'no tabs for five').toEqual([]);
    expect((await cards(page)).map((c) => `${c.key}:${c.kind}`)).toEqual(['1:pulse', '2:cryo', '3:arc', '4:nova', '5:rail']);
    await page.keyboard.press('Digit4');
    await expect.poll(() => inHand(page)).toBe('nova');
    await page.keyboard.press('Digit4');
    await expect.poll(() => inHand(page), 'the same key puts it back').toBeUndefined();
  });

  test('twelve towers show division tabs and hotkeys follow the active tab', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chrome', 'keyboard');
    await open(page);
    await start(page, TWELVE);
    // Light: pulse flak disc cryo polymer. Heavy: nova rail mortar vulcan. Special: incin tesla. Support: extractor.
    const names = await tabs(page);
    expect(names.map((t) => t.name)).toEqual(['1', '2', '3', '4']);
    expect(names[0].selected).toBe(true);
    expect((await cards(page)).map((c) => `${c.key}:${c.kind}`)).toEqual(['1:pulse', '2:flak', '3:disc', '4:cryo', '5:polymer']);
    await page.keyboard.press('Digit2');
    await expect.poll(() => inHand(page)).toBe('flak');
    await page.keyboard.press('BracketRight');
    await expect.poll(async () => (await tabs(page)).find((t) => t.selected)?.name).toBe('2');
    expect((await cards(page)).map((c) => c.kind)).toEqual(['nova', 'rail', 'mortar', 'vulcan']);
    await page.keyboard.press('Digit2');
    await expect.poll(() => inHand(page), 'Digit2 is the second card of the Heavy tab now').toBe('rail');
    await page.keyboard.press('BracketLeft');
    await page.keyboard.press('BracketLeft');
    await expect.poll(async () => (await tabs(page)).find((t) => t.selected)?.name, 'wraps to the last tab').toBe('4');
    expect((await cards(page)).map((c) => c.kind)).toEqual(['extractor']);
    // The pointer works the same way as the keys.
    await page.locator('#dock .tabs [data-div="3"]').click();
    await expect.poll(async () => (await cards(page)).map((c) => c.kind)).toEqual(['incin', 'tesla']);
  });

  test('cards read the stage arsenal in both modes', async ({ page }) => {
    await open(page);
    for (const mode of ['lane', 'siege'] as const) {
      await start(page, ['pulse', 'rail'], mode);
      expect((await cards(page)).filter((c) => c.kind !== 'soldier').map((c) => c.kind), mode).toEqual(['pulse', 'rail']);
      expect(await tabs(page), mode).toEqual([]);
    }
    await start(page, ['cryo'], 'siege');
    expect((await cards(page)).filter((c) => c.kind !== 'soldier').map((c) => c.kind)).toEqual(['cryo']);
  });

  test('final review: on a landscape phone (844x390) the division tabs are 44 px touch targets and no card shows a clipped name', async ({ page }) => {
    await open(page);
    const twenty = [...CATALOG_ORDER.map(String)];
    await page.setViewportSize({ width: 844, height: 390 });
    for (const mode of ['lane', 'siege'] as const) {
      await start(page, twenty, mode);
      await page.waitForTimeout(450);
      const view = await page.evaluate(() => ({
        tabs: [...document.querySelectorAll<HTMLElement>('#dock .tabs button')].filter((b) => b.offsetParent !== null)
          .map((b) => { const r = b.getBoundingClientRect(); return { div: b.dataset.div, w: r.width, h: r.height }; }),
        names: [...document.querySelectorAll<HTMLElement>('#console .card')].filter((c) => c.offsetParent !== null).map((c) => {
          const b = c.querySelector('b');
          if (!b || getComputedStyle(b).display === 'none') return null;
          const cr = c.getBoundingClientRect(), br = b.getBoundingClientRect();
          return { kind: c.dataset.kind, top: br.top - cr.top, bottom: cr.bottom - br.bottom, overflow: b.scrollHeight - b.clientHeight };
        }).filter((x) => x !== null),
      }));
      expect(view.tabs.length, mode).toBeGreaterThan(1);
      for (const t of view.tabs) expect(Math.min(t.w, t.h), `${mode} tab ${t.div} is too small to tap`).toBeGreaterThanOrEqual(43.5);
      for (const n of view.names) {
        expect(n!.top, `${mode} ${n!.kind}: name clipped at the top`).toBeGreaterThanOrEqual(0);
        expect(n!.overflow, `${mode} ${n!.kind}: name cut`).toBeLessThanOrEqual(1);
      }
    }
  });

  test('no horizontal overflow at 390x844 and 844x390 with twenty cards', async ({ page }) => {
    await open(page);
    const twenty = [...CATALOG_ORDER.map(String), ...Array.from({ length: 20 }, (_, i) => `fx${i}`)].slice(0, 20);
    expect(NEEDS_FIXTURE(twenty).length).toBeGreaterThan(0);
    for (const [w, h] of [[390, 844], [844, 390]] as const) {
      await page.setViewportSize({ width: w, height: h });
      for (const mode of ['lane', 'siege'] as const) {
        await start(page, twenty, mode);
        await page.waitForTimeout(450); // The HUD slides into place.
        const where = `${w}x${h} ${mode}`;
        const view = await page.evaluate(() => ({
          page: document.documentElement.scrollWidth - innerWidth,
          out: [...document.querySelectorAll<HTMLElement>('#console button, #dock .tabs button')]
            .filter((b) => b.offsetParent !== null)
            .map((b) => { const r = b.getBoundingClientRect(); return { name: b.dataset.kind ?? b.dataset.div ?? b.className, left: r.left, right: r.right - innerWidth, bottom: r.bottom - innerHeight, w: r.width, h: r.height }; }),
        }));
        expect(view.page, `${where}: the page scrolls sideways`).toBeLessThanOrEqual(1);
        expect(view.out.length, where).toBeGreaterThan(6);
        for (const b of view.out.filter((x) => !(w > h) && x.name !== 'soldier')) {
          expect(Math.min(b.w, b.h), `${where} ${b.name} is too small to tap`).toBeGreaterThanOrEqual(43.5);
        }
        // A scrolling row may extend past its box, but nothing may stick out of the screen: the cards that show are inside it.
        const hidden = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#console > *')].filter((e) => e.offsetParent !== null).map((e) => {
          const r = e.getBoundingClientRect();
          return { id: e.id || e.className, right: r.right - innerWidth, bottom: r.bottom - innerHeight };
        }));
        for (const part of hidden) {
          expect(part.right, `${where} ${part.id} past the right edge`).toBeLessThanOrEqual(1);
          expect(part.bottom, `${where} ${part.id} past the bottom edge`).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
