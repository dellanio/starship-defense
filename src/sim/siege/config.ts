import type { Champion, Difficulty, EnemyKind } from '../config.ts';
import type { Side } from '../combat.ts';

/** Numbers of the siege mode. Provisional: the balance pass is stage 4 of the design. */

export const WALL = { cost: 10, hp: 400 };
/** Health of the weak perimeter the run starts with. */
export const START_HP = { wall: 240, gate: 170, post: 320 };
export const TOWER_HP = [260, 380, 520];
/** Tiles of detour the swarm accepts rather than chew through one undamaged wall. */
export const FUNNEL = 8;
/** Share of the price paid to repair a structure from nothing. */
export const REPAIR_RATE = 0.6;
export const SIEGE_BREAK = 30;
/** Bugs alive at once, on every device; the rest wait in the burrows. */
export const MAX_ALIVE = 200;
/** No construction this close to a living bug. */
export const BUILD_CLEARANCE = 1.5;
export const CLEAR_REWARD = { base: 40, perWave: 10 };

export const SIEGE_DIFFICULTY: Record<Difficulty, { hp: number; credits: number; lives: number }> = {
  cadet: { hp: 0.75, credits: 520, lives: 200 },
  commander: { hp: 1.6, credits: 440, lives: 160 },
  ace: { hp: 1.7, credits: 400, lives: 130 },
};

/** `structure` and `base` are damage per second; `hp` scales the shared bug health for the bigger swarm. */
export const SIEGE_ENEMIES: Record<EnemyKind, { structure: number; base: number; reward: number; hp: number }> = {
  mite: { structure: 1.2, base: 0.18, reward: 2, hp: 0.7 },
  skitter: { structure: 2.2, base: 0.3, reward: 3, hp: 0.7 },
  strider: { structure: 3.6, base: 0.5, reward: 6, hp: 0.65 },
  bulwark: { structure: 14, base: 1.5, reward: 16, hp: 0.65 },
  warden: { structure: 3, base: 0.7, reward: 12, hp: 0.55 },
  leviathan: { structure: 26, base: 4, reward: 150, hp: 0.4 },
  // The Ram is a lane boss: the siege never spawns it.
  ram: { structure: 26, base: 4, reward: 150, hp: 0.4 },
  burrower: { structure: 3, base: 0.5, reward: 6, hp: 0.65 },
  stalker: { structure: 2, base: 0.4, reward: 5, hp: 0.6 },
  spitter: { structure: 5, base: 0.5, reward: 6, hp: 0.65 },
  bloater: { structure: 5, base: 0.7, reward: 8, hp: 0.6 },
  mender: { structure: 1.5, base: 0.3, reward: 10, hp: 0.6 },
  howler: { structure: 5, base: 0.6, reward: 10, hp: 0.6 },
};

export const siegeHpScale = (wave: number): number => 1 + 0.12 * (wave - 1) + 0.006 * (wave - 1) ** 2;

export interface SiegeGroup { kind: EnemyKind; count: number; gap: number; delay: number; side: Side; hpScale: number; elite?: Champion }

export const siegeGroup = (side: Side, kind: EnemyKind, count: number, gap: number, delay = 0, hpScale = 1): SiegeGroup => ({ side, kind, count, gap, delay, hpScale });
const g = siegeGroup;

/** The make-up of the ten waves: one side at first, all four by the end; the Queen comes in the fifth and the last. */
const MAKE_UP: SiegeGroup[][] = [
  [g('N', 'skitter', 18, 0.6)],
  [g('E', 'skitter', 14, 0.5), g('E', 'strider', 8, 1.0, 4)],
  [g('W', 'mite', 32, 0.22), g('N', 'strider', 9, 0.9, 5)],
  [g('S', 'strider', 14, 0.7), g('W', 'skitter', 18, 0.4, 4)],
  [g('N', 'leviathan', 1, 1, 8, 0.45), g('N', 'mite', 26, 0.25), g('E', 'strider', 10, 0.8, 3)],
  [g('E', 'bulwark', 5, 2.2), g('S', 'mite', 34, 0.2, 3), g('W', 'skitter', 16, 0.45, 6)],
  [g('N', 'warden', 10, 1.0), g('W', 'strider', 18, 0.55, 2), g('E', 'mite', 28, 0.22, 6)],
  [g('N', 'mite', 32, 0.18), g('S', 'mite', 32, 0.18, 2), g('W', 'bulwark', 6, 1.6, 6), g('E', 'skitter', 14, 0.4, 10)],
  [g('N', 'strider', 16, 0.55), g('E', 'skitter', 28, 0.3, 2), g('S', 'bulwark', 6, 1.8, 5), g('W', 'warden', 9, 0.9, 8), g('E', 'strider', 14, 0.6, 14)],
  [g('N', 'bulwark', 7, 1.6), g('E', 'warden', 10, 1.0, 3), g('W', 'mite', 40, 0.18, 5), g('S', 'strider', 20, 0.55, 8), g('N', 'skitter', 22, 0.35, 12), g('S', 'leviathan', 1, 1, 18, 0.75)],
];

/** How many times the make-up of each wave is multiplied: totals climb from about 30 to about 300 bugs. */
export const SWELL = [1.67, 2.27, 1.83, 3.12, 3.45, 2.82, 3.3, 2.62, 3.56, 3.02];
/** How much of its health, pay and bite a bug keeps when its wave was multiplied `n` times. */
export const thin = { hp: (n: number) => n ** -0.65, reward: (n: number) => n ** -0.8, bite: (n: number) => n ** -0.5 };
/** In a bigger wave each bug is weaker, pays less and bites softer. The Queen is left as she is. */
export const swellHp = (wave: number, swell: readonly number[] = SWELL): number => swell[wave - 1] ** -0.65;
export const swellReward = (wave: number, swell: readonly number[] = SWELL): number => swell[wave - 1] ** -0.8;
export const swellBite = (wave: number, swell: readonly number[] = SWELL): number => swell[wave - 1] ** -0.5;

/** Multiplies the count of every group of each wave by its swell (the Queen is left alone) and tightens the gaps to match. */
export const scaleWaves = (makeUp: SiegeGroup[][], swell: readonly number[]): SiegeGroup[][] => makeUp.map((groups, i) => groups.map((group) => (group.kind === 'leviathan' || group.elite
  ? group
  : { ...group, count: Math.round(group.count * swell[i]), gap: group.gap / swell[i] })));

export const SIEGE_WAVES: SiegeGroup[][] = scaleWaves(MAKE_UP, SWELL);

/** The soldiers, who act on their own. Strength and price are starting points for the balance pass. */
export const SOLDIER = {
  cost: 90, hp: 220, damage: 9, speed: 1.6,
  /** About four rounds a second: bursts of three, `gap` apart, then `pause`. */
  burst: 3, gap: 0.1, pause: 0.55,
  range: 3, wallRange: 3.5, climb: 0.6, respawn: 20,
  /** One comes with the base; the rest are bought. */
  free: 1, max: 4,
  /** Seconds between decisions, and how much worse another side must be to be worth the walk. */
  rethink: 2, switchRatio: 1.5,
  /** Tiles beyond the wall: bugs counted as a threat (out to the far burrows), bugs "at the wall", how far out he goes. */
  threatReach: 7, wallAlarm: 1.5, sortie: 2,
  /** A ground bug this close sends him back; a gate with one nearer than `gateClear` is not used to go out. */
  retreat: 1.5, gateClear: 3,
  /** Share of his health lost when the wall under him collapses. */
  fallShare: 0.25,
};
