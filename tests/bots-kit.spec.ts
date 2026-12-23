import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { aligned, play, rankFor, stretch, survey, type ProfileName } from '../scripts/bots.ts';
import { playSiege } from '../scripts/siege-bot.ts';
import { economyMove } from '../scripts/kit.ts';
import { PHASE2 as PHASE2_OPEN } from '../src/game/stages/phase2.ts';
import { PHASE4 as PHASE4_OPEN } from '../src/game/stages/phase4.ts';
import { CLEAR_BONUS, ENEMIES, TOWERS, type Difficulty, type Role, type TowerKind, type WaveGroup } from '../src/sim/config.ts';
import type { LaneMap } from '../src/sim/laneMap.ts';
import { income, pressureIndex } from '../src/sim/economics.ts';
import { Sim } from '../src/sim/sim.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';

/**
 * Plan Task A7: bots that pick towers by role, so every later phase can be surveyed without writing a new script per tower. The kit
 * profile reads the arsenal's roles and what the next waves bring; the five legacy profiles and their random streams are untouched.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const PHASE3_OPEN = PHASES[2].stage as LaneStage;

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
  // Phase 3 with the two guns it had before the open arsenal (plan 2026-12-08-arsenal-aberto): the expert profile only knows those two.
  const PHASE3 = { ...PHASE3_OPEN, arsenal: ['pulse', 'cryo'] as TowerKind[] };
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

// ---- Plan Task K1.5: the kit towers' roles, where the bots put them, and the greed rules for the economy tower ----

const kind = (name: string) => name as TowerKind;

test('roles the kit reads: Flak aoe, Polymer control and anti-armor, Disc core, Extractor economy', () => {
  expect(TOWERS.flak.roles).toEqual(['aoe']);
  expect(TOWERS.polymer.roles).toEqual(['control', 'antiArmor']);
  expect(TOWERS.disc.roles).toEqual(['core']);
  expect(TOWERS[kind('extractor')].roles).toEqual(['economy']);
});

/** A lane that runs 6 tiles east, then 6 tiles south: one corner and two straight legs, in the shape LaneMap gives (points with a running distance). */
function elbow(): LaneMap {
  const path: { x: number; z: number; d: number }[] = [];
  for (let i = 0; i <= 12; i++) path.push({ x: i * 0.5, z: 0, d: i * 0.5 });
  for (let i = 1; i <= 12; i++) path.push({ x: 6, z: i * 0.5, d: 6 + i * 0.5 });
  return { path, tileX: (c: number) => c, tileZ: (r: number) => r, tileType: () => 'open', sees: () => true, covered: () => false, vents: [] } as unknown as LaneMap;
}

test('stretch and aligned: a pad at the corner sees the bend, a pad beside a straight leg sees a long straight run', () => {
  const map = elbow();
  const corner = stretch(map, 6, 1, 3);
  expect(corner.turn, 'the heading changes by a quarter turn inside the range').toBeCloseTo(Math.PI / 2, 1);
  expect(corner.length).toBeGreaterThan(5);
  const side = stretch(map, 3, 1, 1.5);
  expect(side.turn, 'only the east leg is in range').toBeLessThan(0.05);
  expect(aligned(map, 3, 0.5, 3), 'a pad 0.5 off the east leg lines up with most of it').toBeGreaterThan(4.5);
  expect(aligned(map, 3, 3, 3), 'a pad far from either leg lines up with nothing').toBeLessThan(0.2);
  expect(aligned(map, 6, 1, 3), 'at the corner each leg is only half in range: the longer run is still straight').toBeGreaterThan(2.5);
});

test('rankFor puts the Flak at the bends and the Disc along straight runs on the free lane, and leaves the Sentinel on plain coverage', () => {
  const sim = new Sim('commander', 1);
  const map = sim.map;
  const open: [number, number][] = [];
  for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const range = (k: TowerKind) => TOWERS[k].levels[0].range;

  const flak = rankFor(map, 'flak');
  const bestFlak = Math.max(...open.map(([c, r]) => stretch(map, c, r, range('flak')).length));
  for (const [c, r] of flak.slice(0, 3)) {
    const s = stretch(map, c, r, range('flak'));
    expect(s.turn, `Flak pad ${c},${r} sits inside a bend (at least a radian of turn)`).toBeGreaterThanOrEqual(1);
    expect(s.length, `and still covers a lot of lane (${s.length.toFixed(1)} of ${bestFlak.toFixed(1)})`).toBeGreaterThanOrEqual(0.5 * bestFlak);
  }

  const disc = rankFor(map, 'disc');
  const bestDisc = Math.max(...open.map(([c, r]) => aligned(map, c, r, range('disc'))));
  for (const [c, r] of disc.slice(0, 3)) {
    expect(aligned(map, c, r, range('disc')), `Disc pad ${c},${r} has a straight run of 2 tiles or more along its line`).toBeGreaterThanOrEqual(2);
    expect(aligned(map, c, r, range('disc')), 'close to the best any pad offers').toBeGreaterThanOrEqual(bestDisc - 0.5);
  }

  // The legacy guns keep the plain coverage order, so every baseline replay stays exactly as it was.
  const pulse = rankFor(map, 'pulse');
  const bestPulse = Math.max(...open.map(([c, r]) => stretch(map, c, r, range('pulse')).length));
  expect(stretch(map, pulse[0][0], pulse[0][1], range('pulse')).length).toBeGreaterThanOrEqual(0.9 * bestPulse);
  expect(rankFor(map, 'pulse'), 'ranked once, the same list afterwards').toBe(pulse);
});

/** Six stage waves, an economy to match the phase 5 shape from the advisor notes (OPPBPPBF), and hp scaled per wave to a target pressure index. */
const g = (name: WaveGroup['kind'], count: number, gap: number, delay = 0): WaveGroup => ({ kind: name, count, gap, delay, hpScale: 1 });
const BASE: WaveGroup[][] = [
  [g('skitter', 8, 0.9)],
  [g('skitter', 10, 0.6), g('strider', 5, 1.3, 4)],
  [g('mite', 24, 0.28), g('strider', 6, 1.2, 3)],
  [g('skitter', 8, 0.8), g('strider', 3, 1.5, 3)],
  [g('bulwark', 3, 2.6), g('skitter', 12, 0.55, 2), g('strider', 6, 1.1, 4)],
  [g('mite', 36, 0.22), g('strider', 10, 0.8, 4), g('skitter', 12, 0.5, 6)],
  [g('mite', 14, 0.3), g('skitter', 8, 0.8, 3)],
  [g('bulwark', 5, 1.8), g('strider', 10, 0.9, 3), g('warden', 4, 1.5, 6)],
];
const PATTERN = 'OPPBPPBF';
const TARGET = [0.5, 1.0, 1.05, 0.6, 1.0, 1.1, 0.6, 1.15];
/** The test's own data: not a campaign phase, so no later balance pass touches it. */
function fixture(): LaneStage {
  const economy = { cadet: { credits: 380, lives: 20 }, commander: { credits: 320, lives: 20 }, ace: { credits: 300, lives: 20 } };
  let stage: LaneStage = { ...FREE_LANE_STAGE, id: 'fixture-greed', arsenal: ['pulse', 'cryo', 'nova', 'flak', 'polymer', 'rail', 'disc', kind('extractor')], economy, waves: BASE, pattern: PATTERN };
  // A breather pays what the wave before it did, so the player who skips guns there is not starved.
  const bonus: number[] = [];
  for (let w = 1; w <= 8; w++) {
    const kills = BASE[w - 1].reduce((sum, x) => sum + ENEMIES[x.kind].reward * x.count, 0);
    const standard = CLEAR_BONUS.base + CLEAR_BONUS.perWave * w;
    bonus.push(PATTERN[w - 1] === 'B' ? Math.max(standard, Math.round(income({ ...stage, bonus }, w - 1) - kills + 20)) : standard);
  }
  stage = { ...stage, bonus };
  // Threat is linear in hp, so one pass scales every wave onto its target.
  const waves = BASE.map((groups, i) => groups.map((x) => ({ ...x, hpScale: TARGET[i] / pressureIndex(stage, 'commander', i + 1) })));
  return { ...stage, waves };
}

test('the greed fixture has the pressure it claims: breathers at or under 0.65, pressure waves at 1.0 or over', () => {
  const stage = fixture();
  for (let w = 1; w <= 8; w++) {
    const pi = pressureIndex(stage, 'commander', w);
    expect(pi, `wave ${w}`).toBeCloseTo(TARGET[w - 1], 1);
    if (PATTERN[w - 1] === 'B') expect(pi).toBeLessThanOrEqual(0.65);
    if (PATTERN[w - 1] === 'P' || PATTERN[w - 1] === 'F') expect(pi).toBeGreaterThanOrEqual(0.99);
  }
});

test('economyMove climbs the rungs in order and holds the credits only for the patient player', () => {
  const sim = new Sim('commander', 1, fixture());
  const pads = rankFor(sim.map, 'pulse').filter(([c, r]) => sim.canBuild(c, r));
  sim.credits = 100_000;
  const spare = () => rankFor(sim.map, kind('extractor')).find(([c, r]) => sim.canBuild(c, r)) ?? pads.find(([c, r]) => sim.canBuild(c, r))!;
  expect(economyMove(sim, 'breather', true), 'no guns yet: even a breather is not the time').toBeNull();
  expect(economyMove(sim, 'always', false), 'the rusher opens with its two guns too').toBeNull();
  for (let i = 0; i < 2; i++) sim.place('pulse', ...pads[i]);

  expect(economyMove(sim, 'breather', false), 'a pressure wave: the patient player builds guns').toBeNull();
  expect(economyMove(sim, 'always', false), 'the rusher does not care').toEqual({ buy: kind('extractor') });

  const climbed: string[] = [];
  for (let step = 0; step < 12; step++) {
    const move = economyMove(sim, 'always', false);
    if (!move) break;
    if (move === 'save') throw new Error('the rusher never saves');
    if ('buy' in move) { expect(sim.place(move.buy, ...spare())).not.toBeNull(); climbed.push('buy'); }
    else { expect(sim.upgrade(move.upgrade)).toBe(true); climbed.push('up'); }
  }
  // First extractor, its second level, the second extractor, then every level that is left: 2 buys and 4 upgrades.
  expect(climbed).toEqual(['buy', 'up', 'buy', 'up', 'up', 'up']);
  expect(sim.towers.filter((t) => t.kind === kind('extractor')).map((t) => t.level)).toEqual([2, 2]);
  expect(economyMove(sim, 'always', false), 'fully built: nothing left').toBeNull();

  // Short of money: the patient player holds the credits for the next rung, the rusher plays on.
  const poor = new Sim('commander', 1, fixture());
  const poorPads = rankFor(poor.map, 'pulse').filter(([c, r]) => poor.canBuild(c, r));
  poor.credits = 100_000;
  for (let i = 0; i < 2; i++) poor.place('pulse', ...poorPads[i]);
  for (let i = 0; i < 3; i++) poor.place('flak', ...rankFor(poor.map, 'flak').find(([c, r]) => poor.canBuild(c, r))!);
  poor.credits = 10;
  expect(economyMove(poor, 'breather', true)).toBe('save');
  expect(economyMove(poor, 'always', true)).toBeNull();
});

test('greedy profiles on a fixture stage: the patient one earns 15% more and wins as often, the rusher is beaten (40 seeds, Commander)', () => {
  test.setTimeout(180_000);
  const stage = fixture();
  const expert = survey('commander', 'expert', 40, 1, stage);
  const kit = survey('commander', 'kit', 40, 1, stage);
  const patient = survey('commander', 'greedyBreather', 40, 1, stage);
  const rusher = survey('commander', 'greedyAlways', 40, 1, stage);

  expect(patient.wins, `patient ${patient.wins} vs expert ${expert.wins}`).toBeGreaterThanOrEqual(expert.wins - 0.05);
  expect(patient.earned! / kit.earned!, `credits taken in: patient ${patient.earned!.toFixed(0)} vs kit ${kit.earned!.toFixed(0)}`).toBeGreaterThanOrEqual(1.15);
  expect(rusher.wins, `rusher ${rusher.wins} vs expert ${expert.wins}`).toBeLessThanOrEqual(expert.wins - 0.15);
});

test('the patient bot first buys an extractor on the first breather, the rusher before wave 1, and neither passes the limit of 2', () => {
  const stage = fixture();
  const patient = play('commander', 'greedyBreather', 1, stage);
  expect(patient.firstWave?.[kind('extractor')], 'the first B wave of OPPBPPBF').toBe(4);
  expect(patient.built?.[kind('extractor')]).toBe(2);
  const rusher = play('commander', 'greedyAlways', 1, stage);
  expect(rusher.firstWave?.[kind('extractor')], 'before the first wave').toBe(0);
  expect(rusher.built?.[kind('extractor')]).toBeLessThanOrEqual(2);
  // The plain kit never touches the economy tower, so every earlier survey stays the same.
  expect(play('commander', 'kit', 1, stage).built?.[kind('extractor')]).toBeUndefined();
});

// ---- Plan Task K1.6: the siege bot learns the kit; its old plan must not change ----

test('siege: the defence plan replays exactly as before, and the kit plan builds the arsenal by role', () => {
  test.setTimeout(180_000);
  // Recorded before the kit plan existed (commander expert, seed 1): the free siege and phase 2.
  expect(playSiege('commander', 'defence', 1, { skill: 'expert' })).toMatchObject({ won: true, wave: 10, lives: 104, maxLives: 160, towers: 20, walls: 33, kills: 1524, peak: 156, soldiers: 4 });
  // Phases 2 and 4 with the arsenals they had when these runs were recorded (before the open arsenal).
  // Without the campaign dynamics (plan 2026-12-10-dinamica), which came after the recording too.
  const PHASE2 = { ...PHASE2_OPEN, arsenal: ['pulse'] as TowerKind[], dynamics: undefined };
  const PHASE4 = { ...PHASE4_OPEN, arsenal: ['pulse', 'flak', 'polymer', 'cryo', 'nova'] as TowerKind[], dynamics: undefined };
  // Phase 2 was recorded again on 2026-12-12, when the pump outside the wall came in: with the Sentinel alone the bot no longer holds it.
  // And once more the same day after the difficulty retune (Commander hull 0.7 to 1.1): it now falls a wave earlier.
  // Recorded again on 2026-12-22 for the tides (survival.ts) and their tougher bugs: with the Sentinel alone the pump is lost in wave 3, the base untouched.
  expect(playSiege('commander', 'defence', 1, { skill: 'expert', stage: PHASE2 })).toMatchObject({ won: false, wave: 3, lives: 160, maxLives: 160, towers: 10, walls: 40, kills: 64, peak: 16, soldiers: 0 });
  // The role-aware plan reads the arsenal of phase 4 and builds each of its roles; the economy tower is never part of a siege plan's mix.
  const kit = playSiege('commander', 'kit', 1, { skill: 'expert', stage: PHASE4 });
  expect(Object.keys(kit.built ?? {}).sort()).toEqual(['cryo', 'flak', 'nova', 'polymer', 'pulse']);
  expect(kit.built!.pulse, 'two core guns first, then more').toBeGreaterThanOrEqual(2);
  expect(playSiege('commander', 'defence', 1, { skill: 'expert', stage: PHASE2 }).built, 'only the kit plan reports what it built').toBeUndefined();
});
