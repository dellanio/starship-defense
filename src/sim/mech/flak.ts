import type { Enemy, Ray, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Flak 360: a ring of hitscan shards. The ring turns 22.5 degrees every burst, so the gaps of one burst are covered by the next; each ray
 * stops at the first bug it crosses (a bug only shields what is behind it from that ray). Nothing here is random, and every ray is judged
 * against the bugs alive when the burst goes off, so a bug that dies of one shard still stops the others aimed through it.
 *
 * It fires only while a bug it can target is in range; once it fires, the rays also strike hidden bugs they happen to cross (a camouflaged
 * one), but never one that is underground.
 */
export const BURST_TURN = Math.PI / 8;

/** Bugs the ring can reach this burst, and the distance and the bisector of each; reused so a burst allocates only its rays. */
const near: Enemy[] = [];
const dx: number[] = [];
const dz: number[] = [];

export const flak: TowerMechanic = {
  step(sim, t: Tower, s: TowerLevel): void {
    if (t.cooldown > 0) return;
    const target = sim.pickTarget(t, s.range);
    if (!target) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    const shards = s.shards ?? 8;
    const turn = (t.burst ?? 0) * BURST_TURN;
    t.burst = (t.burst ?? 0) + 1;
    // The head indexes with the ring, which is the one thing the player can see turning.
    t.yaw = turn;

    near.length = 0; dx.length = 0; dz.length = 0;
    for (const e of sim.enemies) {
      if (!e.alive || e.underground) continue;
      const ex = e.x - t.x, ez = e.z - t.z;
      if (Math.hypot(ex, ez) > s.range + ENEMIES[e.kind].radius) continue;
      near.push(e); dx.push(ex); dz.push(ez);
    }

    const rays: Ray[] = [];
    const struck: Enemy[] = [];
    for (let i = 0; i < shards; i++) {
      const a = turn + (i * 2 * Math.PI) / shards;
      const rx = Math.sin(a), rz = Math.cos(a);
      let best = s.range, who: Enemy | null = null;
      for (let k = 0; k < near.length; k++) {
        const along = dx[k] * rx + dz[k] * rz;
        if (along <= 0) continue;
        const off = Math.abs(dx[k] * rz - dz[k] * rx);
        const radius = ENEMIES[near[k].kind].radius;
        if (off > radius) continue;
        const enter = Math.max(0, along - Math.sqrt(radius * radius - off * off));
        if (enter <= best) { best = enter; who = near[k]; }
      }
      rays.push({ x: t.x + rx * best, z: t.z + rz * best, hit: who !== null });
      if (who) struck.push(who);
    }

    sim.events.push({ type: 'shoot', tower: t, tx: target.x, ty: ENEMIES[target.kind].hover, tz: target.z, rays });
    for (const e of struck) {
      const shield = e.shield > 0;
      sim.events.push({ type: 'hit', x: e.x, y: ENEMIES[e.kind].hover, z: e.z, kind: t.kind, shield });
      sim.damage(e, s.damage, t, false, s.armorPierce ?? 0);
      if (s.dot && e.alive) sim.applyBurn(e, s.dot, s.dotTime ?? 2, t.id);
    }
  },
};
