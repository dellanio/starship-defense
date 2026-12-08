import { expect, test, type Page } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE8 } from '../src/game/stages/phase8.ts';
import { TOWERS } from '../src/sim/config.ts';
import { creditsAvailable, income, pressureIndex, pressureShape, threat, threatByKind } from '../src/sim/economics.ts';
import { CLEAR_REWARD } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { arsenalFor } from '../src/sim/stage.ts';

/**
 * Plan Task K2.13: phase 8, Fallen City (Siege), the last stage of Act III. Eight waves in the sawtooth O P P B P P B F, four burrows, the Drone,
 * the Radar and the Overclock arriving, and the Stalker met for the first time: a taste in wave 2, a crowd in wave 5. The breathers come from one or
 * two burrows; the last wave closes on the Reaper's stand-in, a heavy flying group alone after its escort. The pressure rules (R1, R3) run over every
 * playable phase in balance-rules.spec.ts and the win-rate targets in campaign-balance.spec.ts; this file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Fallen City draws'), 'rules are platform independent'));

const share = (kind: string, wave: number) => (threatByKind(PHASE8, 'commander', wave)[kind] ?? 0) / threat(PHASE8, 'commander', wave);
const sides = (wave: number) => new Set(PHASE8.waves[wave - 1].map((g) => g.side));

test('phase 8 is Fallen City: a playable Siege of Act III after Ice Plateau, with the salt look until its own scenery exists', () => {
  const phase = PHASES[7];
  expect(phase).toMatchObject({ n: 8, id: 'phase-8', name: 'Fallen City', act: 3, mode: 'siege', look: 'salt', playable: true });
  expect(phase.stage).toBe(PHASE8);
  expect(phase.story.length, 'a briefing of two or three lines').toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
});

test('eight waves in the sawtooth O P P B P P B F, with the arsenal of the schedule, four burrows and the squad', () => {
  expect(PHASE8.waves).toHaveLength(8);
  expect(PHASE8.pattern).toBe('OPPBPPBF');
  expect(PHASE8.swell, 'one swell per wave').toHaveLength(8);
  expect(new Set(PHASE8.arsenal), 'exactly what the unlock schedule gives phase 8').toEqual(new Set(arsenalFor(8)));
  for (const k of ['drone', 'radar', 'overclock']) expect(PHASE8.arsenal).toContain(k);
  expect(PHASES[6].stage.arsenal.every((k) => PHASE8.arsenal.includes(k)), 'cumulative: phase 7 towers are all still there').toBe(true);
  expect(PHASE8.arsenal.length - PHASES[6].stage.arsenal.length).toBe(3);
  expect([...PHASE8.burrows].sort()).toEqual(['E', 'N', 'S', 'W']);
  for (const wave of PHASE8.waves) for (const group of wave) expect(PHASE8.burrows, `a ${group.kind} group comes out of an open burrow`).toContain(group.side);
  expect(PHASE8.soldiers).toBe(true);
  expect(PHASE8.strike).toBe(true);
  // The notes give 700 / 600 / 560; the bot survey set Commander 640 and Ace 620 (ledger K2.13).
  expect([PHASE8.economy.cadet.credits, PHASE8.economy.commander.credits, PHASE8.economy.ace.credits]).toEqual([700, 640, 620]);
});

test('the pressure follows the sawtooth: .55 opener, pressure 1.0-1.1, .6 breathers in waves 4 and 7 and the final wave at 1.15 (Commander)', () => {
  const shape = PHASE8.waves.map((_, i) => pressureShape(PHASE8, i + 1));
  const want = [0.55, 1.0, 1.05, 0.6, 1.0, 1.1, 0.6, 1.15];
  want.forEach((w, i) => expect(shape[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  for (const i of [3, 6]) expect(shape[i], `breather ${i + 1}`).toBeLessThan(0.65);
  for (const i of [1, 2, 4, 5, 7]) expect(shape[i], `pressure ${i + 1}`).toBeGreaterThanOrEqual(0.95);
  // The shape is the index with the Commander health factor divided out.
  PHASE8.waves.forEach((_, i) => expect(pressureIndex(PHASE8, 'commander', i + 1)).toBeCloseTo((PHASE8.hp?.commander ?? 1) * shape[i], 10));
});

test('the Stalker: first met in wave 2 as a taste of at most 10% of the threat, a crowd of at least a quarter in wave 5, the counter owned', () => {
  const first = PHASE8.waves.findIndex((w) => w.some((g) => g.kind === 'stalker')) + 1;
  expect(first).toBe(2);
  for (const p of PHASES.slice(0, 7)) expect((p.stage.waves as { kind: string }[][]).flat().some((g) => g.kind === 'stalker'), p.name).toBe(false);
  expect(share('stalker', 2)).toBeGreaterThan(0);
  expect(share('stalker', 2)).toBeLessThanOrEqual(0.1);
  expect(share('stalker', 4), 'the first breather brings none').toBe(0);
  expect(share('stalker', 5)).toBeGreaterThanOrEqual(0.25);
  const cheapest = Math.min(...PHASE8.arsenal.filter((k) => TOWERS[k].roles.includes('detect')).map((k) => TOWERS[k].levels[0].cost));
  expect(cheapest, 'a detector costs at most 35% of what a player has had by wave 4').toBeLessThanOrEqual(0.35 * creditsAvailable(PHASE8, 'commander', 4));
});

test('the breathers come from one or two burrows; the final wave uses all four and closes on the Reaper stand-in, alone after its escort', () => {
  for (const w of [4, 7]) { expect(sides(w).size, `breather ${w}`).toBeGreaterThanOrEqual(1); expect(sides(w).size, `breather ${w}`).toBeLessThanOrEqual(2); }
  expect(sides(8)).toEqual(new Set(['N', 'E', 'S', 'W']));
  const last = PHASE8.waves[7];
  const reaper = last.at(-1)!;
  expect(reaper.kind, 'the stand-in flies, as the Reaper will').toBe('warden');
  const escortEnds = Math.max(...last.slice(0, -1).map((g) => g.delay + g.gap * (g.count - 1)));
  expect(reaper.delay, 'it comes after the last of its escort has left the burrows').toBeGreaterThan(escortEnds);
  expect(reaper.hpScale, 'heavier than the escort').toBeGreaterThan(Math.max(...last.slice(0, -1).map((g) => g.hpScale)));
  expect(last.some((g) => g.kind === 'stalker')).toBe(true);
});

test('the breathers pay at least what the wave before paid; the other waves keep the standard clear bonus', () => {
  const bonus = PHASE8.bonus!;
  expect(bonus).toHaveLength(8);
  bonus.forEach((b, i) => { if (PHASE8.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(CLEAR_REWARD.base + CLEAR_REWARD.perWave * (i + 1)); });
  for (const w of [4, 7]) expect(income(PHASE8, w), `wave ${w}`).toBeGreaterThanOrEqual(income(PHASE8, w - 1));
});

test('the run starts: the sim takes the stage, builds only its arsenal and announces the Stalker taste', () => {
  const sim = new SiegeSim('commander', 1, PHASE8);
  expect(sim.totalWaves).toBe(8);
  expect(sim.credits).toBe(640);
  expect(sim.canUse('drone' as never) && sim.canUse('radar' as never) && sim.canUse('overclock' as never)).toBe(true);
  expect(sim.canUse('plasma' as never), 'the Plasma comes with phase 9').toBe(false);
  expect(sim.squad.soldiers.length).toBeGreaterThan(0);
  expect(sim.preview(1).some((p) => p.kind === 'stalker'), 'the taste is announced').toBe(true);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Fallen City draws the siege field with four burrows, in the salt look, inside the siege budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'city', true);
  await page.waitForTimeout(6000);
  const d = await diag(page);
  expect(d.look).toBe('salt');
  expect(d.mode).toBe('siege');
  expect(d.field.burrows).toBe(4);
  expect(d.enemies, 'a crowd is on the field').toBeGreaterThanOrEqual(100);
  await page.screenshot({ path: `artifacts/campaign/city-swarm-${info.project.name}.png` });
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(errors).toEqual([]);
});
