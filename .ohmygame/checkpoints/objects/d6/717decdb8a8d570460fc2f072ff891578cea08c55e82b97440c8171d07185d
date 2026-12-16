import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { play, type ProfileName } from '../scripts/bots.ts';
import { TOWERS, type Difficulty, type Role } from '../src/sim/config.ts';
import { MECHANICS } from '../src/sim/mech/index.ts';
import { Sim } from '../src/sim/sim.ts';

/**
 * Plan Task A4: the statuses the catalog towers apply (burn, coat, stun, reveal), target filters for camouflaged and underground bugs,
 * and the registry a tower's own mechanic plugs into. All of it is inert until a tower uses it: the last test proves the legacy step
 * is bit-identical.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

/** A running lane game with no wave queued, so the only bugs are the ones the test spawns. */
function field() {
  const sim = new Sim('commander', 1);
  sim.phase = 'running';
  return sim;
}
function run(sim: Sim, seconds: number, dt = 0.05) {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.step(dt);
}
/** A pad two tiles off the first straight: a bug at path distance 3 is inside a Sentinel's reach. */
const PAD: [number, number] = [2, 3];

test('burn deals true damage per second and refreshes without stacking', () => {
  const sim = field();
  const e = sim.spawn('bulwark', 1, 3);
  const start = e.hp;
  sim.applyBurn(e, 10, 2);
  run(sim, 1);
  // Armor 8 would eat most of a 10 per second trickle of ordinary rounds; burn is true damage.
  expect(start - e.hp).toBeCloseTo(10, 0);
  sim.applyBurn(e, 10, 2);
  run(sim, 2);
  expect(start - e.hp, 'refreshed to 2 s once, never doubled').toBeCloseTo(30, 0);
  run(sim, 3);
  expect(start - e.hp, 'a finished burn stops').toBeCloseTo(30, 0);
  expect(e.burn).toBeNull();
});

test('coat slows, ticks true damage and removes up to 3 armor but never below 0', () => {
  const sim = field();
  const tank = sim.spawn('bulwark', 1, 3);
  const before = tank.hp;
  sim.applyCoat(tank, { slow: 0.5, dot: 6, corrode: 3 }, 4);
  run(sim, 1);
  expect(tank.slow, 'slowed while coated').toBeGreaterThanOrEqual(0.5);
  expect(before - tank.hp, 'acid ticks 6 per second').toBeCloseTo(6, 0);
  // Ten damage against armor 8 does 2 (the 20% floor); with 3 armor corroded it does 5.
  const mark = tank.hp;
  sim.damage(tank, 10, null, false);
  expect(mark - tank.hp).toBeCloseTo(5, 6);
  // Coating again with weaker numbers refreshes the time and never lowers the effect or stacks it.
  sim.applyCoat(tank, { slow: 0.3, dot: 2, corrode: 1 }, 4);
  expect(tank.coat).toEqual({ slow: 0.5, dot: 6, corrode: 3, time: 4, owner: 0 });
  // A Strider has armor 1: corroding 3 stops at 0, so ten damage does ten, not twelve.
  const light = sim.spawn('strider', 1, 5);
  sim.applyCoat(light, { slow: 0, dot: 0, corrode: 3 }, 4);
  const lightHp = light.hp;
  sim.damage(light, 10, null, false);
  expect(lightHp - light.hp).toBeCloseTo(10, 6);
});

test('a stunned bug does not move or take base damage for its duration (bosses immune)', () => {
  const sim = field();
  const e = sim.spawn('strider', 1, 3);
  expect(sim.applyStun(e, 1)).toBe(true);
  run(sim, 0.5);
  expect(e.dist, 'stands still while stunned').toBeCloseTo(3, 6);
  run(sim, 0.6);
  expect(e.stun).toBe(0);
  expect(e.dist, 'walks again afterwards').toBeGreaterThan(3);
  // Stunned at the very end of the route a bug does not leak either.
  const late = sim.spawn('strider', 1, sim.map.pathLength - 0.05);
  const lives = sim.lives;
  sim.applyStun(late, 1);
  run(sim, 0.5);
  expect(sim.lives, 'no leak while stunned').toBe(lives);
  const queen = sim.spawn('leviathan', 1, 3);
  expect(sim.applyStun(queen, 2)).toBe(false);
  expect(queen.stun).toBe(0);
});

test('a camouflaged bug is untargetable until revealed', () => {
  const sim = field();
  const tower = sim.place('pulse', ...PAD)!;
  expect(tower).toBeTruthy();
  const e = sim.spawn('strider', 1, 3);
  e.camo = true;
  const hp = e.hp;
  run(sim, 2);
  expect(e.hp, 'a Sentinel cannot see it').toBe(hp);
  sim.reveal(e, 3);
  run(sim, 1);
  expect(e.hp, 'revealed bugs can be shot by anyone').toBeLessThan(hp);
  // A tower with the detect role sees it without help (clear the first bug away: a Sentinel shoots the one furthest along).
  e.alive = false;
  const saved = TOWERS.pulse.roles;
  TOWERS.pulse.roles = ['core', 'detect'];
  try {
    const hidden = sim.spawn('strider', 1, 3);
    hidden.camo = true;
    const hiddenHp = hidden.hp;
    run(sim, 1);
    expect(hidden.hp).toBeLessThan(hiddenHp);
  } finally {
    TOWERS.pulse.roles = saved as Role[];
  }
});

test('an underground bug is hit only by detectors', () => {
  const sim = field();
  sim.place('pulse', ...PAD);
  const e = sim.spawn('strider', 1, 3);
  e.underground = true;
  const hp = e.hp;
  sim.reveal(e, 5);
  run(sim, 2);
  expect(e.hp, 'revealing does not bring an underground bug into reach').toBe(hp);
  const saved = TOWERS.pulse.roles;
  TOWERS.pulse.roles = ['core', 'detect'];
  try {
    run(sim, 1);
    expect(e.hp).toBeLessThan(hp);
  } finally {
    TOWERS.pulse.roles = saved as Role[];
  }
});

test('statuses end and clear on death', () => {
  const sim = field();
  const e = sim.spawn('bulwark', 1, 3);
  e.hp = 1;
  sim.applyBurn(e, 1000, 5);
  sim.applyCoat(e, { slow: 0.4, dot: 1, corrode: 2 }, 5);
  sim.applyStun(e, 5);
  run(sim, 0.2);
  expect(e.alive).toBe(false);
  expect(e.burn).toBeNull();
  expect(e.coat).toBeNull();
  expect(e.stun).toBe(0);
});

test('mechanic randomness does not move the shared stream', () => {
  const a = new Sim('commander', 7);
  const b = new Sim('commander', 7);
  for (let i = 0; i < 25; i++) a.mechRandom();
  expect(a.spawn('skitter', 1).lane).toBe(b.spawn('skitter', 1).lane);
  expect(a.spawn('skitter', 1).lane).toBe(b.spawn('skitter', 1).lane);
});

test('a registered mechanic replaces the legacy step for its kind', () => {
  for (const legacy of ['pulse', 'cryo', 'arc', 'nova', 'rail']) expect(Object.keys(MECHANICS), `${legacy} keeps the legacy step`).not.toContain(legacy);
  const sim = field();
  const tower = sim.place('pulse', ...PAD)!;
  sim.spawn('strider', 1, 3);
  let calls = 0;
  MECHANICS.pulse = { step: () => { calls += 1; } };
  try {
    run(sim, 1);
    expect(calls).toBeGreaterThan(0);
    expect(sim.projectiles.length, 'the legacy pulse path did not run').toBe(0);
    expect(tower.age).toBeGreaterThan(0.4);
  } finally {
    delete MECHANICS.pulse;
  }
});

test('with no new tower and no status the step is bit-identical', () => {
  test.setTimeout(60_000);
  const baseline = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/lane-baseline.json'), 'utf8')) as Record<string, unknown>;
  for (const key of Object.keys(baseline).slice(0, 3)) {
    const [level, profile, seed] = key.split(':');
    expect(play(level as Difficulty, profile as ProfileName, Number(seed)), key).toEqual(baseline[key]);
  }
});
