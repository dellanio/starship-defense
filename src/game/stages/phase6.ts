import { dynamicsFor } from '../../sim/dynamics.ts';
import { siegeLayout } from './siegeLayout.ts';
import { SIEGE_DIFFICULTY, siegeGroup as g } from '../../sim/siege/config.ts';
import { FREE_SIEGE_STAGE, prototypeCandidates, type SiegeStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 6, Acid Marsh (Siege): the first walled base of Act III. The swarm comes out of three burrows, north, east and west, in seven waves of the
 * sawtooth O P P B P P F (docs/superpowers/specs/2026-12-06-torres-advisor-notes.md E). The Optical and the Mortar arrive with the squad: soldiers
 * are new here too (one comes with the base, more at 90 credits each). The Burrower is met for the first time, two at the back of wave 3 and a crowd
 * in wave 5: underground only a detector reaches it, and the Optical is that detector. Wave 4 is the breather: the west burrow only, slow bugs
 * first (the K1.7 lesson), and a clear bonus that pays what wave 3 paid. The last wave brings everything of the phase out of all three burrows.
 *
 * Counts are the make-up of each wave as the player meets it (swell 1). Every wave's hpScale puts it on its pressure target for Commander
 * (pressure index .55 1.0 1.05 .6 1.0 1.1 1.1); the one scalar per difficulty in `hp` is tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
// The health factor of each wave's groups (the taste's Burrowers keep their own third).
const S = [0.54, 0.69, 0.95, 1.09, 0.91, 0.84, 0.84];

const WAVES = [
  [g('N', 'skitter', 16, 0.55, 0, S[0]), g('E', 'strider', 6, 1, 4, S[0])],
  [g('W', 'skitter', 18, 0.45, 0, S[1]), g('E', 'strider', 10, 0.9, 3, S[1]), g('N', 'mite', 24, 0.22, 6, S[1])],
  // The taste: two Burrowers with a third of the usual health, last out of the east burrow.
  [g('N', 'mite', 30, 0.2, 0, S[2]), g('W', 'strider', 10, 0.8, 3, S[2]), g('E', 'skitter', 16, 0.4, 5, S[2]), g('E', 'burrower', 2, 2, 10, 0.34)],
  // The breather: the west burrow only, Striders first and a few Scouts behind.
  [g('W', 'strider', 10, 1, 0, S[3]), g('W', 'skitter', 14, 0.5, 8, S[3])],
  // The crowd: Burrowers out of the east and west burrows while the north sends Striders and the swarm.
  [g('E', 'burrower', 8, 1.2, 0, S[4]), g('W', 'burrower', 6, 1.3, 2, S[4]), g('N', 'strider', 12, 0.7, 4, S[4]), g('N', 'mite', 30, 0.2, 8, S[4])],
  [g('N', 'strider', 16, 0.55, 0, S[5]), g('E', 'bulwark', 3, 2.2, 3, S[5]), g('W', 'skitter', 24, 0.3, 4, S[5]), g('W', 'burrower', 6, 1.2, 8, S[5]), g('E', 'mite', 30, 0.2, 10, S[5])],
  // The finale: every threat of the phase out of all three burrows.
  [g('N', 'strider', 14, 0.6, 0, S[6]), g('E', 'burrower', 8, 1.1, 2, S[6]), g('W', 'bulwark', 4, 2, 5, S[6]), g('N', 'mite', 36, 0.18, 7, S[6]), g('W', 'skitter', 22, 0.3, 9, S[6]), g('E', 'burrower', 6, 1.2, 12, S[6])],
];

/**
 * Islands in the acid: the pools take no structure and nothing walks through them but the Burrower, which crosses under. Firm ground leads from
 * each burrow to the wall through a strip of mud, where a bug on the ground loses a third of its pace. The south is a lake.
 */
const GROUND = siegeLayout([
  '~~~~~~~~....O....~~~~~~~~',
  '~~~~~~~...........~~~~~~~',
  '~~~~~....mmmmmmm....~~~~~',
  '~~~.....~~.....~~.....~~~',
  '~~.....WWWWWWWWWWW.....~~',
  '......~W~.......~W~......',
  '...~~~~W.A.....A.W~~~~...',
  '..m~~~.W..~...~..W.~~~m..',
  '..m....W...BBB...W....m..',
  'O.m....W...BBB...W....m.O',
  '..m....W...BBB...W....m..',
  '..m~~~.W..~...~..W.~~~m..',
  '...~~~~W.A.....A.W~~~~...',
  '......~W~.......~W~......',
  '~~.....WWWWWWWWWWW.....~~',
  '~~~...~~~~~~~~~~~~~...~~~',
  '~~~~~.~~~~~~~~~~~~~.~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~',
], ['N', 'E', 'W']);

export const PHASE6: SiegeStage = {
  ...FREE_SIEGE_STAGE,
  id: 'phase-6',
  burrows: ['N', 'E', 'W'],
  rocks: GROUND.rocks,
  amps: GROUND.amps,
  ground: GROUND.ground,
  waves: WAVES,
  dynamics: dynamicsFor(6, WAVES.length),
  swell: [1, 1, 1, 1, 1, 1, 1],
  soldiers: true,
  arsenal: arsenalFor(6),
  strike: true,
  // Measured with the siege bots (tests/campaign-balance.spec.ts): the squad, the Optical and the Mortar make the law's k underrate this arsenal, so
  // every difficulty is harder than the index alone (the phase 5 precedent). Ace is the hardest on credits, not on health: 420 to start, 100 under
  // Commander, is where its expert and casual players part (at 480 both win).
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  // Set on 2026-12-22 for the tides, the skills and the climbing pay (survival.ts), with scripts/autotune.ts.
  hp: { cadet: 1.577, commander: 2.544, ace: 2.289 },
  economy: {
    cadet: { credits: 600, lives: SIEGE_DIFFICULTY.cadet.lives },
    commander: { credits: 520, lives: SIEGE_DIFFICULTY.commander.lives },
    ace: { credits: 420, lives: SIEGE_DIFFICULTY.ace.lives },
  },
  // The standard clear bonus (40 + 10 per wave) everywhere but the breather, which pays what the wave before it did, and a little more.
  bonus: [50, 60, 70, 150, 90, 100, 110],
  pattern: 'OPPBPPF',
  cards: { after: [2, 5], prototypes: prototypeCandidates(6) },
};
