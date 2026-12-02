import type { Side } from './combat.ts';
import { DIFFICULTY, TOWER_ORDER, WAVES, type Difficulty, type TowerKind, type WaveGroup } from './config.ts';
import { SIEGE_DIFFICULTY, SIEGE_WAVES, SWELL, type SiegeGroup } from './siege/config.ts';
import { AMPS, ROCKS, SIDES } from './siege/map.ts';

/**
 * A stage is everything a run needs that is not a rule of the game: the ground, the waves, what may be built and
 * what the player starts with. Free play uses the FREE_* stages, which are exactly the numbers the game always had.
 */

export interface Economy { credits: number; lives: number }

export interface StageRules {
  /** Towers that may be built. */
  arsenal: readonly TowerKind[];
  strike: boolean;
  /** Starting credits and base integrity per difficulty. */
  economy: Record<Difficulty, Economy>;
  /** Extra multiple of every bug's health on a difficulty (1 when missing): how a stage hardens Ace without touching Cadet. */
  hp?: Partial<Record<Difficulty, number>>;
}

export interface LaneStage extends StageRules {
  id: string;
  /** Waypoints on the 18 x 11 lane board. */
  waypoints: [number, number][];
  amps: [number, number][];
  blocked: [number, number][];
  waves: WaveGroup[][];
}

const free = (): Record<Difficulty, Economy> => ({
  cadet: { credits: DIFFICULTY.cadet.credits, lives: DIFFICULTY.cadet.lives },
  commander: { credits: DIFFICULTY.commander.credits, lives: DIFFICULTY.commander.lives },
  ace: { credits: DIFFICULTY.ace.credits, lives: DIFFICULTY.ace.lives },
});

export const FREE_LANE_STAGE: LaneStage = {
  id: 'free-lane',
  waypoints: [[0, 2], [4, 2], [4, 8], [8, 8], [8, 2], [13, 2], [13, 7], [17, 7]],
  /** Amp nodes boost tower damage; blocked tiles hold platform structures. */
  amps: [[6, 5], [11, 5], [15, 5]],
  blocked: [[0, 0], [17, 0], [0, 10], [17, 10], [1, 6], [11, 9], [15, 1], [6, 0], [16, 9]],
  waves: WAVES,
  arsenal: TOWER_ORDER,
  strike: true,
  economy: free(),
};

export interface SiegeStage extends StageRules {
  id: string;
  /** Sides that have a burrow. */
  burrows: readonly Side[];
  rocks: [number, number][];
  amps: [number, number][];
  waves: SiegeGroup[][];
  /** swell[i] belongs to wave i + 1. */
  swell: readonly number[];
  /** Whether the run has soldiers: one comes with the base and more can be hired. */
  soldiers: boolean;
}

export const FREE_SIEGE_STAGE: SiegeStage = {
  id: 'free-siege',
  burrows: SIDES,
  rocks: ROCKS.map((t): [number, number] => [t.col, t.row]),
  amps: AMPS.map((t): [number, number] => [t.col, t.row]),
  waves: SIEGE_WAVES,
  swell: SWELL,
  soldiers: true,
  arsenal: TOWER_ORDER,
  strike: true,
  economy: {
    cadet: { credits: SIEGE_DIFFICULTY.cadet.credits, lives: SIEGE_DIFFICULTY.cadet.lives },
    commander: { credits: SIEGE_DIFFICULTY.commander.credits, lives: SIEGE_DIFFICULTY.commander.lives },
    ace: { credits: SIEGE_DIFFICULTY.ace.credits, lives: SIEGE_DIFFICULTY.ace.lives },
  },
};
