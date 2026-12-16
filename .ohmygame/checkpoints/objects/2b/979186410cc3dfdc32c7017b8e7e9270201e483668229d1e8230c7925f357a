import { dynamicsFor } from '../../sim/dynamics.ts';
import type { WaveGroup } from '../../sim/config.ts';
import { layout } from './layout.ts';
import { FREE_LANE_STAGE, arsenalFor, prototypeCandidates, type LaneStage } from '../../sim/stage.ts';

/**
 * Phase 7, Ice Plateau (Lane): two roads climb to the antenna. The main one zig-zags across the plateau from the north-west, the side one comes in
 * from the south-west and joins it at the first corner, so everything walks the long shared stretch to the base; a gun at the joint covers both.
 * The Tesla, the Vulcan and the Incinerator arrive together. Eight waves in the sawtooth O P P B P P B F: the Flyer is tasted in wave 3 and met in
 * a crowd in wave 5, each breather walks one road only and the last wave uses both. Sizes are tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
const g = (kind: WaveGroup['kind'], count: number, gap: number, delay = 0, path = 0): WaveGroup => ({ kind, count, gap, delay, hpScale: 1, ...(path ? { path } : {}) });
const SIDE = 1;
/** The Flyers leave the road: straight over the cliff from the north entry to the antenna (LaneStage.air, the last route). */
const AIR = 2;

/** Per-wave health scale, calibrated so the Commander pressure shape follows .5 1.0 1.05 .6 1.0 1.1 .6 1.15. */
const S = [1.34, 1.33, 0.95, 1.37, 1.4, 1.39, 1.3, 1.48];

const RAW: WaveGroup[][] = [
  // O: Scouts down the main road only.
  [g('skitter', 14, 0.8)],
  // P: the side road opens with Striders.
  [g('skitter', 16, 0.5), g('strider', 8, 1.1, 4, SIDE)],
  // P: the Flyer's taste, two of them behind the crowd.
  [g('mite', 40, 0.2), g('strider', 14, 0.9, 4, SIDE), g('skitter', 14, 0.4, 7), g('warden', 1, 1, 10, AIR)],
  // B: the main road only, slow Striders and light Scouts.
  [g('strider', 14, 1), g('skitter', 12, 0.5, 3)],
  // P: the Flyer crowd, with a swarm on the side road to split the guns.
  [g('warden', 4, 2.2, 0, AIR), g('mite', 36, 0.2, 2, SIDE), g('strider', 14, 0.9, 5), g('skitter', 20, 0.4, 8, SIDE)],
  // P: Bulwarks on the main road, the swarm and the Burrowers on the side.
  [g('strider', 18, 0.6), g('skitter', 24, 0.3, 2, SIDE), g('bulwark', 3, 2, 5), g('mite', 34, 0.2, 7, SIDE), g('burrower', 4, 1.5, 10, SIDE)],
  // B: the side road only, long and rich in credits.
  [g('strider', 26, 0.8, 0, SIDE), g('skitter', 24, 0.35, 3, SIDE), g('mite', 24, 0.22, 7, SIDE)],
  // F: both roads at once.
  [g('strider', 20, 0.5), g('mite', 36, 0.18, 2, SIDE), g('warden', 5, 1.5, 4, AIR), g('bulwark', 3, 2, 6, SIDE), g('skitter', 22, 0.3, 9), g('burrower', 4, 1.4, 11, SIDE), g('bulwark', 2, 2, 14)],
];

const WAVES: WaveGroup[][] = RAW.map((wave, i) => wave.map((group) => ({ ...group, hpScale: S[i] })));

const WAYPOINTS: [number, number][] = [[0, 1], [6, 1], [6, 5], [10, 5], [10, 9], [14, 9], [14, 3], [17, 3]];
/** The side road: in from the south-west, up column 6 to the main road's first corner. */
const SOUTH: [number, number][][] = [[[0, 9], [6, 9], [6, 5]]];

/**
 * 20 pads, two ledges and two amps. The north road is ice down to the joint: bugs cross it fast and nothing slows them there, so a Cryo belongs
 * on the south road or past the joint. Only the pads round the joint reach both roads; the cliff (X) is where the Flyers cross.
 */
const GROUND = layout([
  '..o......XXXXXXXXX',
  '#######.oXXXX.....',
  '..o...#o.XXX.o....',
  '......#...o...####',
  'XXXX.o#o..H...#...',
  'XXXX..#####.A.#...',
  'XXXX.o#o..#o..#o.X',
  '....o.#.A.#...#..X',
  '..o...#o..#.H.#o.X',
  '#######...#####..X',
  '..o....o...o.....X',
], WAYPOINTS, false, SOUTH);

export const PHASE7: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-7',
  waypoints: WAYPOINTS,
  paths: SOUTH,
  ...GROUND,
  ice: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4]],
  air: [[0, 1], [17, 3]],
  waves: WAVES,
  dynamics: dynamicsFor(7, WAVES.length),
  arsenal: arsenalFor(7),
  strike: true,
  economy: {
    cadet: { credits: 450, lives: 25 },
    commander: { credits: 400, lives: 20 },
    ace: { credits: 330, lives: 15 },
  },
  // Breathers pay at least what the wave before them did (waves 4 and 7); the rest keep the standard clear bonus.
  bonus: [35, 40, 45, 160, 55, 60, 200, 70],
  // Tuned with the lane bots (tests/campaign-balance.spec.ts): Ace expert and casual win or lose together over a narrow band, so Ace
  // starts on fewer credits than the other two, as in Acid Marsh.
  // Measured 2026-12-12 with 20 seeds: Commander 1.42 expert 90%, casual 15%, random pads 0%; Ace 1.21 expert 85%, casual 10%.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  hp: { cadet: 0.8, commander: 1.54, ace: 1.35 },
  pattern: 'OPPBPPBF',
  // Field Orders after waves 3 and 6; Prototype Clearance lends a tower of phase 8.
  cards: { after: [3, 6], prototypes: prototypeCandidates(7) },
};
