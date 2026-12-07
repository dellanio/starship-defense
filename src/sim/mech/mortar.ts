import type { CombatSim, Enemy, Projectile, Tower } from '../combat.ts';
import { ENEMIES, TOWER_ART, TOWERS, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Mortar battery: a lob that lands `flight` seconds after it leaves, with the Howitzer's blast (full damage at the centre, 45% less at the edge).
 * It aims at the reticle when the player has set one (`CombatSim.setAim`), and otherwise at the densest cluster of bugs it can see: every visible
 * bug in reach is put where it will be when the shell lands, and the point with the most bugs round it wins (the first of equals).
 *
 * With a reticle the battery fires only while some bug is under it (it holds fire over bare ground), and a reticle that is out of reach - beyond the
 * range or inside the minimum range - is dropped and the battery goes back to the automatic aim. Nothing here is random.
 * At level 3 each shell leaves a pool of napalm on the ground (`CombatSim.zones`), 0.6 times the blast wide.
 */
export const POOL_SHARE = 0.6;
/** How long a bug standing in napalm stays visible to every tower; it is renewed every step it stays. */
export const POOL_REVEAL = 3;

const gap = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
const reachOf = (e: Enemy, splash: number) => splash + ENEMIES[e.kind].radius * 0.5;

/** Where the next shell goes, or null when there is nothing to shoot at. */
function aimPoint(sim: CombatSim, t: Tower, s: TowerLevel): { x: number; z: number } | null {
  const min = s.minRange ?? 0;
  const splash = s.splash ?? 0;
  if (t.aim) {
    const d = gap(t.aim.x, t.aim.z, t.x, t.z);
    if (d < min || d > s.range) t.aim = null;
    else return sim.enemies.some((e) => e.alive && sim.canTarget(e, t) && gap(e.x, e.z, t.aim!.x, t.aim!.z) <= reachOf(e, splash)) ? t.aim : null;
  }
  const spots: { x: number; z: number; e: Enemy }[] = [];
  for (const e of sim.enemies) {
    if (!e.alive || !sim.canTarget(e, t)) continue;
    const spot = { x: 0, z: 0, e };
    sim.lead(e, s.flight ?? 1.6, spot);
    const d = gap(spot.x, spot.z, t.x, t.z);
    if (d >= min && d <= s.range) spots.push(spot);
  }
  let best: { x: number; z: number } | null = null;
  let most = 0;
  for (const centre of spots) {
    let count = 0;
    for (const other of spots) if (gap(other.x, other.z, centre.x, centre.z) <= reachOf(other.e, splash)) count++;
    if (count > most) { most = count; best = centre; }
  }
  return best && { x: best.x, z: best.z };
}

export const mortar: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel): void {
    if (t.cooldown > 0) return;
    const point = aimPoint(sim, t, s);
    if (!point) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.yaw = Math.atan2(point.x - t.x, point.z - t.z);
    const art = TOWER_ART.mortar;
    const sx = t.x + Math.sin(t.yaw) * art.muzzleReach * 0.5, sz = t.z + Math.cos(t.yaw) * art.muzzleReach * 0.5;
    sim.events.push({ type: 'shoot', tower: t, tx: point.x, ty: 0.1, tz: point.z });
    sim.launch({
      kind: 'mortar', x: sx, y: art.muzzleHeight, z: sz, sx, sy: art.muzzleHeight, sz, tx: point.x, ty: 0.1, tz: point.z,
      target: 0, t: 0, duration: s.flight ?? 1.6, damage: s.damage, splash: s.splash ?? 0, owner: t.id, level: t.level, struck: [], bounces: 0,
      ...(s.armorPierce ? { pierce: s.armorPierce } : {}),
    });
  },

  land(sim: CombatSim, p: Projectile, owner: Tower | null): void {
    // The numbers of the level it was fired at: the tower may have been sold or upgraded since.
    const level = TOWERS.mortar.levels[p.level];
    sim.events.push({ type: 'blast', x: p.tx, z: p.tz, radius: p.splash });
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      const d = gap(e.x, e.z, p.tx, p.tz);
      const reach = reachOf(e, p.splash);
      if (d <= reach) sim.damage(e, p.damage * (1 - 0.45 * (d / reach)), owner, false, p.pierce ?? 0);
    }
    if (level.dot && owner) sim.zones.push({ x: p.tx, z: p.tz, radius: p.splash * POOL_SHARE, time: level.dotTime ?? 3, dps: level.dot, reveal: POOL_REVEAL, owner: owner.id });
  },
};
