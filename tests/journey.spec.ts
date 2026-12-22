import { expect, test, type Page } from '@playwright/test';
import { play } from '../scripts/bots.ts';
import { playSiege } from '../scripts/siege-bot.ts';
import { PHASES } from '../src/game/campaign.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';

/**
 * Plan Task C2, the journey bot: the whole campaign in order. In the simulation the expert (the kit lane player, the siege defence plan) wins
 * phases 1 to 10 one after the other on Cadet (on Commander the expert is meant to lose some runs since the retune of 2026-12-12, so the
 * unbroken walk is checked where winning is the rule); in the browser the same order is walked through the real screens (journey, briefing, Deploy,
 * result, Next) with real clicks or taps, the result of each run handed over by the finish hook, and the progress read back after a reload at
 * every step. The last win leads to the closing of the campaign.
 */
test.describe.configure({ timeout: 600_000 });

test('the expert bot wins the ten phases in order on Cadet', () => {
  test.skip(test.info().project.name !== 'desktop-chrome', 'rules are platform independent');
  for (const p of PHASES) {
    const won = p.mode === 'lane'
      ? play('cadet', 'expert', 1, p.stage as LaneStage).won
      : playSiege('cadet', 'defence', 1, { stage: p.stage as SiegeStage }).won;
    expect(won, `phase ${p.n}, ${p.name}`).toBe(true);
  }
});

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
const hook = (page: Page, name: string, ...args: unknown[]) => page.evaluate(([n, a]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...x: unknown[]) => unknown>)[n as string](...(a as unknown[])), [name, args]);
const press = async (page: Page, selector: string, isMobile: boolean) => { const t = page.locator(selector).first(); if (isMobile) await t.tap(); else await t.click(); };
const screenActive = (page: Page, name: string) => expect(page.locator(`section[data-screen="${name}"].active`)).toHaveCount(1);
const node = (page: Page, n: number) => page.locator(`[data-el="journeyList"] [data-phase="${n}"]`);

test('the journey through the screens: phases 1-10 in order, the progress kept across a reload after every win, then the closing', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  for (const p of PHASES) {
    await press(page, '[data-act="campaign"]', isMobile);
    await screenActive(page, 'journey');
    await expect(node(page, p.n), `phase ${p.n} is open`).toHaveAttribute('data-state', 'open');
    if (p.n < 10) await expect(node(page, p.n + 1)).toHaveAttribute('data-state', 'open');
    await press(page, `[data-el="journeyList"] [data-phase="${p.n}"]`, isMobile);
    await screenActive(page, 'briefing');
    await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText(p.name);
    await press(page, 'section[data-screen="briefing"] [data-act="direct"]', isMobile);
    await expect.poll(async () => (await diag(page)).screen).toBe('playing');
    const d = await diag(page);
    expect(d.campaign).toBe(p.n);
    expect(d.mode).toBe(p.mode);
    await hook(page, 'finishRun', true, 0.9);
    await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('victory');
    if (p.n === 10) break;
    // The win is saved at once: a reload brings back the menu with the next phase open.
    await page.reload();
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  }
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await expect(page.locator('section[data-screen="closing"] h2')).toHaveText('The nest is sealed');
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await press(page, '[data-act="campaign"]', isMobile);
  await screenActive(page, 'journey');
  for (const p of PHASES) await expect(node(page, p.n), `phase ${p.n} keeps its medal`).not.toHaveAttribute('data-medal', '0');
  expect(errors).toEqual([]);
});
