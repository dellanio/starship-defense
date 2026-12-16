import type { CombatSim, Enemy, Tower } from '../combat.ts';
import { ENEMIES, type TowerLevel } from '../config.ts';
import type { TowerMechanic } from './index.ts';

/**
 * Vulcan gatling: an instant-hit stream (the tracer is only drawn). `rate` is the rate at full spin: the barrels start at a quarter and spin up over
 * SPIN_UP seconds while there is something to shoot, hold their speed through IDLE_HOLD seconds without a target, then spin down at the same pace,
 * never below a quarter. So the first moments of a fight are slow, and a short gap between bugs costs nothing.
 *
 * Accuracy falls with distance: every round lands up to SURE tiles, and the chance falls in a straight line to FAR_CHANCE at the end of the reach.
 * There is no dice in it: the chances of the rounds fired are summed (`Tower.aimSum`) and a round hits each time the sum passes a whole one, so the
 * hits are evenly spread and the same fight always hits on the same rounds. Every other miss runs on into the pack and strikes the nearest bug within
 * SPILL tiles of the target (a camouflaged one too: it is in the way, not picked; a buried one never); the rest fly on past.
 */

const SPIN_FLOOR = 0.25;
const SPIN_UP = 2;
const IDLE_HOLD = 1.5;
const SURE = 2;
const FAR_CHANCE = 0.6;
const SPILL = 1;
/** How far past the target a round that hits nothing is drawn. */
const FLY_ON = 1.2;
const SPIN_PER_SECOND = (1 - SPIN_FLOOR) / SPIN_UP;

/** Chance that a round fired at a bug `d` tiles away lands, with the gun's reach `range`. */
export function hitChance(d: number, range: number): number {
  if (d <= SURE || range <= SURE) return 1;
  return Math.max(FAR_CHANCE, 1 - (1 - FAR_CHANCE) * (d - SURE) / (range - SURE));
}

/** The nearest bug a stray round runs into: within SPILL tiles of the target, never the target itself, never one underground. */
function strayVictim(sim: CombatSim, target: Enemy): Enemy | null {
  let best: Enemy | null = null;
  let bestD = SPILL;
  for (const e of sim.enemies) {
    if (e === target || !e.alive || e.underground) continue;
    const d = Math.hypot(e.x - target.x, e.z - target.z);
    if (d <= bestD) { best = e; bestD = d; }
  }
  return best;
}

export const vulcan: TowerMechanic = {
  step(sim: CombatSim, t: Tower, s: TowerLevel, dt: number): void {
    const target = sim.pickTarget(t, s.range);
    let spin = t.spin ?? SPIN_FLOOR;
    if (target) {
      t.idle = 0;
      spin = Math.min(1, spin + SPIN_PER_SECOND * dt);
    } else {
      t.idle = (t.idle ?? 0) + dt;
      if (t.idle > IDLE_HOLD) spin = Math.max(SPIN_FLOOR, spin - SPIN_PER_SECOND * dt);
    }
    t.spin = spin;
    if (!target || t.cooldown > 0) return;
    // The overshoot of the last step carries into the next round, so the stream keeps its rate; a long idle spell does not bank rounds.
    t.cooldown = Math.max(t.cooldown, -dt) + 1 / (s.rate * spin);
    t.recoil = 1;
    t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
    const d = Math.hypot(target.x - t.x, target.z - t.z);
    const sum = (t.aimSum ?? 0) + hitChance(d, s.range);
    const lands = sum >= 1 - 1e-9;
    t.aimSum = lands ? sum - 1 : sum;
    let struck: Enemy | null = lands ? target : null;
    if (!lands) {
      t.misses = (t.misses ?? 0) + 1;
      if (t.misses % 2 === 0) struck = strayVictim(sim, target);
    }
    if (struck) {
      const hover = ENEMIES[struck.kind].hover;
      sim.events.push({ type: 'shoot', tower: t, tx: struck.x, ty: hover, tz: struck.z });
      sim.events.push({ type: 'hit', x: struck.x, y: hover, z: struck.z, kind: t.kind, shield: struck.shield > 0 });
      sim.damage(struck, s.damage, t, false, s.armorPierce ?? 0);
    } else {
      // A clean miss: the tracer runs on past the bug and lands nowhere.
      const k = (d + FLY_ON) / (d || 1);
      sim.events.push({ type: 'shoot', tower: t, tx: t.x + (target.x - t.x) * k, ty: ENEMIES[target.kind].hover, tz: t.z + (target.z - t.z) * k });
    }
  },
};
