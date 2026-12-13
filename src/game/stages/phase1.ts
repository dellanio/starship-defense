import { dynamicsFor } from '../../sim/dynamics.ts';
import type { WaveGroup } from '../../sim/config.ts';
import { layout } from './layout.ts';
import { FREE_LANE_STAGE, type LaneStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 1, Aurora Road (Lane): the trench of free play, six waves of Scouts and Striders, the ten basic towers of the open
 * arsenal (plan 2026-12-08-arsenal-aberto) plus the artillery strike. The player learns to cover the bends. Wave sizes are tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
const g = (kind: WaveGroup['kind'], count: number, gap: number, delay = 0, hpScale = 1): WaveGroup => ({ kind, count, gap, delay, hpScale });

/** Every bug is this much tougher than in free play. */
const HP = 1.15;
const WAVES: WaveGroup[][] = [
  [g('skitter', 8, 0.9, 0, HP)],
  [g('skitter', 8, 0.7, 0, HP), g('strider', 4, 1.4, 4, HP)],
  [g('strider', 8, 1.1, 0, HP), g('skitter', 10, 0.55, 3, HP)],
  [g('strider', 12, 0.9, 0, HP), g('skitter', 10, 0.5, 5, HP)],
  [g('skitter', 18, 0.45, 0, HP), g('strider', 10, 0.8, 4, HP)],
  [g('strider', 16, 0.7, 0, HP), g('skitter', 20, 0.4, 3, HP)],
];

/**
 * The trench of free play with its ground marked (docs/superpowers/specs/2026-12-11-fases-desafio-design.md): 21 pads, the three amps and two hills.
 * Each hill (H) stands inside a fold of the road, looks down on two bends at once, and is three tiles or more from every amp: reach or damage, not both.
 */
const GROUND = layout([
  'X.....X..........X',
  '.....o....o...oX..',
  '#####...######....',
  '..o.#o.o#.H.o#o...',
  '....#.A.#....#....',
  '...o#...#o...#.A..',
  '.X..#o..#o.A.#o.o.',
  '...o#.H.#..o.#####',
  '..o.#####o..o.....',
  '....o...o..X....X.',
  'X................X',
], FREE_LANE_STAGE.waypoints, false);

export const PHASE1: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-1',
  ...GROUND,
  waves: WAVES,
  dynamics: dynamicsFor(1, WAVES.length),
  arsenal: arsenalFor(1),
  strike: true,
  // Commander asks for the right pads, Ace for near-perfect play: the same waves with tougher bugs; Cadet keeps them as they are. Measured
  // 2026-12-12 with 20 seeds: Commander 1.7 expert 100%, casual 0%, the expert's guns on random pads 35%; Ace 1.88 expert 85% (1.82 is 100%, 1.94 falls to 45%).
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  hp: { commander: 2.06, ace: 1.94 },
};
