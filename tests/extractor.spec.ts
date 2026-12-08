import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { CATALOG_ORDER, SELL_REFUND, TOWER_ART, TOWER_ORDER, TOWER_SCALE, TOWERS, type TowerKind } from '../src/sim/config.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Plan Task K1.4: the Ore extractor. It never fires: every time a wave is cleared it pays +30 / +55 / +85 credits (a flat sum, no compounding),
 * and a run may keep two of them standing. The income is a hook of the mechanic registry that both sims call when a wave is cleared.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const EXTRACTOR = 'extractor' as TowerKind;
const ARSENAL = [...TOWER_ORDER, EXTRACTOR];
const INCOME = [30, 55, 85];

function lane(seed = 1) {
  const sim = new Sim('commander', seed, { ...FREE_LANE_STAGE, id: 'extractor-test', arsenal: ARSENAL });
  sim.credits = 100_000;
  return sim;
}
function siege(seed = 1) {
  const sim = new SiegeSim('commander', seed, { ...FREE_SIEGE_STAGE, id: 'extractor-test', arsenal: ARSENAL });
  sim.credits = 100_000;
  return sim;
}
/** The first `n` pads a lane map offers. */
function pads(sim: Sim, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let c = 0; c < 40 && out.length < n; c++) for (let r = 0; r < 40 && out.length < n; r++) if (sim.canBuild(c, r)) out.push([c, r]);
  expect(out.length, 'the map has the pads the test needs').toBe(n);
  return out;
}
const SIEGE_TILES: [number, number][] = [[10, 6], [11, 6], [12, 6]];

/** The parts of a sim a test reaches into to stage a wave. */
const inner = (sim: Sim | SiegeSim) => sim as unknown as { queue: unknown[]; waveActive: boolean };

/** Ends the wave that was just called without fighting it: nothing is left to spawn and nothing is alive, so the next step clears it. */
function clear(sim: Sim | SiegeSim): { bonus: number; paid: number } {
  const before = sim.credits;
  inner(sim).queue.length = 0;
  sim.enemies.length = 0;
  sim.events.length = 0;
  sim.step(0.02);
  const event = sim.events.find((e) => e.type === 'waveClear');
  expect(event, 'the wave was cleared').toBeDefined();
  const bonus = (event as { bonus: number }).bonus;
  return { bonus, paid: sim.credits - before - bonus };
}

test('Ore extractor is catalog tower #17: support division, economy role, flat income, two at most', () => {
  const t = TOWERS[EXTRACTOR];
  expect(t.name).toBe('Extractor');
  expect(t.div).toBe(4);
  expect(t.roles).toEqual(['economy']);
  expect(t.levels.map((l) => l.cost)).toEqual([120, 100, 160]);
  expect(t.levels.map((l) => l.income)).toEqual(INCOME);
  expect(t.limit).toBe(2);
  expect(CATALOG_ORDER.indexOf(EXTRACTOR), 'after the Piercer').toBeGreaterThan(CATALOG_ORDER.indexOf('rail'));
  expect(TOWER_ORDER, 'free play keeps its five').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
  expect(typeof MECHANICS[EXTRACTOR]?.clear, 'a wave-clear hook, not a gun').toBe('function');
  // Payback in waves: cumulative cost over income (the advisor's 4.0 / 4.0 / 4.5).
  let spent = 0;
  const payback = t.levels.map((l, i) => { spent += l.cost; return spent / INCOME[i]; });
  expect(payback.map((p) => Math.round(p * 10) / 10)).toEqual([4.0, 4.0, 4.5]);
});

test('the model numbers are the ones the Blender cut measured, in world units', () => {
  const index = JSON.parse(readFileSync(join(process.cwd(), 'src/assets/towers/support/index.json'), 'utf8')) as { towers: Record<string, { muzzleHeight: number; muzzleReach: number }> };
  expect(index.towers.extractor, 'the model is in the support division').toBeDefined();
  expect(TOWER_ART[EXTRACTOR].muzzleHeight).toBeCloseTo(index.towers.extractor.muzzleHeight * TOWER_SCALE, 2);
  expect(TOWER_ART[EXTRACTOR].muzzleReach).toBeCloseTo(index.towers.extractor.muzzleReach * TOWER_SCALE, 2);
});

test('pays +30 / +55 / +85 credits at every wave clear, in the lane and in the siege', () => {
  const modes: [string, Sim | SiegeSim, [number, number]][] = [['lane', lane(), pads(lane(), 1)[0]], ['siege', siege(), SIEGE_TILES[0]]];
  for (const [mode, sim, [col, row]] of modes) {
    const tower = sim.place(EXTRACTOR, col, row);
    expect(tower, `${mode}: built`).not.toBeNull();
    for (let level = 0; level < 3; level++) {
      if (level > 0) expect(sim.upgrade(tower!.id)).toBe(true);
      sim.callWave();
      const { paid } = clear(sim);
      expect(paid, `${mode} Mk ${level + 1} pays ${INCOME[level]} on top of the clear bonus`).toBe(INCOME[level]);
    }
  }
});

test('two extractors pay together, and the sim reports the sum', () => {
  const sim = lane();
  const [p, q] = pads(sim, 2);
  sim.place(EXTRACTOR, ...p);
  sim.place(EXTRACTOR, ...q);
  expect(sim.income).toBe(60);
  sim.callWave();
  expect(clear(sim).paid).toBe(60);
  expect(new Sim('commander', 1).income, 'free play has none').toBe(0);
});

test('at most 2 are standing in a run: the third is refused and costs nothing (ruling: selling one frees its slot)', () => {
  for (const mode of ['lane', 'siege'] as const) {
    const sim = mode === 'lane' ? lane() : siege();
    const spots = mode === 'lane' ? pads(sim as Sim, 4) : [...SIEGE_TILES, [13, 6] as [number, number]];
    const a = sim.place(EXTRACTOR, ...spots[0]);
    const b = sim.place(EXTRACTOR, ...spots[1]);
    expect(a && b, `${mode}: two are built`).toBeTruthy();
    expect(sim.atLimit(EXTRACTOR)).toBe(true);
    const before = sim.credits;
    expect(sim.place(EXTRACTOR, ...spots[2]), `${mode}: the third is refused`).toBeNull();
    expect(sim.credits, 'and nothing was charged').toBe(before);
    expect(sim.towers.filter((t) => t.kind === EXTRACTOR)).toHaveLength(2);
    // Other towers are not counted against it.
    expect(sim.place('pulse', ...spots[2]), `${mode}: a Sentinel still goes up`).not.toBeNull();
    expect(sim.sell(a!.id)).toBe(true);
    expect(sim.atLimit(EXTRACTOR)).toBe(false);
    expect(sim.place(EXTRACTOR, ...spots[3]), `${mode}: a freed slot can be used again`).not.toBeNull();
    expect(sim.atLimit('pulse')).toBe(false);
  }
});

test('no income while the wave is running, and calling the next wave early still pays the pending clear', () => {
  const sim = lane();
  const [p] = pads(sim, 1);
  sim.place(EXTRACTOR, ...p);
  sim.callWave();
  const start = sim.credits;
  for (let i = 0; i < 400 && sim.enemies.length + inner(sim).queue.length > 0; i++) sim.step(0.05); // 20 s of the first wave, bugs walking
  expect(inner(sim).waveActive, 'the wave is still being fought').toBe(true);
  expect(sim.credits, 'nothing is paid mid-wave (no towers shoot, so no kills either)').toBe(start);

  // Calling the next wave before this one is cleared merges the two clears into one: the bonus and the extractor's sum are paid at the call.
  const twin = lane();
  twin.callWave();
  for (const s of [sim, twin]) { inner(s).queue.length = 0; if (s.enemies.length === 0) s.spawn('strider', 1); }
  expect(sim.canCallWave).toBe(true);
  expect(sim.earlyBonus - twin.earlyBonus, 'the early call includes the income').toBe(30);
  const before = sim.credits;
  const promised = sim.earlyBonus;
  expect(sim.callWave()).toBe(true);
  expect(sim.credits - before).toBe(promised);
});

test('final review: the last wave still pays its income, but an Extractor never lifts the final score (lane and siege)', () => {
  for (const make of [lane, siege]) {
    const score = (withExtractor: boolean) => {
      const sim = make();
      if (withExtractor) {
        if (sim instanceof Sim) sim.place(EXTRACTOR, ...pads(sim, 1)[0]); else sim.place(EXTRACTOR, ...SIEGE_TILES[0]);
        sim.credits += TOWERS.extractor.levels[0].cost;
      }
      const s = sim as Sim | SiegeSim;
      while (s.wave < s.stage.waves.length - 1) { s.wave += 1; }
      s.callWave();
      const { paid } = clear(s);
      expect(s.phase, 'the run is won').toBe('won');
      return { paid, score: s.score };
    };
    const a = score(true), b = score(false);
    expect(a.paid, 'the last clear pays the income').toBeGreaterThan(0);
    expect(a.score).toBe(b.score);
  }
});

test('selling refunds 70% of everything spent, upgrades included', () => {
  for (const mode of ['lane', 'siege'] as const) {
    const sim = mode === 'lane' ? lane() : siege();
    const [col, row] = mode === 'lane' ? pads(sim as Sim, 1)[0] : SIEGE_TILES[0];
    const tower = sim.place(EXTRACTOR, col, row)!;
    expect(sim.upgrade(tower.id)).toBe(true);
    expect(tower.spent).toBe(220);
    const want = Math.floor(220 * SELL_REFUND);
    expect(sim.sellValue(tower)).toBe(want);
    const before = sim.credits;
    expect(sim.sell(tower.id)).toBe(true);
    expect(sim.credits - before, mode).toBe(want);
    expect(sim.income, 'a sold extractor pays nothing').toBe(0);
  }
});

test('the extractor earns its place only over time: bought at wave 1 of eight it nets +90 / +165 / +215 (advisor table)', () => {
  // Cumulative cost against income over the waves that can be cleared after the purchase: seven clears in an 8-wave phase.
  let spent = 0;
  const net = TOWERS[EXTRACTOR].levels.map((l, i) => { spent += l.cost; return INCOME[i] * 7 - spent; });
  expect(net).toEqual([90, 165, 215]);
});
