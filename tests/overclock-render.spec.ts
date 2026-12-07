import { expect, test } from '@playwright/test';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.9, the browser side: the Overclock is on the menu, it is bought and placed with the real input in the lane and in the siege, it throws its
 * acid flasks at a crowd, and the inspector shows what it gives (boost, aura) and its acid. In the lane a Sentinel beside it fights too, so the picture shows
 * the rig among the guns (artifacts/previews/).
 */
const ARSENAL = ['pulse', 'cryo', 'overclock'];

/** The buildable tiles of the map the page builds. */
function opens(mode: 'lane' | 'siege'): { sim: Sim | SiegeSim; open: [number, number][] } {
  const sim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, arsenal: ARSENAL as never })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, arsenal: ARSENAL as never });
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  return { sim, open };
}

/** Lane: the pad closest to the road where the crowd will be a few seconds after it spawns, so the guns beside it have bugs in reach. Siege: the pad nearest the middle. */
function pad(mode: 'lane' | 'siege'): [number, number] {
  const { sim, open } = opens(mode);
  if (sim instanceof Sim) {
    const probe = { x: 0, z: 0, dx: 0, dz: 0 };
    sim.map.samplePath(5, probe);
    const gap = ([c, r]: [number, number]) => Math.hypot(sim.map.tileX(c) - probe.x, sim.map.tileZ(r) - probe.z);
    return open.reduce((best, p) => (gap(p) < gap(best) ? p : best));
  }
  const cx = open.reduce((s, [c]) => s + c, 0) / open.length;
  const cy = open.reduce((s, [, r]) => s + r, 0) / open.length;
  return open.reduce((best, [c, r]) => (Math.hypot(c - cx, r - cy) < Math.hypot(best[0] - cx, best[1] - cy) ? [c, r] : best), open[0]);
}

/** The free lane pad nearest this one, for the gun that stands in the rig's aura. */
function nextTo(col: number, row: number): [number, number] {
  const { open } = opens('lane');
  return open.filter(([c, r]) => c !== col || r !== row).reduce((best, p) => (Math.hypot(p[0] - col, p[1] - row) < Math.hypot(best[0] - col, best[1] - row) ? p : best));
}

for (const mode of ['lane', 'siege'] as const) {
  test(`the Overclock is bought with the real input in the ${mode}`, async ({ page, isMobile }, info) => {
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
    const card = page.locator('#dock .card[data-kind="overclock"]');
    await expect(card, 'the menu offers the Overclock').toBeVisible();
    await expect(card, 'with its name').toContainText(/Overclock/i);

    if (isMobile) await card.tap(); else await card.click();
    const [col, row] = pad(mode);
    const p = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), [col, row]);
    if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    if (isMobile) await page.locator('#confirm [data-act="confirm"]').tap();
    await expect.poll(async () => (await diag()).towers.map((t) => t.kind), 'the Overclock was built').toContain('overclock');

    if (mode === 'lane') {
      // A Sentinel on a pad beside it, then a crowd: the gun in its aura and the rig's flasks fight it.
      const near = nextTo(col, row);
      await page.locator('#dock .card[data-kind="pulse"]').click();
      const q = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), near);
      if (isMobile) { await page.touchscreen.tap(q.x, q.y); await page.locator('#confirm [data-act="confirm"]').tap(); } else await page.mouse.click(q.x, q.y);
      await expect.poll(async () => (await diag()).towers.map((t) => t.kind), 'the Sentinel was built').toContain('pulse');
      // Leave build mode on desktop (on a touch screen the confirm already did; Escape there would pause).
      if (!isMobile) await page.keyboard.press('Escape');
      const before = (await diag()).kills;
      await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.spawnBugs('strider', 12, 0.1); h.fastForward(7); h.setPausedForScreenshot(true); });
      await page.waitForTimeout(250);
      expect((await diag()).kills, 'the rig and the gun beside it killed bugs').toBeGreaterThan(before);
    } else {
      await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.spawnBugs('strider', 10, 1e4); h.fastForward(2); });
      await page.waitForTimeout(150);
    }
    // The inspector shows what the rig gives and its acid; it aims on its own, so its target mode stays a gun's.
    const inspector = page.locator('#inspector');
    if (!(await inspector.isVisible())) { if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); }
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText(/Boost/);
    await expect(inspector).toContainText(/Acid/);
    await expect(page.locator('[data-act="target"]')).toBeEnabled();
    const d = await diag();
    expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
    await page.screenshot({ path: `artifacts/previews/overclock-${mode}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
