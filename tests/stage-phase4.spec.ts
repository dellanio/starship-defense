import { expect, test, type Page } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE4 } from '../src/game/stages/phase4.ts';
import { TOWERS } from '../src/sim/config.ts';
import { creditsAvailable, income, pressureIndex, threat, threatByKind } from '../src/sim/economics.ts';
import { CLEAR_REWARD } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { arsenalFor } from '../src/sim/stage.ts';

/**
 * Plan Task K1.6: phase 4, Mine Seven (Siege), the first stage of Act II and of the kit. Seven waves in the sawtooth O P P B P P F, two burrows
 * (east and west), the Howitzer, Flak and Polymer arriving together, and the Bulwark met for the first time: a taste in wave 3, a crowd in wave 5.
 * The pressure rules (R1, R3) run over every playable phase in balance-rules.spec.ts and the win-rate targets in campaign-balance.spec.ts;
 * this file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Mine Seven draws'), 'rules are platform independent'));

const share = (kind: string, wave: number) => (threatByKind(PHASE4, 'commander', wave)[kind] ?? 0) / threat(PHASE4, 'commander', wave);

test('phase 4 is Mine Seven: a playable Siege of Act II after Echo Canyon, with the salt look until its own scenery exists', () => {
  const phase = PHASES[3];
  expect(phase).toMatchObject({ n: 4, id: 'phase-4', name: 'Mine Seven', act: 2, mode: 'siege', look: 'salt', playable: true });
  expect(phase.stage).toBe(PHASE4);
  expect(PHASE4.id).toBe('phase-4');
  expect(phase.story.length, 'a briefing of two or three lines').toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
});

test('seven waves in the sawtooth O P P B P P F, with the arsenal of the schedule and two burrows only', () => {
  expect(PHASE4.waves).toHaveLength(7);
  expect(PHASE4.pattern).toBe('OPPBPPF');
  expect(PHASE4.swell, 'one swell per wave').toHaveLength(7);
  expect(new Set(PHASE4.arsenal)).toEqual(new Set(['pulse', 'cryo', 'nova', 'flak', 'polymer']));
  expect(new Set(PHASE4.arsenal), 'exactly what the unlock schedule gives phase 4').toEqual(new Set(arsenalFor(4)));
  expect(PHASES[2].stage.arsenal.every((k) => PHASE4.arsenal.includes(k)), 'cumulative: phase 3 towers are all still there').toBe(true);
  expect(PHASE4.arsenal.length - PHASES[2].stage.arsenal.length, 'at most 3 new towers').toBeLessThanOrEqual(3);
  expect([...PHASE4.burrows].sort()).toEqual(['E', 'W']);
  for (const wave of PHASE4.waves) for (const group of wave) expect(PHASE4.burrows, `a ${group.kind} group comes out of an open burrow`).toContain(group.side);
  expect(PHASE4.soldiers, 'soldiers arrive with phase 6').toBe(false);
  expect(PHASE4.strike).toBe(true);
  expect(PHASE4.economy.cadet.credits).toBe(560);
  expect(PHASE4.economy.commander.credits).toBe(480);
  expect(PHASE4.economy.ace.credits).toBe(440);
});

test('the pressure follows the sawtooth: .42 opener, pressure 1.0-1.1, a .6 breather in wave 4 and the final wave at 1.1 (Commander)', () => {
  const pi = PHASE4.waves.map((_, i) => pressureIndex(PHASE4, 'commander', i + 1));
  const want = [0.42, 0.96, 1.05, 0.6, 1.02, 1.1, 1.1];
  want.forEach((w, i) => expect(pi[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  // The three waves of the second block are never easier than the breather's neighbours.
  expect(pi[3]).toBeLessThan(0.65);
  expect(Math.min(pi[1], pi[2], pi[4], pi[5], pi[6])).toBeGreaterThanOrEqual(0.95);
});

test('the Bulwark: first met in wave 3 as a taste of at most 12% of the threat, a crowd of at least a quarter in wave 5', () => {
  const first = PHASE4.waves.findIndex((w) => w.some((g) => g.kind === 'bulwark')) + 1;
  expect(first).toBe(3);
  expect(share('bulwark', 3)).toBeLessThanOrEqual(0.12);
  expect(share('bulwark', 3)).toBeGreaterThan(0);
  expect(share('bulwark', 4), 'the breather brings none').toBe(0);
  expect(share('bulwark', 5)).toBeGreaterThanOrEqual(0.25);
  expect(PHASE4.waves[2].filter((g) => g.kind === 'bulwark')).toHaveLength(1);
  // The counter is in the hands of the player by then: the Howitzer is the cheapest armor answer.
  const cheapest = Math.min(...PHASE4.arsenal.filter((k) => TOWERS[k].roles.includes('antiArmor')).map((k) => TOWERS[k].levels[0].cost));
  expect(cheapest).toBeLessThanOrEqual(0.35 * creditsAvailable(PHASE4, 'commander', 4));
});

test('the last wave carries a heavy Bulwark group as the stand-in for a boss: the heaviest group of the phase, last to come out', () => {
  const last = PHASE4.waves[6];
  const heavy = last.at(-1)!;
  expect(heavy.kind).toBe('bulwark');
  expect(heavy.count).toBeGreaterThanOrEqual(2);
  const all = PHASE4.waves.flat().filter((g) => g.kind === 'bulwark' && g !== heavy);
  expect(heavy.hpScale, 'tougher than any other Bulwark of the phase').toBeGreaterThan(Math.max(...all.map((g) => g.hpScale)));
  expect(share('bulwark', 7), 'and the wave is mostly about them').toBeGreaterThanOrEqual(0.4);
});

test('the breather pays at least what the wave before it paid; the other waves keep the standard clear bonus', () => {
  const bonus = PHASE4.bonus!;
  expect(bonus).toHaveLength(7);
  bonus.forEach((b, i) => { if (PHASE4.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(CLEAR_REWARD.base + CLEAR_REWARD.perWave * (i + 1)); });
  expect(income(PHASE4, 4)).toBeGreaterThanOrEqual(income(PHASE4, 3));
  expect(bonus[3], 'the breather bonus is above the standard one').toBeGreaterThan(CLEAR_REWARD.base + CLEAR_REWARD.perWave * 4);
});

test('the run starts: the sim takes the stage, builds only its arsenal and keeps the burrows it has', () => {
  const sim = new SiegeSim('commander', 1, PHASE4);
  expect(sim.totalWaves).toBe(7);
  expect(sim.credits).toBe(480);
  expect(sim.canUse('flak') && sim.canUse('polymer') && sim.canUse('nova')).toBe(true);
  expect(sim.canUse('rail' as never), 'the Sniper comes with phase 5').toBe(false);
  expect(sim.preview(2).some((p) => p.kind === 'bulwark'), 'the taste is announced').toBe(true);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Mine Seven draws the siege field with two burrows and the outcrops, in the salt look, inside the siege budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'mine', true);
  await page.waitForTimeout(6000);
  const d = await diag(page);
  expect(d.look).toBe('salt');
  expect(d.mode).toBe('siege');
  expect(d.field.burrows, 'the east and west shafts only').toBe(2);
  expect(d.field.rocks, 'the free map keeps its outcrops').toBeGreaterThan(0);
  expect(d.enemies, 'a crowd is on the field').toBeGreaterThanOrEqual(100);
  await page.screenshot({ path: `artifacts/campaign/mine-swarm-${info.project.name}.png` });
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(errors).toEqual([]);
});
