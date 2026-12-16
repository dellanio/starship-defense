import { expect, test } from '@playwright/test';

/**
 * Terrain on screen (docs/superpowers/plans/2026-12-11-fases-desafio-etapa1.md), on the three viewports: in Echo Canyon a gun is bought with the
 * real input on a marked pad and on a ledge, the open canyon floor refuses it, and the inspector names what the ground does for the gun.
 */
test.describe.configure({ timeout: 90_000 });

const FLOOR: [number, number] = [10, 4], PAD: [number, number] = [8, 5], LEDGE: [number, number] = [7, 6];

test('Echo Canyon: guns stand on the pads and the ledges, never on the canyon floor', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.startStage('canyon'));
  await expect(page.locator('#hint')).toContainText('steel pads');
  const towers = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.towers.map((t) => `${t.col},${t.row}`));
  const card = page.locator('#dock .card[data-kind="pulse"]');
  const tapTile = async ([c, r]: [number, number]) => {
    const p = await page.evaluate(([col, row]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(col, row), [c, r]);
    if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
  };
  const build = async (tile: [number, number]) => {
    // A second press on an armed card would put it away.
    if (!(await card.getAttribute('class'))!.split(' ').includes('on')) { if (isMobile) await card.tap(); else await card.click(); }
    await tapTile(tile);
    if (isMobile && await page.locator('#confirm [data-act="confirm"]').isVisible()) await page.locator('#confirm [data-act="confirm"]').tap();
  };

  await build(FLOOR);
  await page.waitForTimeout(300);
  expect(await towers(), 'the canyon floor takes no gun').toEqual([]);

  await build(PAD);
  await expect.poll(towers, 'a pad takes it').toContain(PAD.join(','));
  await build(LEDGE);
  await expect.poll(towers, 'a ledge takes it').toContain(LEDGE.join(','));

  // The inspector of the gun on the ledge, then of the one on the floor.
  if ((await card.getAttribute('class'))!.split(' ').includes('on')) { if (isMobile) await card.tap(); else await card.click(); }
  await tapTile(LEDGE);
  await expect(page.locator('#inspector')).toContainText('High ground');
  await tapTile(PAD);
  await expect(page.locator('#inspector')).toContainText('Rock blocks it');
  expect(errors).toEqual([]);
});
