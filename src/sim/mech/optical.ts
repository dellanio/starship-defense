import type { CombatSim, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Optical turret: an instant-hit precision gun. Every shot lands the moment it is fired (the tracer is only drawn), and the hits run on a fixed
 * cycle: `critHits` of every `crit` are critical, multiplied by `critMul` (every 5th at level 1, every 4th at level 2, 3 of every 10 at level 3).
 * There is no dice in it: the count is the tower's own (`Tower.burst`), so the same fight always crits on the same shots.
 *
 * It carries the `detect` role, so camouflaged and underground bugs are within its reach (and only a detector hurts an underground one).
 * From level 2 the bug it hits is marked: every tower sees it for `reveal` seconds, an underground bug excepted (the sim's own rule).
 */

/** Whether hit number `n` (counting from 1) is critical when `hits` of every `cycle` are: spread evenly, so 3 in 10 are hits 4, 7 and 10. */
export function isCrit(n: number, cycle: number, hits = 1): boolean {
  return cycle > 0 && Math.floor((n * hits) / cycle) > Math.floor(((n - 1) * hits) / cycle);
}

export const optical: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel): void {
    if (t.cooldown > 0) return;
    const target = sim.pickTarget(t, s.range);
    if (!target) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
    const n = (t.burst ?? 0) + 1;
    t.burst = n;
    const crit = isCrit(n, s.crit ?? 0, s.critHits);
    const hover = ENEMIES[target.kind].hover;
    sim.events.push({ type: 'shoot', tower: t, tx: target.x, ty: hover, tz: target.z, crit });
    sim.events.push({ type: 'hit', x: target.x, y: hover, z: target.z, kind: t.kind, shield: target.shield > 0, crit });
    sim.damage(target, s.damage * (crit ? s.critMul ?? 1 : 1), t, false, s.armorPierce ?? 0);
    if (s.reveal && target.alive) sim.reveal(target, s.reveal);
  },
};
