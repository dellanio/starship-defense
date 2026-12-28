import { arsenalFor } from '../src/sim/stage.ts';
import { expect, test, type Page } from '@playwright/test';

// The campaign through real input: menu, journey, briefing, a phase, its result, saved progress, and free play untouched.
test.describe.configure({ timeout: 120_000 });

const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
const hook = (page: Page, name: string, ...args: unknown[]) => page.evaluate(([n, a]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...x: unknown[]) => unknown>)[n as string](...(a as unknown[])), [name, args]);

async function boot(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  return errors;
}

async function press(page: Page, selector: string, isMobile: boolean) {
  const target = page.locator(selector).first();
  if (isMobile) await target.tap(); else await target.click();
}

const screenActive = (page: Page, name: string) => expect(page.locator(`section[data-screen="${name}"].active`)).toHaveCount(1);
const node = (page: Page, n: number) => page.locator(`[data-el="journeyList"] [data-phase="${n}"]`);
const visibleCards = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.card[data-kind]')].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none').map((c) => c.dataset.kind));

/** Every tower card of the dock, across the division tabs when there are any (walls and soldiers left out), sorted. */
async function arsenalCards(page: Page, isMobile: boolean): Promise<string[]> {
  const tabs = await page.locator('[data-act="division"]').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.div)));
  const seen = new Set<string>();
  if (!tabs.length) for (const k of await visibleCards(page)) seen.add(String(k));
  for (const div of tabs) {
    await press(page, `[data-act="division"][data-div="${div}"]`, isMobile);
    await expect(page.locator(`[data-act="division"][data-div="${div}"]`)).toHaveAttribute('aria-selected', 'true');
    for (const k of await visibleCards(page)) seen.add(String(k));
  }
  seen.delete('wall'); seen.delete('soldier');
  return [...seen].sort();
}
const sorted = (list: readonly string[]) => [...list].sort();

async function openPhase(page: Page, n: number, isMobile: boolean) {
  await press(page, '[data-act="campaign"]', isMobile);
  await screenActive(page, 'journey');
  await press(page, `[data-el="journeyList"] [data-phase="${n}"]`, isMobile);
  await screenActive(page, 'briefing');
}

/** Straight to the front: the phase itself, without its way in. */
async function deploy(page: Page, isMobile: boolean) {
  await press(page, 'section[data-screen="briefing"] [data-act="direct"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  await page.waitForTimeout(1800);
}

async function winPhase(page: Page, integrity: number) {
  await hook(page, 'finishRun', true, integrity);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('victory');
}

test('the menu offers Campaign first and keeps Lane and Siege as free play', async ({ page, isMobile }) => {
  const errors = await boot(page);
  const campaign = page.locator('section[data-screen="menu"] [data-act="campaign"]');
  await expect(campaign).toBeVisible();
  await expect(campaign).toHaveClass(/primary/);
  await expect(page.locator('section[data-screen="menu"] [data-act="start"]')).toBeVisible();
  await expect(page.locator('[data-set="mode"][data-value="lane"]')).toBeVisible();
  await expect(page.locator('[data-set="mode"][data-value="siege"]')).toBeVisible();
  // A free run still has the whole arsenal and today's camera.
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  const d = await diag(page);
  expect(d.campaign).toBe(0);
  expect(d.look).toBe('aurora');
  expect(await visibleCards(page)).toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(errors).toEqual([]);
});

test('the journey shows ten phases in four acts, all open, and any of them can be picked', async ({ page, isMobile }) => {
  await boot(page);
  await press(page, '[data-act="campaign"]', isMobile);
  await screenActive(page, 'journey');
  await expect(page.locator('[data-el="journeyList"] [data-phase]')).toHaveCount(10);
  await expect(page.locator('[data-el="journeyList"] h3')).toHaveCount(4);
  // Plan 2026-12-08-arsenal-aberto: every map is open from a fresh save.
  for (let n = 1; n <= 10; n++) { await expect(node(page, n)).toHaveAttribute('data-state', 'open'); await expect(node(page, n)).toBeEnabled(); }
  await press(page, '[data-el="journeyList"] [data-phase="7"]', isMobile);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"]')).toContainText('Ice Plateau');
});

test('a phase opens a briefing with its story and the scenery of the stage behind it', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await expect(page.locator('[data-el="story"] p')).toHaveCount(3);
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Aurora Road');
  await expect(page.locator('section[data-screen="briefing"] [data-act="direct"]')).toBeVisible();
  expect((await diag(page)).look).toBe('aurora');
  await press(page, 'section[data-screen="briefing"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
});

test('phase 1 starts with the ten basic towers, the strike, and the stage\'s own economy', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(1);
  expect(d.mode).toBe('lane');
  expect(await arsenalCards(page, isMobile)).toEqual(sorted(arsenalFor(1)));
  await expect(page.locator('#strike')).toBeVisible();
  expect(d.credits).toBe(260);
  expect(d.lives).toBe(20);
  // The menu is the arsenal: a tower the stage does not offer yet has no card.
  await expect(page.locator('.card[data-kind="drone"]')).toHaveCount(0);
  await expect(page.locator('.card[data-kind="gunship"]')).toHaveCount(0);
  expect((await diag(page)).towers).toEqual([]);
});

test('the lane campaign camera is low and straight, shows the whole field and never follows', async ({ page, isMobile }) => {
  await boot(page);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  await page.waitForTimeout(2200);
  const free = (await diag(page)).camera;
  await press(page, '[data-act="pause"]', isMobile);
  await press(page, 'section[data-screen="paused"] [data-act="menu"]', isMobile);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  const camera = (await diag(page)).camera;
  expect(camera.elevation).toBeCloseTo((38 * Math.PI) / 180, 3);
  expect(free.elevation).toBeGreaterThan(0.9);
  // The field is about as large as in free play (a little larger on a tall screen) (size is the inverse of the distance).
  // The campaign dock holds up to 20 cards, so on a short landscape screen the board may shrink a little to stay clear of it.
  const ratio = free.distance / camera.distance;
  expect(ratio).toBeGreaterThan(0.86);
  expect(ratio).toBeLessThan(1.2);
  await expect(page.locator('#follow')).toBeHidden();
  // The four corners of the board are inside the area the HUD leaves free.
  const inside = await page.evaluate(() => {
    const top = document.querySelector<HTMLElement>('#topbar')!, box = document.querySelector<HTMLElement>('#console')!;
    const wide = box.offsetLeft > innerWidth / 2;
    const area = { left: 0, top: top.offsetTop + top.offsetHeight - 2, right: wide ? box.offsetLeft : innerWidth, bottom: wide ? innerHeight : box.offsetTop + 2 };
    const h = window.__THREE_GAME_TEST_HOOKS__!;
    return [[0, 0], [17, 0], [0, 10], [17, 10]].map(([c, r]) => { const p = h.tileToScreen(c, r, true); return p.x >= area.left && p.x <= area.right && p.y >= area.top && p.y <= area.bottom; });
  });
  expect(inside).toEqual([true, true, true, true]);
});

test('winning shows the medal and the right buttons; progress keeps the best medal and survives a reload', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await expect(page.locator('[data-el="stars-victory"] .lit')).toHaveCount(3);
  await expect(page.locator('section[data-screen="victory"] [data-act="next"]')).toBeVisible();
  await expect(page.locator('section[data-screen="victory"] [data-act="journey"]')).toBeVisible();
  await expect(page.locator('section[data-screen="victory"] [data-act="restart"]')).toBeVisible();
  await expect(page.locator('section[data-screen="victory"] [data-act="menu"]')).toBeHidden();
  // A weaker win later does not lower the medal on the journey.
  await press(page, 'section[data-screen="victory"] [data-act="restart"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  await winPhase(page, 0.6);
  await expect(page.locator('[data-el="stars-victory"] .lit')).toHaveCount(2);
  await press(page, 'section[data-screen="victory"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 1)).toHaveAttribute('data-medal', '3');
  await expect(node(page, 2)).toHaveAttribute('data-state', 'open');
  await page.reload();
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await press(page, '[data-act="campaign"]', isMobile);
  await expect(node(page, 1)).toHaveAttribute('data-medal', '3');
  await expect(node(page, 2)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 3)).toHaveAttribute('data-state', 'open');
});

test('a defeat offers Retry and the Journey, never Next phase', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await expect(page.locator('section[data-screen="defeat"] [data-act="restart"]')).toBeVisible();
  await expect(page.locator('section[data-screen="defeat"] [data-act="journey"]')).toBeVisible();
  await expect(page.locator('section[data-screen="defeat"] [data-act="next"]')).toBeHidden();
  await press(page, 'section[data-screen="defeat"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 2)).toHaveAttribute('data-state', 'open');
});

test('phase 2 is a siege on the salt flats: wall and repair, no soldiers, two burrows, the siege camera', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Salt Flats');
  expect((await diag(page)).look).toBe('salt');
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(2);
  expect(d.mode).toBe('siege');
  expect(d.look).toBe('salt');
  expect(d.field.burrows).toBe(2);
  expect(d.soldiers).toEqual([]);
  expect(await arsenalCards(page, isMobile)).toEqual(sorted(arsenalFor(2)));
  await expect(page.locator('.card[data-kind="wall"]')).toHaveCount(1);
  expect(d.camera.mode).toBe('auto');
  if (!isMobile) {
    await page.keyboard.press('Digit7');
    expect((await diag(page)).soldiers).toEqual([]);
  }
});

test('replaying phase 1 after phase 2 uses phase 1\'s own stage', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await deploy(page, isMobile);
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="journey"]', isMobile);
  await press(page, '[data-el="journeyList"] [data-phase="1"]', isMobile);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(1);
  expect(d.mode).toBe('lane');
  expect(d.look).toBe('aurora');
  expect(await arsenalCards(page, isMobile)).toEqual(sorted(arsenalFor(1)));
});

test('leaving to the menu and starting a free run leaves nothing of the campaign', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await deploy(page, isMobile);
  await press(page, '[data-act="pause"]', isMobile);
  await press(page, 'section[data-screen="paused"] [data-act="menu"]', isMobile);
  await press(page, '[data-set="mode"][data-value="siege"]', isMobile);
  await press(page, 'section[data-screen="menu"] [data-act="start"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  const d = await diag(page);
  expect(d.campaign).toBe(0);
  expect(d.look).toBe('aurora');
  expect(d.field.burrows).toBe(4);
  expect(d.soldiers.length).toBe(1);
  expect(await visibleCards(page)).toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail', 'wall', 'soldier']);
});

test('a win is kept even if the player pauses and leaves before the result appears', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs the keyboard');
  await boot(page);
  await openPhase(page, 1, false);
  await deploy(page, false);
  await hook(page, 'finishRun', true, 0.9);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await diag(page)).screen).toBe('paused');
  await press(page, 'section[data-screen="paused"] [data-act="menu"]', false);
  await press(page, '[data-act="campaign"]', false);
  await expect(node(page, 2)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 1)).toHaveAttribute('data-medal', '3');
});

test('a stage field is built once, not on every briefing, deploy and restart', async ({ page, isMobile }) => {
  await boot(page);
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  // Phase 1 has its own ground now (marked pads and hills), so it builds its field like every other phase: once.
  expect((await diag(page)).stageBuilds, 'phase 1 builds its field once').toBe(1);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'briefing');
  await deploy(page, isMobile);
  const built = (await diag(page)).stageBuilds;
  expect(built).toBe(2);
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="restart"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  expect((await diag(page)).stageBuilds).toBe(2);
});

/** Plays phases 1 and 2 to a win and opens the briefing of phase 3. */
async function reachCanyon(page: Page, isMobile: boolean) {
  await openPhase(page, 1, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 3)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 3)).toBeEnabled();
  await press(page, '[data-el="journeyList"] [data-phase="2"]', isMobile);
  await screenActive(page, 'briefing');
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="journey"]', isMobile);
  await expect(node(page, 3)).toHaveAttribute('data-state', 'open');
  await press(page, '[data-el="journeyList"] [data-phase="3"]', isMobile);
  await screenActive(page, 'briefing');
}

test('phase 3 opens after phase 2, in the canyon, with the Sentinel and the Cryo and the low straight camera', async ({ page, isMobile }) => {
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Echo Canyon');
  expect((await diag(page)).look).toBe('canyon');
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(3);
  expect(d.mode).toBe('lane');
  expect(d.look).toBe('canyon');
  expect(d.field.landmark).toBe('bridge');
  expect(await arsenalCards(page, isMobile)).toEqual(sorted(arsenalFor(3)));
  await expect(page.locator('#strike')).toBeVisible();
  expect(d.camera.elevation).toBeCloseTo((38 * Math.PI) / 180, 3);
  expect(d.camera.mode).toBe('auto');
  await expect(page.locator('#follow')).toBeHidden();
  // The Furnace, the Engineer, the Minelayer and the Gunship come with phase 4.
  await expect(page.locator('.card[data-kind="plasma"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Ram arrives with wave 7, announced, and its bar shows', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  expect((await diag(page)).boss).toBeNull();
  await expect(page.locator('#boss')).toBeHidden();
  await hook(page, 'jumpToWave', 7);
  await expect(page.getByText('Ram inbound')).toBeVisible();
  await expect.poll(async () => (await diag(page)).boss, { timeout: 40_000 }).not.toBeNull();
  await expect(page.locator('#boss')).toBeVisible();
  await expect(page.locator('#boss label')).toHaveText('Ram');
  expect(errors).toEqual([]);
});

/** Next after the last phase of an act: its closing, then the journey, where the phase that opens the next act is picked. */
async function throughClosing(page: Page, isMobile: boolean, title: string, next: number): Promise<void> {
  await screenActive(page, 'closing');
  await expect(page.locator('section[data-screen="closing"] h2')).toHaveText(title);
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await press(page, `[data-el="journeyList"] [data-phase="${next}"]`, isMobile);
}

test('winning phase 3 leads to the Act I closing, always skippable; a defeat or another phase never shows it', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  // A defeat offers no way forward at all.
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await expect(page.locator('section[data-screen="defeat"] [data-act="next"]')).toBeHidden();
  await press(page, 'section[data-screen="defeat"] [data-act="restart"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  await winPhase(page, 0.9);
  await expect(page.locator('section[data-screen="victory"] [data-act="next"]')).toBeVisible();
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await expect(page.locator('section[data-screen="closing"] h2')).toHaveText('The canyon goes quiet');
  await expect(page.locator('section[data-screen="closing"] [data-el="ending"] p')).toHaveCount(1);
  await expect(page.locator('section[data-screen="closing"] [data-act="continue"]')).toBeVisible();
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 3)).toHaveAttribute('data-medal', '3');
  await expect(node(page, 4)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 4)).toBeEnabled();
  await expect(node(page, 5)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 5)).toBeEnabled();
  // Every win of phase 3 shows it again, and Escape skips it.
  await press(page, '[data-el="journeyList"] [data-phase="3"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  if (!isMobile) {
    await page.keyboard.press('Escape');
    await screenActive(page, 'journey');
  }
  expect(errors).toEqual([]);
});

test('phase 4 opens only after phase 3 is won, a siege in the mine: two shafts, no soldiers, the Artillery, the Flak and the Polymer', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  // Back on the journey, phase 4 is closed while phase 3 has not been won.
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 4)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 4)).toBeEnabled();
  await press(page, '[data-el="journeyList"] [data-phase="3"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 4)).toHaveAttribute('data-state', 'open');
  await press(page, '[data-el="journeyList"] [data-phase="4"]', isMobile);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Mine Seven');
  await expect(page.locator('[data-el="story"] p')).toHaveCount(3);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(4);
  expect(d.mode).toBe('siege');
  expect(d.field.burrows).toBe(2);
  expect(d.soldiers).toEqual([]);
  expect(await arsenalCards(page, isMobile)).toEqual(sorted(arsenalFor(4)));
  expect(errors).toEqual([]);
});

test('phase 5 opens only after phase 4 is won, a lane on a long serpentine trail: the Sniper, the Disc and the Extractor join the arsenal', async ({ page, isMobile }) => {
  test.setTimeout(200_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  // Phase 5 is closed while phase 4 has not been won.
  await expect(node(page, 5)).toHaveAttribute('data-state', 'open');
  await expect(node(page, 5)).toBeEnabled();
  await press(page, '[data-el="journeyList"] [data-phase="4"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  // The victory screen of phase 4 offers the next phase, which is now open.
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Fungus Grove');
  await expect(page.locator('[data-el="story"] p')).toHaveCount(3);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(5);
  expect(d.mode).toBe('lane');
  expect(d.look).toBe('grove');
  expect(d.fieldPath, 'the long trail').toBeGreaterThan(45);
  // From phase 4 on the whole arsenal: the dock groups the twenty towers in division tabs, each on exactly one tab.
  expect(await arsenalCards(page, isMobile)).toEqual(sorted(arsenalFor(5)));
  expect(errors).toEqual([]);
});

test('phase 6 opens only after phase 5 is won, a siege in the marsh: three burrows, the squad, the Optical and the Mortar', async ({ page, isMobile }) => {
  test.setTimeout(260_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await press(page, '[data-el="journeyList"] [data-phase="4"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'briefing');
  await deploy(page, isMobile);
  // Phase 6 is closed while phase 5 has not been won.
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 6)).toHaveAttribute('data-state', 'open');
  await press(page, '[data-el="journeyList"] [data-phase="5"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await throughClosing(page, isMobile, 'The floor holds', 6);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Acid Marsh');
  await expect(page.locator('[data-el="story"] p')).toHaveCount(3);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(6);
  expect(d.mode).toBe('siege');
  expect(d.field.burrows).toBe(3);
  expect(d.soldiers.length, 'a soldier comes with the base').toBeGreaterThan(0);
  const seen = await arsenalCards(page, isMobile);
  for (const k of ['optical', 'mortar', 'rail', 'disc', 'extractor', 'pulse']) expect(seen, k).toContain(k);
  expect(errors).toEqual([]);
});

test('phase 7 opens only after phase 6 is won, a lane on the ice plateau: two roads, the Tesla, the Vulcan and the Incinerator', async ({ page, isMobile }) => {
  test.setTimeout(320_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await press(page, '[data-el="journeyList"] [data-phase="4"]', isMobile);
  for (const next of [5, 6]) {
    await deploy(page, isMobile);
    await winPhase(page, 0.9);
    await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
    if (next === 6) await throughClosing(page, isMobile, 'The floor holds', 6);
    await screenActive(page, 'briefing');
    expect((await diag(page)).screen, `briefing of phase ${next}`).toBe('briefing');
  }
  await deploy(page, isMobile);
  // Phase 7 is closed while phase 6 has not been won.
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 7)).toHaveAttribute('data-state', 'open');
  await press(page, '[data-el="journeyList"] [data-phase="6"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Ice Plateau');
  await expect(page.locator('[data-el="story"] p')).toHaveCount(3);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(7);
  expect(d.mode).toBe('lane');
  const seen = await arsenalCards(page, isMobile);
  for (const k of ['tesla', 'vulcan', 'incin', 'optical', 'mortar', 'extractor']) expect(seen, k).toContain(k);
  expect(seen, 'from phase 4 on the whole arsenal').toEqual(sorted(arsenalFor(7)));
  expect(errors).toEqual([]);
});

test('phase 8 opens only after phase 7 is won, a siege in the fallen city: four burrows, the Drone, the Radar and the Overclock', async ({ page, isMobile }) => {
  test.setTimeout(360_000);
  const errors = await boot(page);
  await reachCanyon(page, isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'closing');
  await press(page, 'section[data-screen="closing"] [data-act="continue"]', isMobile);
  await screenActive(page, 'journey');
  await press(page, '[data-el="journeyList"] [data-phase="4"]', isMobile);
  for (const next of [5, 6, 7]) {
    await deploy(page, isMobile);
    await winPhase(page, 0.9);
    await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
    if (next === 6) await throughClosing(page, isMobile, 'The floor holds', 6);
    await screenActive(page, 'briefing');
    expect((await diag(page)).screen, `briefing of phase ${next}`).toBe('briefing');
  }
  await deploy(page, isMobile);
  // Phase 8 is closed while phase 7 has not been won.
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="journey"]', isMobile);
  await screenActive(page, 'journey');
  await expect(node(page, 8)).toHaveAttribute('data-state', 'open');
  await press(page, '[data-el="journeyList"] [data-phase="7"]', isMobile);
  await deploy(page, isMobile);
  await winPhase(page, 0.9);
  await press(page, 'section[data-screen="victory"] [data-act="next"]', isMobile);
  await screenActive(page, 'briefing');
  await expect(page.locator('section[data-screen="briefing"] h2')).toHaveText('Fallen City');
  await expect(page.locator('[data-el="story"] p')).toHaveCount(3);
  await deploy(page, isMobile);
  const d = await diag(page);
  expect(d.campaign).toBe(8);
  expect(d.mode).toBe('siege');
  expect(d.field.burrows).toBe(4);
  const seen = await arsenalCards(page, isMobile);
  for (const k of ['drone', 'radar', 'overclock', 'tesla', 'optical', 'extractor']) expect(seen, k).toContain(k);
  expect(seen, 'from phase 4 on the whole arsenal').toEqual(sorted(arsenalFor(8)));
  expect(errors).toEqual([]);
});

test('Deploy starts on the way in: a won sector leads on with its credits, only the phase itself gives the medal, and its points buy skills', async ({ page, isMobile }) => {
  const errors = await boot(page);
  await openPhase(page, 1, isMobile);
  await expect(page.locator('[data-t="briefWay"]')).toHaveText('Way in: Colony Gate');
  await press(page, 'section[data-screen="briefing"] [data-act="deploy"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  let d = await diag(page);
  expect([d.campaign, d.sector, d.look, d.mode]).toEqual([1, 0, 'city', 'lane']);
  await hook(page, 'finishRun', true, 1);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('advance');
  await expect(page.locator('[data-el="advSummary"]')).toContainText('Credits forward');
  await expect(page.locator('[data-t="advNext"]')).toHaveText('Next: Aurora Road');
  // Nothing is recorded yet: a sector is not the phase.
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('aegis-line:v1') ?? '{}').campaign ?? {}))).toEqual([]);
  // The skills open from here and lead back here.
  await press(page, 'section[data-screen="advance"] [data-act="skills"]', isMobile);
  await screenActive(page, 'skills');
  await expect(page.locator('[data-skill]')).toHaveCount(12);
  await press(page, 'section[data-screen="skills"] [data-act="skillsBack"]', isMobile);
  await screenActive(page, 'advance');
  await press(page, 'section[data-screen="advance"] [data-act="advance"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  d = await diag(page);
  expect([d.sector, d.look]).toEqual([1, 'aurora']);
  const forward = d.credits;
  // A defeat here is retried here, with the same credits in hand.
  await hook(page, 'finishRun', false, 0);
  await expect.poll(async () => (await diag(page)).screen, { timeout: 60_000 }).toBe('defeat');
  await press(page, 'section[data-screen="defeat"] [data-act="restart"]', isMobile);
  await expect.poll(async () => (await diag(page)).screen).toBe('playing');
  d = await diag(page);
  expect([d.sector, d.credits]).toEqual([1, forward]);
  await winPhase(page, 1);
  await press(page, 'section[data-screen="victory"] [data-act="journey"]', isMobile);
  await expect(node(page, 1)).toHaveAttribute('data-medal', '3');
  // Three marks and two challenges: five points, spent on the journey's skills screen and kept across a reload.
  await expect(page.locator('[data-t="skillBadge"]')).toHaveText('5 free');
  await press(page, 'section[data-screen="journey"] [data-act="skills"]', isMobile);
  await press(page, '[data-skill="gunnery"]', isMobile);
  await press(page, '[data-skill="gunnery"]', isMobile);
  await expect(page.locator('[data-t="skillPoints"]')).toContainText('2 of 5');
  // The third rank costs more than what is left: the button is off, and pressing it anyway spends nothing.
  await expect(page.locator('[data-skill="gunnery"]')).toHaveAttribute('aria-disabled', 'true');
  await page.locator('[data-skill="gunnery"]').click({ force: true });
  await expect(page.locator('[data-t="skillPoints"]')).toContainText('2 of 5');
  const fits = await page.locator('.modal.skills').evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().height <= innerHeight);
  expect(fits).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('aegis-line:v1')!).skills)).toEqual({ gunnery: 2 });
  await press(page, 'section[data-screen="skills"] [data-act="respec"]', isMobile);
  await expect(page.locator('[data-t="skillPoints"]')).toContainText('5 of 5');
  expect(errors).toEqual([]);
});
