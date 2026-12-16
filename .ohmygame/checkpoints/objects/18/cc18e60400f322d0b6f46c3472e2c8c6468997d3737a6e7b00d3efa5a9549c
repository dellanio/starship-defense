import type { CombatSim, Enemy, Projectile, Tower } from '../combat.ts';
import { ENEMIES, TOWER_ART, TOWERS, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Disc launcher: a blade thrown in a straight line to the end of the tower's range, which comes back along the same line. It flies at 8 tiles
 * per second, hits each bug at most once per leg, and stops hitting after `hits` bugs on that leg (3 / 4 / 6), the first ones it meets.
 *
 * The disc is its own round: it carries its damage, its armor piercing and its level, so it finishes its flight (and keeps hitting) if the tower
 * is sold in the meantime. Bugs the blade crosses are hit whether or not the tower could target them - a camouflaged bug is struck
 * incidentally, an underground one never.
 */
export const DISC_SPEED = 8;
/** The blade's own half-width: a bug is struck when the blade's path passes within its radius plus this. */
const EDGE = 0.15;

/** Scratch list of the bugs one step of flight reaches, with how far along the step each is; reused so a step allocates nothing. */
const reached: Enemy[] = [];
const along: number[] = [];

export const disc: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel): void {
    if (t.cooldown > 0) return;
    const target = sim.pickTarget(t, s.range);
    if (!target) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
    const art = TOWER_ART.disc;
    const dx = Math.sin(t.yaw), dz = Math.cos(t.yaw);
    sim.events.push({ type: 'shoot', tower: t, tx: target.x, ty: ENEMIES[target.kind].hover, tz: target.z });
    sim.launch({
      kind: 'disc', x: t.x, y: art.muzzleHeight, z: t.z, sx: t.x, sy: art.muzzleHeight, sz: t.z,
      tx: t.x + dx * s.range, ty: art.muzzleHeight, tz: t.z + dz * s.range, target: 0, t: 0, duration: (2 * s.range) / DISC_SPEED,
      damage: s.damage, splash: 0, owner: t.id, level: t.level, struck: [], bounces: 0, pierce: s.armorPierce ?? 0,
    });
  },

  fly(sim: CombatSim, p: Projectile, owner: Tower | null, dt: number): boolean {
    const hits = TOWERS.disc.levels[p.level].hits ?? 3;
    const before = Math.min(1, p.t);
    p.t += dt / p.duration;
    const after = Math.min(1, p.t);
    // The turn: the first step to reach half way ends the outward leg, so every bug may be struck again on the way back.
    const turned = before < 0.5 && after >= 0.5;
    const out = (k: number) => (k < 0.5 ? 2 * k : 2 - 2 * k);
    const at = (k: number, axis: 'x' | 'z') => (axis === 'x' ? p.sx + (p.tx - p.sx) * out(k) : p.sz + (p.tz - p.sz) * out(k));
    const x0 = at(before, 'x'), z0 = at(before, 'z');
    // On the turning step the blade goes out to the far point first and then back; the two halves are swept separately.
    if (turned) {
      sweep(sim, p, owner, hits, x0, z0, p.tx, p.tz);
      p.struck.length = 0;
      sweep(sim, p, owner, hits, p.tx, p.tz, at(after, 'x'), at(after, 'z'));
    } else sweep(sim, p, owner, hits, x0, z0, at(after, 'x'), at(after, 'z'));
    p.x = at(after, 'x'); p.z = at(after, 'z');
    return p.t < 1;
  },
};

/** Strikes the bugs the segment crosses, nearest the start of the segment first, up to the leg's cap, each once per leg. */
function sweep(sim: CombatSim, p: Projectile, owner: Tower | null, cap: number, x0: number, z0: number, x1: number, z1: number): void {
  if (p.struck.length >= cap) return;
  const sx = x1 - x0, sz = z1 - z0;
  const length2 = sx * sx + sz * sz;
  reached.length = 0; along.length = 0;
  for (const e of sim.enemies) {
    if (!e.alive || e.underground || p.struck.includes(e.id)) continue;
    const ex = e.x - x0, ez = e.z - z0;
    const k = length2 > 1e-12 ? Math.max(0, Math.min(1, (ex * sx + ez * sz) / length2)) : 0;
    const reach = ENEMIES[e.kind].radius + EDGE;
    if (Math.hypot(ex - sx * k, ez - sz * k) > reach) continue;
    // Insertion by how far along the step the blade meets it.
    let i = reached.length;
    reached.push(e); along.push(k);
    while (i > 0 && along[i - 1] > k) { reached[i] = reached[i - 1]; along[i] = along[i - 1]; i--; }
    reached[i] = e; along[i] = k;
  }
  for (let i = 0; i < reached.length && p.struck.length < cap; i++) {
    const e = reached[i];
    p.struck.push(e.id);
    sim.events.push({ type: 'hit', x: e.x, y: ENEMIES[e.kind].hover, z: e.z, kind: 'disc', shield: e.shield > 0 });
    sim.damage(e, p.damage, owner, false, p.pierce ?? 0);
  }
}
