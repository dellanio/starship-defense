import { expect, test } from '@playwright/test';
import { ARCHETYPES, coverage, creditsAvailable, effectiveDps, perCredit, pressureIndex, pressureShape, threat } from '../src/sim/economics.ts';
import { WRITTEN } from './helpers/legacy-arsenal.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';

/**
 * The advisor's economics model as a pure module (plan Task A2). These numbers come from the advisor notes (B2, B3, A3) and from
 * the real stage data; they are the yardstick every later balance rule is measured with, so they are pinned here.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const lane = ARCHETYPES.lane;

test('legacy rows reproduce the advisor table', () => {
  // [kind, level index, archetype, per credit]; the economics model is saturated, per cumulative credit.
  const rows: [Parameters<typeof perCredit>[0], 0 | 1 | 2, keyof typeof lane, number][] = [
    ['pulse', 0, 'swarm', 0.42], ['pulse', 0, 'line', 0.39], ['pulse', 0, 'armored', 0.12], ['pulse', 2, 'armored', 0.33],
    ['nova', 1, 'swarm', 0.96], ['rail', 0, 'line', 0.52], ['rail', 2, 'armored', 0.57], ['cryo', 0, 'swarm', 0.65], ['arc', 2, 'shielded', 0.92],
  ];
  for (const [kind, level, arch, want] of rows) {
    expect(perCredit(kind, level, lane[arch], 'lane'), `${kind} L${level + 1} ${arch}`).toBeCloseTo(want, 1);
    expect(Math.abs(perCredit(kind, level, lane[arch], 'lane') - want), `${kind} L${level + 1} ${arch} within 0.02`).toBeLessThanOrEqual(0.02);
  }
  // E is per credit times the cumulative cost: pulse L1 costs 70, L2 80, L3 140.
  expect(effectiveDps('pulse', 0, lane.swarm, 'lane')).toBeCloseTo(perCredit('pulse', 0, lane.swarm, 'lane') * 70, 6);
  expect(effectiveDps('pulse', 2, lane.swarm, 'lane')).toBeCloseTo(perCredit('pulse', 2, lane.swarm, 'lane') * 290, 6);
});

test('credits available for free play Commander', () => {
  const want = [260, 343, 471, 604, 834, 1033, 1265, 1540, 1910, 2189, 2589, 3010, 3364, 3843, 4663];
  expect(want.map((_, i) => creditsAvailable(FREE_LANE_STAGE, 'commander', i + 1))).toEqual(want);
});

test('pressure index of P1 and P3 matches the fit', () => {
  // P3 is the advisor's row. The advisor's P1 row (.53 .91 1.11 1.09 .89 1.02) does not reproduce from the stage data with the formula of
  // notes A3 (wave 1 is the same eight Scouts as P3 wave 1, so it cannot differ from P3's .48): the row pinned here is the formula's (ledger ruling).
  // The rows are the wave shape; each is multiplied by the Commander hull factor the stage carries today, on the phase as it is written.
  const hull = (phase: number) => WRITTEN[phase].hp?.commander ?? 1;
  const fit: [number, number[]][] = [[0, [0.48, 0.82, 0.99, 0.96, 0.77, 0.88].map((v) => v * hull(0))], [2, [0.48, 1.03, 0.85, 1.24, 0.9, 1.03].map((v) => (v * hull(2)) / 1.15)]]; // the advisor row of phase 3 was taken at 1.15
  for (const [phase, want] of fit) {
    const stage = WRITTEN[phase];
    // The fit is rounded to .01 before the hull multiplies it, so the slack grows with the hull: .04 at the 2.06 it was set with.
    want.forEach((pi, i) => expect(Math.abs(pressureIndex(stage, 'commander', i + 1) - pi), `phase ${phase + 1} wave ${i + 1}`).toBeLessThanOrEqual(0.0194 * hull(phase)));
  }
});

test('the pressure shape is the index with the own Commander hardening of the stage divided out', () => {
  // A stage with no Commander hp factor: the shape is the index. Phase 3 carries one: the shape is the index over it, wave by wave.
  // Phase 1 without its own hardening stands in for a stage that has none.
  const p1 = { ...WRITTEN[0], hp: undefined } as LaneStage, p3 = WRITTEN[2];
  expect(p1.hp?.commander).toBeUndefined();
  for (let w = 1; w <= p1.waves.length; w++) expect(pressureShape(p1, w), `phase 1 wave ${w}`).toBe(pressureIndex(p1, 'commander', w));
  const hull = p3.hp!.commander!;
  expect(hull).toBeGreaterThan(1);
  for (let w = 1; w <= p3.waves.length; w++) expect(pressureShape(p3, w), `phase 3 wave ${w}`).toBeCloseTo(pressureIndex(p3, 'commander', w) / hull, 10);
  // Hardening Commander moves the index and leaves the shape where it was; Cadet and Ace never enter it.
  const hard = { ...p1, hp: { commander: 1.5, ace: 3 } } as typeof p1;
  expect(pressureIndex(hard, 'commander', 3)).toBeCloseTo(1.5 * pressureIndex(p1, 'commander', 3), 10);
  expect(pressureShape(hard, 3)).toBeCloseTo(pressureShape(p1, 3), 10);
});

test('the siege fit is flat and threat is hit points hardened by armor', () => {
  const p2 = WRITTEN[1];
  // Phase 2 (Siege): an opener inside the 0.40-0.65 band, then flat at about 0.85: the pump outside the wall takes guns from the base,
  // so the swarm itself is lighter than a plain siege's.
  // The bands were set with the Commander hull at 0.7; the retune of 2026-12-12 raised it to 1.1, so the index is read at the old hull: the shape is what is judged.
  const at07 = (w: number) => (pressureIndex(p2, 'commander', w) * 0.7) / (p2.hp?.commander ?? 1);
  expect(at07(1)).toBeGreaterThanOrEqual(0.4);
  expect(at07(1)).toBeLessThanOrEqual(0.65);
  for (let w = 2; w <= p2.waves.length; w++) expect(Math.abs(at07(w) - 0.85), `phase 2 wave ${w}`).toBeLessThanOrEqual(0.1);
  // Eight Scouts at 1.15 x Commander 1.2 x the phase's own 2.405 x 42 hp, no armor, no shield, wave scale 1: worked by hand.
  expect(threat(WRITTEN[0], 'commander', 1)).toBeCloseTo(8 * 1.15 * 1.2 * 42 * 2.405, 6);
  // The advisor's 85,818 for free-play wave 15 is hit points plus shields only; armor weighting (1 + 0.06 x armor) adds about a fifth.
  expect(threat(FREE_LANE_STAGE, 'commander', 15) / 85818).toBeGreaterThan(1.2);
  expect(threat(FREE_LANE_STAGE, 'commander', 15) / 85818).toBeLessThan(1.22);
});

test('coverage at range 2.6 and 5.0 on the free lane matches 7.4 and 20.0 tiles', () => {
  const stage: LaneStage = FREE_LANE_STAGE;
  expect(Math.abs(coverage(stage, 2.6) / 7.4 - 1)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(coverage(stage, 5.0) / 20.0 - 1)).toBeLessThanOrEqual(0.05);
  expect(coverage(stage, 8.0)).toBeGreaterThan(coverage(stage, 6.4));
});
