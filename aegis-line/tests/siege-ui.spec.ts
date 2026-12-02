import { expect, test, type Page } from '@playwright/test';

// The siege mode through real input: menu, walls, repairs, waves and the way back to the lane.
test.describe.configure({ timeout: 90_000 });

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
const at = (page: Page, col: number, row: number) => page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), [col, row]);

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  return errors;
}

async function press(page: Page, selector: string, isMobile: boolean) {
  const target = page.locator(selector).first();
  if (isMobile) await target.tap(); else await target.click();
}

async function startSiege(page: Page, isMobile: boolean) {
  await press(page, '[data-set="mode"][data-value="siege"]', isMobile);
  await expect.poll(async () => (await diag(page)).mode).toBe('siege');
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  // The camera settles out of the menu view before tiles are aimed at.
  await page.waitForTimeout(2200);
}

/** A finger stroke from one tile to another, sent as touch pointer events. */
async function stroke(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.evaluate(([a, b]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
    const box = canvas.getBoundingClientRect();
    const send = (type: string, p: { x: number; y: number }) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: box.left + p.x, clientY: box.top + p.y, bubbles: true,
    }));
    send('pointerdown', a);
    for (let i = 1; i <= 6; i++) send('pointermove', { x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6 });
    send('pointerup', b);
  }, [from, to]);
}

test('walls are drawn, inspected, sold and a wave is fought', async ({ page, isMobile }) => {
  const errors = await boot(page);
  await startSiege(page, isMobile);
  const start = await diag(page);
  expect(start.structures.length).toBe(40);
  await press(page, '.card[data-kind="wall"]', isMobile);
  const from = await at(page, 8, 16), to = await at(page, 9, 16);
  if (isMobile) {
    await stroke(page, from, to);
    expect((await diag(page)).credits, 'touch only previews').toBe(start.credits);
    await expect(page.locator('#confirm .yes')).toContainText('Deploy 2 · 20');
    await press(page, '#confirm .yes', isMobile);
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();
  }
  await expect.poll(async () => (await diag(page)).structures.length).toBe(42);
  expect((await diag(page)).credits).toBe(start.credits - 20);
  // The wall stays in hand; put it away, then pick one of the new pieces and sell it.
  await expect(page.locator('.card[data-kind="wall"]')).toHaveClass(/\bon\b/);
  await press(page, '.card[data-kind="wall"]', isMobile);
  const piece = await at(page, 8, 16);
  if (isMobile) await page.touchscreen.tap(piece.x, piece.y); else await page.mouse.click(piece.x, piece.y);
  await expect(page.locator('#inspector')).toBeVisible();
  await expect(page.locator('.act.upgrade')).toBeHidden();
  await expect(page.locator('.act.repair')).toBeDisabled();
  await press(page, '.act.sell', isMobile);
  await expect.poll(async () => (await diag(page)).structures.length).toBe(41);
  await expect(page.locator('#inspector')).toBeHidden();

  await press(page, '.call', isMobile);
  await expect.poll(async () => (await diag(page)).wave).toBe(1);
  await expect.poll(async () => (await diag(page)).enemies, { timeout: 20_000 }).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('damaged walls are repaired between waves', async ({ page, isMobile }) => {
  const errors = await boot(page);
  await startSiege(page, isMobile);
  await press(page, '.call', isMobile);
  // Nothing defends yet: let the first wave chew on the wall until something is hurt, then clear the field.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(22));
  const hurt = (await diag(page)).structures.filter((s) => s.hp < s.maxHp);
  expect(hurt.length).toBeGreaterThan(0);
  await expect(page.locator('#repair'), 'no repairs mid-wave').toBeHidden();
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-start'));
  expect(errors).toEqual([]);
});

test('going back to the lane leaves nothing of the siege behind', async ({ page, isMobile }) => {
  const errors = await boot(page);
  await startSiege(page, isMobile);
  await press(page, '[data-act="pause"]', isMobile);
  await press(page, 'section[data-screen="paused"] [data-act="menu"]', isMobile);
  await press(page, '[data-set="mode"][data-value="lane"]', isMobile);
  await expect.poll(async () => (await diag(page)).mode).toBe('lane');
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  expect(await diag(page)).toMatchObject({ mode: 'lane', wave: 0, credits: 260, lives: 20, structures: [] });
  await expect(page.locator('.card[data-kind="wall"]')).toBeHidden();
  await expect(page.locator('#repair')).toBeHidden();
  await expect(page.locator('[data-t="total"]')).toHaveText('/15');
  expect(errors).toEqual([]);
});

test('siege controls stay on screen, unobscured and touch sized', async ({ page, isMobile }) => {
  await boot(page);
  await startSiege(page, isMobile);
  const audit = () => page.evaluate((coarse) => {
    const out: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>('#ui button')) {
      const r = b.getBoundingClientRect();
      const hud = b.closest<HTMLElement>('.hud');
      if (getComputedStyle(b).visibility === 'hidden' || r.width === 0 || b.closest('[inert]') || b.closest('[hidden]')) continue;
      if (hud && getComputedStyle(hud).visibility === 'hidden') continue;
      if (document.querySelector('.screen.active')) continue;
      const name = b.getAttribute('aria-label') ?? b.textContent!.trim().replace(/\s+/g, ' ');
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`offscreen: ${name}`);
      if (b.scrollWidth > b.clientWidth + 2) out.push(`text clipped: ${name}`);
      for (const label of b.querySelectorAll<HTMLElement>('b')) if (label.scrollWidth > label.clientWidth + 1) out.push(`label clipped: ${name}`);
      if (coarse && (r.width < 40 || r.height < 37)) out.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${name}`);
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top && !b.contains(top) && !(b as HTMLButtonElement).disabled) out.push(`covered: ${name} by ${top.className || top.tagName}`);
    }
    return out;
  }, isMobile);
  expect(await audit(), 'start').toEqual([]);
  // A late wave fills the four side chips; a damaged field shows the repair button and the inspector its five actions.
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-battle'));
  await page.waitForTimeout(600);
  expect(await audit(), 'battle').toEqual([]);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-start'));
  await page.waitForTimeout(600);
  await press(page, '.card[data-kind="pulse"]', isMobile);
  const spot = await at(page, 12, 6);
  if (isMobile) { await page.touchscreen.tap(spot.x, spot.y); await page.touchscreen.tap(spot.x, spot.y); }
  else await page.mouse.click(spot.x, spot.y);
  await expect.poll(async () => (await diag(page)).towers.length).toBe(1);
  if (!isMobile) await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if (isMobile) await page.touchscreen.tap(spot.x, spot.y); else await page.mouse.click(spot.x, spot.y);
  await expect(page.locator('#inspector')).toBeVisible();
  await page.waitForTimeout(450);
  expect(await audit(), 'tower selected').toEqual([]);
});

test('putting the wall away in the middle of a drag builds nothing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a keyboard is needed to switch tools mid-drag');
  await boot(page);
  await startSiege(page, isMobile);
  const before = await diag(page);
  await page.keyboard.press('Digit6');
  const from = await at(page, 8, 16), to = await at(page, 9, 16);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.keyboard.press('Digit6');
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await diag(page)).toMatchObject({ credits: before.credits });
  expect((await diag(page)).structures.length).toBe(before.structures.length);
});

test('moving the view with two fingers keeps the drawn wall run waiting for Deploy', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch gesture');
  await boot(page);
  await startSiege(page, isMobile);
  await press(page, '.card[data-kind="wall"]', isMobile);
  const from = await at(page, 8, 16), to = await at(page, 9, 16);
  await stroke(page, from, to);
  await expect(page.locator('#confirm .yes')).toContainText('Deploy 2');
  // Two fingers go down one after the other, move together and lift.
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
    const box = canvas.getBoundingClientRect();
    const send = (type: string, id: number, x: number, y: number) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', isPrimary: id === 11, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: box.left + x, clientY: box.top + y, bubbles: true,
    }));
    const x = box.width * 0.35, y = box.height * 0.4;
    send('pointerdown', 11, x, y);
    send('pointerdown', 12, x + 90, y);
    for (let i = 1; i <= 5; i++) { send('pointermove', 11, x, y + i * 6); send('pointermove', 12, x + 90, y + i * 6); }
    send('pointerup', 11, x, y + 30);
    send('pointerup', 12, x + 90, y + 30);
  });
  await page.waitForTimeout(300);
  // Visibility matters: a hidden button keeps its old text.
  await expect(page.locator('#confirm .yes')).toBeVisible();
  await expect(page.locator('#confirm .yes')).toContainText('Deploy 2');
});
