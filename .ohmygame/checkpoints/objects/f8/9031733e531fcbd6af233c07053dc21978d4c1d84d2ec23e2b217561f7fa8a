import { expect, test } from '@playwright/test';
import { Sim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K2.3, the browser side: the Mortar is bought with the real input, selected, and aimed with the pointer. With a mouse a click on the ground sets the
 * reticle (the same spot again clears it); on a phone a plain tap on the ground still deselects and a long press sets it. The Target button hands the gun back to auto.
 * The pictures are kept in artifacts/previews/.
 */
const ARSENAL = ['pulse', 'mortar'];

/** Buildable tiles beside the path, found on the same map the page builds: the first for the gun, two more to aim at. */
function pads(mode: 'lane' | 'siege'): [number, number][] {
  const sim = mode === 'lane'
    ? new Sim('commander', 1, { ...FREE_LANE_STAGE, arsenal: ARSENAL as never })
    : new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, arsenal: ARSENAL as never });
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const cx = open.reduce((s, [c]) => s + c, 0) / open.length;
  const cy = open.reduce((s, [, r]) => s + r, 0) / open.length;
  open.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  const first = open[0];
  const away = (lo: number, hi: number, not?: [number, number]) => open.find(([c, r]) => {
    const d = Math.hypot(c - first[0], r - first[1]);
    return d >= lo && d <= hi && (!not || Math.hypot(c - not[0], r - not[1]) >= 2);
  })!;
  const second = away(3, 4.5);
  const third = away(3, 5, second);
  return [first, second, third];
}

for (const mode of ['lane', 'siege'] as const) {
  test(`the Mortar is bought, selected and aimed with the real input in the ${mode}`, async ({ page, isMobile }, info) => {
    test.setTimeout(120_000);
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
    const aim = async () => (await diag()).towers.find((t) => t.kind === 'mortar')?.aim ?? null;
    const screen = (c: number, r: number) => page.evaluate(([col, row]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(col, row), [c, r]);
    const tapAt = async (p: { x: number; y: number }) => { if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); };
    const inspector = page.locator('#inspector');
    const target = page.locator('#inspector [data-act="target"]');
    const [home, spotA, spotB] = pads(mode);

    const card = page.locator('#dock .card[data-kind="mortar"]');
    await expect(card, 'the menu offers the Mortar').toBeVisible();
    await expect(card, 'with its name').toContainText(/Mortar/i);
    if (isMobile) await card.tap(); else await card.click();
    await tapAt(await screen(...home));
    if (isMobile) await page.locator('#confirm [data-act="confirm"]').tap();
    await expect.poll(async () => (await diag()).towers.map((t) => t.kind), 'the Mortar was built').toContain('mortar');
    expect(await aim(), 'a new Mortar fires on auto').toBeNull();

    // Select it: the inspector names it and says how to aim.
    await tapAt(await screen(...home));
    await expect(inspector, 'the Mortar is selected').toBeVisible();
    await expect(inspector).toContainText(/Mortar/i);
    await expect(inspector, 'it says how to aim').toContainText(isMobile ? /hold the ground to aim/i : /click the ground to aim/i);
    await expect(target, 'on auto the Target button has nothing to hand back').toBeDisabled();

    const cdp = isMobile ? await page.context().newCDPSession(page) : null;
    /** A finger resting on the ground for longer than the hold time. */
    const press = async (p: { x: number; y: number }) => {
      await cdp!.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
      await page.waitForTimeout(650);
      await cdp!.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    if (isMobile) {
      // A plain tap on empty ground lets go of the gun, as it always did, and sets no reticle.
      await tapAt(await screen(...spotA));
      await expect(inspector, 'a plain tap on the ground deselects').toBeHidden();
      expect(await aim(), 'and sets no reticle').toBeNull();
      await tapAt(await screen(...home));
      await expect(inspector).toBeVisible();
      await press(await screen(...spotA));
    } else {
      await tapAt(await screen(...spotA));
    }
    await expect.poll(aim, 'the ground under the pointer is now the reticle').not.toBeNull();
    await expect(inspector, 'the gun stays selected while it is aimed').toBeVisible();
    await expect(target, 'the Target button shows the reticle').toContainText(/Reticle/);
    await expect(target).toBeEnabled();
    const first = (await aim())!;

    // Aiming somewhere else moves it.
    if (isMobile) await press(await screen(...spotB)); else await tapAt(await screen(...spotB));
    await expect.poll(async () => { const a = await aim(); return a ? Math.hypot(a.x - first.x, a.z - first.z) : 0; }, 'a second spot moves the reticle').toBeGreaterThan(1);

    // The same spot again clears it; aiming once more and pressing Target also clears it.
    if (isMobile) await press(await screen(...spotB)); else await tapAt(await screen(...spotB));
    await expect.poll(aim, 'the same spot again hands the gun back to auto').toBeNull();
    if (isMobile) await press(await screen(...spotB)); else await tapAt(await screen(...spotB));
    await expect.poll(aim).not.toBeNull();
    if (isMobile) await target.tap(); else await target.click();
    await expect.poll(aim, 'the Target button hands the gun back to auto').toBeNull();
    await expect(inspector).toContainText(isMobile ? /hold the ground to aim/i : /click the ground to aim/i);

    // Aim, let a crowd walk in, and keep the picture.
    if (isMobile) await press(await screen(...spotA)); else await tapAt(await screen(...spotA));
    await expect.poll(aim).not.toBeNull();
    await page.evaluate(() => { const h = window.__THREE_GAME_TEST_HOOKS__!; h.spawnBugs('strider', 8, 1e4); h.fastForward(2); });
    await page.waitForTimeout(400);
    const d = await diag();
    expect(d.renderer.triangles, 'something is drawn').toBeGreaterThan(1000);
    expect(d.enemies, 'the crowd is on the field').toBeGreaterThan(0);
    await page.screenshot({ path: `artifacts/previews/mortar-${mode}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
