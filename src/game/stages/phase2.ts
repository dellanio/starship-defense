import { dynamicsFor } from '../../sim/dynamics.ts';
import { siegeLayout } from './siegeLayout.ts';
import { SIEGE_DIFFICULTY, scaleWaves, siegeGroup as g } from '../../sim/siege/config.ts';
import { FREE_SIEGE_STAGE, type SiegeStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 2, Salt Flats (Siege): open white ground, no rocks, and the swarm comes from the north and the south only.
 * The player learns to wall, repair and shape a funnel with the Sentinel as the only gun and no soldiers yet.
 * Wave sizes are tuned against the simulated players in tests/campaign-balance.spec.ts.
 */

export const PHASE2_MAKE_UP = [
  [g('N', 'skitter', 18, 0.6)],
  [g('S', 'skitter', 14, 0.5), g('S', 'strider', 8, 1.0, 4)],
  [g('N', 'skitter', 24, 0.3), g('S', 'strider', 9, 0.9, 5)],
  [g('S', 'strider', 14, 0.7), g('N', 'skitter', 18, 0.4, 4)],
  [g('N', 'skitter', 20, 0.3), g('S', 'strider', 12, 0.8, 3), g('N', 'skitter', 16, 0.45, 6)],
  [g('N', 'strider', 16, 0.55), g('S', 'skitter', 24, 0.3, 2), g('S', 'strider', 10, 0.7, 7)],
];
export const PHASE2_SWELL = [0.835, 1, 0.9, 1.25, 1.4, 1.5];

/** The pump stands outside the south-west corner of the wall: the south burrow's bugs reach it before they reach the base. */
const GROUND = siegeLayout([
  '............O............',
  '.........................',
  '.........................',
  '.........................',
  '.......WWWWWWWWWWW.......',
  '.......W.........W.......',
  '.......W.A.....A.W.......',
  '.......W.........W.......',
  '.......W...BBB...W.......',
  '.......W...BBB...W.......',
  '.......W...BBB...W.......',
  '.......W.........W.......',
  '.......W.A.....A.W.......',
  '.......W.........W.......',
  '.......WWWWWWWWWWW.......',
  '.........................',
  '.........................',
  '.........................',
  '............O............',
], ['N', 'S']);
export const PHASE2_PUMP: [number, number] = [6, 15];

export const PHASE2: SiegeStage = {
  ...FREE_SIEGE_STAGE,
  id: 'phase-2',
  burrows: ['N', 'S'],
  rocks: [],
  ground: { ...GROUND.ground, outpost: { tile: PHASE2_PUMP, hp: 60, name: 'Water pump' } },
  waves: scaleWaves(PHASE2_MAKE_UP, PHASE2_SWELL),
  dynamics: dynamicsFor(2, PHASE2_MAKE_UP.length),
  swell: PHASE2_SWELL,
  soldiers: false,
  arsenal: arsenalFor(2),
  strike: true,
  // Cadet forgives, Ace asks for good play: the same waves, tougher or softer bugs.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  // Set on 2026-12-22 for the tides, the skills and the climbing pay (survival.ts), with scripts/autotune.ts.
  hp: { cadet: 0.969, commander: 1.563, ace: 1.533 },
  economy: {
    cadet: { credits: SIEGE_DIFFICULTY.cadet.credits, lives: SIEGE_DIFFICULTY.cadet.lives },
    commander: { credits: SIEGE_DIFFICULTY.commander.credits, lives: SIEGE_DIFFICULTY.commander.lives },
    ace: { credits: SIEGE_DIFFICULTY.ace.credits, lives: SIEGE_DIFFICULTY.ace.lives },
  },
};
