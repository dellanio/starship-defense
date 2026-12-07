import type { CombatSim, Tower } from '../combat.ts';
import type { TowerKind, TowerLevel } from '../config.ts';
import { flak } from './flak.ts';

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
}

export const MECHANICS: Partial<Record<TowerKind, TowerMechanic>> = { flak };
