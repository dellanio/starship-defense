import { expect, test } from '@playwright/test';

/** Smoke test for the production build: RELEASE_URL=http://127.0.0.1:4188/ npx playwright test release */
const url = process.env.RELEASE_URL;

test('production build boots, plays and ships no debug surface', async ({ page, isMobile }, info) => {
  test.skip(!url, 'set RELEASE_URL to test a built preview');
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${url}?debug`);
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  expect(await page.evaluate(() => typeof window.__THREE_GAME_TEST_HOOKS__)).toBe('undefined');
  await expect(page.locator('.lil-gui')).toHaveCount(0);
  const start = page.locator('section[data-screen="menu"] [data-act="start"]');
  if (isMobile) await start.tap(); else await start.click();
  const call = page.locator('.call');
  if (isMobile) await call.tap(); else await call.click();
  await expect.poll(() => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.enemies)).toBeGreaterThan(0);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `artifacts/release-${info.project.name}.png` });
  expect(problems).toEqual([]);
});
