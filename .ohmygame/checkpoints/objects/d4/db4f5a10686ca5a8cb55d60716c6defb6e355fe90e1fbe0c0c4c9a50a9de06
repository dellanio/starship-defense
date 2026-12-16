import { TOWERS, type TowerKind } from '../../src/sim/config.ts';
import { ARCHETYPES, perCredit, threat, threatByKind, type ArchetypeId, type Mode } from '../../src/sim/economics.ts';
import type { LaneStage, SiegeStage } from '../../src/sim/stage.ts';

/** Rule 1 (notes A1) shared by the pure checks and the bot survey: the archetype each bug is judged as, and its counters in an arsenal. */
export const ARCH_OF: Record<string, ArchetypeId> = {
  mite: 'swarm', skitter: 'swarm', strider: 'line', bulwark: 'armored', warden: 'shielded', leviathan: 'boss', ram: 'boss', stalker: 'camo', burrower: 'burrow',
};
export const HIDDEN = ['stalker', 'burrower'];
export const NO_DPS = ['polymer', 'extractor', 'radar', 'overclock'];
export const detects = (k: string) => TOWERS[k as TowerKind]?.roles.includes('detect') || k === 'mines' || k === 'radar';
const LEVELS = [0, 1, 2] as const;

/** Towers of the arsenal within 90% of the best value per credit on the bug's archetype (any level); for hidden bugs, the detectors. */
export function countersFor(stage: LaneStage | SiegeStage, mode: Mode, kind: string): string[] {
  if (HIDDEN.includes(kind)) return stage.arsenal.filter(detects);
  const arsenal = stage.arsenal.filter((k) => !NO_DPS.includes(k));
  const value = (k: TowerKind) => Math.max(...LEVELS.map((l) => perCredit(k, l, ARCHETYPES[mode][ARCH_OF[kind]], mode)));
  const best = Math.max(...arsenal.map(value));
  return arsenal.filter((k) => value(k) >= 0.9 * best);
}

/** The first wave where the bug is at least a quarter of the threat (Commander), or undefined. */
export function massOf(stage: LaneStage | SiegeStage, kind: string): number | undefined {
  for (let w = 1; w <= stage.waves.length; w++) if ((threatByKind(stage, 'commander', w)[kind] ?? 0) / threat(stage, 'commander', w) >= 0.25) return w;
  return undefined;
}
