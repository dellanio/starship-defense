import { expect, test } from '@playwright/test';
import { survey } from '../scripts/bots.ts';
import { pickCard } from '../scripts/kit.ts';
import { playSiege } from '../scripts/siege-bot.ts';
import { PHASES } from '../src/game/campaign.ts';
import { benchCarry } from '../src/game/stages/survival.ts';
import { CARDS, type CardId, type DrawContext } from '../src/sim/cards.ts';
import { ARCHETYPES, cardCredits, creditsAvailable, effectiveDps, strikeDps, type ArchetypeId } from '../src/sim/economics.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { Sim } from '../src/sim/sim.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';

/**
 * Spec 5.8: in each phase with cards, the weakest and the strongest pair that can come out there, by the guard's measure (rule R2k: the
 * phase's firepower with the Strike, and the credits the economy cards bring), are forced on the two picks; the Commander bot on expert,
 * buying as usual, must win 70-100% of 30 seeds with each. A failure is fixed with the card numbers, never with the phase's health.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 900_000 });

const SEEDS = 30;
const MAIN: ArchetypeId[] = ['swarm', 'line', 'armored', 'shielded', 'boss'];

/** The phase's firepower and credits with a pair over without (the R2k measure, on the archetype health itself). */
function value(phase: (typeof PHASES)[number], pair: CardId[]): number {
  const { stage, mode } = phase;
  const arch = ARCHETYPES[mode];
  const kinds = stage.arsenal.filter((k) => k !== 'extractor');
  const fire = (cards: CardId[]) => MAIN.reduce((sum, a) => sum + kinds.reduce((s, k) => s + effectiveDps(k, 1, arch[a], mode, cards), 0)
    + (stage.strike ? strikeDps(arch[a], mode, Math.ceil(stage.waves.length / 2), cards) : 0), 0);
  const credit = 1 + cardCredits(stage, pair, stage.cards!.after[0]) / creditsAvailable(stage, 'commander', stage.waves.length);
  return (fire(pair) * credit) / fire([]);
}

/** Pairs that can really be taken one per offer: Prototype left out (it lends a tower), and at most one card that needs waves left, taken first. */
function pairs(phase: (typeof PHASES)[number]): CardId[][] {
  const ctx: DrawContext = { mode: phase.mode, arsenal: phase.stage.arsenal, taken: [], offerIndex: 0, wavesLeftWithBonus: 99, prototypeCandidates: [] };
  const ids = (Object.keys(CARDS) as CardId[]).filter((id) => id !== 'prototype-clearance' && (CARDS[id].needs?.(ctx) ?? true));
  const out: CardId[][] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const pair = [ids[i], ids[j]].sort((a, b) => (CARDS[b].minWavesLeft ?? 0) - (CARDS[a].minWavesLeft ?? 0));
    if (CARDS[pair[1]].minWavesLeft) continue;
    out.push(pair);
  }
  return out;
}

function extremes(phase: (typeof PHASES)[number]): { weakest: CardId[]; strongest: CardId[] } {
  const ranked = pairs(phase).map((p) => ({ p, v: value(phase, p) })).sort((a, b) => a.v - b.v);
  return { weakest: ranked[0].p, strongest: ranked[ranked.length - 1].p };
}

for (const n of [4, 5]) {
  const phase = PHASES[n - 1];
  for (const end of ['weakest', 'strongest'] as const) {
    test(`phase ${n}: Commander expert wins 70-100% with the ${end} pair of cards forced`, () => {
      expect(phase.stage.cards, `phase ${n} offers cards`).toBeDefined();
      const pair = extremes(phase)[end];
      const wins = phase.mode === 'siege'
        ? Array.from({ length: SEEDS }, (_, i) => playSiege('commander', 'defence', i + 1, { stage: phase.stage as SiegeStage, cards: pair, carry: benchCarry(n) })).filter((r) => r.won).length / SEEDS
        // The better of the two simulated experts, as in tests/campaign-balance.spec.ts: on a phase with marked pads the legacy one is the stronger.
        : Math.max(survey('commander', 'kit', SEEDS, 1, phase.stage as LaneStage, pair, benchCarry(n)).wins, survey('commander', 'expert', SEEDS, 1, phase.stage as LaneStage, pair, benchCarry(n)).wins);
      console.log(`phase ${n} ${end} ${pair.join('+')}: ${Math.round(wins * 100)}%`);
      expect(wins).toBeGreaterThanOrEqual(0.7);
    });
  }
}

test('the bots take the rarest card, ballistics before technology before logistics before fortification', () => {
  const sim = new Sim('commander', 1, { ...(PHASES[4].stage as LaneStage), cards: { after: [1] } });
  sim.offer = [{ id: 'supply-drop' }, { id: 'war-bonds' }, { id: 'rapid-feed' }];
  expect(pickCard(sim)).toBe(2);
  sim.offer = [{ id: 'reinforced-bulkheads' }, { id: 'capacitor-banks' }, { id: 'ballistic-ammunition' }];
  expect(pickCard(sim)).toBe(2);
  sim.offer = [{ id: 'supply-drop' }, { id: 'reinforced-bulkheads' }, { id: 'capacitor-banks' }];
  expect(pickCard(sim)).toBe(2);
  sim.offer = [{ id: 'targeting-uplink' }, { id: 'rapid-feed' }, { id: 'orbital-priority' }];
  expect(pickCard(sim)).toBe(2);
  const siege = new SiegeSim('commander', 1, { ...(PHASES[3].stage as SiegeStage), cards: { after: [1] } });
  siege.offer = [{ id: 'field-repairs' }, { id: 'supply-drop' }, { id: 'strike-recalibration' }];
  expect(pickCard(siege)).toBe(0);
});
