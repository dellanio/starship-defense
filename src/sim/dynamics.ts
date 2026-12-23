import type { Division } from './config.ts';

/**
 * Campaign dynamics (docs/superpowers/plans/2026-12-10-dinamica.md): combos between towers, squad bonuses, an early call that cuts cooldowns,
 * two orbital abilities beside the Strike and wave mutators. A stage turns each on through `StageRules.dynamics`; free play leaves it unset
 * and runs exactly the code it always did.
 */
export interface Dynamics {
  /** Thermal Shock (Cryo beside Tesla) and Flashpoint (Polymer coat lit by the Incinerator). */
  combos?: boolean;
  /** Three towers of one division turn on that division's bonus. */
  squads?: boolean;
  /** Calling a wave during a break also cuts every ability's cooldown. */
  earlyCall?: boolean;
  /** Supply Drop and EMP beside the Strike. */
  abilities?: boolean;
  /** Wave numbers whose break offers two risks for credits. */
  mutators?: readonly number[];
  /** The Commander, one hero on foot the player moves (lane mode only; the siege has its hired soldiers). */
  commander?: boolean;
  /** The Commander fires his rifle at the nearest bug he sees. */
  rifle?: boolean;
  /** A Mk III tower takes two veteran ranks (VETERAN). */
  veterans?: boolean;
  /** Once a run, the base near its end buys a few seconds (STAND). */
  lastStand?: boolean;
}

/** Veteran ranks of a Mk III tower: price against its Mk III upgrade, and what each rank adds to its damage. */
export const VETERAN = { max: 2, cost: [1.5, 2.4], damage: 0.3 } as const;

/** The Last Stand: under this share of integrity the bugs near the base are stunned, every ability is ready and the towers fire faster for a while. */
export const STAND = { at: 0.3, radius: 5, stun: 3, time: 8, rate: 1.4 } as const;

/** Supply caches: how near the Commander must stand, for how long, and what each kind gives. */
export const CACHE = { reach: 0.85, hold: 2.5, credits: 60, repair: 0.12 } as const;
export type CacheKind = 'credits' | 'charge' | 'repair';

export const COMBO = {
  /** A Tesla and a Cryo whose centres are this close are linked (one tile, diagonals included). */
  link: 1.5,
  /** Seconds a Cryo's hit leaves a bug chilled. */
  chill: 1.6,
  thermalMult: 2,
  /** Flashpoint: the burn lasts this many times longer, and the coat bursts in a blast of this radius and true damage. */
  flashBurn: 2,
  flashRadius: 1.2,
  flashDamage: 30,
  flashPerLevel: 15,
} as const;

/** What each division's squad gives: fractions added (0.1 is +10%). `recharge` speeds up every ability's recharge. */
export const SQUAD: Record<Division, { rate?: number; damage?: number; range?: number; recharge?: number; label: string }> = {
  1: { rate: 0.1, label: 'Light squad: +10% fire rate' },
  2: { damage: 0.1, label: 'Heavy squad: +10% damage' },
  3: { range: 0.1, label: 'Special squad: +10% range' },
  4: { recharge: 0.2, label: 'Support squad: abilities recharge 20% faster' },
};
/** A squad is a formation: a tower with at least two others of its division within `SQUAD_LINK` tiles (diagonals included) takes the bonus. */
export const SQUAD_SIZE = 3;
export const SQUAD_LINK = 1.5;

export const ABILITIES = {
  /** Share of the break seconds skipped by an early call taken off every ability's cooldown. */
  earlyCut: 0.5,
  supply: { cooldown: 45, radius: 2.2, time: 10, rate: 1.4 },
  emp: { cooldown: 60, stun: 2.5, bossSlow: 0.5 },
} as const;

/** The Commander's numbers (src/sim/commander.ts). Distances in tiles, times in seconds. */
export const COMMANDER = {
  hp: 160, speed: 2.2,
  /** He watches the nearest bug within `range` (he does not shoot: any damage at his post near the base tipped the balance targets). */
  range: 2.6,
  /** Health a second each ground bug within reach takes, per point of its leak. */
  bite: 8,
  /** How much room he takes when a bug reaches for him. */
  girth: 0.25,
  /** Healing a second once `regenDelay` seconds have passed without a bite; down for `respawn` seconds at zero. */
  regen: 8, regenDelay: 4, respawn: 15,
  /** Towers within `rally` tiles of him fire this much faster. */
  rally: 1.6, rallyRate: 0.2,
  /** His rifle, where the stage gives him one (`Dynamics.rifle`): damage a round, more with each wave, and rounds a second. */
  rifle: 7, riflePerWave: 1.2, rifleRate: 2.5, rifleRange: 2.8,
} as const;

export type MutatorId = 'armored' | 'swarm' | 'rush';
export interface Mutator { name: string; risk: string; reward: number; hp?: number; count?: number; gap?: number }
export const MUTATORS: Record<MutatorId, Mutator> = {
  armored: { name: 'Armored', risk: '+30% bug health', reward: 70, hp: 1.3 },
  swarm: { name: 'Swarm', risk: '+40% more bugs', reward: 60, count: 1.4 },
  rush: { name: 'Rush', risk: 'Bugs come twice as fast', reward: 50, gap: 0.5 },
};
export const MUTATOR_ORDER: readonly MutatorId[] = ['armored', 'swarm', 'rush'];

/** Two different mutators drawn from a stream of their own. */
export function drawMutators(rng: () => number): MutatorId[] {
  const first = Math.floor(rng() * MUTATOR_ORDER.length) % MUTATOR_ORDER.length;
  const second = (first + 1 + (Math.floor(rng() * (MUTATOR_ORDER.length - 1)) % (MUTATOR_ORDER.length - 1))) % MUTATOR_ORDER.length;
  return [MUTATOR_ORDER[first], MUTATOR_ORDER[second]];
}

/** What a campaign phase unlocks: combos, squads and the early call from 1, abilities from 2, mutators on two mid waves and the Commander from 3. */
export function dynamicsFor(phase: number, waves: number): Dynamics {
  const out: Dynamics = { combos: true, squads: true, earlyCall: true };
  if (phase >= 2) out.abilities = true;
  if (phase >= 3) {
    const a = Math.max(2, Math.round(waves * 0.4));
    const b = Math.min(waves - 1, Math.max(a + 1, Math.round(waves * 0.7)));
    out.mutators = [a, b];
    out.commander = true;
  }
  return out;
}

/** Terrain of the redesigned phases (docs/superpowers/specs/2026-12-11-fases-desafio-design.md). `highRange`: the share of range a tower on high ground gains; `lift`: how far its ledge stands above the floor (drawing only). */
/**
 * `mudSlow`: the share of its speed a bug loses in mud (sieges). `holeShare`: one spawn in this many comes out of an open hole (sieges).
 * `escortSpeed`: tiles a second the survivors' transport drives. `escortLure`: how near a bug must be to turn on it.
 * `iceSpeed`: how much faster a bug walks on ice, where nothing slows it. `ventReach`: how far from a lava vent a pad is shut down while it burns;
 * `ventEvery`: a vent burns on every wave that is a multiple of this, each vent in turn.
 */
export const TERRAIN = { highRange: 0.2, lift: 0.18, iceSpeed: 0.3, ventReach: 1.5, ventEvery: 2, mudSlow: 0.3, holeShare: 3, escortSpeed: 0.85, escortLure: 3.2 } as const;

/** Towers whose fire goes over a wall: lobbed shells and foam, aircraft, and mines laid on the road. Every other gun needs a clear line to its target. */
export const ARCING: readonly string[] = ['nova', 'mortar', 'polymer', 'drone', 'gunship', 'mines'];
