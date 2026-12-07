import type { CombatSim, Tower } from '../combat.ts';
import type { TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Radar HQ: never fires. It keeps its auras on the sim's aura hook (`CombatSim.auras`, A5) in line with its level: one for every fighting tower within
 * `aura` tiles (economy and support towers are left out, there is no cap) with `auraRange` more range and, when `thermal`, thermal vision (those towers
 * target camouflaged and buried bugs in their own range, `CombatSim.detects`); and at level 3 a second one for the ballistic towers only, with `auraRate`
 * more rate and `auraPierce` of the armor ignored. The auras go with the tower: `stats()` and `detects()` drop an aura whose owner is gone in the same step.
 * The head turns slowly, a sweep for the eye only.
 */
const SWEEP = 1.2;

export const radar: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    t.yaw += SWEEP * dt;
    if (t.auraLevel === t.level && sim.auras.some((a) => a.owner === t.id)) return;
    t.auraLevel = t.level;
    sim.auras = sim.auras.filter((a) => a.owner !== t.id);
    const radius = s.aura ?? s.range;
    sim.auras.push({ owner: t.id, radius, max: Infinity, rate: 0, damage: 0, range: s.auraRange ?? 0, armorPierce: 0, detect: !!s.thermal });
    if (s.auraRate || s.auraPierce) {
      sim.auras.push({ owner: t.id, radius, max: Infinity, rate: s.auraRate ?? 0, damage: 0, range: 0, armorPierce: s.auraPierce ?? 0, kit: 'ballistic' });
    }
  },
};
