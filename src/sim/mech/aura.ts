import type { Aura, CombatSim, Tower } from '../combat.ts';

/**
 * Keeps a support tower's auras on the sim's aura hook (`CombatSim.auras`, A5) in line with its level: they are laid out again only when the level has
 * changed since the last time (or they are missing). `stats()` and `detects()` drop an aura whose owner is gone in the same step, and `stepTowers` sweeps it.
 */
export function layAuras(sim: CombatSim, t: Tower, auras: () => Omit<Aura, 'owner'>[]): void {
  if (t.auraLevel === t.level && sim.auras.some((a) => a.owner === t.id)) return;
  t.auraLevel = t.level;
  sim.auras = sim.auras.filter((a) => a.owner !== t.id);
  for (const a of auras()) sim.auras.push({ owner: t.id, ...a });
}
