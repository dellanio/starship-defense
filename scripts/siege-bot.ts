// A scripted siege player for tests and tuning, using only the public simulation API.
import { type Difficulty, type TowerKind } from '../src/sim/config.ts';
import type { Side } from '../src/sim/combat.ts';
import { SOLDIER } from '../src/sim/siege/config.ts';
import { START } from '../src/sim/siege/map.ts';
import { SiegeSim } from '../src/sim/siege/siege.ts';
import { FREE_SIEGE_STAGE, type SiegeStage } from '../src/sim/stage.ts';
import { guns, pickKind, settleOffer } from './kit.ts';
import type { CardId } from '../src/sim/cards.ts';

/** How well the `defence` plan is played, after the profiles of the lane bots. */
export const SIEGE_SKILLS = {
  /** Always the best spot, spends at once, artillery the moment it is ready. */
  expert: { spread: 0, think: 0.5, actions: 1, strike: true },
  /** Strong spots, a couple of seconds behind. */
  good: { spread: 0.15, think: 2, actions: 2, strike: true },
  /** Middling spots, slow to react, forgets the artillery. */
  casual: { spread: 0.35, think: 4, actions: 2, strike: false },
};
export type SiegeSkill = keyof typeof SIEGE_SKILLS;

/** `soldiers`: no towers, as many men as the credits allow, walls and artillery. `kit`: the `defence` plan with the towers picked by role (scripts/kit.ts) instead of cycling a list. */
export type SiegePlan = 'idle' | 'walls' | 'soldiers' | 'defence' | 'kit';

/** Tower positions inside the wall, taking turns between the four sides. */
const SPOTS: [number, number][] = [
  [12, 5], [16, 9], [12, 13], [8, 9], [9, 6], [15, 6], [15, 12], [9, 12], [10, 5], [16, 7], [14, 13], [8, 11],
  [14, 5], [16, 11], [10, 13], [8, 7], [11, 6], [13, 12], [10, 9], [14, 9],
];
const KINDS: TowerKind[] = ['pulse', 'pulse', 'pulse', 'pulse', 'nova', 'nova', 'cryo', 'arc', 'pulse', 'rail', 'arc', 'nova', 'pulse', 'cryo', 'arc', 'rail'];

const sideOf = ([col, row]: [number, number]): Side => (row <= 6 ? 'N' : row >= 12 ? 'S' : col < 12 ? 'W' : 'E');

/** The free spot on the side with the most bugs announced per tower already standing there, or one near the top. */
function choose(sim: SiegeSim, slip: number): [number, number] | undefined {
  const coming = sim.preview(Math.min(sim.canCallWave ? sim.wave : sim.wave - 1, sim.totalWaves - 1));
  const need = (side: Side) => {
    const bugs = coming.reduce((n, p) => n + (p.side === side ? p.count : 0), 0);
    return (bugs + 2) / (1 + sim.towers.filter((t) => sideOf([t.col, t.row]) === side).length);
  };
  const ranked = SPOTS.filter(([c, r]) => !sim.towerAt(c, r)).sort((a, b) => need(sideOf(b)) - need(sideOf(a)));
  return ranked[Math.floor(slip * ranked.length)];
}

export interface SiegeRun {
  won: boolean; wave: number; lives: number; maxLives: number; towers: number; walls: number; kills: number; minutes: number; peak: number;
  soldiers: number; soldiersLost: number;
  /** The `kit` plan only: towers built per kind. */
  built?: Record<string, number>;
  /** The `kit` plan only: bugs killed by the towers still standing at the end, per kind (a tower lost on the way takes its count with it). */
  killsBy?: Record<string, number>;
}

export function playSiege(
  difficulty: Difficulty, plan: SiegePlan, seed: number,
  { hire = true, free = true, skill = 'expert' as SiegeSkill, stage = FREE_SIEGE_STAGE as SiegeStage, cards = undefined as readonly CardId[] | undefined } = {},
): SiegeRun {
  const how = SIEGE_SKILLS[skill];
  const every = Math.round(how.think * 60);
  let state = seed * 7919 + 13;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const sim = new SiegeSim(difficulty, seed, stage);
  // A stage may lock towers away: the bot builds only from what it owns, keeping its order.
  let kinds = KINDS.filter((k) => sim.canUse(k));
  if (!free) sim.squad.soldiers.length = 0;
  let built = 0, peak = 0, lost = 0;
  const built_: Record<string, number> = {};
  const defence = plan === 'defence' || plan === 'kit';
  for (let tick = 1; !sim.over && tick < 60 * 60 * 60; tick++) {
    if (plan !== 'idle' && tick % every === 1) {
      if (sim.canRepair) sim.repairAll();
      if (plan === 'soldiers' && hire) sim.hireSoldier();
      if (defence) {
        for (let n = 0; n < how.actions; n++) {
          const spot = choose(sim, how.spread ? random() * how.spread : 0);
          // The kit plan builds what its roles ask for, and a detector it needs is built past the tower cap of the wave.
          const choice = plan === 'kit' ? pickKind(sim) : null;
          const line = plan === 'kit' ? guns(sim) : sim.towers;
          const open = !!spot && (line.length < Math.min(SPOTS.length, 5 + sim.wave * 2) || !!choice?.urgent);
          if (open) {
            const kind = plan === 'kit' ? choice?.kind : kinds[built % kinds.length];
            if (kind && sim.place(kind, spot[0], spot[1])) { built++; built_[kind] = (built_[kind] ?? 0) + 1; }
          } else {
            const next = line.filter((t) => t.level < 2).sort((a, b) => a.level - b.level || b.kills - a.kills)[0];
            if (next) sim.upgrade(next.id);
          }
        }
        // Men come out of what is left once a first line of towers stands.
        if (hire && sim.towers.length >= 6 && sim.credits >= SOLDIER.cost) sim.hireSoldier();
      }
      // Reinforce the weak pieces, gates first, with whatever is left over.
      if (sim.canRepair && (!defence || sim.credits > 120)) {
        const weak = START.filter((s) => sim.structureAt(s.col, s.row)?.starting).sort((a, b) => (a.kind === 'gate' ? 0 : 1) - (b.kind === 'gate' ? 0 : 1))[0];
        if (weak) sim.placeWall(weak.col, weak.row);
      }
    }
    const aims = sim.strikeEnabled && (plan === 'soldiers' || (defence && how.strike));
    if (aims && tick % Math.max(30, every) === 0 && sim.strikeCooldown === 0 && sim.enemies.length) {
      // The artillery goes on whatever is biting the base; otherwise on the front of a big pack.
      const near = [...sim.enemies].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
      const target = near[0].attacking && Math.hypot(near[0].x, near[0].z) < 2.6 ? near[0] : near.length >= 10 ? near[4] : null;
      if (target) sim.strike(target.x, target.z);
    }
    // Ten seconds to prepare before the first wave; later ones start on their own.
    if (sim.phase === 'ready' && tick > 600) sim.callWave();
    // A Field Orders offer is settled at once; a lent tower joins the build cycle where it stands in it.
    if (settleOffer(sim, cards)) kinds = KINDS.filter((k) => sim.canUse(k));
    sim.step(1 / 60);
    peak = Math.max(peak, sim.enemies.length);
    for (const e of sim.events) if (e.type === 'soldier' && e.op === 'down') lost++;
    sim.events.length = 0;
  }
  return {
    won: sim.phase === 'won', wave: sim.wave, lives: sim.lives, maxLives: sim.maxLives, towers: sim.towers.length,
    walls: sim.structures.filter((s) => s.kind !== 'tower').length, kills: sim.kills, minutes: sim.time / 60, peak,
    soldiers: sim.squad.soldiers.length, soldiersLost: lost,
    ...(plan === 'kit' ? { built: built_, killsBy: sim.towers.reduce<Record<string, number>>((by, t) => { by[t.kind] = (by[t.kind] ?? 0) + t.kills; return by; }, {}) } : {}),
  };
}
