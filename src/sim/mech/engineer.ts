import type { CombatSim, Enemy, Mini, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Combat engineer: a carbine like a light gun (first in line, within `range`), and mini-turrets. While a bug it can see is within WAKE tiles, it sets
 * up a mini every `miniEvery` seconds (the first at once) on a tile within REACH where a mini may stand (`canStandMini`: in the lane any tile off the
 * road and off the towers, pads or not; in the siege any buildable tile) whose `miniRange` covers the most road (`mineSpots`),
 * `minis` alive at most; each lives LIFE seconds and shoots the first bug in its reach `miniRate` times a second for `miniDamage`, with the engineer's
 * current level. A mini stands on its tile without taking it: the tile stays buildable and the swarm's road is unchanged; a tower or a wall built
 * there removes the mini (`CombatSim.freeTile`), and the minis go with their engineer. Nothing here is random.
 */
export const WAKE = 4;
export const REACH = 2.5;
export const LIFE = 20;

const gap = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/** The first bug in line within `range` of (x, z) that the engineer may target. */
function firstNear(sim: CombatSim, owner: Tower, x: number, z: number, range: number): Enemy | null {
  let best: Enemy | null = null, bestScore = -Infinity;
  for (const e of sim.enemies) {
    if (!e.alive || !sim.canTarget(e, owner)) continue;
    if (gap(e.x, e.z, x, z) > range + ENEMIES[e.kind].radius * 0.5) continue;
    const score = sim.progressOf(e);
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function deploy(sim: CombatSim, t: Tower, s: TowerLevel): boolean {
  let best: { col: number; row: number; x: number; z: number } | null = null, bestCover = 0;
  const span = Math.ceil(REACH);
  for (let dr = -span; dr <= span; dr++) for (let dc = -span; dc <= span; dc++) {
    const col = t.col + dc, row = t.row + dr;
    if ((dc === 0 && dr === 0) || !sim.canStandMini(col, row)) continue;
    const at = sim.tileCentre(col, row);
    if (gap(at.x, at.z, t.x, t.z) > REACH + 1e-9) continue;
    if (sim.minis.some((m) => m.col === col && m.row === row)) continue;
    const cover = sim.mineSpots(at.x, at.z, s.miniRange ?? 2.2).reduce((sum, p) => sum + p.weight, 0);
    if (cover > bestCover) { bestCover = cover; best = { col, row, ...at }; }
  }
  if (!best) return false;
  t.planted = (t.planted ?? 0) + 1;
  const id = sim.plantId();
  sim.minis.push({ id, owner: t.id, col: best.col, row: best.row, x: best.x, z: best.z, life: LIFE, cooldown: 0.3, yaw: t.yaw });
  sim.events.push({ type: 'deploy', tower: t, x: best.x, z: best.z });
  return true;
}

function stepMini(sim: CombatSim, t: Tower, s: TowerLevel, m: Mini, dt: number): void {
  m.life -= dt;
  m.cooldown -= dt;
  if (m.cooldown > 0) return;
  const e = firstNear(sim, t, m.x, m.z, s.miniRange ?? 2.2);
  if (!e) return;
  m.cooldown = 1 / (s.miniRate ?? 1);
  m.yaw = Math.atan2(e.x - m.x, e.z - m.z);
  const hover = ENEMIES[e.kind].hover;
  sim.events.push({ type: 'shoot', tower: t, tx: e.x, ty: hover, tz: e.z, from: { x: m.x, y: 0.32, z: m.z } });
  sim.damage(e, s.miniDamage ?? 0, t, false);
}

export const engineer: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    // The minis first: they age, shoot, and the spent ones go.
    let expired = false;
    for (const m of sim.minis) if (m.owner === t.id) { stepMini(sim, t, s, m, dt); if (m.life <= 0) expired = true; }
    if (expired) sim.minis = sim.minis.filter((m) => m.life > 0);
    // Then a new mini, if a bug is near enough and there is room for one.
    t.deploy = Math.max(0, (t.deploy ?? 0) - dt);
    if (t.deploy <= 0 && firstNear(sim, t, t.x, t.z, WAKE)) {
      const alive = sim.minis.reduce((n, m) => n + (m.owner === t.id ? 1 : 0), 0);
      if (alive < (s.minis ?? 0) && deploy(sim, t, s)) t.deploy = s.miniEvery ?? 8;
    }
    // The carbine.
    if (t.cooldown > 0) return;
    const e = sim.pickTarget(t, s.range);
    if (!e) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 0.5;
    t.yaw = Math.atan2(e.x - t.x, e.z - t.z);
    const hover = ENEMIES[e.kind].hover;
    sim.events.push({ type: 'shoot', tower: t, tx: e.x, ty: hover, tz: e.z });
    sim.damage(e, s.damage, t, false);
  },
};
