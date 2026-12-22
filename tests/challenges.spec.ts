import { expect, test, type Page } from '@playwright/test';
import { FLAWLESS, PHASES, challengesMet, challengesOf, newRunLog, noteEvent, recordChallenges, watchRun, type ChallengeProgress, type RunLog } from '../src/game/campaign.ts';
import { parseSave } from '../src/game/storage.ts';
import { Sim } from '../src/sim/sim.ts';
import type { LaneStage } from '../src/sim/stage.ts';

/**
 * Stage 4 of docs/superpowers/specs/2026-12-11-fases-desafio-design.md: two optional challenges per phase, the shared one (no integrity lost)
 * and the phase's own. They count on Commander and Ace, are kept in the save under a field old saves do not have, and show in the briefing,
 * on the journey and on the result.
 */
const run = (over: Partial<RunLog> = {}): RunLog => ({ ...newRunLog(), lives: 20, maxLives: 20, ...over });
const phase = (n: number) => PHASES[n - 1];

test.describe('rules', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

  test('every phase has two challenges with a name and one line of text, the shared one first', () => {
    for (const p of PHASES) {
      const [a, b] = challengesOf(p);
      expect(challengesOf(p)).toHaveLength(2);
      expect(a).toBe(FLAWLESS);
      expect(b.id).toBe('own');
      for (const c of [a, b]) { expect(c.name.length, p.id).toBeGreaterThan(3); expect(c.text.length, p.id).toBeLessThanOrEqual(70); }
    }
    expect(new Set(PHASES.map((p) => p.challenge.name)).size, 'ten different challenges').toBe(10);
  });

  test('Untouched asks for every point of integrity; a defeat and a Cadet win meet nothing', () => {
    expect(challengesMet(phase(1), 'commander', true, run())).toEqual(['flawless', 'own']);
    expect(challengesMet(phase(1), 'ace', true, run({ lives: 19 }))).toEqual(['own']);
    expect(challengesMet(phase(1), 'commander', false, run())).toEqual([]);
    expect(challengesMet(phase(1), 'cadet', true, run())).toEqual([]);
  });

  test('each phase judges its own challenge on what the run did', () => {
    const own = (n: number, over: Partial<RunLog>) => challengesMet(phase(n), 'commander', true, run({ lives: 1, ...over })).includes('own');
    expect(own(1, { peakTowers: 8 })).toBe(true);
    expect(own(1, { peakTowers: 9 })).toBe(false);
    expect(own(2, { outpostHurt: true })).toBe(false);
    expect(own(3, { kinds: ['pulse', 'rail'] })).toBe(true);
    expect(own(3, { kinds: ['pulse', 'nova'] })).toBe(false);
    expect(own(3, { kinds: ['mortar'] })).toBe(false);
    expect(own(4, { walls: 1 })).toBe(false);
    expect(own(5, { peakTowers: 12 })).toBe(true);
    expect(own(5, { peakTowers: 13 })).toBe(false);
    expect(own(6, { soldiersLost: 1 })).toBe(false);
    expect(own(7, { kinds: ['gunship'] })).toBe(false);
    expect(own(8, { saved: 3 })).toBe(false);
    expect(own(8, { saved: 4 })).toBe(true);
    expect(own(9, { kinds: ['mines'] })).toBe(false);
    expect(own(10, { strikes: 1 })).toBe(false);
    for (const n of [2, 4, 6, 9, 10]) expect(own(n, {}), `phase ${n} with a clean run`).toBe(true);
  });

  test('the run log reads the field: towers at their peak, kinds ever built, strikes and walls from the events', () => {
    const sim = new Sim('commander', 1, phase(1).stage as LaneStage);
    const log = newRunLog();
    sim.credits = 5000;
    const pads: [number, number][] = [];
    for (let r = 0; r < 12 && pads.length < 3; r++) for (let c = 0; c < 18 && pads.length < 3; c++) if (sim.canBuild(c, r)) pads.push([c, r]);
    const first = sim.place('pulse', ...pads[0])!;
    sim.place('rail', ...pads[1]);
    watchRun(log, sim);
    sim.sell(first.id);
    sim.place('cryo', ...pads[2]);
    watchRun(log, sim);
    expect(log.peakTowers).toBe(2);
    expect([...log.kinds].sort()).toEqual(['cryo', 'pulse', 'rail']);
    expect(log).toMatchObject({ lives: sim.maxLives, maxLives: sim.maxLives });
    noteEvent(log, { type: 'strikeMark', x: 0, z: 0 });
    noteEvent(log, { type: 'wall', op: 'place', x: 0, z: 0 });
    noteEvent(log, { type: 'wall', op: 'repair', x: 0, z: 0 });
    noteEvent(log, { type: 'soldier', op: 'down', x: 0, z: 0 });
    noteEvent(log, { type: 'soldier', op: 'hire', x: 0, z: 0 });
    expect(log).toMatchObject({ strikes: 1, walls: 1, soldiersLost: 1 });
  });

  test('the save keeps the challenges met; an old save loads with none and a damaged field is dropped', () => {
    const done: ChallengeProgress = {};
    recordChallenges(done, phase(3), ['own']);
    expect(done).toEqual({ 'phase-3:own': true });
    expect(parseSave({ campaign: { 'phase-1:commander': 2 } }, false).challenges).toEqual({});
    expect(parseSave(JSON.parse(JSON.stringify({ challenges: done })), false).challenges).toEqual(done);
    expect(parseSave({ challenges: { 'phase-3:own': 1, 'phase-2:flawless': true, 'x:own': true, 'phase-1:other': true } }, false).challenges).toEqual({ 'phase-2:flawless': true });
    expect(parseSave({ challenges: 'nope' }, false).challenges).toEqual({});
  });
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
/** Menu, journey, briefing of phase 1, straight to the front: a real campaign run. */
async function deployPhase1(page: Page) {
  await page.locator('[data-act="campaign"]').first().click();
  await page.locator('[data-el="journeyList"] [data-phase="1"]').click();
  await page.locator('section[data-screen="briefing"] [data-act="direct"]').click();
  await expect.poll(() => screen(page)).toBe('playing');
  await page.waitForTimeout(1200);
}
const screen = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.screen);

test('a clean Commander win ticks both challenges on the result, in the save, on the journey and in the briefing', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await deployPhase1(page);
  await hooks(page, 'finishRun', true, 1);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toBe('victory');
  const list = page.locator('[data-el="challenges-victory"]');
  await expect(list).toBeVisible();
  await expect(list.locator('li[data-met="true"]')).toHaveCount(2);
  await expect(list).toContainText('Untouched');
  await expect(list).toContainText('Short line');
  expect(await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.challenges)).toEqual({ met: ['flawless', 'own'], saved: ['phase-1:flawless', 'phase-1:own'] });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('aegis-line:v1')!).challenges)).toEqual({ 'phase-1:flawless': true, 'phase-1:own': true });
  await page.locator('section[data-screen="victory"] [data-act="journey"]').click();
  await expect(page.locator('.node[data-phase="1"]')).toHaveAttribute('data-challenges', '2');
  await expect(page.locator('.node[data-phase="1"] s.lit')).toHaveCount(2);
  await expect(page.locator('.node[data-phase="2"]')).toHaveAttribute('data-challenges', '0');
  await page.locator('.node[data-phase="1"]').click();
  await expect(page.locator('[data-el="briefChallenges"] li[data-met="true"]')).toHaveCount(2);
  // The list fits the panel: nothing is cut on a phone.
  const fits = await page.locator('[data-el="briefChallenges"]').evaluate((el) => { const m = el.closest('.modal')!.getBoundingClientRect(), r = el.getBoundingClientRect(); return r.left >= m.left && r.right <= m.right + 1 && el.scrollWidth <= el.clientWidth + 1; });
  expect(fits).toBe(true);
  await page.locator('section[data-screen="briefing"] [data-act="journey"]').click();
  await page.locator('.node[data-phase="2"]').click();
  await expect(page.locator('[data-el="briefChallenges"] li[data-challenge]')).toHaveCount(2);
  await expect(page.locator('[data-el="briefChallenges"] li[data-met="true"]')).toHaveCount(0);
  await expect(page.locator('[data-el="briefChallenges"]')).toContainText('water pump');
  expect(errors).toEqual([]);
});

test('a win that lost integrity keeps only the phase challenge, and a Cadet win shows no list', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await deployPhase1(page);
  await hooks(page, 'finishRun', true, 0.6);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toBe('victory');
  await expect(page.locator('[data-el="challenges-victory"] li[data-met="true"]')).toHaveCount(1);
  await expect(page.locator('[data-el="challenges-victory"] li[data-challenge="flawless"]')).toHaveAttribute('data-met', 'false');
  expect((await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.challenges)).saved).toEqual(['phase-1:own']);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('aegis-line:v1')!); s.settings.difficulty = 'cadet'; s.challenges = {}; localStorage.setItem('aegis-line:v1', JSON.stringify(s)); });
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await deployPhase1(page);
  await hooks(page, 'finishRun', true, 1);
  await expect.poll(() => screen(page), { timeout: 10_000 }).toBe('victory');
  await expect(page.locator('[data-el="challenges-victory"]')).toBeHidden();
  expect((await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.challenges)).saved).toEqual([]);
});
