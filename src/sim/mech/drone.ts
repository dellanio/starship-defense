import type { Aircraft, CombatSim, Enemy, Projectile, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Drone fighter-bomber. The tower is the airstrip; its plane (`Tower.craft`) takes off when the strip has deployed and flies a circle `orbit` tiles out at
 * `speed` tiles a second, round the strip or round the reticle the player has set (`CombatSim.setAim`, anywhere on the field: the plane flies there).
 * While it is away from its circle it heads straight for its place on it; once there it rides the circle. Nothing in the game can shoot it.
 *
 * From the air:
 * - the gun (`damage`, `rate`, `range` from the plane): the nearest bug it can see within reach, hit at once (the tracer is only drawn);
 * - a bomb (`bomb`, blast `splash`, the Mortar's falloff) every `bombEvery` seconds while a bug it can see is within the blast under the plane; it falls
 *   for BOMB_FALL seconds onto the ground beneath and hits every bug in the blast, a camouflaged one too (a buried one never: nothing but a detector reaches it);
 * - level 3: `missiles` homing missiles every `missileEvery` seconds at the bugs it can see within `missileReach` of the plane, strongest first, each
 *   `missileDamage` with `missilePierce` of the armor ignored. A missile whose bug dies first flies on to where it was and is spent.
 *
 * The plane lives on its tower, so selling the strip takes it away in the same step; rounds already in the air carry their own numbers and still land.
 */
export const ALTITUDE = 1.6;
export const BOMB_FALL = 0.45;
export const MISSILE_SPEED = 8;
/** Within this distance of its place on the circle the plane rides the circle; further off it flies straight there. */
const ON_CIRCLE = 0.25;
const CATCH_UP = 1.25;

const gap = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
const reachOf = (e: Enemy, r: number) => r + ENEMIES[e.kind].radius * 0.5;

/** Moves the plane one step: straight for its place on the circle while it is away, along the circle once it is there. */
function fly(t: Tower, c: Aircraft, s: TowerLevel, dt: number): void {
  const cx = t.aim ? t.aim.x : t.x, cz = t.aim ? t.aim.z : t.z;
  const r = s.orbit ?? 2.5, v = s.speed ?? 2.5;
  if (gap(c.x, c.z, cx + r * Math.cos(c.phase), cz + r * Math.sin(c.phase)) <= ON_CIRCLE) c.phase += (v / r) * dt;
  const px = cx + r * Math.cos(c.phase), pz = cz + r * Math.sin(c.phase);
  const off = gap(c.x, c.z, px, pz);
  if (off < 1e-9) return;
  // A little faster than the place it chases, so it closes on it and then rides it at the airspeed.
  const k = Math.min(1, (v * dt * CATCH_UP) / off);
  const dx = (px - c.x) * k, dz = (pz - c.z) * k;
  c.x += dx; c.z += dz;
  c.yaw = Math.atan2(dx, dz);
}

/** The nearest bug the tower may pick within `range` of the plane. */
function nearest(sim: CombatSim, t: Tower, c: Aircraft, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of sim.enemies) {
    if (!e.alive || !sim.canTarget(e, t)) continue;
    const d = gap(e.x, e.z, c.x, c.z);
    if (d <= reachOf(e, range) && d < bestD) { best = e; bestD = d; }
  }
  return best;
}

export const drone: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    if (!t.craft) t.craft = { x: t.x, y: ALTITUDE, z: t.z, yaw: t.yaw, phase: 0, gun: 0, bomb: 0, missile: 0 };
    const c = t.craft;
    fly(t, c, s, dt);
    c.gun -= dt; c.bomb -= dt; c.missile -= dt;
    const from = { x: c.x, y: c.y, z: c.z };

    // The gun.
    if (c.gun <= 0) {
      const e = nearest(sim, t, c, s.range);
      if (e) {
        c.gun = Math.max(c.gun, -dt) + 1 / s.rate;
        const hover = ENEMIES[e.kind].hover;
        sim.events.push({ type: 'shoot', tower: t, tx: e.x, ty: hover, tz: e.z, from });
        sim.events.push({ type: 'hit', x: e.x, y: hover, z: e.z, kind: t.kind, shield: e.shield > 0 });
        sim.damage(e, s.damage, t, false, s.armorPierce ?? 0);
      }
    }

    // A bomb, while a bug it can see is in the blast under the plane.
    const splash = s.splash ?? 1;
    if (c.bomb <= 0 && s.bomb && sim.enemies.some((e) => e.alive && sim.canTarget(e, t) && gap(e.x, e.z, c.x, c.z) <= reachOf(e, splash))) {
      c.bomb = s.bombEvery ?? 1.8;
      sim.launch({
        kind: 'drone', role: 'bomb', x: c.x, y: c.y, z: c.z, sx: c.x, sy: c.y, sz: c.z, tx: c.x, ty: 0.05, tz: c.z,
        target: 0, t: 0, duration: BOMB_FALL, damage: s.bomb, splash, owner: t.id, level: t.level, struck: [], bounces: 0,
        ...(s.armorPierce ? { pierce: s.armorPierce } : {}),
      });
    }

    // Level 3: a volley of homing missiles at the strongest bugs in reach.
    if (s.missiles && c.missile <= 0) {
      const reach = s.missileReach ?? 3;
      const pool = sim.enemies
        .filter((e) => e.alive && sim.canTarget(e, t) && gap(e.x, e.z, c.x, c.z) <= reachOf(e, reach))
        .sort((a, b) => b.hp + b.shield - (a.hp + a.shield) || a.id - b.id);
      if (pool.length) {
        c.missile = s.missileEvery ?? 2.5;
        for (let i = 0; i < s.missiles; i++) {
          const e = pool[i % pool.length];
          sim.launch({
            kind: 'drone', role: 'missile', x: c.x, y: c.y, z: c.z, sx: c.x, sy: c.y, sz: c.z, tx: e.x, ty: ENEMIES[e.kind].hover, tz: e.z,
            target: e.id, t: 0, duration: 1, damage: s.missileDamage ?? 0, splash: 0, owner: t.id, level: t.level, struck: [], bounces: 0,
            pierce: Math.max(s.missilePierce ?? 0, s.armorPierce ?? 0),
          });
        }
      }
    }
  },

  /** Bombs fall straight down; missiles home on their bug at MISSILE_SPEED. Both carry their own numbers, so a sold strip does not change them. */
  fly(sim: CombatSim, p: Projectile, owner: Tower | null, dt: number): boolean {
    if (p.role === 'bomb') {
      p.t += dt / p.duration;
      const k = Math.min(1, p.t);
      p.y = p.sy + (p.ty - p.sy) * k * k;
      if (p.t < 1) return true;
      sim.events.push({ type: 'blast', x: p.tx, z: p.tz, radius: p.splash });
      for (const e of sim.enemies) {
        if (!e.alive) continue;
        const d = gap(e.x, e.z, p.tx, p.tz);
        const reach = reachOf(e, p.splash);
        if (d <= reach) sim.damage(e, p.damage * (1 - 0.45 * (d / reach)), owner, false, p.pierce ?? 0);
      }
      return false;
    }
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
    if (target) {
      sim.events.push({ type: 'hit', x: p.x, y: p.y, z: p.z, kind: 'drone', shield: target.shield > 0 });
      sim.damage(target, p.damage, owner, false, p.pierce ?? 0);
    }
    return false;
  },
};

