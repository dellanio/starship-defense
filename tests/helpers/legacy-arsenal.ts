import { PHASES } from '../../src/game/campaign.ts';
import { CATALOG_ORDER, type Difficulty, type TowerKind } from '../../src/sim/config.ts';
import type { LaneStage, SiegeStage } from '../../src/sim/stage.ts';

/**
 * The campaign as it was before the open arsenal (plan 2026-12-08-arsenal-aberto): one or two new towers a phase, and the hp factors they were
 * tuned with. Tests that measure a tower's design on a phase (R2j, Extractor greed, the kit's use of new towers) keep reading this, because what
 * they prove is about the towers, not about the phase's current arsenal.
 */
const ADDS: TowerKind[][] = [
  ['pulse'], [], ['cryo'],
  ['nova', 'flak', 'polymer'], ['rail', 'disc', 'extractor'], ['optical', 'mortar'],
  ['tesla', 'vulcan', 'incin'], ['drone', 'radar', 'overclock'], ['plasma', 'engineer', 'mines'], ['gunship'],
];
const HP: Partial<Record<number, Partial<Record<Difficulty, number>>>> = {
  5: { commander: 1.5, ace: 1.86 },
  7: { cadet: 0.8, commander: 1, ace: 0.875 },
  9: { cadet: 0.75, commander: 0.8, ace: 1.15 },
};

export function legacyArsenal(n: number): TowerKind[] {
  const owned = ADDS.slice(0, n).flat();
  return CATALOG_ORDER.filter((k) => owned.includes(k));
}

/** Phase n's stage with the arsenal and hp it had before the open arsenal. */
export function legacyStage<T extends LaneStage | SiegeStage>(n: number): T {
  const stage = PHASES[n - 1].stage as T;
  return { ...stage, arsenal: legacyArsenal(n), hp: HP[n] ?? stage.hp };
}
