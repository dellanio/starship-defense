// Role-aware tower choice for the simulated players: what to build next from the arsenal's roles and what the coming waves bring.
import type { CombatSim } from '../src/sim/combat.ts';
import { ENEMIES, TOWERS, type EnemyKind, type Role, type TowerKind } from '../src/sim/config.ts';

const hasRole = (kind: TowerKind, role: Role) => TOWERS[kind].roles.includes(role);
const cost = (kind: TowerKind) => TOWERS[kind].levels[0].cost;
const cheapest = (kinds: TowerKind[]) => [...kinds].sort((a, b) => cost(a) - cost(b))[0];

/** How often each role is built when no rule demands anything: the guns carry the board, the specialists fill in. */
const WEIGHT: Partial<Record<Role, number>> = { core: 4, aoe: 2, antiArmor: 1.5, control: 1 };
/** Roles the kit builds only under a rule of their own (support behind a cluster, economy on breathers: added with those towers). */
const RULED: Role[] = ['economy', 'support', 'detect', 'global'];

export interface Choice { kind: TowerKind; /** A detector the next waves need: built even when the tower cap for this wave is reached. */ urgent: boolean }

/** The bugs of the current wave and the next two, as kinds with counts. */
function ahead(sim: CombatSim): { kind: EnemyKind; count: number }[] {
  const list: { kind: EnemyKind; count: number }[] = [];
  for (let i = Math.max(0, sim.wave - 1); i <= Math.min(sim.totalWaves - 1, sim.wave + 1); i++) list.push(...sim.preview(i));
  return list;
}

/** The next tower the kit wants, or null when nothing in the arsenal is worth building. */
export function pickKind(sim: CombatSim): Choice | null {
  const arsenal = (sim.arsenal as TowerKind[]).filter((k) => sim.canUse(k));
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
