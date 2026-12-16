import { expect, test } from '@playwright/test';
import { TOWERS, type TowerKind } from '../src/sim/config.ts';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K3.7, the Kit 3 gate: the four towers Kit 3 brought (the Plasma lance, the Mine seeder, the Combat engineer and the Gunship) are built from their
 * cards in the lane and in the siege, a wave is fought, and the picture is kept for each viewport (artifacts/kit3/). The check is that every tower
 * stands, that the wave moves, that something is drawn and that the console stays clean; whether it looks right is read from the pictures.
 */
const ARSENAL: TowerKind[] = ['plasma', 'mines', 'engineer', 'gunship'];

/** Four buildable tiles in the middle of the board, three apart, found on the same map the page builds, so every tower has a pad of its own. */
function pads(mode: 'lane' | 'siege'): [number, number][] {
  const sim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, arsenal: ARSENAL })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, arsenal: ARSENAL });
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const cx = open.reduce((s, [c]) => s + c, 0) / open.length;
  const cy = open.reduce((s, [, r]) => s + r, 0) / open.length;
  open.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  const chosen: [number, number][] = [];
  for (const t of open) {
    if (chosen.every((u) => Math.max(Math.abs(u[0] - t[0]), Math.abs(u[1] - t[1])) >= 3)) chosen.push(t);
    if (chosen.length === ARSENAL.length) break;
  }
  expect(chosen.length, `${mode}: room for one pad per tower`).toBe(ARSENAL.length);
  return chosen;
}

for (const mode of ['lane', 'siege'] as const) {
  test(`the four towers of Kit 3 stand and fight in the ${mode}`, async ({ page, isMobile }, info) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?debug');
    await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25_000 });
    // The debug panel's "+1000 credits" button is the only way to fund the four towers at once; it loads a moment after the game does.
    await page.waitForFunction(() => [...document.querySelectorAll('.lil-gui button')].some((b) => b.textContent?.includes('+1000 credits')), null, { timeout: 25_000 });
    await page.evaluate(([arsenal, m]) => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__!;
      hooks.seed(7);
      hooks.startArsenal(arsenal as string[], m as 'lane' | 'siege');
      const fund = [...document.querySelectorAll<HTMLButtonElement>('.lil-gui button')].find((b) => b.textContent?.includes('+1000 credits'))!;
      fund.click(); fund.click();
      hooks.hideDebugUi(true);
    }, [ARSENAL, mode]);

    const diag = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
    const tap = async (x: number, y: number) => { if (isMobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    const spots = pads(mode);
    for (const [i, kind] of ARSENAL.entries()) {
      // With more than five towers (never here, but the dock decides) the dock is tabbed by division: bring up the tab that holds this card.
      const tab = page.locator(`[data-act="division"][data-div="${TOWERS[kind].div}"]`);
      if (await tab.count()) { if (isMobile) await tab.tap(); else await tab.click(); }
      const card = page.locator(`#dock .card[data-kind="${kind}"]`);
      await expect(card, `${kind} has a card`).toBeVisible();
      // The tool stays in hand after a purchase when the credits allow another one: picking the card again would put it away.
      if (!(await card.evaluate((el) => el.classList.contains('on')))) { if (isMobile) await card.tap(); else await card.click(); }
      const p = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), spots[i]);
      await tap(p.x, p.y);
      if (isMobile) await page.locator('#confirm [data-act="confirm"]').tap();
      await expect.poll(async () => (await diag()).towers.map((t) => t.kind), `${kind} was built`).toContain(kind);
    }
    expect((await diag()).towers.map((t) => t.kind).sort(), 'all four stand').toEqual([...ARSENAL].sort());

    await page.keyboard.press('Space');
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(4));
    await page.waitForTimeout(400);
    const d = await diag();
    expect(d.enemies + d.kills, 'the wave is on the field or already fighting').toBeGreaterThan(0);
    expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
    await page.screenshot({ path: `artifacts/kit3/${mode}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
