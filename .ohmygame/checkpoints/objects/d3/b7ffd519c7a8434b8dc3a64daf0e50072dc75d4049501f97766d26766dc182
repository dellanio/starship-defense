import { expect, test } from '@playwright/test';
import { TOWERS, TOWER_ORDER, type TowerKind } from '../src/sim/config.ts';
import { COLS, PATH, ROWS, tileType, tileX, tileZ } from '../src/sim/map.ts';

/**
 * Scripted full campaign. Every decision goes through real mouse and keyboard input;
 * the only hook used for play is fastForward, which advances time and grants nothing.
 */
const PLAN: TowerKind[] = ['pulse', 'pulse', 'cryo', 'nova', 'pulse', 'arc', 'rail', 'nova', 'arc', 'rail'];

const coverage = (c: number, r: number, range: number) =>
  PATH.reduce((sum, p, i) => sum + (i && Math.hypot(p.x - tileX(c), p.z - tileZ(r)) <= range ? p.d - PATH[i - 1].d : 0), 0);

test('bot clears the Commander campaign with real input', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'one full campaign is enough');
  test.setTimeout(540_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.locator('section[data-screen="menu"] [data-act="start"]').click();
  await page.waitForTimeout(2500);
  const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const screenPoint = (c: number, r: number) => page.evaluate(([a, b]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(a, b), [c, r]);

  let built = 0;
  let strikes = 0;
  const waves: { wave: number; lives: number; towers: number }[] = [];
  const deadline = Date.now() + 500_000;
  while (Date.now() < deadline) {
    let d = await diag();
    if (d.screen === 'victory' || d.screen === 'defeat') break;
    if (d.screen !== 'playing') { await page.waitForTimeout(100); continue; }
    for (let action = 0; action < 6; action++) {
      d = await diag();
      // The last wave can end mid-decision (the sim keeps running while the bot clicks).
      if (d.phase === 'won' || d.phase === 'lost') break;
      if (d.towers.length < Math.min(18, 3 + Math.max(1, d.wave))) {
        const kind = PLAN[built % PLAN.length];
        if (d.credits < TOWERS[kind].levels[0].cost) break;
        const taken = new Set(d.towers.map((t) => `${t.col},${t.row}`));
        let best: [number, number] = [0, 0];
        let score = 0;
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
          const type = tileType(c, r);
          if ((type !== 'pad' && type !== 'amp') || taken.has(`${c},${r}`)) continue;
          const s = coverage(c, r, TOWERS[kind].levels[0].range);
          if (s > score) { best = [c, r]; score = s; }
        }
        await page.keyboard.press(`Digit${TOWER_ORDER.indexOf(kind) + 1}`);
        const p = await screenPoint(...best);
        await page.mouse.click(p.x, p.y);
        await expect.poll(async () => (await diag()).towers.length).toBeGreaterThan(d.towers.length);
        built++;
        const armed = page.locator('.card.on');
        if (await armed.count()) await armed.click();
      } else {
        const next = [...d.towers].filter((t) => t.level < 2).sort((a, b) => a.level - b.level)[0];
        if (!next || d.credits < TOWERS[next.kind as TowerKind].levels[next.level + 1].cost) break;
        const p = await screenPoint(next.col, next.row);
        await page.mouse.click(p.x, p.y);
        await expect(page.locator('#inspector')).toBeVisible({ timeout: 5000 });
        await page.keyboard.press('KeyU');
        await page.locator('.act.close').click();
      }
    }
    d = await diag();
    if (d.phase === 'ready' || (await page.locator('.call').isEnabled() && d.enemies === 0)) {
      await page.keyboard.press('Space');
      d = await diag();
      // The last wave can end mid-decision (the sim keeps running while the bot clicks).
      if (d.phase === 'won' || d.phase === 'lost') break;
      waves.push({ wave: d.wave, lives: d.lives, towers: d.towers.length });
    }
    d = await diag();
    if (d.phase === 'running' && d.strikeCooldown === 0 && d.enemies >= 8) {
      await page.keyboard.press('KeyQ');
      const p = await screenPoint(4, 5);
      await page.mouse.click(p.x, p.y);
      if ((await diag()).strikeCooldown > 0) strikes++;
      else await page.keyboard.press('KeyQ');
    }
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(4));
  }
  const end = await diag();
  const metrics = { screen: end.screen, wave: end.wave, lives: end.lives, score: end.score, kills: end.kills, towers: end.towers.length, strikes, waves, errors };
  console.log('PLAYTEST', JSON.stringify(metrics));
  await info.attach('playtest-metrics', { body: JSON.stringify(metrics, null, 2), contentType: 'application/json' });
  await page.screenshot({ path: 'artifacts/playtest-end.png' });
  expect(errors).toEqual([]);
  expect(end.screen).toBe('victory');
});
