import { arsenalFor } from '../src/sim/stage.ts';
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { ENEMIES, TOWER_ORDER, TOWERS, WAVES, type EnemyKind, type TowerKind } from '../src/sim/config.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';

/**
 * Characterization tests for the 20-tower program (plan Task A1). They pass on creation: their job is to fail the moment a later task
 * changes what free play and the finished campaign phases are made of. Break a number here only on purpose, with a ledger ruling.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const CLASSIC: TowerKind[] = ['pulse', 'cryo', 'arc', 'nova', 'rail'];

/** [cost, damage, range, rate, splash, chain, slow] per level; 0 where the field does not exist. */
const LEGACY_ROWS: Record<string, number[][]> = {
  pulse: [[70, 11, 2.6, 2.8, 0, 0, 0], [80, 18, 2.8, 3.4, 0, 0, 0], [140, 31, 3.1, 4.2, 0, 0, 0]],
  cryo: [[90, 5, 2.0, 0.9, 0, 0, 0.35], [90, 9, 2.25, 1.0, 0, 0, 0.45], [150, 16, 2.6, 1.1, 0, 0, 0.55]],
  arc: [[120, 24, 2.5, 1.1, 0, 3, 0], [120, 40, 2.7, 1.2, 0, 4, 0], [210, 66, 2.9, 1.35, 0, 6, 0]],
  nova: [[150, 46, 4.2, 0.55, 1.1, 0, 0], [140, 82, 4.6, 0.6, 1.25, 0, 0], [250, 145, 5.0, 0.68, 1.5, 0, 0]],
  rail: [[200, 150, 5.0, 0.4, 0, 0, 0], [190, 290, 5.6, 0.45, 0, 0, 0], [320, 560, 6.4, 0.52, 0, 0, 0]],
};

/** [hp, shield, armor, speed, reward, leak, radius, hover] per kind. */
const LEGACY_ENEMIES: Record<string, number[]> = {
  skitter: [42, 0, 0, 1.75, 6, 1, 0.24, 0.3],
  strider: [105, 0, 1, 1.05, 10, 1, 0.32, 0.36],
  mite: [22, 0, 0, 1.45, 2, 1, 0.16, 0.18],
  bulwark: [380, 0, 8, 0.65, 24, 3, 0.42, 0.34],
  warden: [150, 160, 0, 0.9, 18, 2, 0.34, 0.5],
  leviathan: [3600, 900, 5, 0.46, 220, 10, 0.75, 0.7],
  ram: [2600, 0, 6, 0.5, 300, 12, 0.8, 0.55],
};

test('legacy tower table is frozen', () => {
  for (const [kind, rows] of Object.entries(LEGACY_ROWS)) {
    const levels = TOWERS[kind as TowerKind].levels;
    expect(levels.map((l) => [l.cost, l.damage, l.range, l.rate, l.splash ?? 0, l.chain ?? 0, l.slow ?? 0]), kind).toEqual(rows);
    // A legacy level never grows catalog parameters: they belong to the new towers only.
    for (const l of levels) expect(Object.keys(l).every((k) => ['cost', 'damage', 'range', 'rate', 'splash', 'chain', 'slow'].includes(k)), `${kind} keys`).toBe(true);
  }
  expect(TOWERS.pulse.name).toBe('Sentinel');
  expect(TOWERS.arc.name).toBe('Ricochet');
});

test('free play arsenals are the classic five', () => {
  expect(TOWER_ORDER).toEqual(CLASSIC);
  expect(FREE_LANE_STAGE.arsenal).toEqual(CLASSIC);
  expect(FREE_SIEGE_STAGE.arsenal).toEqual(CLASSIC);
});

test('legacy enemies and the 15 free waves are frozen', () => {
  for (const [kind, row] of Object.entries(LEGACY_ENEMIES)) {
    const e = ENEMIES[kind as EnemyKind];
    expect([e.hp, e.shield, e.armor, e.speed, e.reward, e.leak, e.radius, e.hover], kind).toEqual(row);
  }
  expect(WAVES.length).toBe(15);
  expect(createHash('sha256').update(JSON.stringify(WAVES)).digest('hex')).toBe('ad6fbe4c71f296c9ed6831e31f9955371fc80f416f672a51576a3090d5581e86');
});

// Plan 2026-12-08-arsenal-aberto: phases 1-3 no longer keep their one- and two-gun arsenals; they read the open schedule (tests/arsenal-schedule.spec.ts).
test('phases 1-3 follow the open arsenal schedule', () => {
  for (const n of [1, 2, 3]) expect(PHASES[n - 1].stage.arsenal, `phase ${n}`).toEqual(arsenalFor(n));
});
