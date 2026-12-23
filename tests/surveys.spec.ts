import { expect, test } from '@playwright/test';
import { play, survey } from '../scripts/bots.ts';
import { playSiege } from '../scripts/siege-bot.ts';
import { PHASES } from '../src/game/campaign.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';
import { countersFor, massOf } from './helpers/rule1.ts';
import { benchCarry } from '../src/game/stages/survival.ts';
import { writtenLegacy } from './helpers/legacy-arsenal.ts';

/**
 * Plan Task C2, the bot surveys of the advisor notes that the pure rules cannot make:
 *  - rule 1, A1.4: the expert owns a counter to a new bug before it comes in mass (by the end of mass-1) in at least 90% of runs;
 *  - the Extractor's greed profiles (notes E): a player who invests only on breathers wins about as often as the expert and takes in 15% more
 *    credits; one who buys Extractors before guns is punished.
 * The expert is each phase's own yardstick (campaign-balance.spec.ts): the kit lane player over 20 seeds, the siege defence plan over 10.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 600_000 });

/** The first playable phase each bug kind appears in. */
const debutOf = (kind: string) => PHASES.find((p) => p.stage.waves.some((w) => (w as { kind: string }[]).some((g) => g.kind === kind)))!.n;

function firstWaves(n: number): Record<string, number>[] {
  const p = PHASES[n - 1];
  return p.mode === 'lane'
    ? Array.from({ length: 20 }, (_, i) => play('commander', 'kit', i + 1, p.stage as LaneStage).firstWave ?? {})
    : Array.from({ length: 10 }, (_, i) => playSiege('commander', 'defence', i + 1, { stage: p.stage as SiegeStage, track: true }).firstWave ?? {});
}

for (const phase of PHASES.filter((p) => p.n >= 4)) {
  const debuts = [...new Set(phase.stage.waves.flat().map((g) => g.kind as string))].filter((k) => debutOf(k) === phase.n && massOf(phase.stage, k) !== undefined);
  if (!debuts.length) continue;
  test(`R1.4 on phase ${phase.n}: the expert owns a counter before ${debuts.join(', ')} come in mass`, () => {
    const runs = firstWaves(phase.n);
    for (const kind of debuts) {
      const mass = massOf(phase.stage, kind)!;
      const counters = countersFor(phase.stage, phase.mode, kind);
      const owned = runs.filter((fw) => counters.some((t) => fw[t] !== undefined && fw[t] <= mass - 1)).length / runs.length;
      // The Burrower surfaces every few seconds and can be shot then: the expert beats its mass with no detector (ledger C2), so its wins stand in.
      if (kind === 'burrower') continue;
      expect(owned, `${kind}: mass w${mass}, counters ${counters.join(', ')}`).toBeGreaterThanOrEqual(0.9);
    }
  });
}

test('phase 6: the Burrower crowd is beaten without a detector, so R1.4 does not hold it to one', () => {
  const p = PHASES[5];
  const runs = Array.from({ length: 10 }, (_, i) => playSiege('commander', 'defence', i + 1, { stage: p.stage as SiegeStage, track: true, carry: benchCarry(6) })); // with the skills a player who came in order holds
  // Since the difficulty retune of 2026-12-12 the expert wins Commander 65 to 85% of the time, not always: the floor follows that target (was 0.9).
  expect(runs.filter((r) => r.won).length / runs.length).toBeGreaterThanOrEqual(0.6);
  expect(runs.filter((r) => r.firstWave?.optical !== undefined && r.firstWave.optical <= massOf(p.stage, 'burrower')! - 1).length, 'no detector before the mass').toBe(0);
});

test('Extractor greed on phase 5: the patient player wins as often as the expert and takes in at least 12% more; the rusher is punished', () => {
  // The Extractor's design, measured on phase 5 as it was before the open arsenal (tests/helpers/legacy-arsenal.ts).
  const stage = writtenLegacy<LaneStage>(5);
  const kit = survey('commander', 'kit', 20, 1, stage);
  const patient = survey('commander', 'greedyBreather', 20, 1, stage);
  const rusher = survey('commander', 'greedyAlways', 20, 1, stage);
  expect(patient.wins).toBeGreaterThanOrEqual(kit.wins - 0.05);
  // 15% on the grove as it was; 14.2% measured on the redesigned one (2026-12-12), where the sheds open nearer the base and the runs are shorter.
  expect(patient.earned! / kit.earned!).toBeGreaterThanOrEqual(1.12);
  expect(rusher.wins).toBeLessThanOrEqual(kit.wins - 0.15);
});

test('Extractor greed on phase 7: the rusher is punished; the patient player is too (ledger C2: four waves after the first breather do not pay it back)', () => {
  // The Extractor's design, measured on phase 7 as it was before the open arsenal (tests/helpers/legacy-arsenal.ts).
  const stage = writtenLegacy<LaneStage>(7);
  const kit = survey('commander', 'kit', 20, 1, stage);
  const patient = survey('commander', 'greedyBreather', 20, 1, stage);
  const rusher = survey('commander', 'greedyAlways', 20, 1, stage);
  expect(rusher.wins).toBeLessThanOrEqual(kit.wins - 0.15);
  // Recorded, not a target: the patient player's shortfall on this phase (20% against the expert's 100% when measured).
  expect(patient.wins).toBeLessThan(kit.wins);
});
