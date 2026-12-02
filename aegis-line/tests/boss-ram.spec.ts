import { expect, test } from '@playwright/test';
import { ENEMIES, STRIKE } from '../src/sim/config.ts';
import { RAM, type Enemy, type SimEvent } from '../src/sim/combat.ts';
import { Sim } from '../src/sim/sim.ts';
import type { LaneStage } from '../src/sim/stage.ts';

// The Ram's fight rules: pure simulation, no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const DT = 1 / 60;
const economy = (credits: number, lives: number) => ({ cadet: { credits, lives }, commander: { credits, lives }, ace: { credits, lives } });
/** Straight legs of five to seven tiles between bends, one wave that holds only the Ram. */
const arena = (over: Partial<LaneStage> = {}): LaneStage => ({
  id: 'arena', waypoints: [[0, 2], [5, 2], [5, 8], [10, 8], [10, 2], [17, 2]], amps: [], blocked: [],
  waves: [[{ kind: 'ram', count: 1, gap: 1, delay: 0, hpScale: 1 }]],
  arsenal: ['pulse', 'cryo'], strike: true, economy: economy(500, 100), ...over,
});

type Damage = { damage(e: Enemy, amount: number, source: null, ignoreArmor: boolean): void };
const hit = (sim: Sim, e: Enemy, amount: number, ignoreArmor = false) => (sim as unknown as Damage).damage(e, amount, null, ignoreArmor);

function start(stage = arena(), seed = 1): { sim: Sim; log: SimEvent[]; ram: () => Enemy } {
  const sim = new Sim('commander', seed, stage);
  const log: SimEvent[] = [];
  sim.callWave();
  const ram = () => sim.enemies.find((e) => e.kind === 'ram')!;
  step(sim, log);
  return { sim, log, ram };
}
function step(sim: Sim, log: SimEvent[], dt = DT): void {
  sim.step(dt);
  log.push(...sim.events);
  sim.events.length = 0;
}
/** Steps until the condition holds (or the limit), returning how many simulated seconds that took. */
function until(sim: Sim, log: SimEvent[], done: () => boolean, limit = 300, dt = DT): number {
  const from = sim.time;
  while (!done() && sim.time - from < limit && !sim.over) step(sim, log, dt);
  return sim.time - from;
}
const boss = (log: SimEvent[], op: string) => log.filter((e) => e.type === 'boss' && e.op === op);
const reach = (sim: Sim, log: SimEvent[], ram: () => Enemy, phase: string) => {
  if (phase === 'walk') return;
  if (phase === 'base') {
    const last = sim.map.bends().at(-1)!;
    ram().dist = last.distance + 0.05;
    ram().boss!.timer = RAM.interval;
  }
  until(sim, log, () => ram().boss!.phase === phase);
};

test('the Ram walks until its interval, then warns for two seconds without moving', () => {
  const { sim, log, ram } = start();
  expect(ram().boss).toMatchObject({ phase: 'walk', charges: 0, armorOff: false, enraged: false });
  const waited = until(sim, log, () => ram().boss!.phase === 'warn');
  expect(waited).toBeGreaterThanOrEqual(RAM.interval - 0.1);
  const b = ram().boss!, at = ram().dist;
  expect(boss(log, 'warn')).toHaveLength(1);
  expect(Math.abs(b.from - at)).toBeLessThan(0.02);
  // The warned stretch ends at the next bend that leaves room for a run.
  const next = sim.map.bends().find((x) => x.distance >= b.from + RAM.minRun)!;
  expect(b.to).toBe(next.distance);
  expect(b.to - b.from).toBeGreaterThanOrEqual(RAM.minRun);
  for (let i = 0; i < Math.round(1.9 / DT); i++) step(sim, log);
  expect(ram().boss!.phase).toBe('warn');
  expect(ram().dist).toBe(at);
  until(sim, log, () => ram().boss!.phase !== 'warn');
  expect(ram().boss!.phase).toBe('charge');
  expect(boss(log, 'warn')).toHaveLength(1);
});

test('the charge is several times faster than walking and ends at the bend', () => {
  const { sim, log, ram } = start();
  until(sim, log, () => ram().boss!.phase === 'charge');
  const before = ram().dist;
  step(sim, log);
  expect((ram().dist - before) / DT).toBeGreaterThanOrEqual(RAM.charge * ENEMIES.ram.speed * 0.999);
  expect(RAM.charge).toBeGreaterThanOrEqual(3);
  const to = ram().boss!.to;
  until(sim, log, () => ram().boss!.phase === 'stun');
  expect(ram().dist).toBeCloseTo(to, 6);
  const ops = log.filter((e) => e.type === 'boss').map((e) => (e as { op: string }).op);
  expect(ops.slice(-3)).toEqual(['charge', 'impact', 'stun']);
});

test('a stunned Ram has no armor and does not move; it recovers after the stun', () => {
  const { sim, log, ram } = start();
  until(sim, log, () => ram().boss!.phase === 'stun');
  const e = ram(), at = e.dist, hp = e.hp;
  expect(e.boss!.armorOff).toBe(true);
  for (let i = 0; i < 60; i++) step(sim, log);
  expect(e.dist).toBe(at);
  hit(sim, e, 10);
  expect(hp - e.hp).toBeCloseTo(10, 9);
  until(sim, log, () => e.boss!.phase === 'walk');
  expect(boss(log, 'recover')).toHaveLength(1);
  expect(e.boss!.armorOff).toBe(false);
  expect(e.boss!.charges).toBe(1);
  const hp2 = e.hp;
  hit(sim, e, 10);
  expect(hp2 - e.hp).toBeCloseTo(Math.max(10 * 0.2, 10 - ENEMIES.ram.armor), 9);
  for (let i = 0; i < 60; i++) step(sim, log);
  expect(e.dist).toBeGreaterThan(at);
});

test('Cryo slows the walk but not the warning or the stun', () => {
  const walked = (slow: number) => {
    const { sim, log, ram } = start();
    for (let i = 0; i < 180; i++) { ram().slow = slow; ram().slowTime = 100; step(sim, log); }
    return ram().dist;
  };
  expect(walked(0.6)).toBeLessThan(walked(0) * 0.8);
  const fresh = start();
  until(fresh.sim, fresh.log, () => fresh.ram().boss!.phase === 'warn');
  const t0 = fresh.sim.time;
  while (fresh.ram().boss!.phase === 'warn') { fresh.ram().slow = 0.6; fresh.ram().slowTime = 100; step(fresh.sim, fresh.log); }
  expect(fresh.sim.time - t0).toBeGreaterThanOrEqual(RAM.warn - 0.02);
  expect(fresh.sim.time - t0).toBeLessThanOrEqual(RAM.warn + 0.05);
  until(fresh.sim, fresh.log, () => fresh.ram().boss!.phase === 'stun');
  const s0 = fresh.sim.time;
  while (fresh.ram().boss!.phase === 'stun') { fresh.ram().slow = 0.6; fresh.ram().slowTime = 100; step(fresh.sim, fresh.log); }
  expect(fresh.sim.time - s0).toBeGreaterThanOrEqual(RAM.stun - 0.02);
  expect(fresh.sim.time - s0).toBeLessThanOrEqual(RAM.stun + 0.05);
});

test('timers advance with simulation time only, whatever the step size', () => {
  for (const dt of [1 / 20, 1 / 120]) {
    const { sim, log, ram } = start();
    until(sim, log, () => ram().boss!.phase === 'warn', 300, dt);
    const t0 = sim.time;
    until(sim, log, () => ram().boss!.phase === 'charge', 300, dt);
    expect(Math.abs(sim.time - t0 - RAM.warn), `dt ${dt}`).toBeLessThanOrEqual(dt + 1e-9);
  }
});

test('a strike during the warning hurts it, ignores armor and does not change the timers', () => {
  const { sim, log, ram } = start();
  until(sim, log, () => ram().boss!.phase === 'warn');
  const t0 = sim.time, hp = ram().hp, wave = sim.wave;
  expect(sim.strike(ram().x, ram().z)).toBe(true);
  until(sim, log, () => ram().boss!.phase === 'charge');
  expect(sim.time - t0).toBeGreaterThanOrEqual(RAM.warn - 0.02);
  expect(sim.time - t0).toBeLessThanOrEqual(RAM.warn + 0.05);
  expect(hp - ram().hp).toBeCloseTo(STRIKE.damage + STRIKE.damagePerWave * wave, 6);
});

test('below half health the interval is halved and a rage event fires once', () => {
  const normal = start();
  const first = until(normal.sim, normal.log, () => normal.ram().boss!.phase === 'warn');
  expect(first).toBeGreaterThanOrEqual(RAM.interval - 0.1);
  expect(RAM.enragedInterval).toBe(RAM.interval / 2);
  const angry = start();
  angry.ram().hp = angry.ram().maxHp * 0.45;
  const early = until(angry.sim, angry.log, () => angry.ram().boss!.phase === 'warn');
  expect(early).toBeGreaterThanOrEqual(RAM.enragedInterval - 0.1);
  expect(early).toBeLessThanOrEqual(RAM.enragedInterval + 0.5);
  expect(angry.ram().boss!.enraged).toBe(true);
  until(angry.sim, angry.log, () => angry.ram().boss!.charges >= 2);
  expect(boss(angry.log, 'rage')).toHaveLength(1);
  expect(boss(normal.log, 'rage')).toHaveLength(0);
});

test('the last straight is a charge at the base: damage once, a stun there, then it keeps hitting the base', () => {
  const { sim, log, ram } = start();
  const last = sim.map.bends().at(-1)!;
  ram().dist = last.distance + 0.05;
  ram().boss!.timer = RAM.interval;
  const lives = sim.lives;
  until(sim, log, () => ram().boss!.phase === 'stun');
  expect(ram().dist).toBeCloseTo(sim.map.pathLength, 6);
  expect(sim.lives).toBe(lives - RAM.baseDamage);
  expect(boss(log, 'impact')).toHaveLength(1);
  const t0 = sim.time;
  until(sim, log, () => ram().boss!.phase === 'base');
  expect(sim.time - t0).toBeGreaterThanOrEqual(RAM.stun - 0.02);
  expect(sim.time - t0).toBeLessThanOrEqual(RAM.stun + 0.05);
  expect(sim.lives).toBe(lives - RAM.baseDamage);
  expect(boss(log, 'recover')).toHaveLength(1);
  expect(boss(log, 'base')).toHaveLength(1);
  const charges = ram().boss!.charges;
  const before = sim.lives;
  for (let i = 0; i < 360; i++) step(sim, log);
  expect(before - sim.lives).toBeGreaterThanOrEqual(Math.floor(RAM.baseDps * 6) - 1);
  expect(before - sim.lives).toBeLessThanOrEqual(Math.ceil(RAM.baseDps * 6) + 1);
  expect(boss(log, 'charge')).toHaveLength(1);
  expect(ram().boss!.charges).toBe(charges);
  expect(sim.enemies.includes(ram())).toBe(true);
  expect(ram().boss!.phase).toBe('base');
});

test('the wave is not cleared while the Ram lives, and the run is won when it dies at the base', () => {
  const { sim, log, ram } = start();
  reach(sim, log, ram, 'base');
  for (let i = 0; i < 180; i++) step(sim, log);
  expect(sim.phase).toBe('running');
  expect(log.some((e) => e.type === 'waveClear' || e.type === 'end')).toBe(false);
  hit(sim, ram(), 1e9, true);
  step(sim, log);
  expect(log.some((e) => e.type === 'kill' && e.kind === 'ram')).toBe(true);
  expect(log.some((e) => e.type === 'waveClear')).toBe(true);
  expect(sim.phase).toBe('won');
});

test('the run is lost when its damage empties the base, once, and nothing happens afterwards', () => {
  const { sim, log, ram } = start();
  sim.lives = 1;
  const last = sim.map.bends().at(-1)!;
  ram().dist = last.distance + 0.05;
  ram().boss!.timer = RAM.interval;
  until(sim, log, () => sim.over);
  expect(sim.phase).toBe('lost');
  expect(sim.lives).toBe(0);
  const ends = log.filter((e) => e.type === 'end');
  expect(ends).toEqual([{ type: 'end', victory: false }]);
  const events = log.length;
  for (let i = 0; i < 600; i++) step(sim, log);
  expect(log.length).toBe(events);
});

test('dying in any phase leaves no timers or events behind', () => {
  for (const phase of ['walk', 'warn', 'charge', 'stun', 'base']) {
    const { sim, log, ram } = start();
    reach(sim, log, ram, phase);
    expect(ram().boss!.phase, phase).toBe(phase);
    const e = ram();
    hit(sim, e, 1e9, true);
    const mark = log.length;
    for (let i = 0; i < 600; i++) step(sim, log);
    expect(e.alive, phase).toBe(false);
    expect(sim.enemies, phase).toHaveLength(0);
    expect(sim.phase, phase).toBe('won');
    expect(log.slice(mark).filter((x) => x.type === 'boss'), phase).toHaveLength(0);
    expect(log.slice(mark).filter((x) => x.type === 'leak'), phase).toHaveLength(0);
  }
});

test('the wave start event flags the Ram as a boss wave', () => {
  const sim = new Sim('commander', 1, arena());
  sim.callWave();
  expect(sim.events.find((e) => e.type === 'waveStart')).toMatchObject({ boss: true });
});

test('free play with the Queen is unchanged: no boss state, the Queen still leaks for ten', () => {
  const sim = new Sim('commander', 3);
  const queen = sim.spawn('leviathan', 1, sim.map.pathLength - 3);
  expect(queen.boss).toBeUndefined();
  const lives = sim.lives;
  sim.phase = 'running';
  for (let i = 0; i < 60 * 12 && queen.alive; i++) { sim.step(DT); sim.events.length = 0; }
  expect(queen.alive).toBe(false);
  expect(lives - sim.lives).toBe(ENEMIES.leviathan.leak);
  const strider = sim.spawn('strider', 1);
  expect(strider.boss).toBeUndefined();
});
