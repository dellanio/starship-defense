import type { Side } from './combat.ts';
import type { CacheKind, Dynamics } from './dynamics.ts';
import type { CardId } from './cards.ts';
import type { SkillRanks } from './skills.ts';
import { CATALOG_ORDER, DIFFICULTY, TOWER_ORDER, WAVES, type Difficulty, type TowerKind, type WaveGroup } from './config.ts';
import { SIEGE_DIFFICULTY, SIEGE_WAVES, SWELL, type SiegeGroup } from './siege/config.ts';
import { AMPS, ROCKS, SIDES } from './siege/map.ts';

/**
 * A stage is everything a run needs that is not a rule of the game: the ground, the waves, what may be built and
 * what the player starts with. Free play uses the FREE_* stages, which are exactly the numbers the game always had.
 */

export interface Economy { credits: number; lives: number }

/** What a run brings with it from before: the Commander's skills, and the cards and credits won in the sector before this one. */
export interface Carry { skills?: SkillRanks; cards?: readonly CardId[]; credits?: number }

/** A supply crate the Commander has to walk to: it is there from this wave on. */
export interface Cache { tile: [number, number]; wave: number; kind: CacheKind }

export interface StageRules {
  /**
   * Tides (src/game/stages/survival.ts): seconds between the last bug of a wave and the next wave, which comes whether or not the field is clear.
   * Index = wave - 1; 0 or missing: the wave after it waits for a clear field and the break.
   */
  press?: readonly number[];
  /** How many times over a kill and a cleared wave pay (index = wave - 1): what lets the arsenal keep growing to the last wave. Missing: once. */
  pay?: readonly number[];
  caches?: readonly Cache[];
  /** Towers that may be built. */
  arsenal: readonly TowerKind[];
  strike: boolean;
  /** Starting credits and base integrity per difficulty. */
  economy: Record<Difficulty, Economy>;
  /** Extra multiple of every bug's health on a difficulty (1 when missing): how a stage hardens Ace without touching Cadet. */
  hp?: Partial<Record<Difficulty, number>>;
  /** Clear bonus of single waves (index = wave - 1) in place of the standard one: how a breather pays more. Free play and phases 1-3 leave it unset. */
  bonus?: readonly number[];
  /** Extra seconds of the break after a wave (index = wave - 1). Free play and phases 1-3 leave it unset. */
  breaks?: readonly number[];
  /** The stage's sawtooth, one letter per wave: O opener, P pressure, B breather, F final pressure wave with the boss. Read by the balance rules, not by the sim. */
  pattern?: string;
  /**
   * Field Orders (src/sim/cards.ts): after each wave in `after` is cleared the run stops on a three-card offer. `prototypes` are the towers the
   * Prototype Clearance card may lend (the next phase's new towers). Free play and phases 1-3 leave it unset and never offer.
   */
  cards?: { after: readonly number[]; prototypes?: readonly TowerKind[] };
  /** Campaign dynamics (src/sim/dynamics.ts: combos, squads, abilities, mutators). Free play leaves it unset. */
  dynamics?: Dynamics;
}

/**
 * What each campaign phase may build, cumulative (docs/superpowers/specs/2026-12-06-torres-advisor-notes.md D). The data is written for all
 * twenty towers now; `arsenalFor` offers only the kinds that exist yet. Phases 1-3 are the campaign as shipped.
 */
export const ARSENAL_BY_PHASE: Record<number, readonly string[]> = (() => {
  const adds: string[][] = [
    // Plan 2026-12-08-arsenal-aberto: ten towers from phase 1, thirteen on 2, sixteen on 3, all twenty from phase 4.
    ['pulse', 'cryo', 'nova', 'flak', 'polymer', 'rail', 'disc', 'extractor', 'optical', 'mortar'],
    ['tesla', 'vulcan', 'incin'], ['drone', 'radar', 'overclock'], ['plasma', 'engineer', 'mines', 'gunship'],
    [], [], [], [], [], [],
  ];
  const table: Record<number, readonly string[]> = {};
  let owned: string[] = [];
  adds.forEach((list, i) => { owned = [...owned, ...list]; table[i + 1] = owned; });
  return table;
})();

/** The towers of a campaign phase that exist in the game, in catalog order. */
export function arsenalFor(phase: number): TowerKind[] {
  const names = ARSENAL_BY_PHASE[phase] ?? [];
  return CATALOG_ORDER.filter((kind) => names.includes(kind));
}

/** The towers Prototype Clearance may lend in a phase: those the next phase brings in that exist yet (none after the last phase). */
export function prototypeCandidates(phase: number): TowerKind[] {
  const now = arsenalFor(phase);
  return arsenalFor(phase + 1).filter((kind) => !now.includes(kind));
}

/**
 * Terrain of a redesigned phase. With it only the marked tiles take a tower and the rest of the board is open ground; free play and the phases
 * not yet redesigned leave it unset, and every free tile is a pad as always.
 */
export interface LaneTerrain {
  /** The tiles that take a tower, besides the amps and the high ground. */
  pads: [number, number][];
  /** Pads on high ground: more range (TERRAIN.highRange) and a line of sight over the walls. */
  high: [number, number][];
  /** Whether the blocked tiles are walls that stop direct fire. */
  sight: boolean;
}

export interface LaneStage extends StageRules {
  id: string;
  terrain?: LaneTerrain;
  /** Waypoints on the 18 x 11 lane board. */
  waypoints: [number, number][];
  /** Extra trails (phase 7): each from its own entry to an inner corner of the main trail, which it follows from there. A wave group picks one with `path`. */
  paths?: [number, number][][];
  amps: [number, number][];
  blocked: [number, number][];
  waves: WaveGroup[][];
  /** How many times each wave's head count was multiplied (index = wave - 1): each bug is that much weaker, cheaper and softer, as in a siege. */
  swell?: readonly number[];
  /** Covered road tiles (a shed, a tunnel): no tower can pick a bug under them; blasts and mines still reach it. */
  cover?: [number, number][];
  /** Road tiles of ice: a bug on them walks TERRAIN.iceSpeed faster and nothing slows it. */
  ice?: [number, number][];
  /** A straight flight from an entry to the base, off the road: the last route of the map, for the wave groups that fly it (`path`). */
  air?: [number, number][];
  /** Lava vents (blocked tiles): on every TERRAIN.ventEvery-th wave one of them, in turn, shuts down the towers within TERRAIN.ventReach. */
  vents?: [number, number][];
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
  /** Ground rules of the redesigned sieges (docs/superpowers/specs/2026-12-11-fases-desafio-design.md); free play sets none. */
  ground?: SiegeGround;
}

export interface SiegeGround {
  /** Acid pools: nothing is built there and nothing walks through, except the Burrower, which crosses under them. */
  acid?: [number, number][];
  /** Mud: a bug on the ground walks TERRAIN.mudSlow slower there. */
  mud?: [number, number][];
  /** Rails, pits, rubble: ground that takes no structure but is walked like any other. */
  barren?: [number, number][];
  /**
   * Holes the swarm digs during the run. When a wave of `waves` is called a hole opens on one of `spots` (drawn once per run, so it can be shown a
   * wave ahead): what stands on it and beside it is lost, nothing is built there again, and from then on part of every wave comes out of it.
   */
  holes?: { spots: [number, number][]; waves: number[] };
  /** Rock that stands tall (the city's buildings): a gun does not see past it unless it fires in an arc. Every tile here is also in `rocks`. */
  tall?: [number, number][];
  /** A second thing to defend, outside the wall: the bugs nearer to it than to the base go for it, and the run is lost when it falls. */
  outpost?: { tile: [number, number]; hp: number; name: string };
  /**
   * Survivors to bring in. When a wave of `waves` is called a transport sets out along one of `routes` (in turn; tiles, the last one in the yard).
   * Bugs that come near turn on it. Each one that arrives pays `pay`; the run is lost when `lose` of them have been destroyed.
   */
  escort?: { waves: number[]; routes: [number, number][][]; hp: number; pay: number; lose: number };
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
