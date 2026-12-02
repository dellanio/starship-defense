import { COLS, ROWS } from '../sim/map.ts';
import { COLS as SIEGE_COLS, ROWS as SIEGE_ROWS } from '../sim/siege/map.ts';

/** The playing field as the view sees it: its size in tiles and how far the ground stays flat. */
export interface Board {
  cols: number;
  rows: number;
  /** Half extents of the flat ground around the centre. */
  flatX: number;
  flatZ: number;
  /** Zoom limit as a multiple of the resting view. */
  maxZoom: number;
  /**
   * A close resting view that the camera may leave to follow the fight. Boards without it frame the whole
   * field and keep today's behaviour (the lane).
   */
  base?: { half: number; elevation: number; yaw: number; portraitYaw: number };
  /** A lower viewing angle for the whole field, without the follow behaviour: the lane campaign. */
  low?: { elevation: number };
}

/** The lane board plus room for its burrow, the base and the base wall. */
export const LANE_BOARD: Board = { cols: COLS, rows: ROWS, flatX: COLS / 2 + 2.2, flatZ: ROWS / 2 + 1, maxZoom: 2.4 };
/** The lane of a campaign phase: the same field seen lower (38 degrees), straight on, whole. */
export const LANE_CAMPAIGN_BOARD: Board = { ...LANE_BOARD, low: { elevation: (38 * Math.PI) / 180 } };
/** The siege field plus room for a burrow beyond each edge. */
export const SIEGE_BOARD: Board = { cols: SIEGE_COLS, rows: SIEGE_ROWS, flatX: SIEGE_COLS / 2 + 2.2, flatZ: SIEGE_ROWS / 2 + 2.2, maxZoom: 2.6,
  // Starting base square on a 45 degree diagonal at 38 degrees (straight on a tall screen).
  base: { half: 6.5, elevation: (38 * Math.PI) / 180, yaw: Math.PI / 4, portraitYaw: -Math.PI / 2 },
};
