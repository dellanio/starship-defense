import { expect, test } from '@playwright/test';
import { CARDS, RARITY_WEIGHT, drawOffer, stackMods, type CardId, type DrawContext } from '../src/sim/cards.ts';
import { TOWERS, type TowerKind } from '../src/sim/config.ts';
import { arsenalFor, prototypeCandidates } from '../src/sim/stage.ts';
import { createSeededRandom } from '../src/utils/random.ts';

/**
 * Field Orders (docs/superpowers/specs/2026-12-07-cartas-design.md 5.2-5.4): the deck, who may see each card, and the three-card draw.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const ALL: TowerKind[] = Object.keys(TOWERS) as TowerKind[];
const ctx = (over: Partial<DrawContext> = {}): DrawContext => ({
  mode: 'siege', arsenal: ALL, taken: [], offerIndex: 0, wavesLeftWithBonus: 5, prototypeCandidates: ['tesla'], ...over,
});
const ids = (c: DrawContext, seed: number) => drawOffer(c, createSeededRandom(seed)).map((o) => o.id);

test('the deck has the 20 cards of the design with their rarities', () => {
  expect(Object.keys(CARDS)).toHaveLength(20);
  const by = (r: string) => Object.values(CARDS).filter((c) => c.rarity === r).map((c) => c.id).sort();
  expect(by('legendary')).toEqual(['full-mobilization', 'orbital-priority', 'prototype-clearance']);
  expect(by('epic')).toEqual(['chain-amplifier', 'cryo-saturation', 'heavy-shells', 'targeting-uplink']);
  expect(RARITY_WEIGHT).toEqual({ standard: 60, rare: 28, epic: 10, legendary: 5 });
});

test('the same seed draws the same three cards', () => {
  expect(ids(ctx(), 7)).toEqual(ids(ctx(), 7));
  const seen = new Set(Array.from({ length: 30 }, (_, s) => ids(ctx(), s).join()));
  expect(seen.size).toBeGreaterThan(10);
});

test('three different cards, none already taken', () => {
  const taken: CardId[] = ['supply-drop', 'salvage-crews', 'ballistic-ammunition', 'capacitor-banks'];
  for (let s = 0; s < 500; s++) {
    const got = ids(ctx({ taken, offerIndex: 1 }), s);
    expect(got).toHaveLength(3);
    expect(new Set(got).size).toBe(3);
    for (const t of taken) expect(got).not.toContain(t);
  }
});

test('only cards the arsenal can use (no Tesla card without a Tesla, no wall card in the lane)', () => {
  const arsenal: TowerKind[] = ['pulse', 'cryo'];
  for (let s = 0; s < 2000; s++) {
    const got = ids(ctx({ mode: 'lane', arsenal, prototypeCandidates: [] }), s);
    for (const id of ['chain-amplifier', 'field-repairs', 'corrosive-mix', 'heavy-shells', 'prototype-clearance']) expect(got).not.toContain(id);
  }
  const siege = new Set(Array.from({ length: 2000 }, (_, s) => ids(ctx(), s)).flat());
  expect(siege).toContain('field-repairs');
  expect(siege).toContain('chain-amplifier');
});

test('rarity weights over 20 000 draws are 60/28/10/5 within 1.5 points', () => {
  const count = { standard: 0, rare: 0, epic: 0, legendary: 0 };
  const N = 20000;
  for (let s = 0; s < N; s++) count[CARDS[ids(ctx(), s * 7919 + 1)[0]].rarity]++;
  const total = 60 + 28 + 10 + 5;
  for (const r of ['standard', 'rare', 'epic', 'legendary'] as const) {
    expect(Math.abs((count[r] / N) * 100 - (RARITY_WEIGHT[r] / total) * 100), r).toBeLessThan(1.5);
  }
});

test('an empty rarity falls to the one below', () => {
  // Every legendary and epic is out of reach: the draw still gives three cards, all standard or rare.
  const taken: CardId[] = ['full-mobilization', 'orbital-priority', 'chain-amplifier', 'cryo-saturation', 'heavy-shells', 'targeting-uplink'];
  for (let s = 0; s < 500; s++) {
    const got = drawOffer(ctx({ taken, offerIndex: 1 }), createSeededRandom(s));
    expect(got).toHaveLength(3);
    for (const o of got) expect(['standard', 'rare']).toContain(CARDS[o.id].rarity);
  }
});

test('minWavesLeft 3 keeps War Bonds and Salvage Crews out of a late offer', () => {
  const late = new Set(Array.from({ length: 3000 }, (_, s) => ids(ctx({ offerIndex: 1, wavesLeftWithBonus: 2 }), s)).flat());
  expect(late).not.toContain('war-bonds');
  expect(late).not.toContain('salvage-crews');
  const early = new Set(Array.from({ length: 3000 }, (_, s) => ids(ctx({ wavesLeftWithBonus: 3 }), s)).flat());
  expect(early).toContain('war-bonds');
  expect(early).toContain('salvage-crews');
});

test('Prototype only in the first offer, only with a candidate, half of the legendary draws there, naming a tower from the next phase', () => {
  let legendary = 0;
  let proto = 0;
  for (let s = 0; s < 40000; s++) {
    for (const o of drawOffer(ctx({ prototypeCandidates: ['rail', 'disc'] }), createSeededRandom(s))) {
      if (CARDS[o.id].rarity !== 'legendary') continue;
      legendary++;
      if (o.id === 'prototype-clearance') {
        proto++;
        expect(['rail', 'disc']).toContain(o.prototype);
      } else expect(o.prototype).toBeUndefined();
    }
  }
  expect(Math.abs(proto / legendary - 0.5)).toBeLessThan(0.04);
  for (let s = 0; s < 3000; s++) {
    expect(ids(ctx({ offerIndex: 1 }), s)).not.toContain('prototype-clearance');
    expect(ids(ctx({ prototypeCandidates: [] }), s)).not.toContain('prototype-clearance');
  }
});

test('prototypeCandidates(1) is the new towers of phase 2; from phase 4 on there is nothing left to lend', () => {
  expect(prototypeCandidates(1).sort()).toEqual(['incin', 'tesla', 'vulcan']);
  for (const k of prototypeCandidates(1)) expect(arsenalFor(1)).not.toContain(k);
  for (const n of [4, 5, 9, 10]) expect(prototypeCandidates(n), `phase ${n}`).toEqual([]);
});

test('every tower carries the kit groups of the design', () => {
  const kit: Record<string, string[]> = {
    pulse: ['ballistic'], flak: ['ballistic'], disc: ['ballistic'], nova: ['ballistic'], rail: ['ballistic'], mortar: ['ballistic'],
    vulcan: ['ballistic'], drone: ['ballistic'], optical: ['ballistic'], arc: ['energy'], tesla: ['energy'], cryo: ['energy'], polymer: ['chemical'], incin: ['chemical'], plasma: ['energy'], mines: ['ballistic'], engineer: ['ballistic'], gunship: ['ballistic'], overclock: ['chemical'], extractor: [], radar: [],
  };
  for (const k of ALL) expect(TOWERS[k].kit ?? [], k).toEqual(kit[k]);
});

test('stackMods adds the fractions of the cards that reach a tower', () => {
  const m = stackMods(['rapid-feed', 'full-mobilization', 'capacitor-banks'], 'pulse');
  expect(m.rate).toBeCloseTo(0.3, 6);
  expect(stackMods(['rapid-feed', 'capacitor-banks'], 'cryo').rate).toBeCloseTo(0.08, 6);
  expect(stackMods(['chain-amplifier'], 'tesla').chain).toBe(2);
  expect(stackMods(['chain-amplifier'], 'arc').chain ?? 0).toBe(0);
  expect(stackMods(['reinforced-bulkheads'], 'extractor').damageWhileIntact).toBeCloseTo(0.05, 6);
});
