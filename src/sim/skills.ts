import type { BaseMods, EconomyMods, TowerMods } from './cards.ts';

/**
 * The Commander's skills: what the player keeps from one phase to the next. Points come from the medals and challenges already in the save
 * (src/game/campaign.ts skillPoints), ranks are bought here and can be handed back at any time. There are fewer points than ranks, so a player
 * picks a way to fight. Free play never uses them. Every number is a fraction added per rank unless it says otherwise.
 */
export type SkillId =
  | 'gunnery' | 'loaders' | 'penetrators' | 'optics'
  | 'stores' | 'salvage' | 'workshop' | 'plating'
  | 'rifleman' | 'voice' | 'uplink' | 'resolve';
export type SkillBranch = 'assault' | 'engineering' | 'command';
export type SkillRanks = Partial<Record<SkillId, number>>;

/** What a rank does to the Commander himself, his abilities and the Last Stand. */
export interface HeroMods { hp?: number; rifle?: number; rally?: number; rallyRate?: number; recharge?: number; stand?: number; standHeal?: number }

export interface SkillDef {
  id: SkillId; name: string; branch: SkillBranch; text: string;
  tower?: TowerMods; economy?: EconomyMods; base?: BaseMods; hero?: HeroMods;
}

export const SKILL_RANKS = 3;
/** Points the next rank costs, by the rank held. */
export const RANK_COST = [1, 2, 3] as const;

export const SKILL_LIST: readonly SkillDef[] = [
  { id: 'gunnery', name: 'Gunnery', branch: 'assault', text: 'Towers deal 4% more damage.', tower: { damage: 0.04, dot: 0.04 } },
  { id: 'loaders', name: 'Fast Loaders', branch: 'assault', text: 'Towers fire 3% faster.', tower: { rate: 0.03 } },
  { id: 'penetrators', name: 'Penetrators', branch: 'assault', text: 'Rounds ignore 6% more armor.', tower: { armorPierce: 0.06 } },
  { id: 'optics', name: 'Optics', branch: 'assault', text: 'Towers reach 3% farther.', tower: { range: 0.03 } },
  { id: 'stores', name: 'Forward Stores', branch: 'engineering', text: 'Start every sector with 25 more credits.', economy: { credits: 25 } },
  { id: 'salvage', name: 'Salvage', branch: 'engineering', text: 'Kills pay 5% more.', economy: { killCredits: 0.05 } },
  { id: 'workshop', name: 'Workshop', branch: 'engineering', text: 'Upgrades cost 4% less.', economy: { upgradeDiscount: 0.04 } },
  { id: 'plating', name: 'Plating', branch: 'engineering', text: 'Base integrity up; walls cost 8% less.', base: { lives: 1, livesShare: 0.05, wallDiscount: 0.08 } },
  { id: 'rifleman', name: 'Rifleman', branch: 'command', text: 'The Commander has 25% more health and hits 40% harder.', hero: { hp: 0.25, rifle: 0.4 } },
  { id: 'voice', name: 'Command Voice', branch: 'command', text: 'His rally reaches farther and lifts towers 5% more.', hero: { rally: 0.25, rallyRate: 0.05 } },
  { id: 'uplink', name: 'Uplink', branch: 'command', text: 'Strike, Supply and EMP recharge 8% faster.', hero: { recharge: 0.08 } },
  { id: 'resolve', name: 'Resolve', branch: 'command', text: 'The Last Stand lasts 2 seconds longer and repairs part of the base.', hero: { stand: 2, standHeal: 0.06 } },
];
export const SKILLS = Object.fromEntries(SKILL_LIST.map((s) => [s.id, s])) as Record<SkillId, SkillDef>;
export const BRANCHES: readonly SkillBranch[] = ['assault', 'engineering', 'command'];

export const rankOf = (ranks: SkillRanks, id: SkillId): number => Math.max(0, Math.min(SKILL_RANKS, Math.floor(ranks[id] ?? 0)));
export const rankPrice = (rank: number): number => RANK_COST.slice(0, rank).reduce((a, b) => a + b, 0);
export const pointsSpent = (ranks: SkillRanks): number => SKILL_LIST.reduce((sum, s) => sum + rankPrice(rankOf(ranks, s.id)), 0);

/** Buys one rank if the points reach; the ranks after it, or null. */
export function buyRank(ranks: SkillRanks, id: SkillId, points: number): SkillRanks | null {
  const rank = rankOf(ranks, id);
  if (rank >= SKILL_RANKS || pointsSpent(ranks) + RANK_COST[rank] > points) return null;
  return { ...ranks, [id]: rank + 1 };
}

/** The sum of one number over every rank held. */
export function skillSum(ranks: SkillRanks, of: (s: SkillDef) => number | undefined): number {
  let sum = 0;
  for (const s of SKILL_LIST) { const rank = rankOf(ranks, s.id); if (rank) sum += (of(s) ?? 0) * rank; }
  return sum;
}

/** The tower modifiers of every rank held, or null with none. */
export function skillMods(ranks: SkillRanks): TowerMods | null {
  const out: TowerMods = {};
  for (const key of ['damage', 'dot', 'rate', 'armorPierce', 'range'] as const) { const v = skillSum(ranks, (s) => s.tower?.[key]); if (v) out[key] = v; }
  return Object.keys(out).length ? out : null;
}

/** The ranks a player of this many points is assumed to hold when a phase is measured: a little of every branch, the guns first. */
const BENCH_ORDER: SkillId[] = ['gunnery', 'stores', 'loaders', 'salvage', 'rifleman', 'gunnery', 'loaders', 'workshop', 'voice', 'plating', 'optics', 'uplink'];
export function benchRanks(points: number): SkillRanks {
  let ranks: SkillRanks = {};
  for (const id of BENCH_ORDER) { const next = buyRank(ranks, id, points); if (next) ranks = next; }
  return ranks;
}
