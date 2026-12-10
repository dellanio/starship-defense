import { dynamicsFor } from '../../sim/dynamics.ts';
import type { WaveGroup } from '../../sim/config.ts';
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

export const PHASE1: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-1',
  waves: WAVES,
  dynamics: dynamicsFor(1, WAVES.length),
  arsenal: arsenalFor(1),
  strike: true,
  // Ace faces tougher bugs: only the best play still wins, and narrowly.
  hp: { ace: 1.79 },
};
