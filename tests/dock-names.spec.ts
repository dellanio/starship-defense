import { expect, test, type Page } from '@playwright/test';
import { TOWERS } from '../src/sim/config.ts';

/**
 * Plan Task K1.8 (the Kit 1 gate): every catalog name must be readable whole on a build card. The name plate is one line that clips what does not fit,
 * so the check puts each name on a real card of the real dock (tabbed lane dock of phase 5, tabbed siege dock of phase 4) and asks the browser
 * whether the text overflows its plate, at the three viewports of the suite. A name added by a later kit is covered the moment it is in `TOWERS`.
 */
test.describe.configure({ timeout: 120_000 });

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);

async function clipped(page: Page, names: string[]): Promise<string[]> {
  return page.evaluate((all) => {
    const plate = document.querySelector<HTMLElement>('.card[data-kind] b');
    if (!plate) throw new Error('no build card on the dock');
    const original = plate.textContent;
    const bad: string[] = [];
    for (const name of all) {
      plate.textContent = name;
      if (plate.scrollWidth > plate.clientWidth) bad.push(`${name} (${plate.scrollWidth} > ${plate.clientWidth}px)`);
    }
    plate.textContent = original;
    return bad;
  }, names);
}

for (const [stage, label] of [['grove', 'lane dock of Fungus Grove'], ['mine', 'siege dock of Mine Seven']] as const) {
  test(`every catalog name fits its plate on the ${label}`, async ({ page }, info) => {
    await page.goto('/');
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
    await hooks(page, 'seed', 7);
    await hooks(page, 'startStage', stage);
    await page.waitForTimeout(1200);
    const names = Object.values(TOWERS).map((t) => t.name);
    expect(names.length, 'the whole catalog is checked').toBeGreaterThanOrEqual(9);
    expect(await clipped(page, names), `${info.project.name}: names cut by the plate`).toEqual([]);
  });
}
