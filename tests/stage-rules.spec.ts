import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { CLEAR_BONUS, WAVE_BREAK, type Difficulty } from '../src/sim/config.ts';
import { creditsAvailable, income } from '../src/sim/economics.ts';
import { SIEGE_BREAK } from '../src/sim/siege/config.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { CombatSim } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import { ARSENAL_BY_PHASE, arsenalFor, FREE_LANE_STAGE, FREE_SIEGE_STAGE, type LaneStage, type SiegeStage } from '../src/sim/stage.ts';

/**
 * Plan Task A6: a stage may override the clear bonus of single waves and lengthen single breaks (the sawtooth's breather pays more and
 * lasts longer), and the campaign arsenal is one table. Free play and phases 1-3 set neither override and are unchanged.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const DT = 0.05;

/** Calls the next wave and kills every bug the moment it appears, until the wave clears. Returns the 'waveClear' event bonus. */
function clearWave(sim: CombatSim): number {
  sim.events.length = 0;
  sim.callWave();
  for (let i = 0; i < 20_000; i++) {
    sim.step(DT);
    for (const e of sim.enemies) if (e.alive) sim.damage(e, 1e9, null, true);
    const done = sim.events.find((ev) => ev.type === 'waveClear');
    if (done && done.type === 'waveClear') return done.bonus;
  }
  throw new Error('wave never cleared');
}
/** Waits out the countdown until the next wave starts by itself (so no early-call bonus is paid). */
function waitForNext(sim: CombatSim): void {
  const wave = sim.wave;
  for (let i = 0; i < 20_000 && sim.wave === wave; i++) sim.step(DT);
}

test('bonus override replaces the clear bonus of that wave only', () => {
  const stage: LaneStage = { ...FREE_LANE_STAGE, bonus: [500] };
  const sim = new Sim('commander', 1, stage);
  expect(clearWave(sim)).toBe(500);
  waitForNext(sim);
  expect(clearWave(sim), 'wave 2 keeps the ordinary bonus').toBe(CLEAR_BONUS.base + 2 * CLEAR_BONUS.perWave);
  const siege: SiegeStage = { ...FREE_SIEGE_STAGE, bonus: [333] };
  expect(clearWave(new SiegeSim('commander', 1, siege))).toBe(333);
});

test('breaks extend the countdown', () => {
  const stage: LaneStage = { ...FREE_LANE_STAGE, breaks: [10] };
  const sim = new Sim('commander', 1, stage);
  clearWave(sim);
  expect(sim.nextWaveIn).toBeCloseTo(WAVE_BREAK + 10 - DT, 6);
  waitForNext(sim);
  clearWave(sim);
  expect(sim.nextWaveIn, 'only the break after wave 1 is longer').toBeCloseTo(WAVE_BREAK - DT, 6);
  const siege = new SiegeSim('commander', 1, { ...FREE_SIEGE_STAGE, breaks: [7] });
  clearWave(siege);
  expect(siege.nextWaveIn).toBeCloseTo(SIEGE_BREAK + 7 - DT, 6);
});

test('defaults leave the credit trace of a free game identical', () => {
  // The economics model and the sim agree wave by wave, with and without an override; free play sets no override.
  const cases: [LaneStage, Difficulty][] = [[FREE_LANE_STAGE, 'commander'], [{ ...FREE_LANE_STAGE, bonus: [90, 20, 150] }, 'commander']];
  for (const [stage, d] of cases) {
    const sim = new Sim(d, 1, stage);
    for (let w = 1; w <= 3; w++) {
      expect(sim.credits, `${stage.bonus ? 'override' : 'free'} before wave ${w}`).toBe(creditsAvailable(stage, d, w));
      clearWave(sim);
      waitForNext(sim);
    }
  }
  expect(income({ ...FREE_LANE_STAGE, bonus: [90] }, 1) - income(FREE_LANE_STAGE, 1)).toBe(90 - (CLEAR_BONUS.base + CLEAR_BONUS.perWave));
  expect(FREE_LANE_STAGE.bonus).toBeUndefined();
  expect(FREE_LANE_STAGE.breaks).toBeUndefined();
  expect(FREE_SIEGE_STAGE.bonus).toBeUndefined();
});

test('ARSENAL_BY_PHASE is cumulative, adds at most 3 per phase, has all 20 by phase 10 and keeps phases 1-3', () => {
  let previous: readonly string[] = [];
  for (let n = 1; n <= 10; n++) {
    const arsenal = ARSENAL_BY_PHASE[n];
    expect(arsenal, `phase ${n}`).toBeDefined();
    expect(new Set(arsenal).size, `phase ${n} has no duplicates`).toBe(arsenal.length);
    expect(arsenal.slice(0, previous.length), `phase ${n} keeps phase ${n - 1}`).toEqual(previous);
    expect(arsenal.length - previous.length, `phase ${n} additions`).toBeLessThanOrEqual(3);
    previous = arsenal;
  }
  expect(previous.length).toBe(20);
  // Phases 1-3 are the campaign as shipped; kinds that do not exist yet are filtered out when read.
  for (const n of [1, 2, 3]) expect(arsenalFor(n), `phase ${n}`).toEqual(PHASES[n - 1].stage.arsenal);
  expect(arsenalFor(10).every((k) => ['pulse', 'cryo', 'nova', 'rail'].includes(k)), 'only implemented kinds are offered').toBe(true);
});
