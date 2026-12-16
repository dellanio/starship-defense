import type { Aircraft, CombatSim, Enemy, Projectile, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Gunship. The tower is the heliport; its gunship (`Tower.craft`) lifts off when the pad has deployed and flies straight at `speed` tiles a second:
 * - auto (no reticle): to the lead bug it can see (the one closest to the base) and holds over it; with nothing to chase it flies home to the pad;
 * - reticle (`CombatSim.setAim`, the Mortar's and the Drone's): to the reticle, anywhere on the field, and holds there.
 * Cannons: `damage` `rate` times a second at the bug it chases when that one is within `range` of the airframe, otherwise the nearest it can see in
 * reach, with `armorPierce` of the armor ignored. From level 2, every `missileEvery` seconds, `missiles` homing missiles at the strongest bugs within
 * `missileReach`, each `missileDamage` in a blast of `splash` (the Howitzer's falloff) where it lands. Nothing in the game can shoot it.
 * The gunship lives on its tower, so selling the heliport takes it away in the same step; missiles already in the air carry their own numbers.
 */
export const ALTITUDE = 1.4;
export const MISSILE_SPEED = 8;
/** How close over its bug it holds (it keeps a little off so its guns look down at it), and over the reticle. */
const HOLD_BUG = 0.5;
const HOLD_AIM = 0.05;

const gap = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
const reachOf = (e: Enemy, r: number) => r + ENEMIES[e.kind].radius * 0.5;

function lead(sim: CombatSim, t: Tower): Enemy | null {
  let best: Enemy | null = null, score = -Infinity;
  for (const e of sim.enemies) {
    if (!e.alive || !sim.canTarget(e, t)) continue;
    const p = sim.progressOf(e);
    if (p > score) { score = p; best = e; }
  }
  return best;
}

function fly(c: Aircraft, x: number, z: number, hold: number, speed: number, dt: number): void {
  const off = gap(c.x, c.z, x, z);
  if (off <= hold) return;
  const k = Math.min(off - hold, speed * dt) / off;
  const dx = (x - c.x) * k, dz = (z - c.z) * k;
  c.x += dx; c.z += dz;
  c.yaw = Math.atan2(dx, dz);
}

export const gunship: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    if (!t.craft) t.craft = { x: t.x, y: ALTITUDE, z: t.z, yaw: t.yaw, phase: 0, gun: 0, bomb: 0, missile: 0 };
    const c = t.craft;
    const speed = s.speed ?? 2.4;
    const chased = t.aim ? null : lead(sim, t);
    if (t.aim) fly(c, t.aim.x, t.aim.z, HOLD_AIM, speed, dt);
    else if (chased) fly(c, chased.x, chased.z, HOLD_BUG, speed, dt);
    else fly(c, t.x, t.z, HOLD_AIM, speed, dt);
    c.gun -= dt; c.missile -= dt;
    const from = { x: c.x, y: c.y, z: c.z };

    // The cannons.
    if (c.gun <= 0) {
      let e: Enemy | null = chased && gap(chased.x, chased.z, c.x, c.z) <= reachOf(chased, s.range) ? chased : null;
      if (!e) {
        let bestD = Infinity;
        for (const x of sim.enemies) {
          if (!x.alive || !sim.canTarget(x, t)) continue;
          const d = gap(x.x, x.z, c.x, c.z);
          if (d <= reachOf(x, s.range) && d < bestD) { e = x; bestD = d; }
        }
      }
      if (e) {
        c.gun = Math.max(c.gun, -dt) + 1 / s.rate;
        const hover = ENEMIES[e.kind].hover;
        sim.events.push({ type: 'shoot', tower: t, tx: e.x, ty: hover, tz: e.z, from });
        sim.events.push({ type: 'hit', x: e.x, y: hover, z: e.z, kind: t.kind, shield: e.shield > 0 });
        sim.damage(e, s.damage, t, false, s.armorPierce ?? 0);
      }
    }

    // From level 2: a volley of missiles at the strongest bugs in reach.
    if (s.missiles && c.missile <= 0) {
      const reach = s.missileReach ?? 3;
      const pool = sim.enemies
        .filter((e) => e.alive && sim.canTarget(e, t) && gap(e.x, e.z, c.x, c.z) <= reachOf(e, reach))
        .sort((a, b) => b.hp + b.shield - (a.hp + a.shield) || a.id - b.id);
      if (pool.length) {
        c.missile = s.missileEvery ?? 3;
        for (let i = 0; i < s.missiles; i++) {
          const e = pool[i % pool.length];
          const side = i % 2 ? -0.18 : 0.18;
          const sx = c.x + Math.cos(c.yaw) * side, sz = c.z - Math.sin(c.yaw) * side;
          sim.launch({
            kind: 'gunship', role: 'missile', x: sx, y: c.y - 0.1, z: sz, sx, sy: c.y - 0.1, sz, tx: e.x, ty: ENEMIES[e.kind].hover, tz: e.z,
            target: e.id, t: 0, duration: 1, damage: s.missileDamage ?? 0, splash: s.splash ?? 0, owner: t.id, level: t.level, struck: [], bounces: 0,
          });
        }
      }
    }
  },

  /** A missile homes on its bug at MISSILE_SPEED (on to where it was, if it died) and blasts where it lands. */
  fly(sim: CombatSim, p: Projectile, owner: Tower | null, dt: number): boolean {
    const target = sim.enemies.find((e) => e.id === p.target && e.alive) ?? null;
    if (target) { p.tx = target.x; p.tz = target.z; p.ty = ENEMIES[target.kind].hover; }
    const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z;
    const left = Math.hypot(dx, dy, dz);
    const step = MISSILE_SPEED * dt;
    if (left > step) {
      p.x += (dx / left) * step; p.y += (dy / left) * step; p.z += (dz / left) * step;
      return true;
    }
    p.x = p.tx; p.y = p.ty; p.z = p.tz;
    sim.events.push({ type: 'blast', x: p.tx, z: p.tz, radius: p.splash });
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      const d = gap(e.x, e.z, p.tx, p.tz);
      const reach = reachOf(e, p.splash);
      if (d <= reach) sim.damage(e, p.damage * (1 - 0.45 * (d / reach)), owner, false);
    }
    return false;
  },
};
