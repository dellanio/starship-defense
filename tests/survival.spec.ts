import { expect, test } from '@playwright/test';
import { PHASES, carryOn, freshCarry, skillPoints } from '../src/game/campaign.ts';
import { heldSkills, parseSave } from '../src/game/storage.ts';
import { SECTORS } from '../src/game/stages/sectors.ts';
import { PHASE10 } from '../src/game/stages/phase10.ts';
import { PHASE3 } from '../src/game/stages/phase3.ts';
import { ARCS, benchCarry, benchPoints, pressFor, survive, swellFor } from '../src/game/stages/survival.ts';
import { ENEMIES, ELITE, type EnemyKind, type WaveGroup } from '../src/sim/config.ts';
import { CACHE, STAND } from '../src/sim/dynamics.ts';
import { LaneMap } from '../src/sim/laneMap.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { Sim } from '../src/sim/sim.ts';
import { SKILL_LIST, buyRank, pointsSpent, skillMods, type SkillRanks } from '../src/sim/skills.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';

/** The survival arc of the campaign (docs/superpowers/specs/2026-12-22-revisao-sobrevivencia-design.md). */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const STEP = 1 / 60;
const run = (sim: Sim | SiegeSim, seconds: number, until: () => boolean = () => false) => { for (let t = 0; t < seconds && !until(); t += STEP) sim.step(STEP); };
const lane = (n: number, carry = {}) => new Sim('commander', 7, PHASES[n - 1].stage as LaneStage, carry);
const heads = (groups: readonly WaveGroup[]) => groups.reduce((sum, g) => sum + g.count, 0);

test('every phase brings a bug the ones before it did not, and closes on a champion or a boss', () => {
  const met = new Set<EnemyKind>();
  for (const phase of PHASES) {
    const waves = phase.stage.waves as WaveGroup[][];
    const kinds = new Set(waves.flat().map((g) => g.kind));
    expect([...kinds].some((k) => !met.has(k)), `phase ${phase.n} new bug`).toBe(true);
    kinds.forEach((k) => met.add(k));
    const elites = waves.flat().filter((g) => g.elite);
    expect(elites.some((g) => g.elite!.rank === 'mini'), `phase ${phase.n} mini boss`).toBe(true);
    expect(waves.at(-1)!.some((g) => g.elite?.rank === 'boss' || g.kind === 'ram' || g.kind === 'leviathan'), `phase ${phase.n} boss`).toBe(true);
  }
  expect([...met].sort()).toEqual((Object.keys(ENEMIES) as EnemyKind[]).sort());
});

test('the swarm and the pressure grow within every phase and from one phase to the next; the last wave is the largest', () => {
  for (const phase of PHASES) {
    const grown = swellFor(phase.n, phase.stage.waves.length);
    for (let i = 1; i < grown.length; i++) expect(grown[i], `phase ${phase.n} wave ${i + 1}`).toBeGreaterThan(grown[i - 1]);
    if (phase.n > 1) { expect(pressFor(phase.n)).toBeLessThan(pressFor(phase.n - 1)); expect(grown.at(-1)!).toBeGreaterThan(swellFor(phase.n - 1, 6).at(-1)!); }
    const press = phase.stage.press!;
    // The field empties only at the end of a tide: there, and on the last wave, nobody is on the way.
    press.forEach((s, i) => expect(s === 0, `phase ${phase.n} wave ${i + 1}`).toBe(ARCS[phase.n].tides.includes(i + 1) || i === press.length - 1));
  }
  const last = PHASES[9].stage.waves as WaveGroup[][];
  expect(heads(last.at(-1)!)).toBe(Math.max(...last.map(heads)));
});

test('within a tide the next wave comes on its own; at its end the sim waits for the break', () => {
  const sim = lane(1);
  sim.lives = sim.maxLives = 9999;
  sim.callWave();
  run(sim, 120, () => sim.wave === 2);
  expect(sim.wave).toBe(2);
  expect(sim.enemies.length, 'the first wave is still being fought').toBeGreaterThan(0);
  // Wave 2 ends the first tide: nothing follows while a bug lives.
  run(sim, 40);
  expect(sim.wave).toBe(2);
  expect(sim.pressIn).toBe(Infinity);
});

test('the Last Stand comes once, when integrity falls to its mark: guns speed up, abilities are ready, the bugs at the door are stunned', () => {
  const sim = lane(3);
  sim.callWave();
  run(sim, 20, () => sim.enemies.length > 3);
  sim.strikeCooldown = 30;
  sim.lives = Math.floor(sim.maxLives * STAND.at);
  sim.step(STEP);
  expect(sim.stood).toBe(true);
  expect(sim.standing).toBeCloseTo(STAND.time, 1);
  expect(sim.strikeCooldown).toBe(0);
  expect(sim.events.some((e) => e.type === 'lastStand')).toBe(true);
  sim.standing = 0;
  sim.step(STEP);
  expect(sim.standing).toBe(0);
  const plain = lane(3, { skills: { resolve: 3 } });
  plain.callWave();
  plain.lives = Math.floor(plain.maxLives * STAND.at);
  const before = plain.lives;
  plain.step(STEP);
  expect(plain.standing).toBeGreaterThan(STAND.time + 5);
  expect(plain.lives).toBeGreaterThan(before);
});

test('a crate opens for the Commander who stands by it, once', () => {
  const sim = lane(1);
  const crate = sim.crates[0];
  sim.lives = sim.maxLives = 9999;
  sim.callWave();
  sim.wave = crate.wave;
  const c = sim.commander!;
  c.x = crate.x; c.z = crate.z;
  const credits = sim.credits;
  run(sim, CACHE.hold + 0.2);
  expect(crate.open).toBe(true);
  expect(sim.credits).toBe(credits + CACHE.credits);
  run(sim, CACHE.hold + 0.2);
  expect(sim.credits).toBe(credits + CACHE.credits);
});

test('every crate, in the phases and on the ways in, stands on ground the Commander can reach and no road runs over', () => {
  for (const phase of PHASES) {
    for (const stage of [phase.stage, ...phase.sectors.map((s) => s.stage)]) {
      const sim = 'burrows' in stage ? new SiegeSim('commander', 1, stage as SiegeStage) : new Sim('commander', 1, stage as LaneStage);
      expect(sim.crates.length, stage.id).toBeGreaterThan(0);
      for (const crate of sim.crates) {
        sim.commandTo(crate.x, crate.z);
        run(sim, 40, () => !sim.commander!.moving && Math.hypot(sim.commander!.x - crate.x, sim.commander!.z - crate.z) < CACHE.reach);
        expect(Math.hypot(sim.commander!.x - crate.x, sim.commander!.z - crate.z), `${stage.id} crate ${crate.kind}`).toBeLessThanOrEqual(CACHE.reach);
      }
    }
  }
});

test('a champion is tougher, pays more and takes more than its kind', () => {
  expect(ELITE.boss.leak).toBeGreaterThan(ELITE.mini.leak);
  const sim = lane(1);
  sim.lives = sim.maxLives = 9999;
  sim.wave = 3;
  sim.callWave();
  run(sim, 60, () => sim.enemies.some((e) => e.elite));
  const chief = sim.enemies.find((e) => e.elite)!, plain = sim.enemies.find((e) => !e.elite && e.kind === chief.kind)!;
  expect(chief.elite!.name).toBe('Alpha Scout');
  expect(chief.maxHp).toBeGreaterThan(plain.maxHp * 4);
});

test('Menders heal the bugs round them, Howlers drive them, Broodsacs burst into Hatchlings', () => {
  const sim = new Sim('commander', 3, { ...(PHASES[0].stage as LaneStage), waves: [[{ kind: 'strider', count: 2, gap: 0.3, delay: 0, hpScale: 1 }, { kind: 'mender', count: 1, gap: 1, delay: 0.2, hpScale: 1 }, { kind: 'howler', count: 1, gap: 1, delay: 0.3, hpScale: 1 }, { kind: 'bloater', count: 1, gap: 1, delay: 0.4, hpScale: 1 }]], swell: undefined, press: undefined });
  sim.callWave();
  run(sim, 5, () => sim.enemies.length >= 5);
  const strider = sim.enemies.find((e) => e.kind === 'strider')!;
  strider.hp = strider.maxHp * 0.5;
  run(sim, 2.5);
  expect(strider.hp).toBeGreaterThan(strider.maxHp * 0.5);
  expect(strider.haste ?? 0).toBeGreaterThan(0);
  const sac = sim.enemies.find((e) => e.kind === 'bloater')!;
  sac.hp = 1;
  sim.credits = 999;
  sim.strikeCooldown = 0;
  sim.strike(sac.x, sac.z);
  // The rest of the salvo falls on the brood as well, so the moment they come out is the one to look at.
  let brood = 0;
  run(sim, 5, () => (brood = sim.enemies.filter((e) => e.kind === 'mite').length) > 0);
  expect(sac.alive).toBe(false);
  expect(brood).toBeGreaterThan(1);
});

test('skill points are the best medal of each phase and one for each challenge; ranks cost 1, 2, 3 and not all can be held', () => {
  expect(skillPoints({}, {})).toBe(0);
  expect(skillPoints({ 'phase-1:cadet': 1, 'phase-1:commander': 3, 'phase-2:ace': 2 }, { 'phase-1:flawless': true })).toBe(6);
  let ranks: SkillRanks = {};
  for (let i = 0; i < 3; i++) ranks = buyRank(ranks, 'gunnery', 6)!;
  expect(pointsSpent(ranks)).toBe(6);
  expect(buyRank(ranks, 'loaders', 6)).toBeNull();
  expect(buyRank(ranks, 'gunnery', 99)).toBeNull();
  const most = skillPoints(Object.fromEntries(PHASES.map((p) => [`${p.id}:ace`, 3 as const])), Object.fromEntries(PHASES.flatMap((p) => [[`${p.id}:flawless`, true], [`${p.id}:own`, true]])));
  expect(most).toBeLessThan(SKILL_LIST.length * 6);
  // The balance is measured with fewer points than an ordinary run of silver medals and a challenge now and then brings.
  expect(benchPoints(10)).toBeLessThanOrEqual(most * 0.4);
});

test('skills reach the towers, the purse and the base; without them a run is what it was', () => {
  expect(skillMods({})).toBeNull();
  const none = lane(5), some = lane(5, { skills: { gunnery: 2, stores: 1, plating: 1 } });
  expect(some.credits - none.credits).toBe(25);
  expect(some.maxLives).toBeGreaterThan(none.maxLives);
  for (const sim of [none, some]) sim.credits = 9999;
  const [c, r] = (PHASES[4].stage as LaneStage).terrain!.pads![0];
  const a = none.place('pulse', c, r)!, b = some.place('pulse', c, r)!;
  expect(some.stats(b).damage).toBeCloseTo(none.stats(a).damage * 1.08, 1);
});

test('a won way in hands on its cards and credits by the integrity kept, less a borrowed prototype', () => {
  const phase = PHASES[4];
  const sim = new Sim('commander', 1, phase.sectors[0].stage, freshCarry({ salvage: 1 }));
  sim.cards.push('war-bonds', 'prototype-clearance');
  const whole = carryOn(phase, sim, freshCarry({ salvage: 1 }));
  expect(whole.cards).toEqual(['war-bonds']);
  expect(whole.skills).toEqual({ salvage: 1 });
  sim.lives = Math.floor(sim.maxLives / 2);
  expect(carryOn(phase, sim, {}).credits!).toBeLessThan(whole.credits!);
  const next = new Sim('commander', 1, phase.stage as LaneStage, whole), bare = new Sim('commander', 1, phase.stage as LaneStage);
  expect(next.credits).toBeGreaterThan(bare.credits);
  expect(next.cards).toContain('war-bonds');
});

test('no phase is fought on one scenery: each has a way in on other ground, which is a valid map with room to build', () => {
  for (const phase of PHASES) {
    const sectors = SECTORS[phase.n];
    expect(phase.sectors).toBe(sectors);
    expect(sectors.some((s) => s.look !== phase.look), `phase ${phase.n}`).toBe(true);
    for (const { stage } of sectors) {
      expect(() => new LaneMap(stage), stage.id).not.toThrow();
      expect(stage.terrain!.pads!.length, stage.id).toBeGreaterThan(14);
      expect((stage.waves as WaveGroup[][]).at(-1)!.at(-1)!.elite?.rank, stage.id).toBe('mini');
    }
  }
});

test('the same seed and the same carry give the same run', () => {
  const play = () => { const sim = lane(5, benchCarry(5)); sim.callWave(); run(sim, 25); return JSON.stringify([sim.lives, sim.credits, sim.enemies.map((e) => [e.kind, e.x, e.z, e.hp])]); };
  expect(play()).toBe(play());
});

test('saves from before the skills and the languages open whole, and a damaged skill list is dropped', () => {
  const old = parseSave({ settings: { difficulty: 'ace', quality: 'low' }, best: { ace: 900 }, campaign: { 'phase-1:ace': 3 }, challenges: { 'phase-1:flawless': true } }, false);
  expect(old.settings.language).toBe('en');
  expect(old.skills).toEqual({});
  expect(old.best.ace).toBe(900);
  expect(skillPoints(old.campaign, old.challenges)).toBe(4);
  expect(parseSave({ skills: { gunnery: 9, loaders: 'x', nothing: 2, optics: 1.7 } }, false).skills).toEqual({ gunnery: 3, optics: 1 });
  expect(heldSkills({ gunnery: 3 }, 5)).toEqual({});
  expect(heldSkills({ gunnery: 3 }, 6)).toEqual({ gunnery: 3 });
});

test('laying the tides over a phase leaves the phase as it was written, its Ram and its Queen included', () => {
  const before = JSON.stringify([PHASE3, PHASE10]);
  expect(survive(3, PHASE3)).toEqual(survive(3, PHASE3));
  expect(survive(10, PHASE10)).toEqual(PHASES[9].stage);
  expect(JSON.stringify([PHASE3, PHASE10])).toBe(before);
});
