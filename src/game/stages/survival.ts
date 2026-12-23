import { ENEMIES, type Champion, type EnemyKind, type WaveGroup } from '../../sim/config.ts';
import type { CardId } from '../../sim/cards.ts';
import { SIEGE_ENEMIES, thin, type SiegeGroup } from '../../sim/siege/config.ts';
import { prototypeCandidates, type Cache, type Carry, type LaneStage, type SiegeStage } from '../../sim/stage.ts';
import { benchRanks } from '../../sim/skills.ts';

/**
 * The pressure curve of the whole campaign in one table (docs/superpowers/specs/2026-12-22-revisao-sobrevivencia-design.md). The phase files keep what
 * each wave is made of; this turns those waves into tides: the swarm grows wave by wave and phase by phase, the next wave comes in while the last one is
 * still being fought, the field empties only at the end of a tide (a break, a repair and a card), and every phase has a mini boss, a boss and a new bug.
 */

/** A champion of the phase: which wave closes on it, and its share of that wave's health. `side` or `path` is where it comes in. */
interface Seat extends Champion { wave: number; kind: EnemyKind; share: number }
/** A bug added to the phase from a wave on: `count` at first, `more` for each wave after it. */
interface Newcomer { kind: EnemyKind; from: number; count: number; more: number }
interface Arc {
  /** The waves that end a tide. The field has to be cleared, and the cards are dealt there. */
  tides: number[];
  champions: Seat[];
  newcomers: Newcomer[];
  /** Waves whose last group was an ordinary bug standing in for the boss that `champions` now brings. */
  replaces?: number;
  caches: Cache[];
  /** Extra head count for a phase whose waves are written small. */
  crowd?: number;
}

const mini = (wave: number, kind: EnemyKind, name: string, share = 0.16): Seat => ({ wave, kind, name, rank: 'mini', share });
const boss = (wave: number, kind: EnemyKind, name: string, share = 0.24): Seat => ({ wave, kind, name, rank: 'boss', share });
const bug = (kind: EnemyKind, from: number, count: number, more: number): Newcomer => ({ kind, from, count, more });

export const ARCS: Record<number, Arc> = {
  1: { crowd: 1.25, tides: [2, 4], champions: [mini(4, 'skitter', 'Alpha Scout'), boss(6, 'strider', 'Pack Leader')], newcomers: [], caches: [{ tile: [9, 4], wave: 2, kind: 'credits' }, { tile: [2, 9], wave: 4, kind: 'charge' }] },
  2: { tides: [2, 4], champions: [mini(4, 'strider', 'Alpha Strider'), boss(6, 'spitter', 'Salt Tyrant')], newcomers: [bug('spitter', 3, 3, 1)], caches: [{ tile: [19, 9], wave: 2, kind: 'credits' }, { tile: [5, 5], wave: 4, kind: 'repair' }] },
  3: { tides: [2, 5], champions: [mini(5, 'spitter', 'Alpha Spitter')], newcomers: [bug('spitter', 5, 2, 1)], caches: [{ tile: [9, 5], wave: 3, kind: 'credits' }, { tile: [15, 9], wave: 5, kind: 'charge' }] },
  4: { tides: [2, 5], champions: [mini(5, 'spitter', 'Alpha Spitter'), boss(7, 'bulwark', 'Foreman')], newcomers: [bug('spitter', 4, 3, 1)], replaces: 7, caches: [{ tile: [12, 3], wave: 3, kind: 'credits' }, { tile: [12, 16], wave: 5, kind: 'repair' }] },
  5: { tides: [3, 6], champions: [mini(5, 'bulwark', 'Alpha Bulwark'), boss(8, 'bloater', 'Matriarch')], newcomers: [bug('bloater', 3, 2, 1), bug('spitter', 6, 3, 1)], replaces: 8, caches: [{ tile: [8, 2], wave: 3, kind: 'credits' }, { tile: [9, 6], wave: 6, kind: 'charge' }] },
  6: { tides: [2, 5], champions: [mini(5, 'bloater', 'Alpha Broodsac'), boss(7, 'burrower', 'Tunneler')], newcomers: [bug('bloater', 4, 2, 1)], caches: [{ tile: [15, 14], wave: 2, kind: 'credits' }, { tile: [19, 9], wave: 5, kind: 'repair' }] },
  7: { tides: [3, 6], champions: [mini(5, 'burrower', 'Alpha Burrower'), boss(8, 'warden', 'Stormwing', 0.16)], newcomers: [bug('spitter', 5, 3, 1)], caches: [{ tile: [3, 4], wave: 3, kind: 'credits' }, { tile: [16, 6], wave: 6, kind: 'charge' }] },
  8: { tides: [3, 6], champions: [mini(5, 'warden', 'Alpha Flyer', 0.1), boss(8, 'stalker', 'Reaper')], newcomers: [bug('spitter', 5, 3, 1), bug('bloater', 6, 2, 1)], replaces: 8, caches: [{ tile: [12, 2], wave: 2, kind: 'credits' }, { tile: [19, 9], wave: 4, kind: 'repair' }, { tile: [5, 9], wave: 6, kind: 'charge' }] },
  9: { crowd: 1.35, tides: [2, 4], champions: [mini(4, 'stalker', 'Alpha Stalker'), boss(6, 'ram', 'Furnace Ram')], newcomers: [bug('mender', 2, 2, 1), bug('bloater', 5, 3, 1)], caches: [{ tile: [3, 3], wave: 2, kind: 'credits' }, { tile: [14, 6], wave: 4, kind: 'charge' }] },
  10: {
    tides: [3, 6], champions: [mini(3, 'bulwark', 'Foreman'), mini(5, 'stalker', 'Reaper'), mini(7, 'bloater', 'Matriarch', 0.24)],
    newcomers: [bug('howler', 2, 2, 1), bug('mender', 5, 2, 1), bug('bloater', 6, 2, 1)],
    caches: [{ tile: [12, 2], wave: 2, kind: 'credits' }, { tile: [19, 9], wave: 4, kind: 'repair' }, { tile: [12, 16], wave: 6, kind: 'charge' }],
  },
};

/** How many times the head count grows: from the first wave of the phase to its last, more in each phase. The Queen's wave is the largest of the game. */
export function swellFor(phase: number, waves: number): number[] {
  const from = 1.15 + 0.03 * (phase - 1), to = from * (1.4 + 0.015 * (phase - 1));
  return Array.from({ length: waves }, (_, i) => Math.round((from + ((to - from) * i) / Math.max(1, waves - 1)) * 100) / 100);
}

/**
 * How the pay of a phase climbs, wave by wave, to between 1.75 (phase 1) and 3 times (phase 10): enough for the first guns to reach Mk III and, in the last phases, to earn
 * veteran ranks, instead of a field full of Mk I guns at the end. The bugs harden with it (`HARDEN`), so a player who leaves the credits unspent falls behind.
 */
export function payFor(phase: number, waves: number): number[] {
  const top = 1.6 + 0.14 * phase;
  return Array.from({ length: waves }, (_, i) => Math.round((1 + ((top - 1) * i) / Math.max(1, waves - 1)) * 100) / 100);
}
/** The bugs' health grows with the pay to this power. */
const HARDEN = 0.6;

/** Seconds between the last bug of a wave and the next wave of the same tide: shorter with every phase. */
export const pressFor = (phase: number): number => Math.max(2.5, 8 - 0.6 * (phase - 1));

type Group = WaveGroup & Partial<SiegeGroup>;
/** The health a group brings before the wave's own factor. */
const weight = (g: Group, siege: boolean, swell: number): number => g.count * ENEMIES[g.kind].hp * (siege ? SIEGE_ENEMIES[g.kind].hp : 1) * g.hpScale * (g.kind === 'ram' || g.kind === 'leviathan' ? 1 : thin.hp(swell));

/** In a siege every tide leans on one side of the wall: this much more comes from there, and as much less from the others. */
const LEAN = 1.9;

/** Moves bugs of each wave towards the side its tide leans on, keeping the wave as heavy as it was. The side changes with every tide. */
function lean(waves: SiegeGroup[][], tides: readonly number[], sides: SiegeStage['burrows']): void {
  let tide = 0;
  waves.forEach((groups, i) => {
    const plain = groups.filter((g) => !g.elite && g.kind !== 'leviathan' && g.kind !== 'ram');
    const heads = (list: SiegeGroup[]) => list.reduce((n, g) => n + g.count * ENEMIES[g.kind].hp * SIEGE_ENEMIES[g.kind].hp * g.hpScale, 0);
    // The tide's side, or the next one round that this wave comes from at all.
    const side = sides.map((_, k) => sides[(tide + k) % sides.length]).find((s) => plain.some((g) => g.side === s));
    const front = plain.filter((g) => g.side === side), rest = plain.filter((g) => g.side !== side);
    const f = heads(front), r = heads(rest);
    if (f > 0 && r > 0) {
      const more = Math.min(LEAN, 1 + (r * 0.55) / f), less = (f + r - f * more) / r;
      for (const g of front) { g.count = Math.max(1, Math.round(g.count * more)); g.gap /= more; }
      for (const g of rest) { g.count = Math.max(1, Math.round(g.count * less)); g.gap /= less; }
    }
    if (tides.includes(i + 1)) tide += 1;
  });
}

/** The arc of a phase laid over its stage. */
export function survive<S extends LaneStage | SiegeStage>(phase: number, stage: S): S {
  const arc = ARCS[phase];
  const siege = 'burrows' in stage;
  const sides = siege ? (stage as SiegeStage).burrows : [];
  const grown = swellFor(phase, stage.waves.length).map((s) => Math.round(s * (arc.crowd ?? 1) * 100) / 100);
  const air = (stage.waves as Group[][]).flat().find((g) => g.kind === 'warden')?.path;
  /** Where the i-th addition of a wave comes in: round the burrows in a siege, on the road in a lane (a flyer by its own route). */
  const entry = (i: number, kind: EnemyKind): Partial<Group> => (siege ? { side: sides[i % sides.length] } : kind === 'warden' && air ? { path: air } : {});
  const waves = (stage.waves as Group[][]).map((groups, i) => {
    const wave = i + 1, s = grown[i];
    const own = arc.replaces === wave ? groups.slice(0, -1) : groups;
    const out: Group[] = own.map((g) => (g.kind === 'ram' || g.kind === 'leviathan' ? { ...g } : { ...g, count: Math.round(g.count * s), gap: g.gap / s }));
    const total = () => out.reduce((sum, g) => sum + weight(g, siege, s), 0);
    const mean = groups[0].hpScale;
    for (const [k, n] of arc.newcomers.entries()) {
      if (wave < n.from) continue;
      out.push({ kind: n.kind, count: n.count + n.more * (wave - n.from), gap: 1.6 / s, delay: 5 + k * 3, hpScale: mean, ...entry(wave + k, n.kind) } as Group);
    }
    for (const c of arc.champions) {
      if (c.wave !== wave) continue;
      const hp = (total() * c.share) / (ENEMIES[c.kind].hp * (siege ? SIEGE_ENEMIES[c.kind].hp : 1));
      const seat = { kind: c.kind, count: 1, gap: 1, delay: c.rank === 'boss' ? 14 : 9, hpScale: Math.round(hp * 100) / 100, elite: { rank: c.rank, name: c.name }, ...entry(wave, c.kind) } as Group;
      // The Queen stays the last thing out of the nest.
      if (out.at(-1)?.kind === 'leviathan' || out.at(-1)?.kind === 'ram') out.splice(-1, 0, seat); else out.push(seat);
    }
    return out;
  });
  const pay = payFor(phase, stage.waves.length);
  waves.forEach((groups, i) => { for (const g of groups) g.hpScale = Math.round(g.hpScale * pay[i] ** HARDEN * 1000) / 1000; });
  if (siege) lean(waves as SiegeGroup[][], arc.tides, sides);
  const base = siege ? (stage as SiegeStage).swell : undefined;
  return {
    ...stage,
    waves,
    swell: grown.map((s, i) => s * (base?.[i] ?? 1)),
    press: stage.waves.map((_, i) => (arc.tides.includes(i + 1) || i === stage.waves.length - 1 ? 0 : pressFor(phase))),
    pay,
    caches: arc.caches,
    cards: { prototypes: prototypeCandidates(phase), ...stage.cards, after: arc.tides },
    // The risk is offered where there is time to read it: in the break before a tide.
    dynamics: { ...stage.dynamics!, commander: true, rifle: true, veterans: true, lastStand: true, ...(phase >= 3 ? { mutators: [arc.tides[0] + 1, arc.tides[1] + 1] as [number, number] } : {}) },
  };
}

/** Credits taken from a won approach into the phase: up to this, by the share of integrity kept. */
export const carryCredits = (phase: number, kept: number): number => Math.round((40 + 10 * phase) * Math.max(0, Math.min(1, kept)));

/** Skill points a player who came here in order is taken to hold: two for each phase before (a silver medal, or a bronze and a challenge). */
export const benchPoints = (phase: number): number => 2 * (phase - 1);

/** What such a player brings to the main sector: the balance of every phase is measured with this. */
export const benchCarry = (phase: number, cards: readonly CardId[] = []): Carry => ({ skills: benchRanks(benchPoints(phase)), credits: carryCredits(phase, 0.7), cards });
