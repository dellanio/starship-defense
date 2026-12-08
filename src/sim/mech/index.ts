import type { CombatSim, Projectile, Tower } from '../combat.ts';
import type { TowerKind, TowerLevel } from '../config.ts';
import { flak } from './flak.ts';
import { disc } from './disc.ts';
import { polymer } from './polymer.ts';
import { extractor } from './extractor.ts';
import { optical } from './optical.ts';
import { mortar } from './mortar.ts';
import { tesla } from './tesla.ts';
import { vulcan } from './vulcan.ts';
import { incin } from './incin.ts';
import { drone } from './drone.ts';
import { radar } from './radar.ts';
import { overclock } from './overclock.ts';
import { plasma } from './plasma.ts';
import { mines } from './mines.ts';
import { engineer } from './engineer.ts';
import { gunship } from './gunship.ts';

/**
 * A catalog tower's own behaviour. When a kind has an entry here, `stepTowers` hands the tower to it and skips the legacy
 * gun path; the five legacy kinds never register one, so free play runs exactly the code it always did.
 *
 * A mechanic only touches the sim through its public surface: `pickTarget`, `canTarget`, `damage`, the status helpers
 * (`applyBurn`, `applyCoat`, `applyStun`, `reveal`) and `mechRandom` (a stream of its own, so the shared one stays untouched).
 */
export interface TowerMechanic {
  /** Called every step for every tower of the kind once it has deployed; `stats` already carries the amp bonus. */
  step(sim: CombatSim, tower: Tower, stats: TowerLevel, dt: number): void;
  /**
   * A round of this kind (launched with `sim.launch`) has arrived. The owner is null when the tower was sold in flight; the round carries
   * the level it was fired at, so the effect does not depend on the tower still standing.
   */
  land?(sim: CombatSim, round: Projectile, owner: Tower | null): void;
  /**
   * A round of this kind flies a course of its own (it is not the straight homing flight of the legacy rounds): the sim calls this every
   * step in place of the default movement, and the round stays in the air while it returns true. The owner is null when the tower was sold.
   */
  fly?(sim: CombatSim, round: Projectile, owner: Tower | null, dt: number): boolean;
  /**
   * A wave has just been cleared (called for every tower of the kind, after the clear bonus): the place for income, through `sim.pay`. `early` is
   * true when the player called the next wave while this one was still being fought: its clear is paid now, but its bugs are still on the road, so
   * nothing may be swept away.
   */
  clear?(sim: CombatSim, tower: Tower, stats: TowerLevel, early?: boolean): void;
}

export const MECHANICS: Partial<Record<TowerKind, TowerMechanic>> = { flak, disc, polymer, extractor, optical, mortar, tesla, vulcan, incin, drone, radar, overclock, plasma, mines, engineer, gunship };
