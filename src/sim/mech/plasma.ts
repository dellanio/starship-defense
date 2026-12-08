import type { CombatSim, Enemy, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Plasma lance: a continuous true-damage stream. `damage x rate` a second (rate is 1 at rest; a rate card or an aura lifts it), times a ramp that climbs
 * in a straight line from x1 to `ramp` over RAMP_TIME seconds on the bug the lance holds. The lance keeps that bug while it lives, can be targeted and
 * stays in reach, whatever else comes; when it must take a new one the ramp goes back to x1 and the stream needs RETARGET seconds to reach it.
 * Hits are instant; a shoot event every SLUG seconds draws the stream as white-hot slugs.
 */
export const RAMP_TIME = 4;
export const RETARGET = 0.15;
const SLUG = 0.08;

/** The multiple after holding one bug for `held` seconds. */
export const rampAt = (held: number, ramp: number): number => Math.min(ramp, 1 + ((ramp - 1) * held) / RAMP_TIME);

function holding(sim: CombatSim, t: Tower, range: number): Enemy | null {
  if (t.lockId === undefined) return null;
  const e = sim.enemies.find((x) => x.id === t.lockId);
  if (!e || !e.alive || !sim.canTarget(e, t)) return null;
  return Math.hypot(e.x - t.x, e.z - t.z) <= range + ENEMIES[e.kind].radius * 0.5 ? e : null;
}

export const plasma: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    let target = holding(sim, t, s.range);
    if (!target) {
      target = sim.pickTarget(t, s.range);
      if (!target) { t.lockId = undefined; t.lockTime = 0; return; }
      t.lockId = target.id;
      t.lockTime = 0;
      t.retarget = RETARGET;
    }
    t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
    // The epsilon keeps a float remainder from costing a whole extra step.
    if ((t.retarget ?? 0) > 1e-6) { t.retarget = Math.max(0, (t.retarget ?? 0) - dt); return; }
    const held = t.lockTime ?? 0;
    // The ramp integrated over the step, so the damage does not depend on the step size.
    const ramp = s.ramp ?? 1;
    const mean = (rampAt(held, ramp) + rampAt(held + dt, ramp)) / 2;
    t.lockTime = held + dt;
    if (t.cooldown <= 0) {
      t.cooldown = SLUG;
      t.recoil = 0.4;
      const hover = ENEMIES[target.kind].hover;
      sim.events.push({ type: 'shoot', tower: t, tx: target.x, ty: hover, tz: target.z });
      sim.events.push({ type: 'hit', x: target.x, y: hover, z: target.z, kind: t.kind, shield: target.shield > 0 });
    }
    sim.damage(target, s.damage * s.rate * mean * dt, t, true);
  },
};
