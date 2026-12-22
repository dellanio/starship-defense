import { expect, test, type Page } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE6 } from '../src/game/stages/phase6.ts';
import { survive } from '../src/game/stages/survival.ts';
import { TOWERS } from '../src/sim/config.ts';
import { creditsAvailable, income, pressureShape, threat, threatByKind } from '../src/sim/economics.ts';
import { CLEAR_REWARD, SOLDIER } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { arsenalFor } from '../src/sim/stage.ts';
import { readability } from './helpers/readability.ts';

/**
 * Plan Task K2.11: phase 6, Acid Marsh (Siege), the first stage of Act III. Seven waves in the sawtooth O P P B P P F, three burrows (north, east and
 * west), the Optical and the Mortar arriving with the squad (soldiers at 90 credits each), and the Burrower met for the first time: a taste in wave 3,
 * a crowd in wave 5. The pressure rules (R1, R3) run over every playable phase in balance-rules.spec.ts and the win-rate targets in
 * campaign-balance.spec.ts; this file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Acid Marsh wears'), 'rules are platform independent'));

const share = (kind: string, wave: number) => (threatByKind(PHASE6, 'commander', wave)[kind] ?? 0) / threat(PHASE6, 'commander', wave);

test('phase 6 is Acid Marsh: a playable Siege of Act III after Fungus Grove, in its own marsh look', () => {
  const phase = PHASES[5];
  expect(phase).toMatchObject({ n: 6, id: 'phase-6', name: 'Acid Marsh', act: 3, mode: 'siege', look: 'marsh', playable: true });
  // The written phase with its tides laid over it (survival.ts, 2026-12-22): this file pins the phase as it is written.
  expect(phase.stage).toEqual(survive(6, PHASE6));
  expect(PHASE6.id).toBe('phase-6');
  expect(phase.story.length, 'a briefing of two or three lines').toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
});

test('seven waves in the sawtooth O P P B P P F, with the arsenal of the schedule, three burrows and the squad', () => {
  expect(PHASE6.waves).toHaveLength(7);
  expect(PHASE6.pattern).toBe('OPPBPPF');
  expect(PHASE6.swell, 'one swell per wave').toHaveLength(7);
  expect(new Set(PHASE6.arsenal), 'exactly what the unlock schedule gives phase 6').toEqual(new Set(arsenalFor(6)));
  expect(PHASE6.arsenal).toContain('optical');
  expect(PHASE6.arsenal).toContain('mortar');
  expect(PHASES[4].stage.arsenal.every((k) => PHASE6.arsenal.includes(k)), 'cumulative: phase 5 towers are all still there').toBe(true);
  // Plan 2026-12-08-arsenal-aberto: from phase 4 on the whole catalog.
  expect(PHASE6.arsenal.length, 'the whole catalog; the squad is what is new here').toBe(20);
  expect([...PHASE6.burrows].sort()).toEqual(['E', 'N', 'W']);
  for (const wave of PHASE6.waves) for (const group of wave) expect(PHASE6.burrows, `a ${group.kind} group comes out of an open burrow`).toContain(group.side);
  expect(PHASE6.soldiers, 'the squad arrives with phase 6').toBe(true);
  expect(SOLDIER.cost, 'soldiers cost 90 each').toBe(90);
  expect(PHASE6.strike).toBe(true);
  expect(PHASE6.economy.cadet.credits).toBe(600);
  expect(PHASE6.economy.commander.credits).toBe(520);
  // The notes give 480 for Ace; the bot survey set 420 (ledger K2.11).
  expect(PHASE6.economy.ace.credits).toBe(420);
});

test('the pressure follows the sawtooth: .55 opener, pressure 1.0-1.1, a .6 breather in wave 4 and the final wave at 1.1 (Commander)', () => {
  // The shape: the index with the stage's Commander health factor (2.3, set by the bot survey) divided out, as rule R3 judges it.
  const pi = PHASE6.waves.map((_, i) => pressureShape(PHASE6, i + 1));
  const want = [0.55, 1.0, 1.05, 0.6, 1.0, 1.1, 1.1];
  want.forEach((w, i) => expect(pi[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  // The three waves of the second block are never easier than the breather's neighbours.
  expect(pi[3]).toBeLessThan(0.65);
  expect(Math.min(pi[1], pi[2], pi[4], pi[5], pi[6])).toBeGreaterThanOrEqual(0.95);
});

test('the Burrower: first met in wave 3 as a taste of at most 10% of the threat, a crowd of at least a quarter in wave 5', () => {
  const first = PHASE6.waves.findIndex((w) => w.some((g) => g.kind === 'burrower')) + 1;
  expect(first, 'no phase before met it, and here it comes in wave 3').toBe(3);
  for (const p of PHASES.slice(0, 5)) expect((p.stage.waves as { kind: string }[][]).flat().some((g) => g.kind === 'burrower'), p.name).toBe(false);
  expect(share('burrower', 3)).toBeLessThanOrEqual(0.1);
  expect(share('burrower', 3)).toBeGreaterThan(0);
  expect(share('burrower', 4), 'the breather brings none').toBe(0);
  expect(share('burrower', 5)).toBeGreaterThanOrEqual(0.25);
  // The counter is in the hands of the player by then: the Optical, a detector, costs at most 35% of what a player has had by wave 4.
  const cheapest = Math.min(...PHASE6.arsenal.filter((k) => TOWERS[k].roles.includes('detect')).map((k) => TOWERS[k].levels[0].cost));
  expect(cheapest).toBeLessThanOrEqual(0.35 * creditsAvailable(PHASE6, 'commander', 4));
});

test('the final wave mixes every threat of the phase on all three burrows, Burrowers and Bulwarks included, with no boss', () => {
  const last = PHASE6.waves[6];
  expect(new Set(last.map((g) => g.side)), 'all three burrows').toEqual(new Set(['N', 'E', 'W']));
  expect(last.some((g) => g.kind === 'burrower')).toBe(true);
  expect(last.some((g) => g.kind === 'bulwark')).toBe(true);
  expect(last.some((g) => g.kind === 'leviathan' || g.kind === 'ram'), 'phase 6 has no boss').toBe(false);
});

test('the breather pays at least what the wave before it paid; the other waves keep the standard clear bonus', () => {
  const bonus = PHASE6.bonus!;
  expect(bonus).toHaveLength(7);
  bonus.forEach((b, i) => { if (PHASE6.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(CLEAR_REWARD.base + CLEAR_REWARD.perWave * (i + 1)); });
  expect(income(PHASE6, 4)).toBeGreaterThanOrEqual(income(PHASE6, 3));
  expect(bonus[3], 'the breather bonus is above the standard one').toBeGreaterThan(CLEAR_REWARD.base + CLEAR_REWARD.perWave * 4);
});

test('the run starts: the sim takes the stage, builds only its arsenal and keeps the burrows it has', () => {
  const sim = new SiegeSim('commander', 1, PHASE6);
  expect(sim.totalWaves).toBe(7);
  expect(sim.credits).toBe(520);
  expect(sim.canUse('optical' as never) && sim.canUse('mortar' as never) && sim.canUse('rail')).toBe(true);
  expect(sim.canUse('tesla'), 'from phase 4 on, every tower').toBe(true);
  expect(sim.squad.soldiers.length, 'a soldier comes with the base').toBeGreaterThan(0);
  expect(sim.hireSoldier(), 'more can be hired').not.toBeNull();
  expect(sim.preview(2).some((p) => p.kind === 'burrower'), 'the taste is announced').toBe(true);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Acid Marsh wears its own look: the sunken station, the fan meadow, inside the budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'marsh', true);
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.field?.landmarkModel === 'meshy', null, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  const d = await diag(page);
  expect(d.look).toBe('marsh');
  expect(d.mode).toBe('siege');
  expect(d.field.landmark).toBe('station');
  expect(d.field.landmarkModel).toBe('meshy');
  expect(Number(d.field.fans), 'the fan meadow').toBeGreaterThanOrEqual(24);
  expect(d.field.burrows, 'north, east and west').toBe(3);
  expect(d.enemies, 'a crowd is on the field').toBeGreaterThanOrEqual(100);
  // The global caps of the scenery budget (tests/scenery-budget.spec.ts).
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(d.renderer.textures).toBeLessThanOrEqual(isMobile ? 40 : 60);
  await hooks(page, 'setPausedForScreenshot', true);
  await page.waitForTimeout(200);
  const read = await readability(page);
  console.log(`MARSH-READ ${info.project.name} ${JSON.stringify(read)} ${JSON.stringify(d.renderer)}`);
  expect(read.samples, 'enough bugs on screen to judge').toBeGreaterThanOrEqual(10);
  // Floors from the salt look this phase wore before, on the same crowd (median 12-25, 10th percentile 0.8-5; ledger Task 4): in a crowd the
  // ring around a bug is mostly other bugs, so the measure is low for any ground.
  expect(read.median, 'the swarm stands off the ground').toBeGreaterThanOrEqual(9);
  expect(read.worst10).toBeGreaterThanOrEqual(1);
  await page.screenshot({ path: `artifacts/campaign/marsh-swarm-${info.project.name}.png` });
  expect(errors).toEqual([]);
});

test('the fans close as the swarm comes near', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'marsh', false);
  await page.waitForTimeout(1500);
  let d = await diag(page);
  expect(d.look).toBe('marsh');
  expect(Number(d.field.fansClosed), 'no bug, every fan open').toBe(0);
  const [x, z] = String(d.field.fanNear).split(',').map(Number);
  await hooks(page, 'spawnBugAt', PHASE6.waves[0][0].kind, x + 1, z);
  await page.waitForTimeout(1000);
  d = await diag(page);
  expect(Number(d.field.fansClosed), 'the fans beside the bug fold up').toBeGreaterThan(0);
});
