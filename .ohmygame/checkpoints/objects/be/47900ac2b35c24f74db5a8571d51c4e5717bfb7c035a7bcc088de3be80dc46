import { expect, test } from '@playwright/test';
import { TOWERS, TOWER_ORDER, type TowerKind } from '../src/sim/config.ts';
import { SIEGE_WAVES, SOLDIER } from '../src/sim/siege/config.ts';

/**
 * A whole siege campaign on Cadet through real mouse and keyboard input; the only hook used for play
 * is fastForward, which advances time and grants nothing.
 */
const KINDS: TowerKind[] = ['pulse', 'pulse', 'pulse', 'pulse', 'nova', 'nova', 'cryo', 'arc', 'pulse', 'rail', 'arc', 'nova', 'pulse', 'cryo', 'arc', 'rail'];
const SPOTS: Record<string, [number, number][]> = {
  N: [[12, 5], [10, 5], [14, 5], [9, 6], [11, 6]],
  E: [[16, 9], [16, 7], [16, 11], [15, 6], [14, 9]],
  S: [[12, 13], [14, 13], [10, 13], [15, 12], [13, 12]],
  W: [[8, 9], [8, 11], [8, 7], [9, 12], [10, 9]],
};

test('bot holds the siege on Cadet with real input', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'one full campaign is enough');
  test.setTimeout(540_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.locator('[data-set="mode"][data-value="siege"]').click();
  await page.locator('[data-set="difficulty"][data-value="cadet"]').click();
  await page.locator('section[data-screen="menu"] [data-act="start"]').click();
  await page.waitForTimeout(2500);
  const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const screenPoint = (c: number, r: number) => page.evaluate(([a, b]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(a, b), [c, r]);

  let built = 0, strikes = 0, repairs = 0, peak = 0, lives = Infinity, bitten = 0;
  const deadline = Date.now() + 500_000;
  while (Date.now() < deadline) {
    let d = await diag();
    if (d.screen === 'victory' || d.screen === 'defeat') break;
    if (d.screen !== 'playing') { await page.waitForTimeout(100); continue; }
    const repairAll = page.locator('#repair');
    if (await repairAll.isVisible() && await repairAll.isEnabled()) { await page.keyboard.press('KeyE'); repairs++; }
    // Build on the side with the most bugs announced per tower; upgrade once the quota for the wave is met.
    for (let action = 0; action < 5; action++) {
      d = await diag();
      if (d.phase === 'won' || d.phase === 'lost') break;
      const coming = SIEGE_WAVES[Math.min(SIEGE_WAVES.length - 1, d.wave)];
      const taken = new Set(d.towers.map((t) => `${t.col},${t.row}`));
      const standing = new Set(d.structures.filter((s) => s.kind === 'tower').map((s) => `${s.col},${s.row}`));
      if (d.towers.length < Math.min(20, 5 + d.wave * 2)) {
        const kind = KINDS[built % KINDS.length];
        if (d.credits < TOWERS[kind].levels[0].cost) break;
        const need = (side: string) => (coming.filter((g) => g.side === side).reduce((n, g) => n + g.count, 0) + 2)
          / (1 + SPOTS[side].filter(([c, r]) => taken.has(`${c},${r}`)).length);
        const spot = Object.keys(SPOTS).sort((a, b) => need(b) - need(a)).flatMap((side) => SPOTS[side]).find(([c, r]) => !standing.has(`${c},${r}`));
        if (!spot) break;
        await page.keyboard.press(`Digit${TOWER_ORDER.indexOf(kind) + 1}`);
        const p = await screenPoint(...spot);
        await page.mouse.click(p.x, p.y);
        const placed = await expect.poll(async () => (await diag()).towers.length, { timeout: 1500 }).toBeGreaterThan(d.towers.length).then(() => true, () => false);
        const armed = page.locator('.card.on');
        if (await armed.count()) await armed.click();
        // A bug standing next to the spot blocks it for now.
        if (!placed) break;
        built++;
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
    // Men are hired out of what is left once a first line of towers stands.
    if (d.towers.length >= 6 && d.soldiers.length < SOLDIER.max && d.credits >= SOLDIER.cost) {
      await page.keyboard.press('Digit7');
      d = await diag();
    }
    peak = Math.max(peak, d.enemies);
    if (d.phase === 'ready' && d.wave === 0) await page.keyboard.press('Space');
    d = await diag();
    // The artillery goes round the base while something is biting it; otherwise on the first side of a big wave.
    const underAttack = d.lives < lives;
    lives = d.lives;
    if (d.phase === 'running' && d.strikeCooldown === 0 && (underAttack || d.enemies >= 12)) {
      const side = SIEGE_WAVES[d.wave - 1][0].side;
      const target = (underAttack ? [[12, 7], [14, 9], [12, 11], [10, 9]][bitten++ % 4]
        : { N: [12, 2], E: [19, 9], S: [12, 16], W: [5, 9] }[side]) as [number, number];
      await page.keyboard.press('KeyQ');
      const p = await screenPoint(...target);
      await page.mouse.click(p.x, p.y);
      if ((await diag()).strikeCooldown > 0) strikes++;
      else await page.keyboard.press('KeyQ');
    }
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(3));
  }
  const end = await diag();
  const metrics = { screen: end.screen, wave: end.wave, lives: end.lives, score: end.score, kills: end.kills, towers: end.towers.length, soldiers: end.soldiers.length, strikes, repairs, peak, errors };
  console.log('SIEGE-PLAYTEST', JSON.stringify(metrics));
  await info.attach('siege-playtest-metrics', { body: JSON.stringify(metrics, null, 2), contentType: 'application/json' });
  await page.screenshot({ path: 'artifacts/siege/playtest-end.png' });
  expect(errors).toEqual([]);
  expect(end.screen).toBe('victory');
  expect(end.soldiers.length, 'bought with key 7').toBeGreaterThan(1);
});
