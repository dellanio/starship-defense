import type { SiegeSim } from '../src/sim/siege/siege.ts';

/**
 * Bugs and soldiers act on each other with the orders the test gave: the full step would let the squad
 * decide for itself.
 */
export function fight(sim: SiegeSim, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds * 60; i++) {
    for (const e of [...sim.enemies]) {
      if (!e.alive) continue;
      e.attacking = false;
      if (e.kind === 'warden') sim['fly'](e, 1 / 60);
      else sim['march'](e, 1 / 60);
    }
    sim.squad.step(1 / 60);
    each?.();
    sim.events.length = 0;
  }
}
