import type { CombatSim, Enemy, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Tesla: an instant chain. A discharge strikes the bug the tower picked, then hops to the nearest bug it has not touched within `HOP_REACH` tiles, and so on
 * for `chain` bugs in all (the first and its hops). Each hit is `HOP_FALLOFF` of the one before; a bug with a shield up takes `SHIELD_MULT` times the damage,
 * and half the armor is ignored (`armorPierce`). The hop does not ask whether the tower could have picked the bug: a camouflaged one is struck when the chain
 * runs through it (Ricochet's hop search, the same rule), but a buried one is skipped, because only a detector hurts it and the hop would be wasted.
 *
 * Every `stunEvery`-th discharge is an EMP: whatever stands within `stunRadius` of the first strike is stunned for `stun` seconds (the Queen and the Ram shrug it off).
 * The count is the tower's own (`Tower.burst`), so the same fight always stuns on the same discharges; a tower with nothing in reach does not count.
 */
const HOP_REACH = 1.7;
const HOP_FALLOFF = 0.8;
const SHIELD_MULT = 1.5;

/** The nearest bug to `from` within one hop that the chain has not struck yet (the first of equals, so the order of the field decides a tie). */
function hop(sim: CombatSim, from: Enemy, struck: readonly Enemy[]): Enemy | null {
  let best: Enemy | null = null;
  let nearest = HOP_REACH;
  for (const e of sim.enemies) {
    if (!e.alive || e.underground || struck.includes(e)) continue;
    const d = Math.hypot(e.x - from.x, e.z - from.z);
    if (d < nearest) { nearest = d; best = e; }
  }
  return best;
}

export const tesla: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel): void {
    if (t.cooldown > 0) return;
    const first = sim.pickTarget(t, s.range);
    if (!first) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.yaw = Math.atan2(first.x - t.x, first.z - t.z);
    const n = (t.burst ?? 0) + 1;
    t.burst = n;
    sim.events.push({ type: 'shoot', tower: t, tx: first.x, ty: ENEMIES[first.kind].hover, tz: first.z });

    const struck: Enemy[] = [];
    const points: { x: number; y: number; z: number }[] = [];
    const total = s.chain ?? 1;
    let damage = s.damage;
    let shown = false;
    for (let at: Enemy | null = first; at && struck.length < total; at = hop(sim, at, struck)) {
      struck.push(at);
      const y = ENEMIES[at.kind].hover;
      const shielded = at.shield > 0;
      points.push({ x: at.x, y, z: at.z });
      sim.events.push({ type: 'hit', x: at.x, y, z: at.z, kind: t.kind, shield: shielded });
      // Thermal Shock (campaign combos): a chilled bug with a Cryo beside this Tesla takes the hit twice over.
      const hit = sim.dynamics?.combos ? sim.thermal(t, at, damage, !shown) : damage;
      if (hit !== damage) shown = true;
      sim.damage(at, shielded ? hit * SHIELD_MULT : hit, t, false, s.armorPierce ?? 0);
      damage *= HOP_FALLOFF;
    }

    const emp = !!s.stunEvery && n % s.stunEvery === 0;
    const radius = s.stunRadius ?? 0;
    if (emp && s.stun) {
      for (const e of sim.enemies) {
        if (e.alive && !e.underground && Math.hypot(e.x - first.x, e.z - first.z) <= radius) sim.applyStun(e, s.stun);
      }
    }
    sim.events.push({ type: 'chain', tower: t, points, emp, radius: emp ? radius : 0 });
  },
};
