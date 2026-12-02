import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function boot(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
}

const press = async (page: Page, selector: string, touch: boolean) => {
  if (touch) await page.locator(selector).tap();
  else await page.locator(selector).click();
};

/** Clicks or taps a board tile at its projected screen position. */
async function tile(page: Page, col: number, row: number, touch: boolean): Promise<void> {
  const p = await page.evaluate(([c, r]) => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(c, r), [col, row]);
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

/** The menu camera eases into the tactical view; wait until projections stop moving. */
async function settle(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(async () => {
    const a = window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(0, 0);
    await new Promise((r) => setTimeout(r, 120));
    const b = window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(0, 0);
    return Math.hypot(a.x - b.x, a.y - b.y);
  }), { timeout: 15_000 }).toBeLessThan(0.5);
}

async function build(page: Page, kind: string, col: number, row: number, touch: boolean): Promise<void> {
  const before = (await diag(page)).towers.length;
  const card = `.card[data-kind="${kind}"]`;
  if ((await page.locator(card).getAttribute('aria-pressed')) !== 'true') {
    if (await page.locator('#inspector').isVisible()) await press(page, '.act.close', touch);
    await press(page, card, touch);
  }
  await tile(page, col, row, touch);
  if (touch) await press(page, '#confirm .yes', touch);
  await expect.poll(async () => (await diag(page)).towers.length).toBe(before + 1);
}

test('renders a nonblank canvas behind the menu', async ({ page }) => {
  const errors = collectErrors(page);
  await boot(page);
  await expect(page.getByRole('button', { name: 'Deploy', exact: true })).toBeVisible();
  const png = PNG.sync.read(await page.screenshot());
  const buckets = new Set<number>();
  for (let i = 0; i < png.data.length; i += 4 * 997) buckets.add(((png.data[i] >> 4) << 8) | ((png.data[i + 1] >> 4) << 4) | (png.data[i + 2] >> 4));
  expect(buckets.size).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('plays the core loop through real input: build, wave, kill, upgrade, sell, pause', async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await boot(page);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await settle(page);
  expect(await diag(page)).toMatchObject({ screen: 'playing', wave: 0, credits: 260, lives: 20 });

  // The lane itself is not buildable.
  await press(page, '.card[data-kind="pulse"]', isMobile);
  await tile(page, 4, 5, isMobile);
  expect((await diag(page)).towers).toHaveLength(0);

  await build(page, 'pulse', 3, 3, isMobile);
  await build(page, 'pulse', 3, 4, isMobile);
  await build(page, 'cryo', 5, 7, isMobile);
  expect((await diag(page)).credits).toBe(30);

  await press(page, '.call', isMobile);
  await expect.poll(async () => (await diag(page)).wave).toBe(1);
  await press(page, '[data-act="speed"]', isMobile);
  await press(page, '[data-act="speed"]', isMobile);
  await expect.poll(async () => (await diag(page)).kills, { timeout: 40_000 }).toBeGreaterThanOrEqual(8);
  await expect.poll(async () => (await diag(page)).credits).toBeGreaterThanOrEqual(80);
  expect((await diag(page)).lives).toBe(20);

  if (await page.locator('.card.on').count()) await press(page, '.card.on', isMobile);
  await tile(page, 3, 3, isMobile);
  await expect(page.locator('#inspector')).toBeVisible();
  await press(page, '.act.upgrade', isMobile);
  await expect.poll(async () => (await diag(page)).towers.find((t) => t.col === 3 && t.row === 3)?.level).toBe(1);
  await press(page, '[data-act="target"]', isMobile);
  await expect.poll(async () => (await diag(page)).towers.find((t) => t.col === 3 && t.row === 3)?.mode).toBe('strong');
  const credits = (await diag(page)).credits;
  await press(page, '.act.sell', isMobile);
  await expect.poll(async () => (await diag(page)).towers.length).toBe(2);
  expect((await diag(page)).credits).toBeGreaterThan(credits);

  // Second wave, then the orbital strike.
  await press(page, '.call', isMobile);
  await expect.poll(async () => (await diag(page)).enemies).toBeGreaterThan(0);
  await press(page, '#strike', isMobile);
  await tile(page, 4, 4, isMobile);
  await expect.poll(async () => (await diag(page)).strikeCooldown).toBeGreaterThan(30);

  await press(page, '[data-act="pause"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('paused');
  const frozen = await diag(page);
  await page.waitForTimeout(700);
  expect((await diag(page)).kills).toBe(frozen.kills);
  await press(page, 'section[data-screen="paused"] .primary', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  expect(errors).toEqual([]);
});

test('an undefended core falls, then retry restores a fresh run', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  const errors = collectErrors(page);
  await boot(page);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await press(page, '.call', isMobile);
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.fastForward(40));
    if ((await diag(page)).phase === 'lost') break;
  }
  await expect.poll(async () => (await diag(page)).screen, { timeout: 15_000 }).toBe('defeat');
  await expect(page.locator('section[data-screen="defeat"] .summary')).toContainText('Breaches');
  await press(page, 'section[data-screen="defeat"] .primary', isMobile);
  expect(await diag(page)).toMatchObject({ screen: 'playing', wave: 0, lives: 20, credits: 260, kills: 0 });
  expect(errors).toEqual([]);
});

test('settings persist and every screen is reachable', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await boot(page);
  await press(page, '[data-set="difficulty"][data-value="ace"]', isMobile);
  await press(page, '[data-act="help"] >> visible=true', isMobile);
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
  await press(page, 'section[data-screen="help"] .primary', isMobile);
  await press(page, 'section[data-screen="menu"] [data-act="settings"]', isMobile);
  await press(page, '[data-check="shake"]', isMobile);
  await press(page, 'section[data-screen="settings"] .primary', isMobile);
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await expect(page.locator('[data-value="ace"]')).toHaveClass(/on/);
  await expect(page.locator('[data-check="shake"]')).not.toBeChecked();
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  expect(await diag(page)).toMatchObject({ lives: 15, credits: 260 });
  expect(errors).toEqual([]);
});

test('HUD controls stay on screen, unobscured and touch sized', async ({ page, isMobile }) => {
  await boot(page);
  for (const state of ['start', 'active-play', 'tower-selected', 'building', 'paused', 'victory', 'defeat', 'menu']) {
    await page.evaluate((s) => window.__THREE_GAME_TEST_HOOKS__!.setState(s), state);
    await page.waitForTimeout(450);
    const problems = await page.evaluate((coarse) => {
      const out: string[] = [];
      for (const b of document.querySelectorAll<HTMLElement>('#ui button')) {
        const style = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        if (style.visibility === 'hidden' || r.width === 0 || b.closest('[inert]') || b.closest('[hidden]')) continue;
        const modal = document.querySelector('.screen.active');
        if (modal && !modal.contains(b)) continue;
        const hud = b.closest<HTMLElement>('.hud');
        if (hud && getComputedStyle(hud).visibility === 'hidden') continue;
        const name = b.getAttribute('aria-label') ?? b.textContent!.trim().replace(/\s+/g, ' ');
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`offscreen: ${name}`);
        if (b.scrollWidth > b.clientWidth + 2) out.push(`text clipped: ${name}`);
        if (coarse && (r.width < 40 || r.height < 37)) out.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${name}`);
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (top && !b.contains(top) && !(b as HTMLButtonElement).disabled) out.push(`covered: ${name} by ${top.className || top.tagName}`);
      }
      return out;
    }, isMobile);
    expect(problems, state).toEqual([]);
  }
});

test('stays within render budgets in the stress state', async ({ page, isMobile }, info) => {
  await boot(page);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.setState('stress'));
  await page.waitForTimeout(3500);
  const d = await diag(page);
  info.annotations.push({ type: 'metrics', description: JSON.stringify({ renderer: d.renderer, frameMs: d.frameMs, canvas: d.canvas, quality: d.quality }) });
  console.log(info.project.name, JSON.stringify({ renderer: d.renderer, frameMs: d.frameMs, dpr: d.canvas.dpr, quality: d.quality, enemies: d.enemies }));
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 750_000);
  expect(d.renderer.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
});

test('free camera orbits the live battle, can freeze it, and returns to the tactical view', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  const errors = collectErrors(page);
  await boot(page);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await settle(page);
  await press(page, '.card[data-kind="pulse"]', isMobile);
  await press(page, '.call', isMobile);
  const where = () => page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.tileToScreen(3, 3));
  const tactical = await where();

  await press(page, '#topbar [data-act="freecam"]', isMobile);
  await expect.poll(async () => (await diag(page)).freeCamera).toBe(true);
  await expect(page.locator('#console')).toBeHidden();
  await expect(page.locator('#topbar')).toBeHidden();
  await expect(page.locator('#freecam')).toBeVisible();

  // The battle carries on while looking around.
  const time = (await diag(page)).simTime;
  await expect.poll(async () => (await diag(page)).simTime).toBeGreaterThan(time + 0.5);

  // Dragging orbits; it never builds, even with a tower armed beforehand.
  const view = page.viewportSize()!;
  const cx = view.width / 2, cy = view.height / 2;
  const before = await where();
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 140, cy + 30, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Math.hypot((await where()).x - before.x, (await where()).y - before.y)).toBeGreaterThan(20);
  await tile(page, 3, 3, isMobile);
  expect((await diag(page)).towers).toHaveLength(0);

  await press(page, '[data-act="freeze"]', isMobile);
  await page.waitForTimeout(150);
  const held = (await diag(page)).simTime;
  await page.waitForTimeout(500);
  expect((await diag(page)).simTime).toBe(held);
  await press(page, '[data-act="freeze"]', isMobile);
  await expect.poll(async () => (await diag(page)).simTime).toBeGreaterThan(held);

  const problems = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#freecam button')].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.width < 40 || r.height < 37 || b.scrollWidth > b.clientWidth + 2;
  }).map((b) => b.textContent!.trim()));
  expect(problems).toEqual([]);

  await press(page, '[data-act="freeze"]', isMobile);
  await press(page, '#freecam [data-act="freecam"]', isMobile);
  await expect.poll(async () => (await diag(page)).freeCamera).toBe(false);
  await expect(page.locator('#console')).toBeVisible();
  await expect.poll(async () => Math.hypot((await where()).x - tactical.x, (await where()).y - tactical.y)).toBeLessThan(2);
  const resumed = (await diag(page)).simTime;
  await expect.poll(async () => (await diag(page)).simTime).toBeGreaterThan(resumed);
  expect(errors).toEqual([]);
});

test('free camera keyboard: C toggles, P freezes, Escape leaves without pausing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard only');
  await boot(page);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', false);
  await page.keyboard.press('c');
  await expect.poll(async () => (await diag(page)).freeCamera).toBe(true);
  await page.keyboard.press('p');
  await expect(page.locator('#freecam [data-act="freeze"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await diag(page)).screen).toBe('playing');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await diag(page)).freeCamera).toBe(false);
  expect((await diag(page)).screen).toBe('playing');
});
