import { expect, test } from '@playwright/test';
import { TOWERS } from '../src/sim/config.ts';
import { Sim } from '../src/sim/sim.ts';

/**
 * Plan Task A5: the aura hook. Overclock and Radar will register auras (kit 2); here the hook is proven with a stand-in owner. With no
 * aura registered `stats()` is the object it always was, so free play is untouched.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

function board() {
  const sim = new Sim('commander', 1);
  sim.phase = 'running';
  sim.credits = 5000;
  const owner = sim.place('cryo', 2, 3)!;
  const strong = sim.place('pulse', 1, 3)!; sim.upgrade(strong.id); sim.upgrade(strong.id);
  const middle = sim.place('pulse', 3, 3)!; sim.upgrade(middle.id);
  const plain = sim.place('pulse', 2, 1)!;
  const weak = sim.place('cryo', 3, 1)!;
  const far = sim.place('pulse', 10, 3)!;
  return { sim, owner, strong, middle, plain, weak, far };
}
const BUFF = { radius: 3, max: 3, rate: 0.2, damage: 1, range: 0, armorPierce: 0 };

test('stats returns the same numbers when no aura exists', () => {
  const { sim, strong, plain } = board();
  expect(sim.auras).toEqual([]);
  expect(sim.stats(plain)).toBe(TOWERS.pulse.levels[0]);
  expect(sim.stats(strong)).toBe(TOWERS.pulse.levels[2]);
});

test('an aura raises rate and damage of up to 3 towers in range, highest DPS first', () => {
  const { sim, owner, strong, middle, plain, weak, far } = board();
  sim.auras.push({ owner: owner.id, ...BUFF });
  const base = (t: typeof strong) => TOWERS[t.kind].levels[t.level];
  for (const t of [strong, middle, plain]) {
    expect(sim.stats(t).rate, `${t.id} rate`).toBeCloseTo(base(t).rate * 1.2, 9);
    expect(sim.stats(t).damage, `${t.id} damage`).toBe(base(t).damage + 1);
  }
  // The fourth in range is the cryo, the weakest: it is left out. So is a tower beyond the radius, and the owner itself.
  expect(sim.stats(weak)).toBe(base(weak));
  expect(sim.stats(far)).toBe(base(far));
  expect(sim.stats(owner)).toBe(base(owner));
});

test('range and armor piercing ride on the same hook', () => {
  const { sim, owner, strong } = board();
  sim.auras.push({ owner: owner.id, radius: 3, max: 3, rate: 0, damage: 0, range: 0.15, armorPierce: 0.25 });
  const base = TOWERS.pulse.levels[2];
  expect(sim.stats(strong).range).toBeCloseTo(base.range * 1.15, 9);
  expect(sim.stats(strong).armorPierce).toBe(0.25);
  expect(base.armorPierce, 'the table itself is never mutated').toBeUndefined();
});

test('selling the aura tower removes the bonus the same step', () => {
  const { sim, owner, strong } = board();
  sim.auras.push({ owner: owner.id, ...BUFF });
  expect(sim.stats(strong).damage).toBe(TOWERS.pulse.levels[2].damage + 1);
  expect(sim.sell(owner.id)).toBe(true);
  expect(sim.stats(strong)).toBe(TOWERS.pulse.levels[2]);
  sim.step(0.05);
  expect(sim.auras, 'the stale aura is dropped on the next step').toEqual([]);
});
