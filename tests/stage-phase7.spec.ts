import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { PHASE7 } from '../src/game/stages/phase7.ts';
import { survive } from '../src/game/stages/survival.ts';
import { laneMapFor } from '../src/sim/laneMap.ts';
import { CLEAR_BONUS } from '../src/sim/config.ts';
import { income, pressureIndex, pressureShape, threat, threatByKind } from '../src/sim/economics.ts';
import { Sim } from '../src/sim/sim.ts';
import { arsenalFor } from '../src/sim/stage.ts';
import { checkCampaignLook } from './helpers/campaign-look.ts';

/**
 * Plan Task K2.12: phase 7, Ice Plateau (Lane), two roads up to the antenna that merge into one. Eight waves in the sawtooth O P P B P P B F, the Tesla,
 * the Vulcan and the Incinerator arriving together, the Flyer (Warden) tasted in wave 3 and met in a crowd in wave 5; each breather walks one road only,
 * and the last wave uses both. The pressure rules (R1, R3) run over every playable phase in balance-rules.spec.ts and the win-rate targets in
 * campaign-balance.spec.ts; this file pins what is particular to the phase.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome' && !info.title.startsWith('Ice Plateau wears'), 'rules are platform independent'));

const map = laneMapFor(PHASE7);
const std = (wave: number) => CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave;
const share = (kind: string, wave: number) => (threatByKind(PHASE7, 'commander', wave)[kind] ?? 0) / threat(PHASE7, 'commander', wave);
const roads = (wave: number) => new Set(PHASE7.waves[wave - 1].map((g) => g.path ?? 0));
function distanceToRoads(x: number, z: number): number {
  let best = Infinity;
  for (const road of map.roads) for (let i = 1; i < road.length; i++) {
    const a = road[i - 1], b = road[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}

test('phase 7 is Ice Plateau: a playable Lane of Act III after Acid Marsh, in its own plateau look', () => {
  const phase = PHASES[6];
  expect(phase).toMatchObject({ n: 7, id: 'phase-7', name: 'Ice Plateau', act: 3, mode: 'lane', look: 'plateau', playable: true });
  // The written phase with its tides laid over it (survival.ts, 2026-12-22): this file pins the phase as it is written.
  expect(phase.stage).toEqual(survive(7, PHASE7));
  expect(phase.story.length).toBeGreaterThanOrEqual(2);
  expect(phase.story.length).toBeLessThanOrEqual(3);
});

test('eight waves in the sawtooth O P P B P P B F, with the arsenal of the schedule', () => {
  expect(PHASE7.waves).toHaveLength(8);
  expect(PHASE7.pattern).toBe('OPPBPPBF');
  expect(new Set(PHASE7.arsenal), 'exactly what the unlock schedule gives phase 7').toEqual(new Set(arsenalFor(7)));
  for (const k of ['tesla', 'vulcan', 'incin']) expect(PHASE7.arsenal).toContain(k);
  expect(PHASES[5].stage.arsenal.every((k) => PHASE7.arsenal.includes(k)), 'cumulative').toBe(true);
  // Plan 2026-12-08-arsenal-aberto: from phase 4 on the whole catalog.
  expect(PHASE7.arsenal.length).toBe(20);
  expect(PHASE7.strike).toBe(true);
  expect([PHASE7.economy.cadet.credits, PHASE7.economy.commander.credits, PHASE7.economy.ace.credits]).toEqual([450, 400, 330]);
});

test('two trails that merge: a main road and a side road joining it at a corner, sharing the rest to the base; every pad reaches a road', () => {
  expect(PHASE7.paths).toHaveLength(1);
  // The third route is the Flyers' straight flight over the cliff: no road, so nothing of it counts as road to cover.
  expect(map.routes).toHaveLength(3);
  expect(map.airRoute).toBe(2);
  expect(map.routes[2].length).toBeLessThan(map.routes[0].length * 0.65);
  const [main, side] = map.routes;
  expect(side.merge).toBeGreaterThan(4);
  expect(main.length - (side.length - side.merge), 'the shared stretch is the main trail from the corner on').toBeGreaterThan(4);
  expect(side.length - side.merge, 'a long shared stretch to defend once').toBeGreaterThanOrEqual(15);
  let pads = 0;
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
    if (map.tileType(c, r) !== 'pad') continue;
    pads += 1;
    expect(distanceToRoads(map.tileX(c), map.tileZ(r)), `pad ${c},${r}`).toBeLessThanOrEqual(2.6);
  }
  // The redesigned plateau marks its pads: 19 of them, two ledges and the two amps.
  expect(pads).toBe(19);
  expect(map.high).toHaveLength(2);
  for (const [c, r] of PHASE7.amps) expect(map.tileType(c, r), `amp ${c},${r}`).toBe('amp');
  for (const [c, r] of PHASE7.blocked) expect(map.tileType(c, r), `blocked ${c},${r}`).toBe('blocked');
});

test('breathers walk one road only, the last wave uses both, and both roads are used before it', () => {
  expect(roads(4).size, 'wave 4').toBe(1);
  expect(roads(7).size, 'wave 7').toBe(1);
  expect(roads(8)).toEqual(new Set([0, 1, 2]));
  // Every Flyer flies, and nothing else does.
  for (const g of PHASE7.waves.flat()) expect(g.path === 2, g.kind).toBe(g.kind === 'warden');
  expect(PHASE7.waves.slice(0, 7).some((w) => w.some((g) => g.path === 1)), 'the side road is met before the finale').toBe(true);
});

test('the Flyer: tasted in wave 3 (at most 12% of the threat), a crowd of at least a quarter in wave 5, none in the breathers', () => {
  expect(PHASE7.waves.findIndex((w) => w.some((g) => g.kind === 'warden')) + 1).toBe(3);
  expect(share('warden', 3)).toBeGreaterThan(0);
  expect(share('warden', 3)).toBeLessThanOrEqual(0.12);
  expect(share('warden', 5)).toBeGreaterThanOrEqual(0.25);
  expect(share('warden', 4)).toBe(0);
  expect(share('warden', 7)).toBe(0);
});

test('the pressure shape follows the sawtooth: .5, 1.0, 1.05, .6, 1.0, 1.1, .6, 1.15 (Commander, the stage factor divided out)', () => {
  const shape = PHASE7.waves.map((_, i) => pressureShape(PHASE7, i + 1));
  const want = [0.5, 1.0, 1.05, 0.6, 1.0, 1.1, 0.6, 1.15];
  want.forEach((w, i) => expect(shape[i], `wave ${i + 1}`).toBeCloseTo(w, 1));
  PHASE7.waves.forEach((_, i) => expect(pressureIndex(PHASE7, 'commander', i + 1)).toBeCloseTo((PHASE7.hp?.commander ?? 1) * shape[i], 10));
});

test('the breathers pay at least what the wave before them paid; the other waves keep the standard bonus', () => {
  const bonus = PHASE7.bonus!;
  expect(bonus).toHaveLength(8);
  bonus.forEach((b, i) => { if (PHASE7.pattern![i] !== 'B') expect(b, `wave ${i + 1}`).toBe(std(i + 1)); });
  for (const w of [4, 7]) expect(income(PHASE7, w), `wave ${w}`).toBeGreaterThanOrEqual(income(PHASE7, w - 1));
});

test('the run starts: bugs of a side-road group come out of the side entry', () => {
  const sim = new Sim('commander', 1, PHASE7);
  expect(sim.totalWaves).toBe(8);
  expect(sim.credits).toBe(400);
  expect(sim.canUse('tesla' as never) && sim.canUse('vulcan' as never) && sim.canUse('incin' as never)).toBe(true);
  expect(sim.canUse('drone'), 'from phase 4 on, every tower').toBe(true);
  const e = sim.spawn('strider', 1, 0, 1);
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  map.routes[1].samplePath(0, p);
  expect(Math.hypot(e.x - p.x, e.z - p.z)).toBeLessThan(0.3);
});

// Phone portrait reads about 10 against 7.1 for the frozen canyon, so the floor is 8 as in phases 4 and 5 (ledger Task 9).
test('Ice Plateau wears its own look: the relay antenna, the fumarole seracs, inside the budgets', async ({ page, isMobile }, info) => {
  test.setTimeout(120_000);
  await checkCampaignLook(page, { stage: 'plateau', look: 'plateau', landmark: 'antenna', signature: 'seracs', min: 6, median: 8, isMobile, project: info.project.name });
});
