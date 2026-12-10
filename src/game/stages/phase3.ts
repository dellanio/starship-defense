import { dynamicsFor } from '../../sim/dynamics.ts';
import type { WaveGroup } from '../../sim/config.ts';
import { FREE_LANE_STAGE, type LaneStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 3, Echo Canyon (Lane): the trench folds back on itself six times between canyon walls, so every gun covers two
 * or three legs of the road. The Sentinel and the Cryo are the arsenal, the Hatchling swarm shows up for the first time,
 * and the wave that closes the phase belongs to the Ram. Sizes are tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
const g = (kind: WaveGroup['kind'], count: number, gap: number, delay = 0, hpScale = 1): WaveGroup => ({ kind, count, gap, delay, hpScale });

/** The Ram's health as a share of what a wave-7 bug would get: a boss, but one the phase's two guns can finish. */
const RAM_SCALE = 0.45;

const WAVES: WaveGroup[][] = [
  [g('skitter', 8, 0.9)],
  [g('skitter', 10, 0.6), g('strider', 5, 1.3, 4)],
  [g('mite', 24, 0.28), g('strider', 6, 1.2, 3)],
  [g('strider', 12, 0.9), g('skitter', 12, 0.5, 5), g('mite', 16, 0.25, 9)],
  [g('mite', 36, 0.22), g('skitter', 14, 0.5, 5), g('strider', 8, 1, 8)],
  [g('strider', 16, 0.7), g('skitter', 20, 0.4, 3), g('mite', 30, 0.2, 10)],
  // The Ram closes the phase alone, once everything it brought along has been dealt with.
  [g('skitter', 16, 0.4), g('strider', 10, 0.9, 3), g('mite', 24, 0.2, 8), g('ram', 1, 1, 16, RAM_SCALE)],
];

/** Canyon walls stand wherever no gun on a pad could reach the road: the rim of the board and the mass behind the base. */
const WALLS: [number, number][] = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [14, 0], [15, 0], [16, 0], [17, 0],
  [15, 1], [16, 1], [17, 1], [15, 2], [16, 2], [17, 2], [15, 3], [16, 3], [17, 3], [15, 4], [16, 4], [17, 4], [15, 5], [16, 5], [17, 5],
  [0, 6], [1, 6], [0, 7], [1, 7], [0, 8], [1, 8], [0, 9], [1, 9], [0, 10], [1, 10], [2, 10], [10, 10],
];

export const PHASE3: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-3',
  // Six bends, each after a straight of four tiles or more; the last straight (five tiles) ends at the base.
  waypoints: [[0, 3], [4, 3], [4, 8], [8, 8], [8, 2], [12, 2], [12, 8], [17, 8]],
  amps: [[6, 5], [10, 5]],
  blocked: WALLS,
  waves: WAVES,
  dynamics: dynamicsFor(3, WAVES.length),
  arsenal: arsenalFor(3),
  strike: true,
  // Commander asks for good coverage, Ace for near-perfect play: the same waves with tougher bugs; Cadet keeps them as they are.
  hp: { commander: 1.15, ace: 1.7 },
};
