import { dynamicsFor } from '../../sim/dynamics.ts';
import { siegeLayout } from './siegeLayout.ts';
import { SIEGE_DIFFICULTY, siegeGroup as g } from '../../sim/siege/config.ts';
import { FREE_SIEGE_STAGE, prototypeCandidates, type SiegeStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 8, Fallen City (Siege): the last stage of Act III, a base raised in the ruins while the transport waits. The swarm comes out of all four
 * burrows in eight waves of the sawtooth O P P B P P B F (docs/superpowers/specs/2026-12-06-torres-advisor-notes.md E). The Drone, the Radar and
 * the Overclock arrive. The Stalker is met for the first time, two at the back of wave 2 and a crowd in wave 5: camouflaged, only a detector picks
 * it (the Optical since phase 6, the Radar from Mk II) unless something reveals it; area weapons hit it anyway. The breathers come from one burrow
 * (wave 4) and two (wave 7). The last wave brings everything out of the four burrows and closes on the Reaper's stand-in: three heavy Wardens, the
 * flying bug of the game, alone after their escort (the Reaper itself is a later model).
 *
 * Counts are the make-up of each wave as the player meets it (swell 1). Every wave's hpScale puts it on its pressure target for Commander
 * (pressure index .55 1.0 1.05 .6 1.0 1.1 .6 1.15); the one scalar per difficulty in `hp` is tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
// The health factor of each wave's groups (the taste's Stalkers keep their own third, the stand-in its own weight).
const S = [0.604, 0.885, 0.918, 1.395, 1.397, 1.091, 1.385, 1.286];
// How much heavier than the rest of the last wave the Reaper's stand-in is.
const REAPER = 1.6;

const WAVES = [
  [g('N', 'skitter', 18, 0.55, 0, S[0]), g('E', 'strider', 8, 1, 4, S[0])],
  // The taste: two Stalkers with a third of the usual health, last out of the south burrow.
  [g('W', 'skitter', 18, 0.45, 0, S[1]), g('E', 'strider', 10, 0.9, 3, S[1]), g('N', 'mite', 26, 0.22, 6, S[1]), g('S', 'stalker', 2, 2, 11, 0.34)],
  [g('N', 'mite', 30, 0.2, 0, S[2]), g('W', 'strider', 12, 0.8, 3, S[2]), g('E', 'skitter', 18, 0.4, 5, S[2]), g('S', 'strider', 6, 1, 9, S[2])],
  // The first breather: the south burrow only, Striders first and a few Scouts behind.
  [g('S', 'strider', 10, 1, 0, S[3]), g('S', 'skitter', 14, 0.5, 8, S[3])],
  // The crowd: Stalkers out of the east and west burrows while the north sends Striders and the south the swarm.
  [g('E', 'stalker', 10, 0.9, 0, S[4]), g('W', 'stalker', 8, 1, 2, S[4]), g('N', 'strider', 12, 0.7, 4, S[4]), g('S', 'mite', 30, 0.2, 8, S[4])],
  [g('N', 'strider', 16, 0.55, 0, S[5]), g('E', 'bulwark', 3, 2.2, 3, S[5]), g('W', 'skitter', 24, 0.3, 4, S[5]), g('S', 'stalker', 8, 1, 8, S[5]), g('E', 'mite', 30, 0.2, 10, S[5])],
  // The second breather: two burrows, light bugs.
  [g('N', 'skitter', 22, 0.45, 0, S[6]), g('E', 'strider', 14, 0.9, 4, S[6]), g('N', 'mite', 24, 0.22, 8, S[6])],
  // The finale: every threat of the phase out of the four burrows, then the Reaper's stand-in alone.
  [
    g('N', 'strider', 14, 0.6, 0, S[7]), g('E', 'stalker', 8, 1, 2, S[7]), g('W', 'bulwark', 4, 2, 5, S[7]), g('S', 'mite', 36, 0.18, 7, S[7]),
    g('N', 'skitter', 22, 0.3, 9, S[7]), g('S', 'warden', 3, 2.5, 24, S[7] * REAPER),
  ],
];

/**
 * The city: what is left of its blocks makes streets round the base, and a gun does not see past a building unless it fires in an arc. On four
 * waves a transport of survivors drives in from a corner of the map along one of four streets; bugs that come near turn on it.
 */
const GROUND = siegeLayout([
  '....TTT.....O...TTT......',
  '....TTT.........TTT......',
  '.........................',
  'TT..TT..TT.....TT..T..TTT',
  'TT..TT.WWWWWWWWWWW.T..TTT',
  '.......W.........W.......',
  '....TT.W.A.....A.W.T.....',
  '....TT.W.........W.T.....',
  '.......W...BBB...W.......',
  'O......W...BBB...W......O',
  '.......W...BBB...W.......',
  '....TT.W.........W.T.....',
  '....TT.W.A.....A.W.T.....',
  '.......W.........W.......',
  'TTT.TT.WWWWWWWWWWW.TT..TT',
  'TTT.TT..TT.....TT..TT..TT',
  '.........................',
  '......TTT.........TTT....',
  '......TTT...O.....TTT....',
], ['N', 'E', 'S', 'W']);
/** North-west corner to the north gate, south-east to the south gate, north-east to the east gate, south-west to the west gate. */
export const PHASE8_STREETS: [number, number][][] = [
  [[2, 0], [2, 2], [12, 2], [12, 6]],
  [[22, 18], [22, 16], [12, 16], [12, 12]],
  [[21, 0], [21, 9], [15, 9]],
  [[3, 18], [3, 9], [9, 9]],
];

export const PHASE8: SiegeStage = {
  ...FREE_SIEGE_STAGE,
  id: 'phase-8',
  burrows: ['N', 'E', 'S', 'W'],
  rocks: GROUND.rocks,
  amps: GROUND.amps,
  ground: { ...GROUND.ground, escort: { waves: [2, 3, 5, 6], routes: PHASE8_STREETS, hp: 320, pay: 70, lose: 2 } },
  waves: WAVES,
  dynamics: dynamicsFor(8, WAVES.length),
  swell: [1, 1, 1, 1, 1, 1, 1, 1],
  soldiers: true,
  arsenal: arsenalFor(8),
  strike: true,
  // Measured with the siege bots (tests/campaign-balance.spec.ts, ledger K2.13). The expert bot's results jump with small changes here, and Ace's
  // expert and casual players part only on 600-640 credits: Ace starts on 620 (the notes' 560 split neither), and is the hardest on health and lives.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  // Set on 2026-12-22 for the tides, the skills and the climbing pay (survival.ts), with scripts/autotune.ts.
  hp: { cadet: 1.677, commander: 2.705, ace: 2.455 },
  economy: {
    cadet: { credits: 700, lives: SIEGE_DIFFICULTY.cadet.lives },
    commander: { credits: 640, lives: SIEGE_DIFFICULTY.commander.lives },
    ace: { credits: 620, lives: SIEGE_DIFFICULTY.ace.lives },
  },
  // The standard clear bonus (40 + 10 per wave) everywhere but the breathers, which pay what the wave before them did, and a little more.
  bonus: [50, 60, 70, 190, 90, 100, 230, 120],
  pattern: 'OPPBPPBF',
  cards: { after: [3, 6], prototypes: prototypeCandidates(8) },
};
