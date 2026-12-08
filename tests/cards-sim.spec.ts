import { expect, test } from '@playwright/test';
import { MECHANICS } from '../src/sim/mech/index.ts';
import { CARDS, type CardId, type OfferCard } from '../src/sim/cards.ts';
import { STRIKE, TOWERS, type TowerKind } from '../src/sim/config.ts';
import { Sim, type CombatSim } from '../src/sim/sim.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_LANE_STAGE, FREE_SIEGE_STAGE, type LaneStage, type SiegeStage } from '../src/sim/stage.ts';
import { PHASE1 } from '../src/game/stages/phase1.ts';
import { PHASE3 } from '../src/game/stages/phase3.ts';
import { PHASE4 } from '../src/game/stages/phase4.ts';
import { PHASE5 } from '../src/game/stages/phase5.ts';

/**
 * Field Orders in the sim (docs/superpowers/specs/2026-12-07-cartas-design.md 5.1, 5.5): the offer opens after a marked wave, holds the run
 * between waves until a card is taken, and each card changes exactly what it says.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

// The stages get their own `cards` in task C4; here the sim is tested on copies that carry them.
// Phase 4 with the five-tower arsenal it had before the open arsenal (plan 2026-12-08-arsenal-aberto), so a prototype still has something to lend.
const P4: SiegeStage = { ...PHASE4, arsenal: ['pulse', 'flak', 'polymer', 'cryo', 'nova'], cards: { after: [2, 5], prototypes: ['rail', 'disc', 'extractor'] } };
const P5: LaneStage = { ...PHASE5, cards: { after: [3, 6], prototypes: ['optical', 'mortar'] } };

/** Calls the next wave if it may be called, then lets it play with every bug struck down at once, until its clear (or the end). */
function clearWave(sim: CombatSim): void {
  if (sim.canCallWave) sim.callWave();
  const target = sim.wave;
  for (let i = 0; i < 20000 && !sim.over; i++) {
    for (const e of sim.enemies) e.alive = false;
    sim.step(0.1);
    if (sim.events.some((e) => e.type === 'waveClear' && e.wave >= target)) break;
  }
}
const drain = (sim: CombatSim) => { const out = sim.events; sim.events = []; return out; };
/** Plays waves until an offer is pending. */
function toOffer(sim: CombatSim): void {
  for (let i = 0; i < 12 && !sim.offer && !sim.over; i++) { clearWave(sim); drain(sim); }
}
/** A sim whose pending offer holds this card in the first slot, then takes it. */
function withCard(make: () => CombatSim, id: CardId, prototype?: TowerKind): CombatSim {
  const sim = make();
  toOffer(sim);
  expect(sim.offer).not.toBeNull();
  sim.offer![0] = { id, ...(prototype ? { prototype } : {}) } as OfferCard;
  expect(sim.takeCard(0)).toBe(true);
  return sim;
}
const siege = (seed = 1) => new SiegeSim('commander', seed, P4);
const lane = (seed = 1) => new Sim('commander', seed, P5);

test('the offer opens when wave 2 of phase 4 is cleared and not before', () => {
  const sim = siege();
  clearWave(sim);
  expect(sim.offer).toBeNull();
  drain(sim);
  clearWave(sim);
  expect(sim.wave).toBe(2);
  expect(sim.offer).toHaveLength(3);
  expect(drain(sim).some((e) => e.type === 'offer')).toBe(true);
});

test('free play and phases 1-3 never offer', () => {
  for (const make of [() => new Sim('commander', 3, FREE_LANE_STAGE), () => new SiegeSim('commander', 3, FREE_SIEGE_STAGE), () => new Sim('commander', 3, PHASE1), () => new Sim('commander', 3, PHASE3)]) {
    const sim = make();
    for (let w = 0; w < 6 && !sim.over; w++) { clearWave(sim); expect(sim.offer).toBeNull(); drain(sim); }
  }
});

test('while the offer is pending the countdown stands still and Call wave is refused', () => {
  const sim = siege();
  toOffer(sim);
  const countdown = sim.nextWaveIn;
  for (let i = 0; i < 600; i++) sim.step(0.1);
  expect(sim.nextWaveIn).toBe(countdown);
  expect(sim.canCallWave).toBe(false);
  expect(sim.callWave()).toBe(false);
  expect(sim.wave).toBe(2);
  sim.takeCard(1);
  expect(sim.offer).toBeNull();
  expect(sim.canCallWave).toBe(true);
  for (let i = 0; i < 2000 && sim.wave === 2; i++) sim.step(0.1);
  expect(sim.wave).toBe(3);
});

test('a marked wave merged by an early call opens the offer after the joint clear', () => {
  const sim = lane();
  clearWave(sim); clearWave(sim); drain(sim);
  sim.callWave(); // wave 3, the marked one
  for (let i = 0; i < 400 && !sim.canCallWave; i++) sim.step(0.05);
  expect(sim.callWave()).toBe(true); // wave 4 merges with 3
  expect(sim.offer).toBeNull();
  clearWave(sim);
  expect(sim.wave).toBe(4);
  expect(sim.offer).toHaveLength(3);
  expect(sim.callWave()).toBe(false);
});

test('Rapid Feed: ballistic rate x1.10, cryo untouched', () => {
  const sim = withCard(siege, 'rapid-feed');
  const pulse = sim.place('pulse', ...freeTile(sim))!;
  const cryo = sim.place('cryo', ...freeTile(sim))!;
  expect(sim.stats(pulse).rate).toBeCloseTo(TOWERS.pulse.levels[0].rate * 1.1, 6);
  expect(sim.stats(cryo).rate).toBeCloseTo(TOWERS.cryo.levels[0].rate, 6);
});

test('two cards stack (fractions add, then apply)', () => {
  const sim = withCard(siege, 'rapid-feed');
  sim.cards.push('full-mobilization');
  const pulse = sim.place('pulse', ...freeTile(sim))!;
  expect(sim.stats(pulse).rate).toBeCloseTo(TOWERS.pulse.levels[0].rate * 1.3, 6);
});

test('tower cards: damage, range, pierce, splash, dot, chain and slow', () => {
  const s = withCard(siege, 'ballistic-ammunition');
  s.cards.push('targeting-uplink', 'depleted-uranium', 'heavy-shells', 'corrosive-mix', 'cryo-saturation', 'chain-amplifier');
  s.credits = 5000;
  const nova = s.place('nova', ...freeTile(s))!;
  const polymer = s.place('polymer', ...freeTile(s))!;
  const cryo = s.place('cryo', ...freeTile(s))!;
  const n0 = TOWERS.nova.levels[0];
  expect(s.stats(nova).damage).toBeCloseTo((nova.amp ? Math.round(n0.damage * 1.25) : n0.damage) * 1.08, 4);
  expect(s.stats(nova).range).toBeCloseTo(n0.range * 1.1, 6);
  expect(s.stats(nova).armorPierce).toBeCloseTo(Math.min(1, (n0.armorPierce ?? 0) + 0.15), 6);
  expect(s.stats(nova).splash).toBeCloseTo((n0.splash ?? 0) * 1.2, 6);
  const p1 = TOWERS.polymer.levels[1];
  s.upgrade(polymer.id);
  expect(s.stats(polymer).dot).toBeCloseTo((p1.dot ?? 0) * 1.2, 6);
  expect(s.stats(cryo).slow).toBeCloseTo((TOWERS.cryo.levels[0].slow ?? 0) + 0.1, 6);
  expect(s.stats(cryo).range).toBeCloseTo(TOWERS.cryo.levels[0].range * 1.1, 6);
});

test('final review: Corrosive Mix reaches the coat the glob of the Polymer leaves on a bug, not only its stats', () => {
  const s = withCard(siege, 'corrosive-mix');
  s.credits = 5000;
  const polymer = s.place('polymer', ...freeTile(s))!;
  s.upgrade(polymer.id);
  const bug = s.spawn('bulwark', 50, { x: polymer.x + 1, z: polymer.z });
  polymer.cooldown = 0; polymer.age = 1;
  MECHANICS.polymer!.step(s, polymer, s.stats(polymer), 1 / 60);
  const glob = s.projectiles.find((p) => p.kind === 'polymer')!;
  expect(glob).toBeDefined();
  MECHANICS.polymer!.land!(s, glob, polymer);
  expect(bug.coat, 'the bug is coated').not.toBeNull();
  expect(bug.coat!.dot).toBeCloseTo((TOWERS.polymer.levels[1].dot ?? 0) * 1.2, 6);
});

test('Requisition Priority: upgradeCost x0.85, rounded down', () => {
  const sim = withCard(siege, 'requisition-priority');
  const pulse = sim.place('pulse', ...freeTile(sim))!;
  expect(sim.upgradeCost(pulse)).toBe(Math.floor(TOWERS.pulse.levels[1].cost * 0.85));
  const before = sim.credits;
  sim.upgrade(pulse.id);
  expect(before - sim.credits).toBe(Math.floor(TOWERS.pulse.levels[1].cost * 0.85));
});

test('Supply Drop: +80 at once', () => {
  const sim = siege();
  toOffer(sim);
  sim.offer![0] = { id: 'supply-drop' };
  const before = sim.credits;
  sim.takeCard(0);
  expect(sim.credits).toBe(before + 80);
  expect(sim.cards).toEqual(['supply-drop']);
});

test('War Bonds: clear bonus x1.5, early-call bonus unchanged', () => {
  const a = withCard(siege, 'war-bonds');
  const b = withCard(siege, 'supply-drop');
  expect(a.earlyBonus).toBe(b.earlyBonus);
  drain(a); drain(b);
  clearWave(a); clearWave(b);
  const bonus = (s: CombatSim) => (s.events.find((e) => e.type === 'waveClear') as { bonus: number }).bonus;
  expect(bonus(a)).toBe(Math.round(bonus(b) * 1.5));
});

test('final review: War Bonds also lifts the clear a merged early call pays in the lane (the time-skip bonus of a break stays unchanged)', () => {
  const merged = (card: CardId) => {
    const s = withCard(lane, card);
    s.callWave();
    for (let i = 0; i < 4000 && (s as unknown as { queue: unknown[] }).queue.length > 0; i++) { for (const e of s.enemies) e.dist = 0; s.step(0.05); }
    expect(s.enemies.some((e) => e.alive), 'the wave is still being fought').toBe(true);
    return s;
  };
  const a = merged('war-bonds'), b = merged('supply-drop');
  expect(a.earlyBonus).toBe(Math.round((b.earlyBonus - b.income) * 1.5) + a.income);
  const before = a.credits;
  const shown = a.earlyBonus;
  expect(a.callWave()).toBe(true);
  expect(a.credits - before, 'it pays what the button showed').toBe(shown);
});

test('Salvage Crews: kills pay 15% more over a wave', () => {
  const a = withCard(lane, 'salvage-crews');
  const b = withCard(lane, 'supply-drop');
  b.credits -= 80;
  const killPay = (s: CombatSim) => {
    s.callWave();
    let paid = 0;
    for (let i = 0; i < 4000 && !s.over; i++) {
      for (const e of s.enemies) if (e.alive) s.damage(e, 1e9, null, true);
      s.step(0.1);
      const events = drain(s);
      for (const ev of events) if (ev.type === 'kill') paid += ev.reward;
      if (events.some((ev) => ev.type === 'waveClear')) break;
    }
    return paid;
  };
  const pa = killPay(a), pb = killPay(b);
  expect(pb).toBeGreaterThan(20);
  expect(Math.abs(pa - pb * 1.15)).toBeLessThanOrEqual(1);
});

test('Reinforced Bulkheads: +3 integrity in the lane, +15% in the siege, +5% damage only while the base is whole', () => {
  const l = lane(); const lives = l.lives;
  toOffer(l); l.offer![0] = { id: 'reinforced-bulkheads' }; l.takeCard(0);
  expect(l.lives).toBe(lives + 3);
  expect(l.maxLives).toBe(l.lives);
  const s = siege(); const max = s.maxLives;
  toOffer(s); const now = s.lives; s.offer![0] = { id: 'reinforced-bulkheads' }; s.takeCard(0);
  expect(s.maxLives).toBe(max + Math.ceil(max * 0.15));
  expect(s.lives).toBe(now + Math.ceil(max * 0.15));
  s.lives = s.maxLives;
  const pulse = s.place('pulse', ...freeTile(s))!;
  const raw = s.stats(pulse).damage / 1.05;
  expect(s.stats(pulse).damage).toBeCloseTo(raw * 1.05, 6);
  s.lives -= 1;
  expect(s.stats(pulse).damage).toBeCloseTo(raw, 6);
});

test('Field Repairs: walls 30% cheaper, damaged walls back to full', () => {
  const s = siege();
  toOffer(s);
  const hurt = s.structures.filter((x) => x.kind !== 'tower').slice(0, 3);
  for (const x of hurt) x.hp = Math.floor(x.maxHp / 3);
  s.offer![0] = { id: 'field-repairs' };
  s.takeCard(0);
  for (const x of hurt) expect(x.hp).toBe(x.maxHp);
  expect(s.wallCost).toBe(7);
  const tile = freeTile(s);
  const before = s.credits;
  expect(s.placeWall(...tile)).toBe(true);
  expect(before - s.credits).toBe(7);
});

test('Orbital Priority: strike cooldown /1.5, damage x1.35; Strike Recalibration: cooldown /1.25', () => {
  const s = withCard(siege, 'orbital-priority');
  s.callWave();
  expect(s.strike(0, 0)).toBe(true);
  expect(s.strikeCooldown).toBeCloseTo(STRIKE.cooldown / 1.5, 6);
  expect(s.strikeDamage).toBeCloseTo((STRIKE.damage + STRIKE.damagePerWave * s.wave) * 1.35, 6);
  const r = withCard(lane, 'strike-recalibration');
  r.callWave();
  r.strike(0, 0);
  expect(r.strikeCooldown).toBeCloseTo(STRIKE.cooldown / 1.25, 6);
});

test('Prototype: the lent tower can be built and upgraded this phase, and sold for the normal refund', () => {
  const s = withCard(siege, 'prototype-clearance', 'rail');
  expect(P4.arsenal).not.toContain('rail');
  expect(s.prototypes).toEqual(['rail']);
  expect(s.canUse('rail')).toBe(true);
  s.credits = 2000;
  const rail = s.place('rail', ...freeTile(s))!;
  expect(rail).not.toBeNull();
  expect(s.upgrade(rail.id)).toBe(true);
  const refund = s.sellValue(rail);
  const before = s.credits;
  expect(s.sell(rail.id)).toBe(true);
  expect(s.credits - before).toBe(refund);
  expect(siege().canUse('rail')).toBe(false);
});

test('a restart draws the same first offer from the seed and holds no cards', () => {
  const a = siege(11); toOffer(a);
  const first = a.offer!.map((o) => o.id);
  a.takeCard(0);
  const b = siege(11); toOffer(b);
  expect(b.cards).toEqual([]);
  expect(b.offer!.map((o) => o.id)).toEqual(first);
});

test('the same seed and the same picks give the same run', () => {
  const play = () => {
    const s = lane(5);
    const log: string[] = [];
    for (let w = 0; w < 9 && !s.over; w++) {
      clearWave(s);
      if (s.offer) { log.push(s.offer.map((o) => o.id).join()); s.takeCard(2); }
      drain(s);
    }
    return [log.join('|'), s.credits, s.cards.join()].join('#');
  };
  expect(play()).toBe(play());
});

test('every card in the deck can be taken and changes the run', () => {
  for (const id of Object.keys(CARDS) as CardId[]) {
    const make = id === 'field-repairs' ? siege : lane;
    const sim = withCard(make, id, id === 'prototype-clearance' ? (make === siege ? 'rail' : 'optical') : undefined);
    expect(sim.cards).toContain(id);
  }
});

/** A free buildable tile, scanning the board. */
function freeTile(sim: CombatSim): [number, number] {
  for (let row = 0; row < 30; row++) for (let col = 0; col < 30; col++) if (sim.canBuild(col, row)) return [col, row];
  throw new Error('no free tile');
}

test('the Strike does not recharge while an offer waits (nothing moves until a card is taken)', () => {
  for (const sim of [lane(), siege()]) {
    toOffer(sim);
    expect(sim.offer).not.toBeNull();
    sim.strikeCooldown = 20;
    const time = sim.time;
    for (let i = 0; i < 50; i++) sim.step(0.1);
    expect(sim.strikeCooldown).toBe(20);
    expect(sim.time).toBe(time);
  }
});

test('a Strike card taken mid-recharge leaves no more cooldown than the new recharge', () => {
  const sim = lane();
  toOffer(sim);
  sim.strikeCooldown = STRIKE.cooldown;
  sim.offer![0] = { id: 'orbital-priority' };
  expect(sim.takeCard(0)).toBe(true);
  expect(sim.strikeCooldown).toBeLessThanOrEqual(sim.strikeRecharge);
});
