import type { CombatSim, Mine, Tower } from '../combat.ts';
import { ENEMIES, type EnemyKind, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Mine seeder: every 1 / `rate` seconds it plants a mine on the road within `range` (`CombatSim.mineSpots`), `mines` of its own alive at most. It picks
 * the place farthest from every mine already down (up to SPREAD tiles, so the field spreads out), then the busiest, then the first. A mine goes off
 * under the first ground bug that steps on it - camouflaged and buried ones too, never a flyer - and hits everything in `splash` with the Howitzer's
 * falloff (full at the centre, 45% less at the edge); a level-3 mine ignores armor. Level 1-2 mines are cleared with the wave, level 3 mines stay.
 * A seeder's mines go with it (`CombatSim.stepZones`). Nothing here is random.
 */
export const SPREAD = 1.2;
/** How close a bug must come to set a mine off, beyond half its body. */
export const TRIGGER = 0.3;
/** Bugs that fly over mines: the Flyer (its hover is 0.5; the bosses stand higher but walk). */
export const FLIERS: readonly EnemyKind[] = ['warden'];

const gap = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

function plant(sim: CombatSim, t: Tower, s: TowerLevel): boolean {
  const spots = sim.mineSpots(t.x, t.z, s.range);
  let best: { x: number; z: number } | null = null;
  let bestScore = -Infinity;
  for (const spot of spots) {
    let near = SPREAD;
    for (const m of sim.mines) near = Math.min(near, gap(m.x, m.z, spot.x, spot.z));
    if (near < 0.4) continue;
    const score = near * 100 + spot.weight;
    if (score > bestScore) { bestScore = score; best = spot; }
  }
  if (!best) return false;
  t.planted = (t.planted ?? 0) + 1;
  sim.mines.push({ id: sim.plantId(), x: best.x, z: best.z, owner: t.id, level: t.level, damage: s.damage, splash: s.splash ?? 0, pierce: s.armorPierce ?? 0 });
  return true;
}

function blow(sim: CombatSim, m: Mine, owner: Tower): void {
  sim.events.push({ type: 'blast', x: m.x, z: m.z, radius: m.splash });
  for (const e of sim.enemies) {
    if (!e.alive || FLIERS.includes(e.kind)) continue;
    const reach = m.splash + ENEMIES[e.kind].radius * 0.5;
    const d = gap(e.x, e.z, m.x, m.z);
    if (d <= reach) sim.damage(e, m.damage * (1 - 0.45 * (d / reach)), owner, false, m.pierce);
  }
}

export const mines: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel): void {
    // Mines first: any of this seeder's that a ground bug stands on goes off.
    let spent: Mine[] | null = null;
    for (const m of sim.mines) {
      if (m.owner !== t.id) continue;
      const trigger = sim.enemies.some((e) => e.alive && !FLIERS.includes(e.kind) && gap(e.x, e.z, m.x, m.z) <= TRIGGER + ENEMIES[e.kind].radius * 0.5);
      if (!trigger) continue;
      blow(sim, m, t);
      (spent ??= []).push(m);
    }
    if (spent) sim.mines = sim.mines.filter((m) => !spent!.includes(m));
    if (t.cooldown > 0) return;
    const alive = sim.mines.reduce((n, m) => n + (m.owner === t.id ? 1 : 0), 0);
    if (alive >= (s.mines ?? 0)) return;
    if (plant(sim, t, s)) {
      t.cooldown = 1 / s.rate;
      t.recoil = 0.6;
    }
  },
  // Level 1-2 mines are cleared with the wave; level 3 mines stay. An early call is not a clear: the wave is still on the road.
  clear(sim: CombatSim, t: Tower, _stats, early): void {
    if (!early && t.level < 2) sim.mines = sim.mines.filter((m) => m.owner !== t.id);
  },
};
