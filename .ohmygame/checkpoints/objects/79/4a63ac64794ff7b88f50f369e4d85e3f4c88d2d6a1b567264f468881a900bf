import { dynamicsFor } from '../../sim/dynamics.ts';
import type { WaveGroup } from '../../sim/config.ts';
import { layout } from './layout.ts';
import { FREE_LANE_STAGE, prototypeCandidates, type LaneStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 5, Fungus Grove (Lane): the trail sweeps the board three times in long rows with a U-turn at each end, so a gun
 * between two rows reaches both, and the Sniper and the Disc launcher have straights to run along. The Sniper, the Disc
 * and the Extractor arrive together; the eight waves are the sawtooth O P P B P P B F, and the two breathers are the first
 * place an Extractor can pay for itself. The wave that closes the phase ends with one heavy Bulwark, the stand-in for the
 * Matriarch until the boss exists. Sizes are tuned against the simulated players in tests/campaign-balance.spec.ts.
 */
const g = (kind: WaveGroup['kind'], count: number, gap: number, delay = 0, hpScale = 1, path = 0): WaveGroup => ({ kind, count, gap, delay, hpScale, ...(path ? { path } : {}) });
/** The sheds the bugs hatch in: the first is the main entry, the second opens on wave 3 and the third on wave 5, each further down the road. */
const MID = 1, LATE = 2;

/** The stand-in's health as a multiple of an ordinary Bulwark of the same wave: a fight of its own, about a third of the last wave. */
const BODY_SCALE = 6;

const WAVES: WaveGroup[][] = [
  // O: the opener, small, so a first Sentinel and a second gun are enough.
  [g('skitter', 14, 0.8, 0, 0.95)],
  // P
  [g('skitter', 16, 0.5, 0, 1.03), g('strider', 8, 1.1, 4, 1.03)],
  // P: the Bulwark is not new (phase 4), so two of them come with the crowd.
  [g('mite', 34, 0.22, 0, 0.89), g('strider', 10, 1, 4, 0.89, MID), g('bulwark', 2, 2.6, 9, 0.89)],
  // B: slow Striders in front and a light swarm behind, so the wave pays what the one before it did. Fast Scouts in numbers made it the
  // wave that killed an Ace player, which a breather must never be (the pressure index counts hit points, not speed).
  [g('strider', 14, 1, 0, 0.85), g('skitter', 12, 0.5, 3, 0.85, MID), g('mite', 20, 0.25, 6, 0.85)],
  // P: the Bulwark crowd, the Sniper's wave.
  [g('bulwark', 4, 2.2, 0, 0.92), g('mite', 40, 0.2, 3, 0.92, MID), g('strider', 14, 0.8, 6, 0.92), g('skitter', 18, 0.4, 9, 0.92, LATE)],
  // P
  [g('strider', 18, 0.6, 0, 1.31), g('skitter', 26, 0.3, 2, 1.31, MID), g('mite', 36, 0.2, 6, 1.31, LATE), g('bulwark', 3, 2, 10, 1.31)],
  // B: the second breather, long and rich in credits, Striders first.
  [g('strider', 20, 0.9, 0, 1.47), g('skitter', 16, 0.4, 3, 1.47, MID), g('mite', 24, 0.22, 7, 1.47)],
  // F: the escort first, then the heavy Bulwark alone at the back.
  [g('strider', 22, 0.5, 0, 1.34), g('mite', 40, 0.18, 3, 1.34, MID), g('bulwark', 3, 2, 6, 1.34), g('skitter', 22, 0.3, 10, 1.34, LATE), g('bulwark', 1, 1, 16, BODY_SCALE)],
];

const WAYPOINTS: [number, number][] = [[0, 1], [15, 1], [15, 4], [2, 4], [2, 7], [15, 7], [15, 9], [17, 9]];
/** The second shed stands at the east end of the middle row, the third at the west end of the last one: each joins the road at a U-turn. */
const SHEDS: [number, number][][] = [[[17, 4], [15, 4]], [[0, 7], [2, 7]]];

/**
 * Three rows of road and a shed at the head of each. The pads of the upper rows see the whole march of the first shed and nothing of the third;
 * the ones by the base see every bug, but only for the last stretch.
 */
const GROUND = layout([
  '....o.....o.......',
  '################..',
  '..o...oA..o..o.#o.',
  '....o...H...o..#..',
  'o.################',
  '..#o..o...A..o..o.',
  'o.#...H...o....o..',
  '################o.',
  '...o...o...o..o#o.',
  'XXXXXXXXXXXXX..###',
  'XXXXXXXXXXXXX.o.o.',
], WAYPOINTS, false, SHEDS);

export const PHASE5: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-5',
  // Three rows, a U-turn at each end (six bends), the longest straight thirteen tiles; the last stretch runs into the base.
  waypoints: WAYPOINTS,
  paths: SHEDS,
  ...GROUND,
  // Under a shed's roof nothing can be shot: two tiles of road at each.
  cover: [[0, 1], [1, 1], [17, 4], [16, 4], [0, 7], [1, 7]],
  waves: WAVES,
  dynamics: dynamicsFor(5, WAVES.length),
  arsenal: arsenalFor(5),
  strike: true,
  economy: {
    cadet: { credits: 380, lives: 25 },
    commander: { credits: 320, lives: 20 },
    ace: { credits: 300, lives: 15 },
  },
  // Breathers pay more than the standard clear bonus (waves 4 and 7); the rest keep it.
  bonus: [35, 40, 45, 110, 55, 60, 216, 70],
  // Commander asks for good coverage, Ace for near-perfect play: the same waves with tougher bugs; Cadet keeps them as they are.
  // Measured 2026-12-12 with 20 seeds: Commander 2.1 expert 100%, casual 40%, random pads 15%; 2.15 expert 90%, casual 25%. Ace 1.92 expert 80%,
  // casual 40%; 1.94 75% and 40%; 1.96 65% and 25%: the Ace casual stays closer to the expert here than anywhere else, and neither lives nor
  // credits pull them apart.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  hp: { commander: 2.46, ace: 2.31 },
  pattern: 'OPPBPPBF',
  // Field Orders after waves 3 and 6 (spec 2026-12-07-cartas 5.1); Prototype Clearance lends a tower of phase 6.
  cards: { after: [3, 6], prototypes: prototypeCandidates(5) },
};
