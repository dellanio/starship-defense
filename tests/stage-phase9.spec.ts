import { expect, test, type Page } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE9 } from '../src/game/stages/phase9.ts';
import { laneMapFor } from '../src/sim/laneMap.ts';
import { CLEAR_BONUS } from '../src/sim/config.ts';
import { income, pressureIndex, pressureShape } from '../src/sim/economics.ts';
import { Sim } from '../src/sim/sim.ts';
import { arsenalFor } from '../src/sim/stage.ts';

/**
 * Plan Task K3.5: phase 9, Ash Fields (Lane), a short road where only the strip beside it takes a gun. Six waves in the sawtooth O P P B P F, the Plasma,
 * the Combat engineer and the Mine seeder arriving together, every bug met so far and no boss; a rich start (560 / 480 / 440) so a Plasma is an opening
 * choice. The pressure rules (R1, R3) run over every playable phase in balance-rules.spec.ts and the win-rate targets in campaign-balance.spec.ts; this
 * file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Ash Fields draws'), 'rules are platform independent'));

const map = laneMapFor(PHASE9);
const std = (wave: number) => CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave;

test('phase 9 is Ash Fields: a playable Lane opening Act IV after Fallen City, in the canyon look until its own scenery exists', () => {
  const phase = PHASES[8];
  expect(phase).toMatchObject({ n: 9, id: 'phase-9', name: 'Ash Fields', act: 4, mode: 'lane', look: 'canyon', playable: true });
  expect(phase.stage).toBe(PHASE9);
  expect(phase.story.length).toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
});

test('six waves in the sawtooth O P P B P F, with the arsenal of the schedule and a start rich enough for a Plasma', () => {
  expect(PHASE9.waves).toHaveLength(6);
  expect(PHASE9.pattern).toBe('OPPBPF');
  expect(new Set(PHASE9.arsenal), 'exactly what the unlock schedule gives phase 9').toEqual(new Set(arsenalFor(9)));
  for (const k of ['plasma', 'engineer', 'mines']) expect(PHASE9.arsenal).toContain(k);
  expect(PHASES[7].stage.arsenal.every((k) => PHASE9.arsenal.includes(k)), 'cumulative').toBe(true);
  expect(PHASE9.arsenal.length - PHASES[7].stage.arsenal.length).toBe(3);
  expect(PHASE9.strike).toBe(true);
  expect([PHASE9.economy.cadet.credits, PHASE9.economy.commander.credits, PHASE9.economy.ace.credits]).toEqual([560, 480, 440]);
  expect(PHASE9.economy.ace.credits, 'a Plasma (380) fits in the opening on every difficulty').toBeGreaterThanOrEqual(380);
  expect(PHASE9.cards?.after).toEqual([2, 4]);
});

test('a short road and few positions: only the strip beside the road takes a gun', () => {
  expect(map.routes).toHaveLength(1);
  expect(map.pathLength).toBeLessThanOrEqual(27);
  let pads = 0, ash = 0;
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
    const type = map.tileType(c, r);
    if (type === 'blocked') ash += 1;
    if (type !== 'pad' && type !== 'amp') continue;
    pads += 1;
    let near = Infinity;
    for (const p of map.path) near = Math.min(near, Math.hypot(map.tileX(c) - p.x, map.tileZ(r) - p.z));
    expect(near, `pad ${c},${r} sits beside the road`).toBeLessThanOrEqual(1.5);
  }
  expect(pads, 'few positions').toBeLessThanOrEqual(30);
  expect(pads).toBeGreaterThanOrEqual(20);
  expect(ash, 'most of the field is ash').toBeGreaterThan(pads * 3);
  for (const [c, r] of PHASE9.amps) expect(map.tileType(c, r), `amp ${c},${r}`).toBe('amp');
});

test('every bug met so far comes, hidden and buried ones included; no boss', () => {
  const kinds = new Set(PHASE9.waves.flat().map((g) => g.kind));
  for (const k of ['skitter', 'strider', 'mite', 'bulwark', 'warden', 'burrower', 'stalker']) expect(kinds.has(k as never), k).toBe(true);
  expect(kinds.has('ram' as never) || kinds.has('leviathan' as never)).toBe(false);
});

test('the pressure shape follows the sawtooth: .5, 1.0, 1.05, .6, 1.05, 1.15 (Commander, the stage factor divided out)', () => {
  const shape = PHASE9.waves.map((_, i) => pressureShape(PHASE9, i + 1));
  const want = [0.5, 1.0, 1.05, 0.6, 1.05, 1.15];
  want.forEach((w, i) => expect(shape[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  PHASE9.waves.forEach((_, i) => expect(pressureIndex(PHASE9, 'commander', i + 1)).toBeCloseTo((PHASE9.hp?.commander ?? 1) * shape[i], 10));
});

test('the breather pays at least what the wave before it paid; the other waves keep the standard bonus', () => {
  const bonus = PHASE9.bonus!;
  expect(bonus).toHaveLength(6);
  bonus.forEach((b, i) => { if (PHASE9.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(std(i + 1)); });
  expect(income(PHASE9, 4)).toBeGreaterThanOrEqual(income(PHASE9, 3));
});

test('the run starts with the three new towers on the menu and the Gunship still to come', () => {
  const sim = new Sim('commander', 1, PHASE9);
  expect(sim.totalWaves).toBe(6);
  expect(sim.credits).toBe(480);
  for (const k of ['plasma', 'engineer', 'mines']) expect(sim.canUse(k as never), k).toBe(true);
  expect(sim.canUse('gunship' as never), 'the Gunship comes with phase 10').toBe(false);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Ash Fields draws its short road in the canyon look, inside the lane budget', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'ash');
  await page.waitForTimeout(1500);
  const d = await diag(page);
  expect(d.look).toBe('canyon');
  expect(d.mode).toBe('lane');
  await page.screenshot({ path: `artifacts/campaign/ash-empty-${info.project.name}.png` });
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 750_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(errors).toEqual([]);
});
