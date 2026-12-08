import type { Enemy, Projectile, Tower } from '../combat.ts';
import { ENEMIES, TOWER_ART, TOWERS, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Polymer: lobs a glob of foam. It does no damage by itself; where it lands the bug is coated, and the coat slows it, from level 2 eats at it
 * with acid (true damage) and spreads to the neighbours round it, and at level 3 corrodes its armor. The tower aims at the most advanced bug
 * that is not coated yet, so every glob adds a bug to the coated set; once everything in reach is coated it keeps the lead bug topped up.
 *
 * The glob homes on its bug. If the bug dies in flight the glob still lands where it was, and coats what is round that spot.
 */
/** Tiles per second the glob flies; a lob, so slower than a bullet. */
const GLOB_SPEED = 9;
const uncoated = (e: Enemy): boolean => e.coat === null;

export const polymer: TowerMechanic = {
  step(sim, t: Tower, s: TowerLevel): void {
    if (t.cooldown > 0) return;
    const target = sim.pickTarget(t, s.range, uncoated) ?? sim.pickTarget(t, s.range);
    if (!target) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.yaw = Math.atan2(target.x - t.x, target.z - t.z);

    const art = TOWER_ART.polymer;
    const gap = Math.hypot(target.x - t.x, target.z - t.z);
    const lead = Math.min(art.muzzleReach, gap * 0.7);
    const sx = t.x + Math.sin(t.yaw) * lead, sz = t.z + Math.cos(t.yaw) * lead;
    const hover = ENEMIES[target.kind].hover;
    sim.events.push({ type: 'shoot', tower: t, tx: target.x, ty: hover, tz: target.z });
    sim.launch({
      kind: 'polymer', x: sx, y: art.muzzleHeight, z: sz, sx, sy: art.muzzleHeight, sz, tx: target.x, ty: hover, tz: target.z,
      target: target.id, t: 0, duration: Math.max(0.06, Math.hypot(target.x - sx, target.z - sz) / GLOB_SPEED),
      damage: 0, splash: s.splash ?? 0, owner: t.id, level: t.level, struck: [], bounces: 0,
      coat: { slow: s.slow ?? 0, dot: s.dot ?? 0, corrode: s.corrode ?? 0, time: s.dotTime ?? 4 },
    });
  },

  land(sim, p: Projectile, owner: Tower | null): void {
    // The numbers it was fired with (level and Field Orders): the tower may have been sold or upgraded since. A glob without them (none in play)
    // falls back to its level's raw numbers.
    const level = TOWERS.polymer.levels[p.level];
    const fired = p.coat ?? { slow: level.slow ?? 0, dot: level.dot ?? 0, corrode: level.corrode ?? 0, time: level.dotTime ?? 4 };
    const coat = { slow: fired.slow, dot: fired.dot, corrode: fired.corrode };
    const time = fired.time;
    const id = owner?.id ?? p.owner;
    const target = sim.enemies.find((e) => e.id === p.target && e.alive);
    // Homing keeps the aim point on the bug while it lives; otherwise it is where the bug was.
    const x = target ? target.x : p.tx, z = target ? target.z : p.tz;
    sim.events.push({ type: 'hit', x, y: target ? ENEMIES[target.kind].hover : p.ty, z, kind: 'polymer', shield: false });
    if (target && !target.underground) sim.applyCoat(target, coat, time, id);
    if (p.splash <= 0) return;
    for (const e of sim.enemies) {
      if (!e.alive || e === target || e.underground) continue;
      if (Math.hypot(e.x - x, e.z - z) <= p.splash + ENEMIES[e.kind].radius * 0.5) sim.applyCoat(e, coat, time, id);
    }
  },
};
