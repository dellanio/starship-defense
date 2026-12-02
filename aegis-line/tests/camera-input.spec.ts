import { expect, test, type Page } from '@playwright/test';

// The siege camera through real input: base view, taking and returning the camera, holds, body picking.
test.describe.configure({ timeout: 90_000 });

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
const cam = async (page: Page) => (await diag(page)).camera;
/** Position of a tile without touching the camera. */
const at = (page: Page, col: number, row: number) => page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r, true), [col, row]);
const body = (page: Page, col: number, row: number) => page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.bodyToScreen(c, r), [col, row]);

async function boot(page: Page, saved?: object) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  if (saved) await page.addInitScript(([key, value]) => localStorage.setItem(key, value), ['aegis-line:v1', JSON.stringify(saved)]);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  return errors;
}

async function press(page: Page, selector: string, isMobile: boolean) {
  const target = page.locator(selector).first();
  if (isMobile) await target.tap(); else await target.click();
}

async function start(page: Page, isMobile: boolean, mode: 'siege' | 'lane' = 'siege') {
  await press(page, `[data-set="mode"][data-value="${mode}"]`, isMobile);
  await expect.poll(async () => (await diag(page)).mode).toBe(mode);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  // The camera settles out of the menu view before anything is aimed at.
  await page.waitForTimeout(2200);
}

/** One-finger or one-button drag over the middle of the field. */
async function drag(page: Page, isMobile: boolean, dx = 120, dy = 30) {
  const size = page.viewportSize()!;
  const a = { x: size.width / 2, y: size.height * 0.4 }, b = { x: a.x + dx, y: a.y + dy };
  if (!isMobile) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
    return;
  }
  await page.evaluate(([from, to]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
    const box = canvas.getBoundingClientRect();
    const send = (type: string, p: { x: number; y: number }) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: box.left + p.x, clientY: box.top + p.y, bubbles: true,
    }));
    send('pointerdown', from);
    for (let i = 1; i <= 8; i++) send('pointermove', { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 });
    send('pointerup', to);
  }, [a, b]);
}

async function tap(page: Page, isMobile: boolean, p: { x: number; y: number }, times = 1) {
  for (let i = 0; i < times; i++) {
    if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
  }
}

test('a new run starts automatic at the base view', async ({ page, isMobile }) => {
  const errors = await boot(page);
  await start(page, isMobile);
  const camera = await cam(page);
  expect(camera.mode).toBe('auto');
  expect(camera.focus).toBe('base');
  expect(camera.zoom).toBeCloseTo(1, 3);
  await expect(page.locator('#follow')).toBeHidden();
  expect(errors).toEqual([]);
});

test('dragging the field takes the camera and Follow gives it back', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await drag(page, isMobile);
  expect((await cam(page)).mode).toBe('manual');
  await expect(page.locator('#follow')).toBeVisible();
  await press(page, '#follow', isMobile);
  expect((await cam(page)).mode).toBe('auto');
  await expect(page.locator('#follow')).toBeHidden();
  if (!isMobile) {
    await drag(page, false);
    expect((await cam(page)).mode).toBe('manual');
    await page.keyboard.press('KeyR');
    expect((await cam(page)).mode).toBe('auto');
  }
});

test('a crowd at the walls pulls the camera in, and a fresh field returns to the base view', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-swarm'));
  await expect.poll(async () => (await cam(page)).focus, { timeout: 10_000 }).not.toBe('base');
  await expect.poll(async () => (await cam(page)).zoom, { timeout: 6000 }).toBeGreaterThan(1.1);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-start'));
  await expect.poll(async () => (await cam(page)).focus).toBe('base');
  expect((await cam(page)).zoom).toBeCloseTo(1, 2);
});

test('a tool in hand holds the camera while the mouse moves and for three seconds after', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await boot(page);
  await start(page, isMobile);
  await page.keyboard.press('Digit1');
  const size = page.viewportSize()!;
  for (let i = 0; i < 8; i++) { await page.mouse.move(size.width / 2 + i * 6, size.height * 0.4); await page.waitForTimeout(80); }
  expect((await cam(page)).held).toBe(true);
  await page.waitForTimeout(2000);
  expect((await cam(page)).held, 'still inside the three seconds').toBe(true);
  await page.waitForTimeout(1600);
  expect((await cam(page)).held).toBe(false);
  // Empty-handed the window is one second.
  await page.keyboard.press('Escape');
  await page.mouse.move(size.width / 2, size.height * 0.45);
  await page.waitForTimeout(1400);
  expect((await cam(page)).held).toBe(false);
});

test('a strike aim, an open piece panel and a pressed button hold the camera', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a mouse');
  await boot(page);
  await start(page, isMobile);
  // A strike needs a wave in progress.
  await press(page, '.call', isMobile);
  await expect.poll(async () => (await diag(page)).phase).toBe('running');
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(1300);
  expect((await cam(page)).held, 'aiming a strike').toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1300);
  expect((await cam(page)).held).toBe(false);
  const size = page.viewportSize()!;
  await page.mouse.move(size.width / 2, size.height * 0.4);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  expect((await cam(page)).held, 'button down').toBe(true);
  await page.mouse.up();
  await page.waitForTimeout(1300);
  expect((await cam(page)).held).toBe(false);
  // Build a tower, put the tool away and open its panel.
  await page.keyboard.press('Digit1');
  const spot = await at(page, 12, 6);
  await page.mouse.click(spot.x, spot.y);
  await expect.poll(async () => (await diag(page)).towers.length).toBe(1);
  await page.keyboard.press('Escape');
  const hit = await body(page, 12, 6);
  await page.mouse.click(hit.x, hit.y);
  await expect(page.locator('#inspector')).toBeVisible();
  await page.waitForTimeout(1300);
  expect((await cam(page)).held, 'panel open').toBe(true);
});

test('with Auto camera off the camera stays at the base view', async ({ page, isMobile }) => {
  await boot(page, { settings: { autoCamera: false } });
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-swarm'));
  await page.waitForTimeout(3500);
  const camera = await cam(page);
  expect(camera.focus, 'the decision is still made').not.toBe('base');
  expect(camera.zoom).toBeCloseTo(1, 3);
  expect(camera.mode).toBe('auto');
});

test('the Auto camera setting is in Settings and is saved', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await press(page, '[data-act="pause"]', isMobile);
  await press(page, 'section[data-screen="paused"] [data-act="settings"]', isMobile);
  const box = page.locator('[data-check="autoCamera"]');
  await expect(box).toBeChecked();
  await box.uncheck();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('aegis-line:v1')!).settings.autoCamera)).toBe(false);
});

test('tapping the body of a tower selects it; with a tool in hand the same tap builds on the ground', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await press(page, '.card[data-kind="pulse"]', isMobile);
  const spot = await at(page, 12, 6);
  await tap(page, isMobile, spot, isMobile ? 2 : 1);
  await expect.poll(async () => (await diag(page)).towers.length).toBe(1);
  expect((await cam(page)).mode, 'building leaves the camera automatic').toBe('auto');
  // Put the tool away if it is still in hand (a touch deploy puts it away by itself).
  const card = page.locator('.card[data-kind="pulse"]');
  if (/\bon\b/.test((await card.getAttribute('class')) ?? '')) await press(page, '.card[data-kind="pulse"]', isMobile);
  await expect(card).not.toHaveClass(/\bon\b/);
  const hit = await body(page, 12, 6);
  await tap(page, isMobile, hit);
  await expect(page.locator('#inspector')).toBeVisible();
  await press(page, '[data-act="deselect"]', isMobile);
  await expect(page.locator('#inspector')).toBeHidden();
  await press(page, '.card[data-kind="pulse"]', isMobile);
  await tap(page, isMobile, hit, isMobile ? 2 : 1);
  await expect(page.locator('#inspector')).toBeHidden();
  await expect.poll(async () => (await diag(page)).towers.length).toBe(2);
  const towers = (await diag(page)).towers;
  expect(towers.filter((t) => t.col === 12 && t.row === 6).length).toBe(1);
});

test('free camera still works and leaves the camera mode as it was', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await press(page, '#topbar [data-act="freecam"]', isMobile);
  await expect.poll(async () => (await diag(page)).freeCamera).toBe(true);
  await press(page, '#freecam [data-act="freecam"]', isMobile);
  await expect.poll(async () => (await diag(page)).freeCamera).toBe(false);
  expect((await cam(page)).mode).toBe('auto');
});

test('the lane has no Follow button and R still resets the view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a wheel');
  await boot(page);
  await start(page, isMobile, 'lane');
  const size = page.viewportSize()!;
  await page.mouse.move(size.width / 2, size.height * 0.4);
  await page.mouse.wheel(0, -600);
  await expect.poll(async () => (await cam(page)).zoom).toBeGreaterThan(1.2);
  expect((await cam(page)).mode).toBe('auto');
  await expect(page.locator('#follow')).toBeHidden();
  await page.keyboard.press('KeyR');
  expect((await cam(page)).zoom).toBe(1);
});

// Edge alerts. The camera is kept at the base view (Auto camera off) so the trouble stays out of sight.
const alerts = (page: Page) => page.locator('#alerts .alert');

test('a side under heavy pressure that is out of sight shows an arrow with its count', async ({ page, isMobile }) => {
  await boot(page, { settings: { autoCamera: false } });
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-battle'));
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.zoomCamera(2.4));
  await expect.poll(() => alerts(page).count(), { timeout: 20_000 }).toBeGreaterThan(0);
  const size = page.viewportSize()!;
  const insets = await page.evaluate(() => {
    const top = document.querySelector<HTMLElement>('#topbar')!;
    return { top: top.offsetTop + top.offsetHeight };
  });
  for (const node of await alerts(page).all()) {
    const box = (await node.boundingBox())!;
    expect(Number(await node.locator('b').textContent()) >= 8 || (await node.locator('b').textContent()) === 'Queen').toBe(true);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(insets.top - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
});

test('tapping an alert takes the camera there and leaves it manual', async ({ page, isMobile }) => {
  await boot(page, { settings: { autoCamera: false } });
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-battle'));
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.zoomCamera(2.4));
  await expect.poll(() => alerts(page).count(), { timeout: 20_000 }).toBeGreaterThan(0);
  // The arrow rides the edge and shifts with the bugs every frame, so the click is sent to the button itself.
  await alerts(page).first().evaluate((el) => (el as HTMLElement).click());
  await expect.poll(async () => (await cam(page)).mode).toBe('manual');
  // The glide goes to the side's own zoom, 1.8, from the 2.4 the test zoomed to.
  await expect.poll(async () => Math.abs((await cam(page)).zoom - 1.8), { timeout: 4000 }).toBeLessThan(0.15);
});

test('the Queen out of sight shows her name', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the debug panel is a desktop tool');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), ['aegis-line:v1', JSON.stringify({ settings: { autoCamera: false } })]);
  await page.goto('/?debug');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.zoomCamera(2.4));
  await page.getByText('spawn queen').click();
  await expect(page.locator('#alerts [data-alert="queen"]')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('#alerts [data-alert="queen"] b')).toHaveText('Queen');
  expect(errors).toEqual([]);
});

test('alerts do not animate under reduced motion', async ({ page, isMobile }) => {
  await boot(page, { settings: { autoCamera: false } });
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-battle'));
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.zoomCamera(2.4));
  await expect.poll(() => alerts(page).count(), { timeout: 20_000 }).toBeGreaterThan(0);
  expect(await alerts(page).first().evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setReducedMotion(true));
  expect(await alerts(page).first().evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

test('no alert while the camera is following a side that is in view', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-swarm'));
  await expect.poll(async () => (await cam(page)).zoom, { timeout: 10_000 }).toBeGreaterThan(1.3);
  await page.waitForTimeout(1500);
  // The side being followed has no arrow: the arrows left (if any) are for other sides.
  const followed = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!.camera.focus);
  expect(['side', 'invasion', 'queen']).toContain(followed);
  const count = await alerts(page).count();
  expect(count).toBeLessThanOrEqual(3);
});

test('an empty-handed click on open ground does not freeze the camera', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  const spot = await at(page, 12, 6);
  await tap(page, isMobile, spot);
  await page.waitForTimeout(1400);
  expect((await cam(page)).held).toBe(false);
});

test('the camera decision runs at a steady low rate', async ({ page, isMobile }) => {
  await boot(page);
  await start(page, isMobile);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('siege-battle'));
  const before = (await cam(page)).decisions;
  await page.waitForTimeout(1000);
  const made = (await cam(page)).decisions - before;
  expect(made).toBeGreaterThanOrEqual(5);
  expect(made).toBeLessThanOrEqual(16);
});
