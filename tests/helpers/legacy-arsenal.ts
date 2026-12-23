import { PHASES } from '../../src/game/campaign.ts';
import { PHASE1 } from '../../src/game/stages/phase1.ts';
import { PHASE2 } from '../../src/game/stages/phase2.ts';
import { PHASE3 } from '../../src/game/stages/phase3.ts';
import { PHASE4 } from '../../src/game/stages/phase4.ts';
import { PHASE5 } from '../../src/game/stages/phase5.ts';
import { PHASE6 } from '../../src/game/stages/phase6.ts';
import { PHASE7 } from '../../src/game/stages/phase7.ts';
import { PHASE8 } from '../../src/game/stages/phase8.ts';
import { PHASE9 } from '../../src/game/stages/phase9.ts';
import { PHASE10 } from '../../src/game/stages/phase10.ts';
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
  6: { cadet: 1.1, commander: 2.19, ace: 1.89 },
  7: { cadet: 0.8, commander: 1, ace: 0.875 },
  8: { cadet: 0.4, commander: 1.3, ace: 1.4 },
  9: { cadet: 0.75, commander: 0.8, ace: 1.15 },
  10: { cadet: 0.7, commander: 1.2, ace: 1.11 },
};

/**
 * The ten phases as their files write them: the make-up and the sawtooth of the waves, before survival.ts lays the tides, the champions and the
 * climbing pay over them (2026-12-22). The rules about the shape of a phase read these; what the player meets is PHASES[n - 1].stage.
 */
export const WRITTEN: readonly (LaneStage | SiegeStage)[] = [PHASE1, PHASE2, PHASE3, PHASE4, PHASE5, PHASE6, PHASE7, PHASE8, PHASE9, PHASE10];

export function legacyArsenal(n: number): TowerKind[] {
  const owned = ADDS.slice(0, n).flat();
  return CATALOG_ORDER.filter((k) => owned.includes(k));
}

/** Phase n's stage with the arsenal and hp it had before the open arsenal; give it the written phase to leave out the tides and the climbing pay (survival.ts). */
export function legacyStage<T extends LaneStage | SiegeStage>(n: number, stage: T = PHASES[n - 1].stage as T): T {
  return { ...stage, arsenal: legacyArsenal(n), hp: HP[n] ?? stage.hp };
}

/** Phase n as it was when the towers were measured on it: the written waves, the old arsenal and hull, no Commander in the field. */
export function writtenLegacy<T extends LaneStage | SiegeStage>(n: number): T {
  const stage = legacyStage<T>(n, WRITTEN[n - 1] as T);
  return { ...stage, dynamics: stage.dynamics && { ...stage.dynamics, commander: false } };
}
