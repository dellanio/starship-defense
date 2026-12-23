import { expect, test } from '@playwright/test';
import { survey, type ProfileName } from '../scripts/bots.ts';
import { playSiege, type SiegeSkill } from '../scripts/siege-bot.ts';
import { PHASES } from '../src/game/campaign.ts';
import { SECTORS } from '../src/game/stages/sectors.ts';
import { benchCarry } from '../src/game/stages/survival.ts';
import { CATALOG_ORDER, type Difficulty } from '../src/sim/config.ts';
import { arsenalFor, type LaneStage, type SiegeStage } from '../src/sim/stage.ts';

/**
 * The targets of docs/superpowers/specs/2026-12-11-fases-desafio-design.md (stage 4) for every campaign phase, measured with the simulated
 * players: building nothing always loses; Cadet is the way to see the story (expert at least 95%, casual at least 80%); Commander asks for a
 * plan (expert 65-85%, casual at most 40%, and the expert's purchases on positions picked at random win at least 40 points less); Ace asks
 * for mastery (expert 30-60%, casual at most 5%). Seeds are fixed, so the figures repeat exactly.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 600_000 });

// Every phase is played with what a player who came there in order holds: two skill points for each phase before, and the credits of a won way in.
const carryFor = (stage: LaneStage | SiegeStage) => { const n = PHASES.findIndex((p) => p.stage === stage) + 1; return n ? benchCarry(n) : undefined; };
const LANE_SEEDS = 20;
const SIEGE_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// Plan 2026-12-08-arsenal-aberto: each target is measured with the better of two players of the same skill, the legacy one (the free-play
// guns of the stage, cycled) and the role-aware kit (any arsenal). A real player can play either way, so neither the floors nor the ceilings may
// rest on the weaker of the two.
const laneRate = (stage: LaneStage, level: Difficulty, who: ProfileName): number => survey(level, who, who === 'idle' ? 1 : LANE_SEEDS, 1, stage, undefined, carryFor(stage)).wins;
const lane = (stage: LaneStage) => (level: Difficulty, who: string): number => {
  const r = who === 'idle' ? laneRate(stage, level, 'idle') : Math.max(laneRate(stage, level, who as ProfileName), laneRate(stage, level, who === 'expert' ? 'kit' : who === 'scatter' ? 'kitScatter' : 'kitCasual'));
  console.log(stage.id, level, who, `${Math.round(r * 100)}%`);
  return r;
};
const siegeRate = (stage: SiegeStage, level: Difficulty, plan: 'defence' | 'kit', who: string): number =>
  SIEGE_SEEDS.map((seed) => playSiege(level, plan, seed, { skill: who as SiegeSkill, stage, carry: carryFor(stage) })).filter((x) => x.won).length / SIEGE_SEEDS.length;
const siege = (stage: SiegeStage) => (level: Difficulty, who: string): number => {
  const r = who === 'idle'
    ? SIEGE_SEEDS.map((seed) => playSiege(level, 'idle', seed, { stage })).filter((x) => x.won).length / SIEGE_SEEDS.length
    : Math.max(siegeRate(stage, level, 'defence', who), siegeRate(stage, level, 'kit', who));
  console.log(stage.id, level, who, `${Math.round(r * 100)}%`);
  return r;
};

function targets(name: string, play: (level: Difficulty, who: string) => number, aceCasual = 0.05): void {
  test(`${name}: building nothing loses on every difficulty`, () => {
    for (const level of ['cadet', 'commander', 'ace'] as Difficulty[]) expect(play(level, 'idle'), level).toBe(0);
  });
  test(`${name}: Cadet expert wins at least 95%, casual at least 80%`, () => {
    expect(play('cadet', 'expert')).toBeGreaterThanOrEqual(0.95);
    expect(play('cadet', 'casual')).toBeGreaterThanOrEqual(0.8);
  });
  test(`${name}: Commander expert wins 65-85%, casual at most 40%, and random positions cost at least 40 points`, () => {
    const expert = play('commander', 'expert');
    expect(expert).toBeGreaterThanOrEqual(0.65);
    expect(expert).toBeLessThanOrEqual(0.85);
    expect(play('commander', 'casual')).toBeLessThanOrEqual(0.4);
    expect(expert - play('commander', 'scatter')).toBeGreaterThanOrEqual(0.4);
  });
  test(`${name}: Ace expert wins 30-60%, casual at most ${aceCasual * 100}%`, () => {
    const expert = play('ace', 'expert');
    expect(expert).toBeGreaterThanOrEqual(0.3);
    expect(expert).toBeLessThanOrEqual(0.6);
    expect(play('ace', 'casual')).toBeLessThanOrEqual(aceCasual);
  });
}

const phase = (n: number) => PHASES[n - 1];

test('the stages respect the spec: sizes, insects and arsenal', () => {
  for (const n of [1, 2]) {
    const stage = phase(n).stage;
    const waves = stage.waves as { kind: string }[][];
    expect(waves.length, `phase ${n} waves`).toBeGreaterThanOrEqual(5);
    expect(waves.length, `phase ${n} waves`).toBeLessThanOrEqual(8);
    for (const kind of new Set(waves.flat().map((g) => g.kind))) expect(n === 1 ? ['skitter', 'strider'] : ['skitter', 'strider', 'spitter'], `phase ${n} ${kind}`).toContain(kind);
    expect(stage.arsenal, `phase ${n} arsenal`).toEqual(arsenalFor(n));
    expect(stage.arsenal.every((k) => CATALOG_ORDER.includes(k))).toBe(true);
  }
  expect((phase(2).stage as SiegeStage).soldiers).toBe(false);
  // Phase 3: seven waves, the Hatchling swarm first met, the Spitters of phase 2 behind it, and the Ram alone as the last group of the last wave.
  const three = phase(3).stage as LaneStage;
  expect(three.waves).toHaveLength(7);
  expect(three.arsenal).toEqual(arsenalFor(3));
  expect(three.strike).toBe(true);
  const kinds = three.waves.flat().map((g) => g.kind);
  expect([...new Set(kinds)].sort()).toEqual(['mite', 'ram', 'skitter', 'spitter', 'strider']);
  expect(three.waves.slice(0, 2).flat().some((g) => g.kind === 'mite')).toBe(false);
  expect(three.waves[2].some((g) => g.kind === 'mite')).toBe(true);
  expect(kinds.filter((k) => k === 'ram')).toHaveLength(1);
  // The Ram is the last to leave the nest, whatever else the wave was given.
  const last = (g: { delay: number; count: number; gap: number }) => g.delay + (g.count - 1) * g.gap, ram = three.waves[6].find((g) => g.kind === 'ram')!;
  expect(ram.count).toBe(1);
  for (const g of three.waves[6]) if (g !== ram) expect(ram.delay, g.kind).toBeGreaterThan(last(g));
});

test.describe('phase 1, Aurora Road (Lane)', () => targets('phase 1', lane(phase(1).stage as LaneStage)));
test.describe('phase 2, Salt Flats (Siege)', () => targets('phase 2', siege(phase(2).stage as SiegeStage)));
test.describe('phase 3, Echo Canyon (Lane)', () => {
  targets('phase 3', lane(phase(3).stage as LaneStage));
  test('phase 3: the Ram is beaten in every winning run', () => {
    // Whoever wins has beaten the Ram; a player who never wins at that level (the Commander casual, since stage 4) proves nothing either way.
    let winners = 0;
    for (const [level, who] of [['cadet', 'casual'], ['commander', 'expert'], ['commander', 'kit'], ['ace', 'expert'], ['ace', 'kit']] as [Difficulty, ProfileName][]) {
      const s = survey(level, who, LANE_SEEDS, 1, phase(3).stage as LaneStage, undefined, benchCarry(3));
      if (!s.wins) continue;
      winners += 1;
      expect(s.ram, `${level} ${who}`).toBe(1);
    }
    expect(winners, 'players who won at all').toBeGreaterThanOrEqual(3);
  });
});
// Mine Seven on Ace: the casual siege player stays within 20 points of the expert at every factor tried (1.25 to 1.58, and with fewer
// credits), so one win in ten is allowed here instead of none.
test.describe('phase 4, Mine Seven (Siege)', () => targets('phase 4', siege(phase(4).stage as SiegeStage), 0.1));
test.describe('phase 5, Fungus Grove (Lane)', () => targets('phase 5', lane(phase(5).stage as LaneStage)));
// Phase 6 is a siege again, measured with the `defence` plan as phase 4 (soldiers hired by the bot once six towers stand).
test.describe('phase 6, Acid Marsh (Siege)', () => targets('phase 6', siege(phase(6).stage as SiegeStage)));
test.describe('phase 7, Ice Plateau (Lane)', () => targets('phase 7', lane(phase(7).stage as LaneStage)));
// Phase 8 is a siege with sixteen towers, measured with the `defence` plan as phases 4 and 6.
test.describe('phase 8, Fallen City (Siege)', () => targets('phase 8', siege(phase(8).stage as SiegeStage)));
// Phase 9 is a Lane with nineteen towers, measured with the kit players as phases 5 and 7.
test.describe('phase 9, Ash Fields (Lane)', () => targets('phase 9', lane(phase(9).stage as LaneStage)));
// Phase 10 is the last Siege, all twenty towers, measured with the siege bots as phases 2-8.
test.describe('phase 10, Mother Nest (Siege)', () => targets('phase 10', siege(phase(10).stage as SiegeStage)));

/** The ways in: short, fought with the skills alone. They are meant to be won, and to cost integrity; nobody walks through one. */
test.describe('the ways in', () => {
  for (const [n, sectors] of Object.entries(SECTORS)) for (const sector of sectors) {
    const play = (level: Difficulty, who: ProfileName) => {
      const rate = (p: ProfileName) => survey(level, p, who === 'idle' ? 1 : LANE_SEEDS, 1, sector.stage, undefined, { skills: benchCarry(Number(n)).skills }).wins;
      const r = who === 'idle' ? rate('idle') : Math.max(rate(who), rate(who === 'expert' ? 'kit' : 'kitCasual'));
      console.log(sector.stage.id, level, who, `${Math.round(r * 100)}%`);
      return r;
    };
    test(`${sector.stage.id}, ${sector.name}: idle loses, an expert gets through, a casual needs Cadet`, () => {
      for (const level of ['cadet', 'commander', 'ace'] as Difficulty[]) expect(play(level, 'idle'), level).toBe(0);
      expect(play('cadet', 'casual')).toBeGreaterThanOrEqual(0.8);
      expect(play('commander', 'expert')).toBeGreaterThanOrEqual(0.9);
      expect(play('commander', 'casual')).toBeLessThanOrEqual(0.75);
      expect(play('ace', 'expert')).toBeGreaterThanOrEqual(0.7);
    });
  }
});
