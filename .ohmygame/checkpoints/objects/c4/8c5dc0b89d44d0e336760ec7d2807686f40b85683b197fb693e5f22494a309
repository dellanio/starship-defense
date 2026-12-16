import { expect, test } from '@playwright/test';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.2, the browser side: the Optical is on the menu, it is bought and placed with the real input in the lane and in the siege,
 * a crowd walks past it, something is drawn and the console stays clean. Whether the stand-in skin looks right is read from the pictures. The pictures are kept in artifacts/previews/.
 */
const ARSENAL = ['pulse', 'cryo', 'optical'];

/** A buildable tile beside the path, found on the same map the page builds. */
function pad(mode: 'lane' | 'siege'): [number, number] {
  const sim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, arsenal: ARSENAL as never })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, arsenal: ARSENAL as never });
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const cx = open.reduce((s, [c]) => s + c, 0) / open.length;
  const cy = open.reduce((s, [, r]) => s + r, 0) / open.length;
  open.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  return open[0];
}

for (const mode of ['lane', 'siege'] as const) {
  test(`the Optical is bought with the real input and stands in the ${mode}`, async ({ page, isMobile }, info) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?debug');
    await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
    await page.waitForFunction(() => [...document.querySelectorAll('.lil-gui button')].some((b) => b.textContent?.includes('+1000 credits')), null, { timeout: 25_000 });
    await page.evaluate(([arsenal, m]) => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__!;
      hooks.seed(7);
      hooks.startArsenal(arsenal as string[], m as 'lane' | 'siege');
      [...document.querySelectorAll<HTMLButtonElement>('.lil-gui button')].find((b) => b.textContent?.includes('+1000 credits'))!.click();
      hooks.hideDebugUi(true);
    }, [ARSENAL, mode]);

    const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
    const card = page.locator('#dock .card[data-kind="optical"]');
    await expect(card, 'the menu offers the Optical').toBeVisible();
    await expect(card, 'with its name').toContainText(/Optical/i);

    if (isMobile) await card.tap(); else await card.click();
    const [col, row] = pad(mode);
    const p = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), [col, row]);
    if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    if (isMobile) await page.locator('#confirm [data-act="confirm"]').tap();
    await expect.poll(async () => (await diag()).towers.map((t) => t.kind), 'the Optical was built').toContain('optical');

    // A crowd walks the road past it.
    await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.spawnBugs('strider', 6, 1e4); h.fastForward(3); });
    await page.waitForTimeout(400);
    const d = await diag();
    expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
    expect(d.enemies, 'the crowd is on the field').toBeGreaterThan(0);
    await page.screenshot({ path: `artifacts/previews/optical-${mode}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
