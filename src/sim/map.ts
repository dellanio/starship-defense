import { FREE_LANE_MAP } from './laneMap.ts';
import { FREE_LANE_STAGE } from './stage.ts';

/**
 * The free-play lane field. The simulation reads its own LaneMap (one per stage); these names stay for the
 * renderer, the tests and the bots, which all look at the field of free play.
 */

export type { PathPoint, TileType } from './laneMap.ts';

export const COLS = FREE_LANE_MAP.cols;
export const ROWS = FREE_LANE_MAP.rows;

export const tileX = (col: number): number => FREE_LANE_MAP.tileX(col);
export const tileZ = (row: number): number => FREE_LANE_MAP.tileZ(row);

export const WAYPOINTS = FREE_LANE_STAGE.waypoints;

/** Amp nodes boost tower damage; blocked tiles hold platform structures. */
export const AMP_TILES = FREE_LANE_STAGE.amps;
export const BLOCKED_TILES = FREE_LANE_STAGE.blocked;

export const tileType = (col: number, row: number) => FREE_LANE_MAP.tileType(col, row);

/** World-space polyline with rounded corners and cumulative distance. */
export const PATH = FREE_LANE_MAP.path;
export const PATH_LENGTH = FREE_LANE_MAP.pathLength;

export const samplePath = (distance: number, out: { x: number; z: number; dx: number; dz: number }): void => FREE_LANE_MAP.samplePath(distance, out);
