import { expect, test } from '@playwright/test';
import { MECHANICS } from '../src/sim/mech/index.ts';
import { CATALOG_ORDER, TOWERS, type TowerKind } from '../src/sim/config.ts';
import { ABILITIES, COMBO, MUTATORS, SQUAD } from '../src/sim/dynamics.ts';
import { Sim, type Tower } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE, type LaneStage } from '../src/sim/stage.ts';
import { PHASES } from '../src/game/campaign.ts';

/** Game dynamics (docs/superpowers/plans/2026-12-10-dinamica.md): combos, squads, early call, orbital abilities and wave mutators. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const ALL = { combos: true, squads: true, earlyCall: true, abilities: true, mutators: [2] } as const;
const DYN: LaneStage = { ...FREE_LANE_STAGE, id: 'dyn', arsenal: CATALOG_ORDER, dynamics: ALL };

function rich(stage: LaneStage = DYN): Sim {
  const sim = new Sim('commander', 1, stage);
  sim.credits = 100_000;
  return sim;
}

/** Pads in reading order, so the tests can stand towers side by side. */
function pads(sim: Sim): [number, number][] {
  const out: [number, number][] = [];
  for (let row = 0; row < 11; row++) for (let col = 0; col < 18; col++) if (sim.canBuild(col, row) && sim.map.tileType(col, row) === 'pad') out.push([col, row]);
  return out;
}
/** Two free pads next to each other (side by side on one row). */
function pair(sim: Sim): [[number, number], [number, number]] {
  const list = pads(sim);
  for (const [c, r] of list) if (list.some(([c2, r2]) => c2 === c + 1 && r2 === r)) return [[c, r], [c + 1, r]];
  throw new Error('no pair of pads');
}
/** Three free plain pads in a row, side by side. */
function row3(sim: Sim): [number, number][] {
  const list = pads(sim);
  const has = (c: number, r: number) => list.some(([a, b]) => a === c && b === r);
  for (const [c, r] of list) if (has(c + 1, r) && has(c + 2, r)) return [[c, r], [c + 1, r], [c + 2, r]];
  throw new Error('no row of three pads');
}
/** A pad at least four tiles from every tower standing. */
function lonely(sim: Sim): [number, number] {
  const spot = pads(sim).find(([c, r]) => sim.towers.every((t) => Math.hypot(t.col - c, t.row - r) >= 4));
  if (!spot) throw new Error('no lonely pad');
  return spot;
}
const build = (sim: Sim, kind: TowerKind, [c, r]: [number, number]): Tower => {
  const t = sim.place(kind, c, r);
  if (!t) throw new Error(`could not place ${kind}`);
  t.age = 5;
  t.cooldown = 0;
  return t;
};
const near = (sim: Sim, t: Tower, kind: 'strider' | 'bulwark' = 'strider') => {
  sim.phase = 'running';
  const e = sim.spawn(kind, 1, 0);
  e.x = t.x + 0.6; e.z = t.z; e.shield = 0; e.maxShield = 0;
  return e;
};

test('Thermal Shock: a Tesla beside a Cryo deals double damage to a chilled bug', () => {
  const hit = (linked: boolean): number => {
    const sim = rich();
    const [a, b] = pair(sim);
    const tesla = build(sim, 'tesla', a);
    if (linked) build(sim, 'cryo', b);
    // An unarmored bug with health to spare, so the hit is the Tesla's damage exactly.
    sim.phase = 'running';
    const e = sim.spawn('skitter', 1, 0);
    e.x = tesla.x + 0.6; e.z = tesla.z; e.hp = e.maxHp = 10_000;
    e.chill = 1;
    const before = e.hp;
    MECHANICS.tesla!.step(sim, tesla, sim.stats(tesla), 0.1);
    return before - e.hp;
  };
  const plain = hit(false);
  expect(plain).toBeGreaterThan(0);
  expect(hit(true)).toBeCloseTo(plain * COMBO.thermalMult, 5);
});

test('Thermal Shock needs the bug chilled and the Cryo next door', () => {
  const sim = rich();
  const [a] = pair(sim);
  const tesla = build(sim, 'tesla', a);
  build(sim, 'cryo', lonely(sim));
  expect(sim.linkedCryo(tesla)).toBe(false);
  const e = near(sim, tesla, 'bulwark');
  e.chill = 0;
  sim.events = [];
  MECHANICS.tesla!.step(sim, tesla, sim.stats(tesla), 0.1);
  expect(sim.events.some((x) => x.type === 'combo')).toBe(false);
});

test('a Cryo chills what it hits, only where combos are on', () => {
  for (const [stage, chilled] of [[DYN, true], [{ ...FREE_LANE_STAGE, arsenal: CATALOG_ORDER }, false]] as const) {
    const sim = rich(stage);
    sim.phase = 'running';
    const e = sim.spawn('strider', 1, 3);
    const spot = pads(sim).sort(([a, b], [c, d]) => Math.hypot(a - 8.5 - e.x, b - 5 - e.z) - Math.hypot(c - 8.5 - e.x, d - 5 - e.z))[0];
    build(sim, 'cryo', spot);
    sim.step(0.05);
    expect((e.chill ?? 0) > 0, stage.id).toBe(chilled);
  }
});

test('Flashpoint: the flame on a coated bug uses the coat, doubles the burn and bursts on its neighbours', () => {
  const sim = rich();
  const incin = build(sim, 'incin', pads(sim)[0]);
  const e = near(sim, incin, 'bulwark');
  const other = sim.spawn('bulwark', 1, 0);
  // Behind the tower: out of the flame's cone, inside the blast round the coated bug.
  other.x = incin.x - 0.4; other.z = incin.z; other.shield = 0; other.maxShield = 0;
  expect(Math.hypot(other.x - e.x, other.z - e.z)).toBeLessThan(COMBO.flashRadius);
  sim.applyCoat(e, { slow: 0.2, dot: 4, corrode: 1 }, 3);
  const otherHp = other.hp;
  sim.events = [];
  const s = sim.stats(incin);
  MECHANICS.incin!.step(sim, incin, s, 0.1);
  expect(e.coat).toBeNull();
  expect(e.burn?.time).toBeCloseTo((s.dotTime ?? 3) * COMBO.flashBurn, 5);
  expect(sim.events.some((x) => x.type === 'combo' && x.combo === 'flashpoint')).toBe(true);
  expect(other.hp).toBeLessThan(otherHp);
});

test('Squad: three towers of one division side by side turn its bonus on; spread out or two, they do not', () => {
  const sim = rich();
  const [p1, p2, p3] = row3(sim);
  const a = build(sim, 'pulse', p1);
  build(sim, 'flak', p2);
  const base = TOWERS.pulse.levels[0].rate;
  expect(sim.stats(a).rate).toBeCloseTo(base, 6);
  const far = build(sim, 'disc', lonely(sim));
  expect(sim.inSquad(a)).toBe(false);
  expect(sim.stats(far).rate).toBeCloseTo(TOWERS.disc.levels[0].rate, 6);
  build(sim, 'cryo', p3);
  expect(sim.squads()).toContain(1);
  expect(sim.inSquad(a)).toBe(true);
  expect(sim.stats(a).rate).toBeCloseTo(base * (1 + SQUAD[1].rate!), 6);
  expect(sim.inSquad(far)).toBe(false);
});

test('a support squad makes every ability recharge faster', () => {
  const sim = rich();
  sim.phase = 'running';
  sim.strikeCooldown = 10;
  sim.step(1);
  expect(sim.strikeCooldown).toBeCloseTo(9, 5);
  const spots = row3(sim);
  for (const [i, k] of (['radar', 'mines', 'engineer'] as const).entries()) build(sim, k, spots[i]);
  sim.step(1);
  expect(sim.strikeCooldown).toBeCloseTo(9 - (1 + SQUAD[4].recharge!), 5);
});

test('an early call during a break cuts the cooldowns by half the seconds skipped', () => {
  const sim = rich();
  sim.callWave();
  for (let i = 0; i < 5000 && sim.wave === 1 && !Number.isFinite(sim.nextWaveIn); i++) { for (const e of sim.enemies) e.alive = false; sim.step(0.1); }
  expect(Number.isFinite(sim.nextWaveIn)).toBe(true);
  sim.strikeCooldown = 30; sim.supplyCooldown = 30; sim.empCooldown = 30;
  const skipped = Math.ceil(sim.nextWaveIn);
  sim.callWave();
  const cut = skipped * ABILITIES.earlyCut;
  expect(sim.strikeCooldown).toBeCloseTo(30 - cut, 5);
  expect(sim.supplyCooldown).toBeCloseTo(30 - cut, 5);
  expect(sim.empCooldown).toBeCloseTo(30 - cut, 5);
});

test('Supply Drop speeds up the towers under it for a while, then recharges', () => {
  const sim = rich();
  const t = build(sim, 'pulse', pads(sim)[0]);
  const far = build(sim, 'pulse', lonely(sim));
  sim.phase = 'running';
  const rate = sim.stats(t).rate;
  expect(sim.supply(t.x, t.z)).toBe(true);
  expect(sim.supply(t.x, t.z)).toBe(false);
  expect(sim.supplyCooldown).toBeCloseTo(ABILITIES.supply.cooldown, 5);
  expect(sim.stats(t).rate).toBeCloseTo(rate * ABILITIES.supply.rate, 6);
  expect(sim.stats(far).rate).toBeCloseTo(rate, 6);
  for (let i = 0; i < (ABILITIES.supply.time + 1) * 10; i++) sim.step(0.1);
  expect(sim.stats(t).rate).toBeCloseTo(rate, 6);
});

test('EMP stuns every bug on the field and only slows a boss', () => {
  const sim = rich();
  sim.phase = 'running';
  const bug = sim.spawn('strider', 1, 2);
  const ram = sim.spawn('ram', 1, 3);
  expect(sim.emp()).toBe(true);
  expect(bug.stun).toBeCloseTo(ABILITIES.emp.stun, 5);
  expect(ram.stun).toBe(0);
  expect(ram.slow).toBeGreaterThan(0);
  expect(sim.emp()).toBe(false);
});

test('mutators: the break before a marked wave offers two risks, taking one pays and changes the wave', () => {
  const sim = rich();
  sim.callWave();
  for (let i = 0; i < 5000 && !Number.isFinite(sim.nextWaveIn); i++) { for (const e of sim.enemies) e.alive = false; sim.step(0.1); }
  expect(sim.mutatorOffer).toHaveLength(2);
  expect(new Set(sim.mutatorOffer).size).toBe(2);
  sim.mutatorOffer = ['armored', 'swarm'];
  const credits = sim.credits;
  expect(sim.takeMutator(0)).toBe(true);
  expect(sim.credits).toBe(credits + MUTATORS.armored.reward);
  expect(sim.mutatorOffer).toBeNull();
  expect(sim.mutator).toBe('armored');
  const plain = rich();
  plain.callWave();
  for (let i = 0; i < 5000 && !Number.isFinite(plain.nextWaveIn); i++) { for (const e of plain.enemies) e.alive = false; plain.step(0.1); }
  plain.callWave(); sim.callWave();
  for (let i = 0; i < 40; i++) { plain.step(0.1); sim.step(0.1); }
  const hp = (s: Sim) => s.enemies[0].maxHp;
  expect(sim.enemies.length).toBeGreaterThan(0);
  expect(hp(sim) / hp(plain)).toBeCloseTo(MUTATORS.armored.hp!, 5);
  expect(sim.mutator).toBeNull();
});

test('a mutator left untaken is dropped when the wave is called', () => {
  const sim = rich();
  sim.callWave();
  for (let i = 0; i < 5000 && !Number.isFinite(sim.nextWaveIn); i++) { for (const e of sim.enemies) e.alive = false; sim.step(0.1); }
  expect(sim.mutatorOffer).not.toBeNull();
  sim.callWave();
  expect(sim.mutatorOffer).toBeNull();
  expect(sim.mutator).toBeNull();
});

test('free play has none of it: no abilities, no mutators, no squads', () => {
  for (const sim of [new Sim('commander', 1, FREE_LANE_STAGE), new SiegeSim('commander', 1, FREE_SIEGE_STAGE)]) {
    sim.phase = 'running';
    expect(sim.abilitiesEnabled).toBe(false);
    expect(sim.supply(0, 0)).toBe(false);
    expect(sim.emp()).toBe(false);
    expect(sim.squads()).toEqual([]);
    expect(sim.mutatorOffer).toBeNull();
  }
});

test('the campaign unlocks it gradually: combos from phase 1, abilities from 2, mutators from 3', () => {
  const d = (n: number) => PHASES[n - 1].stage.dynamics;
  expect(d(1)?.combos && d(1)?.squads && d(1)?.earlyCall).toBe(true);
  expect(d(1)?.abilities ?? false).toBe(false);
  expect(d(2)?.abilities).toBe(true);
  expect(d(2)?.mutators ?? []).toEqual([]);
  for (let n = 3; n <= 10; n++) {
    const m = d(n)?.mutators ?? [];
    expect(m.length, `phase ${n}`).toBe(2);
    // Never the first wave nor the boss wave at the end.
    for (const w of m) { expect(w).toBeGreaterThan(1); expect(w).toBeLessThan(PHASES[n - 1].stage.waves.length); }
  }
});
