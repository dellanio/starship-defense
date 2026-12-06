// Simulated players for balancing, driven only through the public simulation API.
import { TOWERS, type Difficulty, type TowerKind } from '../src/sim/config.ts';
import type { LaneMap } from '../src/sim/laneMap.ts';
import { FREE_LANE_STAGE, type LaneStage } from '../src/sim/stage.ts';
import { Sim } from '../src/sim/sim.ts';
import { pickKind } from './kit.ts';

export interface Profile {
  /** How far down the ranking of tiles a placement may land: 0 is always the best one. */
  spread: number;
  /** Seconds between decisions. */
  think: number;
  /** Purchases attempted per decision. */
  actions: number;
  strike: boolean;
  plan: TowerKind[];
  /** Choose what to build from the arsenal's roles and the coming waves (scripts/kit.ts) instead of cycling `plan`. */
  kit?: boolean;
}

const MIXED: TowerKind[] = ['pulse', 'pulse', 'cryo', 'nova', 'pulse', 'arc', 'rail', 'nova', 'arc', 'rail'];

export const PROFILES = {
  /** Best tiles, instant spending, artillery strikes. */
  expert: { spread: 0, think: 0.5, actions: 1, strike: true, plan: MIXED },
  /** Strong tiles, a couple of seconds behind, uses the strike. */
  good: { spread: 0.15, think: 2, actions: 2, strike: true, plan: MIXED },
  /** Middling tiles, slow to react, forgets the strike. */
  casual: { spread: 0.35, think: 4, actions: 2, strike: false, plan: MIXED },
  /** Places almost anywhere in range and looks up rarely. */
  novice: { spread: 0.55, think: 6, actions: 2, strike: false, plan: MIXED },
  /** Expert habits with a single weapon. */
  oneWeapon: { spread: 0, think: 0.5, actions: 1, strike: false, plan: ['pulse'] },
  /** Never builds. */
  idle: { spread: 0, think: 1, actions: 0, strike: false, plan: MIXED },
  /** The expert's habits with a role-aware choice of towers: it works on any arsenal. */
  kit: { spread: 0, think: 0.5, actions: 1, strike: true, plan: [], kit: true },
  /** The good player's habits, role-aware. */
  kitGood: { spread: 0.15, think: 2, actions: 2, strike: true, plan: [], kit: true },
  /** The casual player's habits, role-aware. */
  kitCasual: { spread: 0.35, think: 4, actions: 2, strike: false, plan: [], kit: true },
} satisfies Record<string, Profile>;

export type ProfileName = keyof typeof PROFILES;

const rankings = new Map<LaneMap, Map<number, [number, number][]>>();
/** Every tile that reaches the lane at this range, longest stretch of lane first. */
function ranked(map: LaneMap, range: number): [number, number][] {
  let byRange = rankings.get(map);
  if (!byRange) { byRange = new Map(); rankings.set(map, byRange); }
  let list = byRange.get(range);
  if (!list) {
    const scored: [number, number, number][] = [];
    const PATH = map.path;
    for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
      const covered = PATH.reduce((sum, p, i) => sum + (i && Math.hypot(p.x - map.tileX(c), p.z - map.tileZ(r)) <= range ? p.d - PATH[i - 1].d : 0), 0);
      if (covered > 0) scored.push([c, r, covered]);
    }
    list = scored.sort((a, b) => b[2] - a[2]).map(([c, r]) => [c, r]);
    byRange.set(range, list);
  }
  return list;
}

export interface Run {
  won: boolean; wave: number; lives: number; maxLives: number; credits: number; towers: number; kills: number; minutes: number;
  /** Whether the Queen of the last wave died before reaching the base. */
  finalQueen: boolean;
  /** Set only when a Ram was killed (it never leaves: a won phase that brought one always has it); free-play records never carry it. */
  ramKilled?: boolean;
  /** Only the role-aware profiles report these: towers built per kind, and the wave count when each kind was first built (0 = before the first wave). */
  built?: Record<string, number>;
  firstWave?: Record<string, number>;
}

export function play(difficulty: Difficulty, name: ProfileName, seed: number, stage: LaneStage = FREE_LANE_STAGE): Run {
  const profile: Profile = PROFILES[name];
  const sim = new Sim(difficulty, seed, stage);
  // A stage may lock towers away: the bot builds only from what it owns, keeping its order.
  const plan = profile.plan.filter((k) => sim.canUse(k));
  const built_: Record<string, number> = {};
  const firstWave: Record<string, number> = {};
  let state = seed * 7919 + 13;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const every = Math.round(profile.think * 60);
  let built = 0;
  let finalQueen = false;
  let ramKilled = false;
  for (let tick = 1; !sim.over && tick < 60 * 60 * 40; tick++) {
    if (tick === 1 || tick % every === 0) {
      for (let n = 0; n < profile.actions; n++) {
        const choice = profile.kit ? pickKind(sim) : null;
        if (sim.towers.length < Math.min(18, 3 + Math.max(1, sim.wave)) || choice?.urgent) {
          if (profile.kit ? !choice : !plan.length) break;
          const kind = choice ? choice.kind : plan[built % plan.length];
          const open = ranked(sim.map, TOWERS[kind].levels[0].range).filter(([c, r]) => sim.canBuild(c, r));
          const pick = open[Math.floor(random() * profile.spread * open.length)];
          if (pick && sim.place(kind, pick[0], pick[1])) {
            built++;
            built_[kind] = (built_[kind] ?? 0) + 1;
            firstWave[kind] ??= sim.wave;
          }
        } else {
          const next = sim.towers.filter((t) => t.level < 2).sort((a, b) => a.level - b.level || b.kills - a.kills)[0];
          if (next) sim.upgrade(next.id);
        }
      }
    }
    // The Ram stands still while it warns, is stunned or hits the base: that is when a strike lands.
    const ram = sim.enemies.find((e) => e.boss);
    if (profile.strike && sim.strikeEnabled && tick % 30 === 0 && sim.strikeCooldown === 0 && ram && ['warn', 'stun', 'base'].includes(ram.boss!.phase)) {
      sim.strike(ram.x, ram.z);
    } else if (profile.strike && sim.strikeEnabled && tick % 30 === 0 && sim.strikeCooldown === 0 && sim.enemies.length >= 8) {
      const lead = [...sim.enemies].sort((a, b) => b.dist - a.dist)[3];
      sim.strike(lead.x, lead.z);
    }
    // Ten seconds to look around before calling the first wave; later waves start on their own.
    if (sim.phase === 'ready' && tick > 600) sim.callWave();
    sim.step(1 / 60);
    if (sim.wave === sim.totalWaves && sim.events.some((e) => e.type === 'kill' && e.kind === 'leviathan')) finalQueen = true;
    if (sim.events.some((e) => e.type === 'kill' && e.kind === 'ram')) ramKilled = true;
    sim.events.length = 0;
  }
  return {
    won: sim.phase === 'won', wave: sim.wave, lives: sim.lives, maxLives: sim.maxLives,
    credits: Math.floor(sim.credits), towers: sim.towers.length, kills: sim.kills, minutes: sim.time / 60, finalQueen,
    ...(ramKilled ? { ramKilled } : {}),
    ...(profile.kit ? { built: built_, firstWave } : {}),
  };
}

export interface Survey {
  /** Share of runs won. */
  wins: number;
  /** Mean share of base integrity left, over the runs won. */
  kept: number;
  /** Wave on which each lost run ended. */
  defeats: number[];
  /** Share of the runs won in which the final Queen was killed. */
  queen: number;
  /** Share of the runs won in which a Ram was killed. */
  ram: number;
}

export function survey(difficulty: Difficulty, name: ProfileName, seeds: number, first = 1, stage: LaneStage = FREE_LANE_STAGE): Survey {
  const runs = Array.from({ length: seeds }, (_, i) => play(difficulty, name, first + i, stage));
  const won = runs.filter((r) => r.won);
  return {
    wins: won.length / runs.length,
    kept: won.length ? won.reduce((sum, r) => sum + r.lives / r.maxLives, 0) / won.length : 0,
    defeats: runs.filter((r) => !r.won).map((r) => r.wave),
    queen: won.length ? won.filter((r) => r.finalQueen).length / won.length : 0,
    ram: won.length ? won.filter((r) => r.ramKilled).length / won.length : 0,
  };
}
