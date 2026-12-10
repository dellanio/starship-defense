import { dynamicsFor } from '../../sim/dynamics.ts';
import { SIEGE_DIFFICULTY, siegeGroup as g } from '../../sim/siege/config.ts';
import { FREE_SIEGE_STAGE, prototypeCandidates, type SiegeStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 4, Mine Seven (Siege): the first walled base of Act II. The swarm comes out of two shafts, east and west, in seven waves
 * of the sawtooth O P P B P P F (docs/superpowers/specs/2026-12-06-torres-advisor-notes.md E). The Artillery, the Flak and the Polymer
 * cannon arrive together; the Bulwark is met here for the first time, a lone one in wave 3 and a crowd in wave 5. Wave 4 is the breather:
 * one side, light bugs, and a clear bonus that pays what wave 3 paid. The last wave closes on two heavy Bulwarks as the stand-in for a boss.
 *
 * Counts are the make-up of each wave as the player meets it (swell 1: no wave is thinned out by its own size). Every group's hpScale was
 * fixed so the whole wave sits on its pressure target for Commander (pressure index .42 .96 1.05 .60 1.02 1.10 1.10); the one scalar per
 * difficulty in `hp` was then tuned against the simulated players in tests/campaign-balance.spec.ts. The opener and the first pressure wave
 * sit at the bottom of their bands on purpose: with few towers up, a middling player loses a siege in its first two waves, not its last.
 */

const WAVES = [
  [g('E', 'skitter', 18, 0.6, 0, 0.62)],
  [g('W', 'skitter', 14, 0.5, 0, 0.91), g('E', 'strider', 8, 1, 4, 0.91)],
  // The taste: one Bulwark with a third of the usual health, last in line.
  [g('E', 'mite', 32, 0.22, 0, 0.98), g('W', 'strider', 9, 0.9, 5, 0.98), g('E', 'bulwark', 1, 3, 9, 0.34)],
  // The breather: the west shaft only, light bugs.
  [g('W', 'skitter', 16, 0.5, 0, 1.11), g('W', 'mite', 24, 0.25, 3, 1.11)],
  // The crowd: four Bulwarks lead the east shaft while the west sends the swarm.
  [g('E', 'bulwark', 4, 2.4, 0, 0.55), g('W', 'mite', 34, 0.2, 3, 0.55), g('E', 'strider', 14, 0.7, 6, 0.55), g('W', 'skitter', 20, 0.4, 9, 0.55)],
  [g('W', 'strider', 16, 0.55, 0, 0.96), g('E', 'skitter', 24, 0.3, 2, 0.96), g('W', 'mite', 30, 0.2, 6, 0.96), g('E', 'bulwark', 2, 2, 9, 0.96)],
  // The finale: the escort first, then two Bulwarks with a third more health than the rest, from the west, as the stand-in for the phase's boss.
  [g('E', 'strider', 14, 0.6, 2, 0.79), g('W', 'mite', 36, 0.18, 4, 0.79), g('E', 'bulwark', 4, 1.8, 6, 0.79), g('W', 'skitter', 22, 0.3, 9, 0.79), g('W', 'bulwark', 2, 2.4, 14, 1.1)],
];

export const PHASE4: SiegeStage = {
  ...FREE_SIEGE_STAGE,
  id: 'phase-4',
  burrows: ['E', 'W'],
  waves: WAVES,
  dynamics: dynamicsFor(4, WAVES.length),
  swell: [1, 1, 1, 1, 1, 1, 1],
  soldiers: false,
  arsenal: arsenalFor(4),
  strike: true,
  // Cadet forgives; Ace asks for good play: the same waves with softer or tougher bugs.
  hp: { cadet: 0.7, commander: 1, ace: 1.55 },
  economy: {
    cadet: { credits: 560, lives: SIEGE_DIFFICULTY.cadet.lives },
    commander: { credits: 480, lives: SIEGE_DIFFICULTY.commander.lives },
    ace: { credits: 440, lives: SIEGE_DIFFICULTY.ace.lives },
  },
  // The standard clear bonus (40 + 10 per wave) everywhere but the breather, which pays what the wave before it did, and a little more.
  bonus: [50, 60, 70, 128, 90, 100, 110],
  pattern: 'OPPBPPF',
  // Field Orders after waves 2 and 5 (spec 2026-12-07-cartas 5.1); Prototype Clearance lends a tower of phase 5.
  cards: { after: [2, 5], prototypes: prototypeCandidates(4) },
};
