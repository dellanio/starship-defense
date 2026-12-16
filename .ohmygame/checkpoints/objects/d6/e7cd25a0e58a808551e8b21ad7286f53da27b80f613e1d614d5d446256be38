import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { survey } from '../scripts/bots.ts';
import { catalogGames } from '../scripts/catalog-games.ts';
import { playSiege, type SiegeSkill } from '../scripts/siege-bot.ts';
import { FREE_LANE_CATALOG, FREE_SIEGE_CATALOG } from '../src/sim/catalog.ts';
import { CATALOG_ORDER, type Difficulty } from '../src/sim/config.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE } from '../src/sim/stage.ts';
import { threatByKind } from '../src/sim/economics.ts';

/**
 * Plan Task C1: the free-play Catalog arsenal. Twenty towers (no Ricochet) on the free lane and the free siege, the free waves with the Stalker and the
 * Burrower folded into the back half and a breather every third wave, tuned with the simulated players to the campaign's ledger targets: idle never wins;
 * Cadet casual at least 90%; Commander expert at least 90%, casual 30-80%; Ace expert 60-95%, casual at most 20%. A recording of a few games guards the
 * tuning as tests/fixtures/lane-baseline.json guards the classic lane.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 600_000 });

test('the Catalog stages: every catalog tower and no Ricochet, the free maps, the classic stages untouched', () => {
  for (const [cat, free] of [[FREE_LANE_CATALOG, FREE_LANE_STAGE], [FREE_SIEGE_CATALOG, FREE_SIEGE_STAGE]] as const) {
    expect(cat.arsenal).toHaveLength(20);
    expect(new Set(cat.arsenal)).toEqual(new Set(CATALOG_ORDER));
    expect(cat.arsenal).not.toContain('arc');
    expect(cat.waves).toHaveLength(free.waves.length);
    expect(cat.id).not.toBe(free.id);
    expect(free.arsenal, 'the classic five stay').toEqual(['pulse', 'cryo', 'arc', 'nova', 'rail']);
    expect(free.hp, 'classic free play has no stage health factor').toBeUndefined();
  }
});

test('the Stalker and the Burrower come only in the back half; every third wave but the last is a breather', () => {
  const kinds = (w: { kind: string }[]) => new Set(w.map((g) => g.kind));
  FREE_LANE_CATALOG.waves.forEach((w, i) => { if (i < 8) { expect(kinds(w).has('stalker'), `lane wave ${i + 1}`).toBe(false); expect(kinds(w).has('burrower')).toBe(false); } });
  for (let i = 8; i < 15; i++) expect(kinds(FREE_LANE_CATALOG.waves[i]).has('stalker') || kinds(FREE_LANE_CATALOG.waves[i]).has('burrower'), `lane wave ${i + 1}`).toBe(true);
  FREE_SIEGE_CATALOG.waves.forEach((w, i) => { if (i < 5) expect(kinds(w).has('stalker') || kinds(w).has('burrower'), `siege wave ${i + 1}`).toBe(false); });
  for (let i = 5; i < 10; i++) expect(kinds(FREE_SIEGE_CATALOG.waves[i]).has('stalker') || kinds(FREE_SIEGE_CATALOG.waves[i]).has('burrower'), `siege wave ${i + 1}`).toBe(true);
  const total = (stage: typeof FREE_LANE_CATALOG | typeof FREE_SIEGE_CATALOG, w: number) => Object.values(threatByKind(stage, 'commander', w)).reduce((a, b) => a + b, 0);
  for (const stage of [FREE_LANE_CATALOG, FREE_SIEGE_CATALOG]) {
    for (let w = 3; w < stage.waves.length; w += 3) expect(total(stage, w), `${stage.id} breather ${w}`).toBeLessThan(0.75 * total(stage, w - 1));
  }
});

const lane = (level: Difficulty, who: 'idle' | 'kit' | 'kitCasual') => survey(level, who, who === 'idle' ? 1 : 20, 1, FREE_LANE_CATALOG).wins;
const siege = (level: Difficulty, who: 'idle' | SiegeSkill) => {
  const runs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => (who === 'idle' ? playSiege(level, 'idle', seed, { stage: FREE_SIEGE_CATALOG }) : playSiege(level, 'defence', seed, { skill: who, stage: FREE_SIEGE_CATALOG })));
  return runs.filter((r) => r.won).length / runs.length;
};

for (const mode of ['lane', 'siege'] as const) {
  const expert = (l: Difficulty) => (mode === 'lane' ? lane(l, 'kit') : siege(l, 'expert'));
  const casual = (l: Difficulty) => (mode === 'lane' ? lane(l, 'kitCasual') : siege(l, 'casual'));
  test(`Catalog ${mode}: idle never wins`, () => { for (const l of ['cadet', 'commander', 'ace'] as const) expect(mode === 'lane' ? lane(l, 'idle') : siege(l, 'idle'), l).toBe(0); });
  test(`Catalog ${mode}: Cadet casual wins at least 90%`, () => expect(casual('cadet')).toBeGreaterThanOrEqual(0.9));
  test(`Catalog ${mode}: Commander expert wins at least 90%, casual 30-80%`, () => {
    expect(expert('commander')).toBeGreaterThanOrEqual(0.9);
    const c = casual('commander');
    expect(c).toBeGreaterThanOrEqual(0.3);
    expect(c).toBeLessThanOrEqual(0.8);
  });
  test(`Catalog ${mode}: Ace expert wins 60-95%, casual at most 20%`, () => {
    const e = expert('ace');
    expect(e).toBeGreaterThanOrEqual(0.6);
    expect(e).toBeLessThanOrEqual(0.95);
    expect(casual('ace')).toBeLessThanOrEqual(0.2);
  });
}

test('recorded Catalog games replay to the same result', () => {
  const baseline = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/catalog-baseline.json'), 'utf8')) as Record<string, unknown>;
  expect(Object.keys(baseline)).toHaveLength(15);
  expect(catalogGames()).toEqual(baseline);
});
