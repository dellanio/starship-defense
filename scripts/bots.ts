// Simulated players for balancing, driven only through the public simulation API.
import { TOWERS, type Difficulty, type TowerKind } from '../src/sim/config.ts';
import { ARCING, TERRAIN } from '../src/sim/dynamics.ts';
import { pressureIndex } from '../src/sim/economics.ts';
import type { LaneMap } from '../src/sim/laneMap.ts';
import { FREE_LANE_STAGE, type Carry, type LaneStage } from '../src/sim/stage.ts';
import { Sim } from '../src/sim/sim.ts';
import { economyMove, gunLine, guns, pickKind, settleOffer, type EconomyMode } from './kit.ts';
import { leadSquad } from './hero.ts';
import type { CardId } from '../src/sim/cards.ts';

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
  /** A greed rule for the economy towers (scripts/kit.ts economyMove); the plain kit profiles never build them. */
  economy?: EconomyMode;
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
  /** The expert's purchases on pads picked at random: what the same guns are worth when the position is not chosen. */
  scatter: { spread: 1, think: 0.5, actions: 1, strike: true, plan: MIXED },
  /** The same with the role-aware choice of towers. */
  kitScatter: { spread: 1, think: 0.5, actions: 1, strike: true, plan: [], kit: true },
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
  /** The expert kit that also buys and upgrades the economy towers, only while a breather is being fought or is next. */
  greedyBreather: { spread: 0, think: 0.5, actions: 1, strike: true, plan: [], kit: true, economy: 'breather' },
  /** The expert kit that buys and upgrades the economy towers at the first chance, before any gun. */
  greedyAlways: { spread: 0, think: 0.5, actions: 1, strike: true, plan: [], kit: true, economy: 'always' },
} satisfies Record<string, Profile>;

export type ProfileName = keyof typeof PROFILES;

/** What a pad within a vent's reach is worth to the bots, as a share of the road it covers. */
const VENT_WORTH = 0.6;
const rankings = new Map<LaneMap, Map<number, [number, number][]>>();
/** The reach of a gun of this range on this tile: high ground adds its share. */
const reachAt = (map: LaneMap, col: number, row: number, range: number) => (map.tileType(col, row) === 'high' ? range * (1 + TERRAIN.highRange) : range);

/**
 * Every tile that reaches the lane at this range, longest stretch of lane first. A `direct` gun counts only the road it has a line of fire to
 * (LaneMap.sees: all of it where the stage has no walls).
 */
function ranked(map: LaneMap, range: number, direct = true): [number, number][] {
  let byRange = rankings.get(map);
  if (!byRange) { byRange = new Map(); rankings.set(map, byRange); }
  const slot = direct ? range : -range;
  let list = byRange.get(slot);
  if (!list) {
    const scored: [number, number, number][] = [];
    // Every road a bug may walk counts, whole (the stretch two roads share counts once per road); with one trail this is the main path alone, as always.
    for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
      const reach = reachAt(map, c, r, range);
      const covered = map.routes.reduce((all, { path: PATH }) => all + PATH.reduce((sum, p, i) => sum + (i && Math.hypot(p.x - map.tileX(c), p.z - map.tileZ(r)) <= reach && (!direct || map.sees(c, r, p.x, p.z)) && !map.covered(p.x, p.z) ? p.d - PATH[i - 1].d : 0), 0), 0);
      // A pad beside a lava vent is shut down one wave in a few: worth less than its view of the road says.
      const burns = map.vents.some((_, v) => map.nearVent(v, map.tileX(c), map.tileZ(r)));
      if (covered > 0) scored.push([c, r, burns ? covered * VENT_WORTH : covered]);
    }
    list = scored.sort((a, b) => b[2] - a[2]).map(([c, r]) => [c, r]);
    byRange.set(slot, list);
  }
  return list;
}

/** How a tower class wants its pad chosen beyond plain coverage (notes B0). Kinds not listed use the coverage rank, exactly as the legacy bots always did. */
export const PLACEMENT: Partial<Record<TowerKind, 'bendInterior' | 'straightAligned' | 'anywhere'>> = { flak: 'bendInterior', disc: 'straightAligned', vulcan: 'straightAligned', incin: 'bendInterior', drone: 'anywhere', gunship: 'anywhere' };

/** Heading of the path between two consecutive points. */
const heading = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(b.z - a.z, b.x - a.x);
const wrap = (angle: number) => Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));

/**
 * The stretch of lane a pad covers at this range, as indices into the path; with the heading change from its first point to its last.
 * Exported for the tests of the two heuristics below.
 */
export function stretch(map: LaneMap, col: number, row: number, range: number, path = map.path): { length: number; turn: number } {
  const x = map.tileX(col), z = map.tileZ(row);
  const reach = reachAt(map, col, row, range);
  let length = 0, first = -1, last = -1;
  for (let i = 1; i < path.length; i++) {
    if (Math.hypot(path[i].x - x, path[i].z - z) > reach || !map.sees(col, row, path[i].x, path[i].z) || map.covered(path[i].x, path[i].z)) continue;
    length += path[i].d - path[i - 1].d;
    if (first < 0) first = i;
    last = i;
  }
  return { length, turn: first < 0 || last <= first ? 0 : wrap(heading(path[last - 1], path[last]) - heading(path[first - 1], path[first])) };
}

/**
 * How long a straight run of lane lies along one line through the pad, within range: what a thrown blade or a straight burst can cut
 * through. A run is a stretch of the path that holds its heading; its points count when they are within `LATERAL` of the line the pad
 * makes with that heading (the pad sits at the end of the run, or in line with it past a corner).
 */
const LATERAL = 0.6;
export function aligned(map: LaneMap, col: number, row: number, range: number, path = map.path): number {
  const x = map.tileX(col), z = map.tileZ(row);
  const reach = reachAt(map, col, row, range);
  let best = 0, run = 0, runHeading = 0, start = 1;
  const close = (end: number) => {
    const ux = Math.cos(runHeading), uz = Math.sin(runHeading);
    let along = 0;
    for (let i = start; i <= end; i++) {
      const dx = path[i].x - x, dz = path[i].z - z;
      if (Math.hypot(dx, dz) <= reach && Math.abs(dx * uz - dz * ux) <= LATERAL && map.sees(col, row, path[i].x, path[i].z) && !map.covered(path[i].x, path[i].z)) along += path[i].d - path[i - 1].d;
    }
    best = Math.max(best, along);
  };
  for (let i = 1; i < path.length; i++) {
    const h = heading(path[i - 1], path[i]);
    if (i === start) { runHeading = h; run = 1; continue; }
    if (wrap(h - runHeading) > 0.12) { close(i - 1); start = i; runHeading = h; run = 1; } else run++;
  }
  if (run) close(path.length - 1);
  return best;
}

const placements = new Map<LaneMap, Map<TowerKind, [number, number][]>>();
/** Every pad the tower may stand on in the order its class prefers: plain coverage for the legacy guns, bends for the Flak, straight runs for the Disc. */
export function rankFor(map: LaneMap, kind: TowerKind): [number, number][] {
  const rule = PLACEMENT[kind];
  const first = TOWERS[kind].levels[0];
  // A strip needs no trench-side pad: its plane circles it `orbit` tiles out and shoots `range` round itself, so that is the reach that counts.
  const range = rule === 'anywhere' ? (first.orbit ?? 0) + first.range : first.range;
  if (!rule || rule === 'anywhere') return ranked(map, range, !ARCING.includes(kind));
  let byKind = placements.get(map);
  if (!byKind) { byKind = new Map(); placements.set(map, byKind); }
  let list = byKind.get(kind);
  if (!list) {
    // Summed over every road a bug may walk (the stretch they share counts once per road); with one trail it is the main path alone.
    const score = ([c, r]: [number, number]) => map.routes.reduce((sum, { path }) => {
      const s = stretch(map, c, r, range, path);
      return sum + (rule === 'bendInterior' ? s.length * (1 + Math.min(s.turn, Math.PI / 2) / (Math.PI / 2)) : aligned(map, c, r, range, path) + 0.1 * s.length);
    }, 0);
    list = ranked(map, range).map((t) => [t, score(t)] as const).sort((a, b) => b[1] - a[1]).map(([t]) => t);
    byKind.set(kind, list);
  }
  return list;
}

/** A pad for a tower that never fires: out of the way, where no gun would want the room. */
function idlePad(sim: Sim): [number, number] | null {
  const taken = new Set(ranked(sim.map, 3).slice(0, 80).map(([c, r]) => `${c},${r}`));
  for (let c = 0; c < sim.map.cols; c++) for (let r = 0; r < sim.map.rows; r++) if (!taken.has(`${c},${r}`) && sim.canBuild(c, r)) return [c, r];
  return null;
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
  /** Role-aware profiles only: every credit the run took in (start, kills, clear bonuses, income); nothing is ever sold, so it is what is left plus what stands. */
  earned?: number;
  /** Role-aware profiles only: useful damage dealt by the towers still standing at the end, per kind (rule R2j). */
  dealtBy?: Record<string, number>;
}

export function play(difficulty: Difficulty, name: ProfileName, seed: number, stage: LaneStage = FREE_LANE_STAGE, cards?: readonly CardId[], carry?: Carry): Run {
  const profile: Profile = PROFILES[name];
  const sim = new Sim(difficulty, seed, stage, carry);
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
  const start = sim.credits;
  const breathers = new Map<number, boolean>();
  /** The wave being fought, or the one the break is counting down to, is a breather. */
  const breather = () => {
    // Before the first call the wave to come is number 1; between waves the break counts down to wave + 1; mid-fight it is this wave.
    const wave = sim.phase === 'ready' || Number.isFinite(sim.nextWaveIn) ? sim.wave + 1 : sim.wave;
    if (wave < 1 || wave > sim.totalWaves) return false;
    let is = breathers.get(wave);
    // The stage marks its breathers with a B; a stage with no pattern is read by the rule-3 line instead, opener left out.
    if (is === undefined) { is = stage.pattern ? stage.pattern[wave - 1] === 'B' : wave > 1 && pressureIndex(stage, difficulty, wave) <= 0.65; breathers.set(wave, is); }
    return is;
  };
  for (let tick = 1; !sim.over && tick < 60 * 60 * 40; tick++) {
    if (tick === 1 || tick % every === 0) {
      for (let n = 0; n < profile.actions; n++) {
        // A greed rule comes first: it buys or upgrades its tower, or holds the credits for it so the guns do not spend them.
        const greed = profile.economy ? economyMove(sim, profile.economy, breather()) : null;
        if (greed === 'save') break;
        if (greed && 'buy' in greed) {
          const pad = idlePad(sim);
          if (pad && sim.place(greed.buy, pad[0], pad[1])) { built++; built_[greed.buy] = (built_[greed.buy] ?? 0) + 1; firstWave[greed.buy] ??= sim.wave; }
          continue;
        }
        if (greed) { sim.upgrade(greed.upgrade); continue; }
        const choice = profile.kit ? pickKind(sim) : null;
        // Economy towers do not fight: they neither fill the gun line nor get the general upgrades (their own rule decides those).
        const line = guns(sim);
        if (line.length < gunLine(sim) || choice?.urgent) {
          if (profile.kit ? !choice : !plan.length) break;
          const kind = choice ? choice.kind : plan[built % plan.length];
          const open = rankFor(sim.map, kind).filter(([c, r]) => sim.canBuild(c, r));
          const pick = open[Math.floor(random() * profile.spread * open.length)];
          if (pick && sim.place(kind, pick[0], pick[1])) {
            built++;
            built_[kind] = (built_[kind] ?? 0) + 1;
            firstWave[kind] ??= sim.wave;
          }
        } else {
          const next = line.filter((t) => sim.upgradeCost(t) !== null).sort((a, b) => a.level - b.level || (a.vet ?? 0) - (b.vet ?? 0) || b.kills - a.kills)[0];
          if (next) sim.upgrade(next.id);
        }
      }
    }
    // The Ram stands still while it warns, is stunned or hits the base: that is when a strike lands.
    const ram = sim.enemies.find((e) => e.boss);
    // Any other boss stands still while it winds up, and a strike then breaks its blow.
    const winding = sim.enemies.find((e) => e.blow?.phase === 'warn');
    if (profile.strike && sim.strikeEnabled && tick % 30 === 0 && sim.strikeCooldown === 0 && ram && ['warn', 'stun', 'base'].includes(ram.boss!.phase)) {
      sim.strike(ram.x, ram.z);
    } else if (profile.strike && sim.strikeEnabled && tick % 30 === 0 && sim.strikeCooldown === 0 && winding) {
      sim.strike(winding.x, winding.z);
    } else if (profile.strike && sim.strikeEnabled && tick % 30 === 0 && sim.strikeCooldown === 0 && sim.enemies.length >= 8) {
      const lead = [...sim.enemies].sort((a, b) => b.dist - a.dist)[3];
      sim.strike(lead.x, lead.z);
    }
    if (profile.strike && tick % 30 === 0) leadSquad(sim, profile.spread < 1);
    // Ten seconds to look around before calling the first wave; later waves start on their own.
    if (sim.phase === 'ready' && tick > 600) sim.callWave();
    settleOffer(sim, cards);
    sim.step(1 / 60);
    if (sim.wave === sim.totalWaves && sim.events.some((e) => e.type === 'kill' && e.kind === 'leviathan')) finalQueen = true;
    if (sim.events.some((e) => e.type === 'kill' && e.kind === 'ram')) ramKilled = true;
    sim.events.length = 0;
  }
  return {
    won: sim.phase === 'won', wave: sim.wave, lives: sim.lives, maxLives: sim.maxLives,
    credits: Math.floor(sim.credits), towers: sim.towers.length, kills: sim.kills, minutes: sim.time / 60, finalQueen,
    ...(ramKilled ? { ramKilled } : {}),
    ...(profile.kit ? { built: built_, firstWave, dealtBy: sim.towers.reduce<Record<string, number>>((by, t) => { by[t.kind] = (by[t.kind] ?? 0) + (t.dealt ?? 0); return by; }, {}), earned: Math.floor(sim.credits + sim.towers.reduce((sum, t) => sum + t.spent, 0) - start) } : {}),
  };
}

export interface Survey {
  /** Mean credits taken in per run (role-aware profiles only). */
  earned?: number;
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

export function survey(difficulty: Difficulty, name: ProfileName, seeds: number, first = 1, stage: LaneStage = FREE_LANE_STAGE, cards?: readonly CardId[], carry?: Carry): Survey {
  const runs = Array.from({ length: seeds }, (_, i) => play(difficulty, name, first + i, stage, cards, carry));
  const won = runs.filter((r) => r.won);
  return {
    wins: won.length / runs.length,
    kept: won.length ? won.reduce((sum, r) => sum + r.lives / r.maxLives, 0) / won.length : 0,
    defeats: runs.filter((r) => !r.won).map((r) => r.wave),
    queen: won.length ? won.filter((r) => r.finalQueen).length / won.length : 0,
    ram: won.length ? won.filter((r) => r.ramKilled).length / won.length : 0,
    ...(runs[0]?.earned !== undefined ? { earned: runs.reduce((sum, r) => sum + r.earned!, 0) / runs.length } : {}),
  };
}
