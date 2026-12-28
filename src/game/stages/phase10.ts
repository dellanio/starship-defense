import { dynamicsFor } from '../../sim/dynamics.ts';
import { SIEGE_DIFFICULTY, siegeGroup as g } from '../../sim/siege/config.ts';
import { FREE_SIEGE_STAGE, arsenalFor, type SiegeStage } from '../../sim/stage.ts';

/**
 * Phase 10, Mother Nest (Siege): the end of the march. The base is dug in over the nest itself and the swarm comes out of all four burrows in eight
 * waves of the sawtooth O P P B P P B F (docs/superpowers/specs/2026-12-06-torres-advisor-notes.md E). The Gunship arrives, so the whole arsenal of
 * twenty towers is on the menu. Every bug of the campaign comes; the breathers come from one burrow (wave 4) and two (wave 7). The last wave brings
 * everything out of the four burrows and then the Queen (`leviathan`), alone after her escort: armor 5, a shield, and she breaks walls as she walks.
 *
 * Counts are the make-up of each wave as the player meets it (swell 1). Every wave's hpScale puts it on its pressure target for Commander
 * (pressure index .55 1.0 1.05 .6 1.0 1.1 .6 1.15); the one scalar per difficulty in `hp` is tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
const S = [0.659, 0.79, 0.784, 1.401, 0.96, 1.166, 1.546, 1.015];
/** The Queen's health against the rest of the last wave's. */
const QUEEN = 0.6;

const WAVES = [
  [g('N', 'skitter', 20, 0.5, 0, S[0]), g('S', 'strider', 8, 1, 4, S[0])],
  // No hidden bugs before wave 5: the hidden ones come with the Flyers, when the arsenal can answer both.
  [g('E', 'strider', 12, 0.8, 0, S[1]), g('W', 'mite', 30, 0.2, 3, S[1]), g('N', 'skitter', 12, 0.4, 7, S[1]), g('S', 'skitter', 16, 0.45, 9, S[1])],
  [g('N', 'bulwark', 3, 2.2, 0, S[2]), g('E', 'mite', 32, 0.2, 2, S[2]), g('W', 'burrower', 5, 1.4, 5, S[2]), g('S', 'strider', 14, 0.7, 7, S[2])],
  // The first breather: the west burrow only.
  [g('W', 'strider', 12, 1, 0, S[3]), g('W', 'skitter', 14, 0.5, 8, S[3])],
  [g('N', 'warden', 5, 1.8, 0, S[4]), g('E', 'stalker', 8, 0.9, 2, S[4]), g('S', 'bulwark', 3, 2, 4, S[4]), g('W', 'mite', 34, 0.18, 6, S[4]), g('N', 'strider', 12, 0.7, 9, S[4])],
  [g('E', 'bulwark', 4, 2, 0, S[5]), g('S', 'burrower', 6, 1.2, 2, S[5]), g('W', 'warden', 5, 1.6, 4, S[5]), g('N', 'skitter', 24, 0.3, 6, S[5]), g('E', 'mite', 34, 0.18, 9, S[5])],
  // The second breather: two burrows, light bugs.
  [g('N', 'skitter', 22, 0.45, 0, S[6]), g('S', 'strider', 14, 0.9, 4, S[6]), g('N', 'mite', 24, 0.22, 8, S[6])],
  // The finale: every threat of the campaign out of the four burrows, then the Queen alone.
  [
    g('N', 'strider', 16, 0.55, 0, S[7]), g('E', 'stalker', 8, 1, 2, S[7]), g('W', 'bulwark', 5, 1.8, 4, S[7]), g('S', 'warden', 5, 1.6, 6, S[7]),
    g('E', 'burrower', 6, 1.2, 8, S[7]), g('W', 'mite', 40, 0.16, 10, S[7]), g('S', 'leviathan', 1, 1, 26, S[7] * QUEEN),
  ],
];

/** The nest opens from inside: on waves 4 and 7 a hole breaks the yard on one of these four spots, marked a wave ahead. */
export const PHASE10_HOLES: [number, number][] = [[9, 7], [15, 7], [9, 11], [15, 11]];

export const PHASE10: SiegeStage = {
  ...FREE_SIEGE_STAGE,
  id: 'phase-10',
  burrows: ['N', 'E', 'S', 'W'],
  ground: { holes: { spots: PHASE10_HOLES, waves: [4, 7] } },
  waves: WAVES,
  dynamics: dynamicsFor(10, WAVES.length),
  swell: [1, 1, 1, 1, 1, 1, 1, 1],
  soldiers: true,
  arsenal: arsenalFor(10),
  strike: true,
  // Measured with the siege bots (tests/campaign-balance.spec.ts, ledger K3.6). As in phase 8 the expert's results jump with small changes, and Ace's
  // expert and casual part only on a narrow band: Ace starts on the Commander's 700 (the notes' 650 split neither) and is the hardest on health.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  // Set on 2026-12-22 for the tides, the skills and the climbing pay (survival.ts), with scripts/autotune.ts.
  hp: { cadet: 1.147, commander: 1.929, ace: 1.879 },
  economy: {
    cadet: { credits: 800, lives: SIEGE_DIFFICULTY.cadet.lives },
    commander: { credits: 700, lives: SIEGE_DIFFICULTY.commander.lives },
    ace: { credits: 700, lives: SIEGE_DIFFICULTY.ace.lives },
  },
  // The standard clear bonus (40 + 10 per wave) everywhere but the breathers, which pay what the wave before them did, and a little more.
  bonus: [50, 60, 70, 190, 90, 100, 230, 120],
  pattern: 'OPPBPPBF',
  // Field Orders after waves 3 and 6; no Prototype Clearance after the last phase (nothing is left to lend).
  cards: { after: [3, 6] },
};
