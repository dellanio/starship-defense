import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { play, survey, type ProfileName } from '../scripts/bots.ts';
import { ENEMIES, TOWERS, type Difficulty, type Role, type WaveGroup } from '../src/sim/config.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';

/**
 * Plan Task A7: bots that pick towers by role, so every later phase can be surveyed without writing a new script per tower. The kit
 * profile reads the arsenal's roles and what the next waves bring; the five legacy profiles and their random streams are untouched.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const PHASE3 = PHASES[2].stage as LaneStage;

test('legacy profiles still replay the baseline', () => {
  test.setTimeout(60_000);
  const baseline = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/lane-baseline.json'), 'utf8')) as Record<string, unknown>;
  for (const key of Object.keys(baseline).slice(-3)) {
    const [level, profile, seed] = key.split(':');
    expect(play(level as Difficulty, profile as ProfileName, Number(seed)), key).toEqual(baseline[key]);
  }
});

test('kit on phase 3 builds a cryo by wave 3 and wins Commander at least as often as expert minus 10 points', () => {
  test.setTimeout(120_000);
  for (let seed = 1; seed <= 5; seed++) {
    const run = play('commander', 'kit', seed, PHASE3);
    expect(run.firstWave?.cryo, `seed ${seed}: first cryo`).toBeLessThanOrEqual(3);
    expect(run.firstWave?.pulse, `seed ${seed}: the core gun comes first`).toBeLessThanOrEqual(run.firstWave?.cryo ?? 99);
  }
  const kit = survey('commander', 'kit', 20, 1, PHASE3);
  const expert = survey('commander', 'expert', 20, 1, PHASE3);
  expect(kit.wins, `kit ${kit.wins} vs expert ${expert.wins}`).toBeGreaterThanOrEqual(expert.wins - 0.1);
});

test('kit with a detector in the arsenal builds one before the first camo wave on a fixture stage', () => {
  const g = (kind: WaveGroup['kind'], count: number, gap: number, delay = 0): WaveGroup => ({ kind, count, gap, delay, hpScale: 1 });
  const stage: LaneStage = {
    ...FREE_LANE_STAGE, id: 'fixture-detect', arsenal: ['pulse', 'cryo'],
    waves: [[g('skitter', 8, 0.9)], [g('skitter', 10, 0.7)], [g('strider', 6, 1.2)], [g('strider', 8, 1.0)]],
  };
  // No catalog detector exists yet: lend the Cryo the detect role and make Striders camouflaged, only for this test.
  const roles = TOWERS.cryo.roles;
  const camo = ENEMIES.strider.camo;
  TOWERS.cryo.roles = ['detect'];
  try {
    // Control run: with nothing hidden coming, a detector is never worth building.
    expect(play('commander', 'kit', 1, stage).firstWave?.cryo, 'no camo, no detector').toBeUndefined();
    ENEMIES.strider.camo = true;
    for (let seed = 1; seed <= 3; seed++) {
      const run = play('commander', 'kit', seed, stage);
      expect(run.firstWave?.cryo, `seed ${seed}: a detector before wave 3`).toBeLessThanOrEqual(2);
      expect(run.firstWave?.cryo, `seed ${seed}: not wasted before the camo wave is in sight`).toBeGreaterThanOrEqual(1);
    }
  } finally {
    TOWERS.cryo.roles = roles as Role[];
    if (camo === undefined) delete ENEMIES.strider.camo; else ENEMIES.strider.camo = camo;
  }
});
