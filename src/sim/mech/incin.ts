import type { CombatSim, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Incinerator: a flame jet. It aims at the bug it picks (a camouflaged one only when seen, as every gun) and, `rate` times a second, the flame ticks on every
 * bug inside a cone `cone` degrees wide and `range` tiles long around that aim: `damage` a tick with `armorPierce` of the armor ignored, and a burn of `dot`
 * true damage a second for `dotTime` seconds (sim.applyBurn: the timer refreshes, the stronger flame wins, two never add up).
 *
 * The flame does not choose whom it touches: a camouflaged bug inside it burns too. A buried one is out of its reach (only a detector reaches it).
 */

/** Smallest difference between two angles, in radians. */
const spread = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export const incin: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    if (t.cooldown > 0) return;
    const target = sim.pickTarget(t, s.range);
    if (!target) return;
    t.cooldown = Math.max(t.cooldown, -dt) + 1 / s.rate;
    t.recoil = 1;
    const aim = Math.atan2(target.z - t.z, target.x - t.x);
    t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
    const half = ((s.cone ?? 50) * Math.PI) / 360;
    sim.events.push({ type: 'shoot', tower: t, tx: target.x, ty: ENEMIES[target.kind].hover, tz: target.z });
    for (const e of sim.enemies) {
      if (!e.alive || e.underground) continue;
      const dx = e.x - t.x, dz = e.z - t.z;
      const d = Math.hypot(dx, dz);
      if (d > s.range + ENEMIES[e.kind].radius * 0.5) continue;
      if (d > 0.05 && spread(Math.atan2(dz, dx), aim) > half) continue;
      sim.damage(e, s.damage, t, false, s.armorPierce ?? 0);
      // Flashpoint (campaign combos): a Polymer coat catches, burns twice as long and bursts on the bugs around.
      if (s.dot && e.alive && !(e.coat && sim.dynamics?.combos && sim.flashpoint(e, t, s.dot, s.dotTime ?? 3))) sim.applyBurn(e, s.dot, s.dotTime ?? 3, t.id);
    }
  },
};
