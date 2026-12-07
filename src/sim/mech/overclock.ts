import type { CombatSim, Projectile, Tower } from '../combat.ts';
import { ENEMIES, TOWER_ART, TOWERS, type TowerLevel } from '../config.ts';
import { layAuras } from './aura.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Overclock rig: a support tower that fights. Its aura (mech/aura.ts) lifts up to `auraMax` fighting towers within `aura` tiles, the strongest first
 * (`CombatSim.auraTargets`): `auraRate` more rate and `auraDamage` more damage a projectile, shard or tick, the Cryo and the Polymer the rate only.
 *
 * It lobs an acid flask at the bug its target mode picks within `range`, aimed where the bug will be when it lands (FLIGHT seconds): `damage` at the centre
 * of a `splash` blast with the Howitzer's falloff, and an acid coat on every bug in the blast that eats `corrode` armor for `dotTime` seconds (the
 * Polymer's coat rules: the strongest value holds, the timer refreshes). A buried bug is out of its reach.
 */
export const FLIGHT = 0.7;

export const overclock: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel): void {
    layAuras(sim, t, () => [{
      radius: s.aura ?? 2, max: s.auraMax ?? 3, rate: s.auraRate ?? 0, damage: s.auraDamage ?? 0, range: 0, armorPierce: 0, damageSkip: ['cryo', 'polymer'],
    }]);
    if (t.cooldown > 0) return;
    const target = sim.pickTarget(t, s.range);
    if (!target) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    // Where the bug will be, as an offset from where it is now: the sim's forecast follows its course, the bug's own spot anchors it.
    const here = { x: 0, z: 0 }, at = { x: 0, z: 0 };
    sim.lead(target, 0, here);
    sim.lead(target, FLIGHT, at);
    at.x = target.x + at.x - here.x;
    at.z = target.z + at.z - here.z;
    t.yaw = Math.atan2(at.x - t.x, at.z - t.z);
    const art = TOWER_ART.overclock;
    const sx = t.x + Math.sin(t.yaw) * art.muzzleReach, sz = t.z + Math.cos(t.yaw) * art.muzzleReach;
    sim.events.push({ type: 'shoot', tower: t, tx: at.x, ty: 0.1, tz: at.z });
    sim.launch({
      kind: 'overclock', x: sx, y: art.muzzleHeight, z: sz, sx, sy: art.muzzleHeight, sz, tx: at.x, ty: ENEMIES[target.kind].hover * 0.5, tz: at.z,
      target: 0, t: 0, duration: FLIGHT, damage: s.damage, splash: s.splash ?? 0.8, owner: t.id, level: t.level, struck: [], bounces: 0,
    });
  },

  land(sim: CombatSim, p: Projectile, owner: Tower | null): void {
    // The acid of the level it was thrown at: the rig may have been sold or upgraded since.
    const level = TOWERS.overclock.levels[p.level];
    sim.events.push({ type: 'blast', x: p.tx, z: p.tz, radius: p.splash, acid: true });
    for (const e of sim.enemies) {
      if (!e.alive || e.underground) continue;
      const d = Math.hypot(e.x - p.tx, e.z - p.tz);
      const reach = p.splash + ENEMIES[e.kind].radius * 0.5;
      if (d > reach) continue;
      sim.damage(e, p.damage * (1 - 0.45 * (d / reach)), owner, false, p.pierce ?? 0);
      if (level.corrode) sim.applyCoat(e, { slow: 0, dot: 0, corrode: level.corrode }, level.dotTime ?? 3, owner?.id ?? 0);
    }
  },
};
