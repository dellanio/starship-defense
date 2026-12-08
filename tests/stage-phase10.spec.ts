import { expect, test, type Page } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE10 } from '../src/game/stages/phase10.ts';
import { CATALOG_ORDER } from '../src/sim/config.ts';
import { income, pressureIndex, pressureShape, threat, threatByKind } from '../src/sim/economics.ts';
import { CLEAR_REWARD } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { arsenalFor } from '../src/sim/stage.ts';

/**
 * Plan Task K3.6: phase 10, Mother Nest (Siege), the end of the campaign. Eight waves in the sawtooth O P P B P P B F out of four burrows, the
 * Gunship arriving so all twenty towers are on the menu, no hidden bug before wave 5, and the Queen (`leviathan`) alone at the end of the last
 * wave. The pressure rules (R1, R3) run over every playable phase in balance-rules.spec.ts and the win-rate targets in campaign-balance.spec.ts;
 * this file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Mother Nest draws'), 'rules are platform independent'));

const share = (kind: string, wave: number) => (threatByKind(PHASE10, 'commander', wave)[kind] ?? 0) / threat(PHASE10, 'commander', wave);
const sides = (wave: number) => new Set(PHASE10.waves[wave - 1].map((g) => g.side));

test('phase 10 is Mother Nest: the last phase, a playable Siege of Act IV after Ash Fields, with the salt look until its own scenery exists', () => {
  const phase = PHASES[9];
  expect(PHASES).toHaveLength(10);
  expect(phase).toMatchObject({ n: 10, id: 'phase-10', name: 'Mother Nest', act: 4, mode: 'siege', look: 'salt', playable: true });
  expect(phase.stage).toBe(PHASE10);
  expect(phase.story.length).toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
  expect(PHASES.every((p) => p.playable), 'the whole journey is playable').toBe(true);
});

test('eight waves in the sawtooth O P P B P P B F, with the whole arsenal, four burrows and the squad', () => {
  expect(PHASE10.waves).toHaveLength(8);
  expect(PHASE10.pattern).toBe('OPPBPPBF');
  expect(PHASE10.swell).toHaveLength(8);
  expect(new Set(PHASE10.arsenal)).toEqual(new Set(arsenalFor(10)));
  expect(new Set(PHASE10.arsenal), 'all twenty towers').toEqual(new Set(CATALOG_ORDER));
  expect(PHASE10.arsenal).toContain('gunship');
  expect([...PHASE10.burrows].sort()).toEqual(['E', 'N', 'S', 'W']);
  for (const wave of PHASE10.waves) for (const group of wave) expect(PHASE10.burrows).toContain(group.side);
  expect(PHASE10.soldiers).toBe(true);
  expect(PHASE10.strike).toBe(true);
  // The notes give 800 / 700 / 650; the bot survey moved Ace to 700 (ledger K3.6).
  expect([PHASE10.economy.cadet.credits, PHASE10.economy.commander.credits, PHASE10.economy.ace.credits]).toEqual([800, 700, 700]);
  expect(PHASE10.cards?.after).toEqual([3, 6]);
});

test('the pressure follows the sawtooth: .55 opener, pressure 1.0-1.1, .6 breathers in waves 4 and 7 and the final wave at 1.15 (Commander)', () => {
  const shape = PHASE10.waves.map((_, i) => pressureShape(PHASE10, i + 1));
  [0.55, 1.0, 1.05, 0.6, 1.0, 1.1, 0.6, 1.15].forEach((w, i) => expect(shape[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  PHASE10.waves.forEach((_, i) => expect(pressureIndex(PHASE10, 'commander', i + 1)).toBeCloseTo((PHASE10.hp?.commander ?? 1) * shape[i], 10));
});

test('no hidden bug before wave 5, when the Flyers come too', () => {
  for (let w = 1; w <= 4; w++) expect(share('stalker', w), `wave ${w}`).toBe(0);
  expect(share('stalker', 5)).toBeGreaterThan(0);
  expect(PHASE10.waves[4].some((g) => g.kind === 'warden')).toBe(true);
});

test('the breathers come from one burrow and then two; the final wave uses all four and closes on the Queen, alone after her escort', () => {
  expect(sides(4).size).toBe(1);
  expect(sides(7).size).toBe(2);
  expect(sides(8)).toEqual(new Set(['N', 'E', 'S', 'W']));
  const last = PHASE10.waves[7];
  const queen = last.at(-1)!;
  expect(queen.kind).toBe('leviathan');
  expect(queen.count).toBe(1);
  const escortEnds = Math.max(...last.slice(0, -1).map((g) => g.delay + g.gap * (g.count - 1)));
  expect(queen.delay).toBeGreaterThan(escortEnds);
  for (const p of PHASES.slice(0, 9)) expect((p.stage.waves as { kind: string }[][]).flat().some((g) => g.kind === 'leviathan'), `${p.name} saves the Queen`).toBe(false);
  const queenShare = share('leviathan', 8);
  expect(queenShare, 'a boss, not the whole wave').toBeGreaterThan(0.1);
  expect(queenShare).toBeLessThan(0.35);
});

test('the breathers pay at least what the wave before paid; the other waves keep the standard clear bonus', () => {
  const bonus = PHASE10.bonus!;
  expect(bonus).toHaveLength(8);
  bonus.forEach((b, i) => { if (PHASE10.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(CLEAR_REWARD.base + CLEAR_REWARD.perWave * (i + 1)); });
  for (const w of [4, 7]) expect(income(PHASE10, w), `wave ${w}`).toBeGreaterThanOrEqual(income(PHASE10, w - 1));
});

test('the run starts: the sim takes the stage and can build every tower, the Gunship included', () => {
  const sim = new SiegeSim('commander', 1, PHASE10);
  expect(sim.totalWaves).toBe(8);
  expect(sim.credits).toBe(700);
  for (const k of CATALOG_ORDER) expect(sim.canUse(k as never), k).toBe(true);
  expect(sim.squad.soldiers.length).toBeGreaterThan(0);
  expect(sim.preview(7).some((p) => p.kind === 'leviathan'), 'the Queen is announced').toBe(true);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Mother Nest draws the siege field with four burrows, in the salt look, inside the siege budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'nest', true);
  await page.waitForTimeout(6000);
  const d = await diag(page);
  expect(d.look).toBe('salt');
  expect(d.mode).toBe('siege');
  expect(d.field.burrows).toBe(4);
  expect(d.enemies).toBeGreaterThanOrEqual(20);
  await page.screenshot({ path: `artifacts/campaign/nest-${info.project.name}.png` });
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 600_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(errors).toEqual([]);
});
