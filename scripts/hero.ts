// How the simulated players use what the campaign gives besides towers: the Commander, the supply crates, Supply and EMP. Public simulation API only.
import type { CombatSim } from '../src/sim/combat.ts';
import { ABILITIES, COMMANDER } from '../src/sim/dynamics.ts';
import { ENEMIES } from '../src/sim/config.ts';

/**
 * One look at the field (twice a second). `placed`: the player also chooses where the Commander stands and where Supply falls; without it (the players
 * whose positions are random) he only walks to crates and presses EMP. The casual players never call this: like the artillery, they forget it.
 */
export function leadSquad(sim: CombatSim, placed: boolean): void {
  const c = sim.commander;
  // Free play has no Commander: its players go on as they were recorded.
  if (!c) return;
  const core = sim.mode === 'siege' ? { x: 0, z: 0 } : null;
  const live = sim.enemies.filter((e) => e.alive);
  const bite = live.reduce((n, e) => n + ENEMIES[e.kind].leak * (e.elite ? 6 : 1), 0);
  if (sim.abilitiesEnabled && sim.empCooldown <= 0) {
    // EMP when a pack is at the door (a siege) or far down the road (a lane), or once the base is in trouble.
    const close = live.filter((e) => (core ? Math.hypot(e.x, e.z) < 5.5 : e.x > 3)).length;
    // A boss winding up, with no artillery to break its blow.
    if (live.some((e) => e.blow?.phase === 'warn') && sim.strikeCooldown > 1) sim.emp();
    else if (close >= 10 || (close >= 4 && sim.lives < sim.maxLives * 0.5)) sim.emp();
  }
  if (c.stance === 'down') return;
  // The gun that most of the swarm is within reach of: he stands behind it, and Supply falls on it.
  let best: { x: number; z: number } | null = null, most = 0;
  for (const t of sim.towers) {
    let n = 0;
    for (const e of live) if (Math.hypot(e.x - t.x, e.z - t.z) <= 3.2) n += ENEMIES[e.kind].leak;
    if (!n) continue;
    // Worth more with other guns beside it: the rally and the crate serve them all.
    n *= 1 + sim.towers.filter((o) => o !== t && Math.hypot(o.x - t.x, o.z - t.z) <= COMMANDER.rally).length * 0.6;
    if (n > most) { most = n; best = t; }
  }
  if (placed && best && sim.abilitiesEnabled && sim.supplyCooldown <= 0 && bite >= 14 && sim.towers.filter((t) => Math.hypot(t.x - best!.x, t.z - best!.z) <= ABILITIES.supply.radius).length >= 2) sim.supply(best.x, best.z);
  if (c.goal) return;
  const crate = sim.crates.find((k) => !k.open && sim.wave >= k.wave && live.filter((e) => Math.hypot(e.x - k.x, e.z - k.z) < 2.2).length < 3 && c.hp > c.maxHp * 0.6);
  if (crate && (crate.kind !== 'repair' || sim.lives < sim.maxLives)) {
    if (Math.hypot(crate.x - c.x, crate.z - c.z) > 0.3) sim.commandTo(crate.x, crate.z);
    return;
  }
  if (!placed || !best) return;
  // Beside the gun, on the side away from the bugs.
  const near = live.reduce((a, b) => (Math.hypot(b.x - best!.x, b.z - best!.z) < Math.hypot(a.x - best!.x, a.z - best!.z) ? b : a));
  const dx = best.x - near.x, dz = best.z - near.z, d = Math.hypot(dx, dz) || 1;
  const spot = { x: best.x + (dx / d) * 0.7, z: best.z + (dz / d) * 0.7 };
  if (Math.hypot(spot.x - c.x, spot.z - c.z) > 1.1) sim.commandTo(spot.x, spot.z);
}
