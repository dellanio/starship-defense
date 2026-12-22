import { expect, test, type Page } from '@playwright/test';

// Performance pass 2026-12-08: the briefing compiles the phase's shaders in the background while the story is read. It must compile the
// shaders play really uses: the scene is drawn into the post buffer, not to the screen. Compiling for the screen built a second, never
// used copy of every lit material (82 programs for phase 7 instead of 54), about two seconds of compile work at every briefing.
test.describe.configure({ timeout: 120_000 });

const programs = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.renderer.programs);
const booted = (page: Page) => page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);

test('the opening scene and the briefing warm-up compile only the shaders play draws with', async ({ page, isMobile }) => {
  // The opening scene is compiled ahead of the first frame the same way (50 programs on desktop; 76 when they were built for the screen).
  await page.goto('/');
  await booted(page);
  const boot = await programs(page);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.startStage('plateau'));
  await page.waitForTimeout(2500);
  const direct = await programs(page);

  // The same phase through the journey and its briefing, on a fresh page (a fresh renderer).
  await page.reload();
  await booted(page);
  const press = async (selector: string) => { const t = page.locator(selector).first(); if (isMobile) await t.tap(); else await t.click(); };
  await press('[data-act="campaign"]');
  await expect(page.locator('section[data-screen="journey"].active')).toHaveCount(1);
  await press('[data-el="journeyList"] [data-phase="7"]');
  await expect(page.locator('section[data-screen="briefing"].active')).toHaveCount(1);
  await page.waitForTimeout(3000);
  await press('section[data-screen="briefing"] [data-act="direct"]');
  await expect.poll(async () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.screen)).toBe('playing');
  await page.waitForTimeout(2500);
  const briefed = await programs(page);
  console.log(`SHADER-WARMUP ${JSON.stringify({ boot, direct, briefed })}`);
  // Budgets about a fifth above today's counts (50, 54, 54 on desktop): a second copy of every lit material would add dozens.
  expect(boot).toBeLessThanOrEqual(62);
  expect(direct).toBeLessThanOrEqual(66);
  expect(briefed).toBeLessThanOrEqual(66);
});
