import type { CombatSim, Tower } from '../combat.ts';
import type { TowerLevel } from '../config.ts';
import { layAuras } from './aura.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Radar HQ: never fires. Its auras (mech/aura.ts) follow its level: one for every fighting tower within `aura` tiles (economy and support towers are
 * left out, there is no cap) with `auraRange` more range and, when `thermal`, thermal vision (those towers target camouflaged and buried bugs in their
 * own range, `CombatSim.detects`); and at level 3 a second one for the towers of the `auraKit` card group only (the ballistic ones), with `auraRate` more
 * rate and `auraPierce` of the armor ignored. The head turns slowly, a sweep for the eye only.
 */
const SWEEP = 1.2;

export const radar: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    t.yaw += SWEEP * dt;
    layAuras(sim, t, () => {
      const radius = s.aura ?? s.range;
      const list = [{ radius, max: Infinity, rate: 0, damage: 0, range: s.auraRange ?? 0, armorPierce: 0, detect: !!s.thermal }];
      if (s.auraRate || s.auraPierce) list.push({ radius, max: Infinity, rate: s.auraRate ?? 0, damage: 0, range: 0, armorPierce: s.auraPierce ?? 0, ...(s.auraKit ? { kit: s.auraKit } : {}) } as typeof list[number]);
      return list;
    });
  },
};
