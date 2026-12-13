import { dynamicsFor } from '../../sim/dynamics.ts';
import type { WaveGroup } from '../../sim/config.ts';
import { layout } from './layout.ts';
import { FREE_LANE_STAGE, type LaneStage, arsenalFor } from '../../sim/stage.ts';

/**
 * Phase 3, Echo Canyon (Lane): the trench folds six times round fins of rock that cut the line of fire, and guns stand only
 * on the marked pads (docs/superpowers/specs/2026-12-11-fases-desafio-design.md). The Sentinel and the Cryo are the arsenal, the Hatchling swarm shows up for the first time,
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

const WAYPOINTS: [number, number][] = [[0, 5], [4, 5], [4, 1], [9, 1], [9, 9], [13, 9], [13, 4], [17, 4]];

/**
 * The canyon folds the road round two fins of rock. A gun on the floor sees only the legs on its own side of a fin; the three ledges (H) at the
 * fins' tips and over the last bend look over the rock, and lobbed fire goes over it from anywhere.
 */
const GROUND = layout([
  'XXX.o......XXXXXXX',
  'X...######o.XXXXXX',
  '...o#oXXo#...H..XX',
  '....#.XX.#oX.o.o..',
  '...o#AXX.#.Xo#####',
  '#####.XXo#.X.#o.o.',
  '.o...o.H.#AX.#..XX',
  'XX......o#.Xo#o.XX',
  'XXX.....o#.H.#..XX',
  'XXXX....o#####o.XX',
  'XXXXX.......o..XXX',
], WAYPOINTS, true);

export const PHASE3: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-3',
  // Six bends, each after a straight of four tiles or more; the last straight ends at the base.
  waypoints: WAYPOINTS,
  ...GROUND,
  waves: WAVES,
  dynamics: dynamicsFor(3, WAVES.length),
  arsenal: arsenalFor(3),
  strike: true,
  // Commander asks for the right pads (the expert's guns on pads picked at random lose two runs in three), Ace for near-perfect play: the same
  // waves with tougher bugs; Cadet keeps them as they are. Measured 2026-12-11 with 20 seeds: Commander 1.7 expert 100%, casual 5%, scatter 35%;
  // Ace 1.8 expert 80%. The simulated expert falls off a cliff just above these (Commander 1.95 90%, 2.0 30%), so they stay well short of it.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  hp: { commander: 1.97, ace: 1.85 },
};
