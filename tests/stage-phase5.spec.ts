import { expect, test, type Page } from '@playwright/test';
import { play } from '../scripts/bots.ts';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE4 } from '../src/game/stages/phase4.ts';
import { PHASE5 } from '../src/game/stages/phase5.ts';
import { laneMapFor } from '../src/sim/laneMap.ts';
import { CLEAR_BONUS } from '../src/sim/config.ts';
import { creditsAvailable, income, pressureIndex, pressureShape, threat, threatByKind } from '../src/sim/economics.ts';
import { Sim } from '../src/sim/sim.ts';
import { arsenalFor } from '../src/sim/stage.ts';

/**
 * Plan Task K1.7: phase 5, Fungus Grove (Lane), the second stage of Act II. Eight waves in the sawtooth O P P B P P B F on a long serpentine
 * trail, the Sniper, the Disc launcher and the Extractor arriving together (the first phase where the Extractor can pay for itself), and the
 * wave that closes the phase carrying a heavy Bulwark as the stand-in for the Matriarch. The pressure rules (R1, R3) run over every playable
 * phase in balance-rules.spec.ts and the win-rate targets in campaign-balance.spec.ts; this file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Fungus Grove draws'), 'rules are platform independent'));

const map = laneMapFor(PHASE5);
const std = (wave: number) => CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave;
const share = (kind: string, wave: number) => (threatByKind(PHASE5, 'commander', wave)[kind] ?? 0) / threat(PHASE5, 'commander', wave);
/** Distance from a point to the route's polyline (its vertices alone leave long straights unmeasured). */
function distanceToRoute(x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < map.path.length; i++) {
    const a = map.path[i - 1], b = map.path[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}

test('phase 5 is Fungus Grove: a playable Lane of Act II after Mine Seven, with the canyon look until its own scenery exists', () => {
  const phase = PHASES[4];
  expect(phase).toMatchObject({ n: 5, id: 'phase-5', name: 'Fungus Grove', act: 2, mode: 'lane', look: 'canyon', playable: true });
  expect(phase.stage).toBe(PHASE5);
  expect(PHASE5.id).toBe('phase-5');
  expect(phase.story.length, 'a briefing of two or three lines').toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
});

test('eight waves in the sawtooth O P P B P P B F, with the eight towers of the schedule and the Bulwark as the only heavy', () => {
  expect(PHASE5.waves).toHaveLength(8);
  expect(PHASE5.pattern).toBe('OPPBPPBF');
  expect(new Set(PHASE5.arsenal)).toEqual(new Set(['pulse', 'cryo', 'nova', 'flak', 'polymer', 'rail', 'disc', 'extractor']));
  expect(new Set(PHASE5.arsenal), 'exactly what the unlock schedule gives phase 5').toEqual(new Set(arsenalFor(5)));
  expect(PHASE4.arsenal.every((k) => PHASE5.arsenal.includes(k)), 'cumulative: phase 4 towers are all still there').toBe(true);
  expect(PHASE5.arsenal.length - PHASE4.arsenal.length, 'at most 3 new towers').toBeLessThanOrEqual(3);
  expect(PHASE5.strike).toBe(true);
  expect([PHASE5.economy.cadet.credits, PHASE5.economy.commander.credits, PHASE5.economy.ace.credits]).toEqual([380, 320, 300]);
  expect(new Set(PHASE5.waves.flat().map((g) => g.kind)), 'no new kind: the Flyer is phase 7, the bosses are not built').toEqual(new Set(['skitter', 'strider', 'mite', 'bulwark']));
});

test('the trail is a long serpentine: at least six bends, longer than Echo Canyon, with a straight of five tiles or more for the Disc', () => {
  const w = PHASE5.waypoints;
  let bends = 0;
  let longest = 0;
  for (let i = 1; i < w.length; i++) longest = Math.max(longest, Math.abs(w[i][0] - w[i - 1][0]) + Math.abs(w[i][1] - w[i - 1][1]));
  for (let i = 1; i < w.length - 1; i++) {
    const [c0, r0] = w[i - 1], [c1, r1] = w[i], [c2, r2] = w[i + 1];
    if (Math.sign(c1 - c0) !== Math.sign(c2 - c1) || Math.sign(r1 - r0) !== Math.sign(r2 - r1)) bends += 1;
  }
  expect(bends).toBeGreaterThanOrEqual(6);
  expect(longest, 'a straight for the Disc to run along').toBeGreaterThanOrEqual(5);
  expect(map.pathLength, 'a long trail').toBeGreaterThanOrEqual(38);
  const bendList = map.bends();
  expect(bendList.length).toBe(w.length - 2);
  bendList.forEach((b, i) => expect(b.distance, `bend ${i} lies inside the path`).toBeGreaterThan(i === 0 ? 0 : bendList[i - 1].distance));
});

test('every pad is within reach of a gun and no pad, amp or blocked tile sits on the path', () => {
  let pads = 0;
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
    if (map.tileType(c, r) !== 'pad') continue;
    pads += 1;
    // A pad no gun can reach would be a tile the player pays for in vain: the Sentinel's first range is 2.6 tiles.
    expect(distanceToRoute(map.tileX(c), map.tileZ(r)), `pad ${c},${r}`).toBeLessThanOrEqual(2.6);
  }
  expect(pads).toBeGreaterThanOrEqual(60);
  for (const [c, r] of PHASE5.blocked) expect(map.tileType(c, r), `blocked ${c},${r}`).toBe('blocked');
  for (const [c, r] of PHASE5.amps) expect(map.tileType(c, r), `amp ${c},${r}`).toBe('amp');
  expect(PHASE5.amps.length).toBe(2);
});

test('the pressure shape follows the sawtooth: .5 opener, pressure 1.0-1.1, .6 breathers in waves 4 and 7, the final wave at 1.15; Commander is hardened 1.5x over the law', () => {
  const shape = PHASE5.waves.map((_, i) => pressureShape(PHASE5, i + 1));
  const want = [0.5, 1.0, 1.05, 0.6, 1.02, 1.1, 0.6, 1.15];
  want.forEach((w, i) => expect(shape[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  for (const i of [3, 6]) expect(shape[i], `wave ${i + 1} is a breather`).toBeLessThan(0.65);
  for (const i of [1, 2, 4, 5, 7]) expect(shape[i], `wave ${i + 1} is a pressure wave`).toBeGreaterThanOrEqual(0.95);
  // The role-aware players win every difficulty at the law (K1.7 ledger); the stage hardens Commander and Ace, Cadet keeps the waves as they are.
  expect(PHASE5.hp).toEqual({ commander: 1.5, ace: 1.86 });
  PHASE5.waves.forEach((_, i) => expect(pressureIndex(PHASE5, 'commander', i + 1), `wave ${i + 1}`).toBeCloseTo(1.5 * shape[i], 10));
});

test('the first phase where the Extractor pays: a breather leaves at least 220 credits of slack for its Mk I and Mk II, on both of them', () => {
  expect(PHASE5.arsenal).toContain('extractor');
  const slack = (w: number) => (1 - pressureIndex(PHASE5, 'commander', w) / pressureIndex(PHASE5, 'commander', w - 1)) * creditsAvailable(PHASE5, 'commander', w);
  expect(slack(4)).toBeGreaterThanOrEqual(220);
  expect(slack(7)).toBeGreaterThanOrEqual(220);
});

test('the breathers pay at least what the wave before them paid and more than the standard bonus; the other waves keep the standard one', () => {
  const bonus = PHASE5.bonus!;
  expect(bonus).toHaveLength(8);
  bonus.forEach((b, i) => { if (PHASE5.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(std(i + 1)); });
  for (const w of [4, 7]) {
    expect(income(PHASE5, w), `wave ${w} pays what wave ${w - 1} paid`).toBeGreaterThanOrEqual(income(PHASE5, w - 1));
    expect(bonus[w - 1], `wave ${w} bonus is above the standard one`).toBeGreaterThan(std(w));
  }
});

test('the last wave ends with one heavy Bulwark as the stand-in for the Matriarch: the toughest of the phase, last to come out, a share of the wave', () => {
  const last = PHASE5.waves[7];
  const body = last.at(-1)!;
  expect(body).toMatchObject({ kind: 'bulwark', count: 1 });
  expect(body.delay, 'the last group to come out').toBe(Math.max(...last.map((g) => g.delay)));
  const others = PHASE5.waves.flat().filter((g) => g.kind === 'bulwark' && g !== body);
  expect(body.hpScale, 'tougher than any other Bulwark of the phase').toBeGreaterThan(Math.max(...others.map((g) => g.hpScale)));
  const bodyShare = (threatByKind({ ...PHASE5, waves: [[], [], [], [], [], [], [], [body]] }, 'commander', 8).bulwark ?? 0) / threat(PHASE5, 'commander', 8);
  expect(bodyShare, 'a fight of its own, not a footnote').toBeGreaterThanOrEqual(0.25);
  expect(bodyShare).toBeLessThanOrEqual(0.4);
  expect(PHASE5.waves.flat().some((g) => g.kind === 'ram'), 'the Ram stays in phase 3').toBe(false);
  expect(share('bulwark', 8)).toBeGreaterThanOrEqual(0.4);
});

test('the run starts: the sim takes the stage, builds its eight towers and refuses the later ones', () => {
  const sim = new Sim('commander', 1, PHASE5);
  expect(sim.totalWaves).toBe(8);
  expect(sim.credits).toBe(320);
  for (const kind of ['rail', 'disc', 'extractor', 'flak', 'polymer', 'nova'] as const) expect(sim.canUse(kind), kind).toBe(true);
  expect(sim.canUse('optical' as never), 'the Optical turret comes with phase 6').toBe(false);
});

test('the kit expert uses the new towers on this trail; the patient economy player earns more and wins, the rusher who buys Extractors first is punished', () => {
  const kit = play('commander', 'kit', 1, PHASE5);
  expect(kit.won).toBe(true);
  for (const kind of ['disc', 'rail', 'flak', 'polymer']) expect(kit.built?.[kind] ?? 0, `${kind} is built`).toBeGreaterThanOrEqual(1);
  expect(kit.built?.extractor, 'the plain kit never builds an Extractor').toBeUndefined();
  const patient = play('commander', 'greedyBreather', 1, PHASE5);
  expect(patient.won).toBe(true);
  expect(patient.built?.extractor ?? 0, 'the patient player owns Extractors').toBeGreaterThanOrEqual(1);
  expect(patient.earned!, 'and takes in more credits than the plain kit').toBeGreaterThan(kit.earned! * 1.1);
  const rusher = play('commander', 'greedyAlways', 1, PHASE5);
  expect(rusher.won, 'Extractors before guns lose early').toBe(false);
  expect(rusher.wave).toBeLessThanOrEqual(5);
});

const hooks = (page: Page, fn: string, ...args: unknown[]) => page.evaluate(([name, rest]) => (window.__THREE_GAME_TEST_HOOKS__ as unknown as Record<string, (...a: unknown[]) => unknown>)[name as string](...(rest as unknown[])), [fn, args]);
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);

test('Fungus Grove draws its serpentine trail in the canyon look, inside the lane budget', async ({ page, isMobile }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10);
  await hooks(page, 'seed', 7);
  await hooks(page, 'startStage', 'grove');
  await page.waitForTimeout(1500);
  const d = await diag(page);
  expect(d.look).toBe('canyon');
  expect(d.mode).toBe('lane');
  expect(d.fieldPath).toBeCloseTo(map.pathLength, 6);
  await page.screenshot({ path: `artifacts/campaign/grove-empty-${info.project.name}.png` });
  expect(d.renderer.triangles).toBeLessThanOrEqual(isMobile ? 300_000 : 750_000);
  expect(d.renderer.calls).toBeLessThanOrEqual(isMobile ? 160 : 300);
  expect(errors).toEqual([]);
});
