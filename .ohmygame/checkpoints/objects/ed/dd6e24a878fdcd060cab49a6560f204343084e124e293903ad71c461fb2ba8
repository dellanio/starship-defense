// Role-aware tower choice for the simulated players: what to build next from the arsenal's roles and what the coming waves bring.
import type { CombatSim } from '../src/sim/combat.ts';
import { ENEMIES, TOWERS, type EnemyKind, type Role, type TowerKind } from '../src/sim/config.ts';
import { CARDS, type CardId, type Family, type Rarity } from '../src/sim/cards.ts';

const hasRole = (kind: TowerKind, role: Role) => TOWERS[kind].roles.includes(role);
const cost = (kind: TowerKind) => TOWERS[kind].levels[0].cost;
const cheapest = (kinds: TowerKind[]) => [...kinds].sort((a, b) => cost(a) - cost(b))[0];

/** How often each role is built when no rule demands anything: the guns carry the board, the specialists fill in. */
const WEIGHT: Partial<Record<Role, number>> = { core: 4, aoe: 2, antiArmor: 1.5, control: 1 };
/** Roles the kit builds only under a rule of their own (support behind a cluster, economy on breathers: added with those towers). */
const RULED: Role[] = ['economy', 'support', 'detect', 'global'];

/**
 * What an economy rule wants next. `breather`: the extractors are bought and upgraded only while the wave being fought (or about to be) is
 * a breather. `always`: at the first chance, before any gun. The order is the same: the first extractor, its second level, the second
 * extractor, then the rest of the levels. In `breather` mode, while the next step is out of reach the credits are held ('save') so the guns do not
 * eat them; the `always` player buys the step the moment it can pay for it and otherwise plays on like the plain kit.
 */
export type EconomyMode = 'breather' | 'always';

/** Towers that fight: the line the bots keep growing wave by wave (economy towers do not count toward it). */
export const guns = (sim: CombatSim) => sim.towers.filter((t) => !hasRole(t.kind, 'economy'));
/** How many guns the bots want standing in the wave being fought, or the next one to come. */
export const gunLine = (sim: CombatSim) => Math.min(18, 3 + Math.max(1, sim.wave));
export type EconomyMove = { buy: TowerKind } | { upgrade: number } | 'save' | null;

export function economyMove(sim: CombatSim, mode: EconomyMode, breather: boolean): EconomyMove {
  // The patient player invests only the surplus: a breather is on, and the gun line stands but for the wave's newest gun, whose place the extractor takes.
  if (mode === 'breather' && (!breather || guns(sim).length < gunLine(sim) - 1)) return null;
  // Even the rusher opens with the two core guns the kit builds first: it is greedy, not blind.
  if (mode === 'always' && guns(sim).length < 2) return null;
  const kinds = (sim.arsenal as TowerKind[]).filter((k) => sim.canUse(k) && hasRole(k, 'economy'));
  if (!kinds.length) return null;
  const kind = kinds[0];
  const mine = sim.towers.filter((t) => t.kind === kind);
  // The first rung that is not climbed yet: no tower, a level-1 tower, a free slot, then any tower below level 3.
  let move: EconomyMove;
  let price: number;
  const low = mine.find((t) => t.level === 0);
  if (!mine.length) { move = { buy: kind }; price = cost(kind); }
  else if (low && mine.length === 1) { move = { upgrade: low.id }; price = sim.upgradeCost(low) ?? Infinity; }
  else if (!sim.atLimit(kind)) { move = { buy: kind }; price = cost(kind); }
  else {
    const next = mine.filter((t) => t.level < 2).sort((a, b) => a.level - b.level || a.id - b.id)[0];
    if (!next) return null;
    move = { upgrade: next.id }; price = sim.upgradeCost(next) ?? Infinity;
  }
  // Waiting for the money is only done by a player who plans around breathers; the one that rushes spends what it has and carries on.
  return sim.credits >= price ? move : mode === 'breather' ? 'save' : null;
}

export interface Choice { kind: TowerKind; /** A detector the next waves need: built even when the tower cap for this wave is reached. */ urgent: boolean }

/** The bugs of the current wave and the next two, as kinds with counts. */
function ahead(sim: CombatSim): { kind: EnemyKind; count: number }[] {
  const list: { kind: EnemyKind; count: number }[] = [];
  for (let i = Math.max(0, sim.wave - 1); i <= Math.min(sim.totalWaves - 1, sim.wave + 1); i++) list.push(...sim.preview(i));
  return list;
}

/** The next tower the kit wants, or null when nothing in the arsenal is worth building. */
export function pickKind(sim: CombatSim): Choice | null {
  // A tower lent by Prototype Clearance joins the buy list for the phase.
  const arsenal = [...sim.arsenal, ...sim.prototypes.filter((k) => !sim.arsenal.includes(k))].filter((k) => sim.canUse(k));
  if (!arsenal.length) return null;
  const owned = (pred: (k: TowerKind) => boolean) => sim.towers.filter((t) => pred(t.kind)).length;
  const kindsWith = (role: Role) => arsenal.filter((k) => hasRole(k, role));
  const coming = ahead(sim);

  // 1. Two core guns first.
  const core = kindsWith('core');
  if (core.length && owned((k) => hasRole(k, 'core')) < 2) return { kind: cheapest(core), urgent: false };

  // 2. A detector before hidden bugs arrive.
  const detect = kindsWith('detect');
  const hidden = coming.some((g) => ENEMIES[g.kind].camo || ENEMIES[g.kind].burrow);
  if (hidden && detect.length && owned((k) => hasRole(k, 'detect')) === 0) return { kind: cheapest(detect), urgent: true };

  // 3. One control tower once a small line stands.
  const control = kindsWith('control');
  if (control.length && sim.towers.length >= 3 && owned((k) => hasRole(k, 'control')) === 0) return { kind: cheapest(control), urgent: false };

  // 3b. One support tower once four guns stand: it lifts the towers around it (the general upgrades take it to thermal vision and beyond).
  const support = kindsWith('support');
  if (support.length && sim.towers.filter((t) => !hasRole(t.kind, 'economy') && !hasRole(t.kind, 'support')).length >= 4 && owned((k) => hasRole(k, 'support')) === 0) return { kind: cheapest(support), urgent: false };

  // 4. An armor answer when armored bugs are a quarter of what is coming.
  const weigh = (g: { kind: EnemyKind; count: number }) => g.count * (ENEMIES[g.kind].hp * (1 + 0.06 * ENEMIES[g.kind].armor) + ENEMIES[g.kind].shield);
  const total = coming.reduce((sum, g) => sum + weigh(g), 0) || 1;
  const armored = coming.filter((g) => ENEMIES[g.kind].armor >= 5).reduce((sum, g) => sum + weigh(g), 0) / total;
  const anti = kindsWith('antiArmor');
  if (armored >= 0.25 && anti.length && owned((k) => hasRole(k, 'antiArmor')) === 0) return { kind: cheapest(anti), urgent: false };

  // 5. Area damage when the swarm is most of the bugs.
  const bugs = coming.reduce((sum, g) => sum + g.count, 0) || 1;
  const swarm = coming.filter((g) => ENEMIES[g.kind].hp <= 50).reduce((sum, g) => sum + g.count, 0) / bugs;
  const aoe = kindsWith('aoe');
  const coreOwned = owned((k) => hasRole(k, 'core'));
  if (swarm >= 0.6 && aoe.length && owned((k) => hasRole(k, 'aoe')) < Math.max(1, Math.floor(coreOwned / 2))) return { kind: cheapest(aoe), urgent: false };

  // 6. Otherwise keep the mix: the kind furthest below its weight.
  const open = arsenal.filter((k) => !TOWERS[k].roles.every((r) => RULED.includes(r)));
  if (!open.length) return null;
  const weight = (k: TowerKind) => Math.max(...TOWERS[k].roles.map((r) => WEIGHT[r] ?? 1));
  const score = (k: TowerKind) => (owned((x) => x === k) + 0.5) / weight(k);
  const best = open.reduce((a, b) => (score(b) < score(a) ? b : a));
  return { kind: best, urgent: false };
}

const RARITY_RANK: Record<Rarity, number> = { standard: 0, rare: 1, epic: 2, legendary: 3 };
const FAMILY_RANK: Record<Family, number> = { ballistics: 0, technology: 1, logistics: 2, fortification: 3, command: 4 };

/** The bots' Field Orders pick (spec 5.8): the rarest card; a tie goes ballistics, technology, logistics, fortification; then the first. */
export function pickCard(sim: CombatSim): number {
  const offer = sim.offer ?? [];
  let best = 0;
  for (let i = 1; i < offer.length; i++) {
    const a = CARDS[offer[i].id], b = CARDS[offer[best].id];
    if (RARITY_RANK[a.rarity] > RARITY_RANK[b.rarity] || (RARITY_RANK[a.rarity] === RARITY_RANK[b.rarity] && FAMILY_RANK[a.family] < FAMILY_RANK[b.family])) best = i;
  }
  return best;
}

/**
 * Settles a pending offer for a simulated player: the pick rule, or, when `forced` lists cards, the next of them put in the first slot (the band
 * test forces the weakest and the strongest pair). Returns true when a card was taken.
 */
export function settleOffer(sim: CombatSim, forced?: readonly CardId[]): boolean {
  if (!sim.offer) return false;
  const next = forced?.[sim.cards.length];
  if (next) sim.offer[0] = { id: next };
  return sim.takeCard(next ? 0 : pickCard(sim));
}
