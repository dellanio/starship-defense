import { CLEAR_BONUS, DIFFICULTY, ENEMIES, STRIKE, TOWERS, waveHpScale, type Difficulty, type TowerKind, type TowerLevel } from './config.ts';
import { applyTowerMods, cardSum, stackMods, type CardId } from './cards.ts';
import { laneMapFor } from './laneMap.ts';
import { CLEAR_REWARD, SIEGE_DIFFICULTY, SIEGE_ENEMIES, siegeHpScale, swellHp, swellReward } from './siege/config.ts';
import type { LaneStage, SiegeStage } from './stage.ts';

/**
 * Pure balance arithmetic for the tower program: what a tower is worth per credit against a kind of bug, how much of the lane it
 * covers, and how hard a wave pushes on the credits the player can have by then. Nothing here runs in the game loop: tests, bots
 * and tuning scripts read it. No I/O and no randomness, so the numbers are the same everywhere.
 *
 * Source: docs/superpowers/specs/2026-12-06-torres-advisor-notes.md (B2 saturated model, B3 coverage, A3 pressure index).
 */

export type Mode = 'lane' | 'siege';
export type ArchetypeId = 'swarm' | 'line' | 'armored' | 'shielded' | 'boss' | 'camo' | 'burrow';

/** A kind of bug as the economics sees it: toughness, and how densely a crowd of them packs along the path. */
export interface Archetype {
  id: ArchetypeId;
  hp: number;
  shield: number;
  armor: number;
  /** Mean spacing along the path in tiles: smaller means a denser crowd. */
  sigma: number;
  /** How many of them are close enough together for an area effect to matter. */
  pack: number;
  radius: number;
  camo?: boolean;
  burrow?: boolean;
  boss?: boolean;
}

/** Mid-campaign lane hit point scale (P3 wave 6 Commander is about 2.7, free play wave 6 is 2.35). */
const S = 2.4;
/** Siege: the shared bug health is cut by the bigger swarm and by the swell (wave 6 Commander: x1.6 x1.75 x0.51). */
const SG = 1.6 * 1.75 * 0.51;

export const ARCHETYPES: Record<Mode, Record<ArchetypeId, Archetype>> = {
  lane: {
    swarm: { id: 'swarm', hp: 22 * S, shield: 0, armor: 0, sigma: 0.32, pack: 30, radius: 0.16 },
    line: { id: 'line', hp: 105 * S, shield: 0, armor: 1, sigma: 0.95, pack: 12, radius: 0.32 },
    armored: { id: 'armored', hp: 380 * S, shield: 0, armor: 8, sigma: 1.4, pack: 5, radius: 0.42 },
    shielded: { id: 'shielded', hp: 150 * S, shield: 160 * S, armor: 0, sigma: 1.35, pack: 8, radius: 0.34 },
    boss: { id: 'boss', hp: 3000, shield: 0, armor: 6, sigma: 99, pack: 1, radius: 0.8, boss: true },
    camo: { id: 'camo', hp: 70 * S, shield: 0, armor: 0, sigma: 0.75, pack: 10, radius: 0.26, camo: true },
    burrow: { id: 'burrow', hp: 120 * S, shield: 0, armor: 2, sigma: 1.2, pack: 8, radius: 0.3, burrow: true },
  },
  siege: {
    swarm: { id: 'swarm', hp: 22 * 0.7 * SG, shield: 0, armor: 0, sigma: 0.25, pack: 60, radius: 0.16 },
    line: { id: 'line', hp: 105 * 0.65 * SG, shield: 0, armor: 1, sigma: 0.6, pack: 30, radius: 0.32 },
    armored: { id: 'armored', hp: 380 * 0.65 * SG, shield: 0, armor: 8, sigma: 1.0, pack: 10, radius: 0.42 },
    shielded: { id: 'shielded', hp: 150 * 0.55 * SG, shield: 160 * 0.55 * SG, armor: 0, sigma: 0.9, pack: 15, radius: 0.34 },
    boss: { id: 'boss', hp: 3600 * 0.4 * 1.6 * 2.4, shield: 900, armor: 5, sigma: 99, pack: 1, radius: 0.75, boss: true },
    camo: { id: 'camo', hp: 70 * 0.65 * SG, shield: 0, armor: 0, sigma: 0.5, pack: 20, radius: 0.26, camo: true },
    burrow: { id: 'burrow', hp: 120 * 0.65 * SG, shield: 0, armor: 2, sigma: 0.8, pack: 15, radius: 0.3, burrow: true },
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Damage arithmetic (the game's armor rule: a hit never does less than 20% of its damage)

/** Damage after armor; `pierce` is the share of armor the shot ignores. */
export const armored = (damage: number, armor: number, pierce = 0): number => Math.max(0.2 * damage, damage - armor * (1 - pierce));
/** Damage that counts per hit: overkill on the last hit is wasted. */
const useful = (dmg: number, hp: number): number => (dmg >= hp ? hp : hp / Math.ceil(hp / dmg));

/** Shield first (no armor), then hull: the effective per-hit rate over the whole shield + hull. */
function shieldAdjusted(a: Archetype, perHitHull: number, perHitShield: number): number {
  if (!a.shield) return perHitHull;
  const t = a.shield / perHitShield + a.hp / perHitHull;
  return (a.shield + a.hp) / t;
}

/** How much of the crowd the tower can see: camouflaged and burrowed bugs need a detector (or the area effect gets half). */
export function visibility(a: Archetype, detect: boolean, aoe: boolean, mine = false): number {
  if (a.camo) return detect || mine ? 1 : aoe ? 0.5 : 0;
  if (a.burrow) return detect || mine ? 1 : 0.4;
  return 1;
}

/** Expected useful damage of one hit of raw damage `d` on archetype `a`. */
export function hit(a: Archetype, d: number, pierce = 0, shieldMult = 1, crit = 0, critMult = 1): number {
  const one = (x: number) => shieldAdjusted(a, useful(armored(x, a.armor, pierce), a.hp), Math.min(x * shieldMult, a.shield + a.hp));
  return crit ? (1 - crit) * one(d) + crit * one(d * critMult) : one(d);
}

/** Extra bugs an effect that spans `len` tiles of path reaches, beyond the first. */
export const extra = (a: Archetype, len: number): number => Math.min(a.pack - 1, len / a.sigma);

// ---------------------------------------------------------------------------------------------------------------------
// Per-kind formulas. A new tower adds one entry here with its own task; it reads the level's mechanic parameters.

type Formula = (level: TowerLevel, a: Archetype, mode: Mode) => number;

/**
 * Share of a Flak's rays that cross the trench. The advisor's tables use the bend value in both modes (0.3 straight, 0.45 bend, 0.6 U-bend,
 * 0.75 siege crowd at a wall); the bots' surveys on real stages are what tell the difference.
 */
const FLAK_CROSSING = 0.45;

const DISC_LEG: Record<number, number> = { 3: 1.2, 4: 1.4, 6: 1.6 };

/** Share of the Mortar's shells that land on a moving pack (1.6 s of flight); on armored bugs and bosses, which plod, they all do. */
const MORTAR_ACCURACY = 0.8;

/** The Tesla's chain: a hop reaches 1.7 tiles, each hit is 0.8 of the one before, and a shield takes 1.5 times the damage (mech/tesla.ts holds the same numbers). */
const TESLA_REACH = 1.7;
const TESLA_FALLOFF = 0.8;
const TESLA_SHIELD = 1.5;

/** The Vulcan in the advisor's model: rounds land 0.9 of the time in a pack (0.8 on the target, half the misses on the next bug) and 0.8 on a lone bug;
 * the barrels average 0.85 of full spin through a fight, 1.0 on a boss it never lets go of. */
const VULCAN_ACCURACY = { pack: 0.9, single: 0.8 };
const VULCAN_SPIN = 0.85;

/**
 * Share of the Drone's circle spent above the bugs (the advisor's `over`, 0.45-0.5): 0.45 at 2.5 tiles a second, growing with the airspeed (a faster plane
 * passes over them more often) up to half the circle. Levels 1/2/3 fly at 2.5/2.8/3.0, so 0.45/0.5/0.5. The missiles look 3 tiles round the plane and count in full.
 */
const droneOver = (speed: number): number => Math.min(0.5, (0.45 * speed) / 2.5);

/**
 * The Plasma in the advisor's model (notes B "Plasma ramp"): the lance kills one bug at a time; the time to kill is the ramp integrated up to the bug's
 * health and shield (true damage, so no armor), then 0.15 s to take the next. Hidden bugs: the lance is no detector and no area weapon.
 */
function plasmaDps(L: TowerLevel, a: Archetype): number {
  const dps = L.damage * L.rate, M = L.ramp ?? 1, R = 4, H = a.hp + a.shield;
  // dps (t + (M - 1) t^2 / 2R) = H while t <= R; then the multiple holds at M.
  const atRamp = dps * (R + ((M - 1) * R) / 2);
  const t = H <= atRamp ? (M === 1 ? H / dps : (-1 + Math.sqrt(1 + (2 * (M - 1) * H) / (R * dps))) / ((M - 1) / R)) : R + (H - atRamp) / (dps * M);
  return (H / (t + 0.15)) * visibility(a, false, false);
}

const FORMULAS: Partial<Record<TowerKind, Formula>> = {
  plasma: (L, a) => plasmaDps(L, a),
  // Uptime 0.9 (notes B2) times the cannons plus the missiles (each a blast on the bug and the pack round it, the Howitzer's falloff). Not a detector, and the
  // missiles home on bugs it can see, so a hidden crowd gives it nothing.
  gunship: (L, a) => {
    const missiles = L.missiles ? (L.missiles * (hit(a, L.missileDamage ?? 0) + extra(a, 2 * (L.splash ?? 0)) * hit(a, 0.775 * (L.missileDamage ?? 0)))) / (L.missileEvery ?? 3) : 0;
    return 0.9 * (L.rate * hit(a, L.damage, L.armorPierce ?? 0) + missiles) * visibility(a, false, false);
  },
  // The carbine plus the minis alive in the saturated regime (notes B2: `carbine + min(max, life / interval) x mini`). Not a detector.
  engineer: (L, a) => (L.rate * hit(a, L.damage) + Math.min(L.minis ?? 0, 20 / (L.miniEvery ?? 8)) * (L.miniRate ?? 0) * hit(a, L.miniDamage ?? 0)) * visibility(a, false, false),
  // One blast per planting in the saturated regime (notes B2: sustained `hit(splash) / interval`; the stock planted before the wave is left out, as the
  // advisor's table does): the bug on the mine and the pack round it, the Howitzer's falloff. Mines see hidden and buried bugs.
  mines: (L, a) => L.rate * (hit(a, L.damage, L.armorPierce ?? 0) + extra(a, 2 * (L.splash ?? 0)) * hit(a, 0.775 * L.damage, L.armorPierce ?? 0)) * visibility(a, false, true, true),
  // A cone L tiles long holds 1 + 0.7 L / sigma bugs of the pack; on each, the ticks (half the armor ignored) plus the burn, which is true damage.
  // Over the crowd for a share of its circle: the gun and the bombs (a blast on the bug under it and the pack round it, the Mortar's falloff); then the missiles.
  // The bombs hit hidden bugs in the blast, so the whole is an area weapon's half of a camouflaged crowd.
  drone: (L, a) => {
    const over = droneOver(L.speed ?? 2.5);
    const bombs = L.bomb ? (hit(a, L.bomb) + extra(a, 2 * (L.splash ?? 0)) * hit(a, 0.775 * L.bomb)) / (L.bombEvery ?? 1.8) : 0;
    const missiles = L.missiles ? (L.missiles * hit(a, L.missileDamage ?? 0, L.missilePierce ?? 0)) / (L.missileEvery ?? 2.5) : 0;
    return (over * (L.rate * hit(a, L.damage) + bombs) + missiles) * visibility(a, false, true);
  },
  incin: (L, a) => (1 + Math.min(a.pack - 1, (0.7 * L.range) / a.sigma)) * (L.rate * hit(a, L.damage, L.armorPierce ?? 0) + (L.dot ?? 0)) * visibility(a, false, true),
  vulcan: (L, a) => L.rate * (a.boss ? 1 : VULCAN_SPIN) * (a.pack > 1 ? VULCAN_ACCURACY.pack : VULCAN_ACCURACY.single) * hit(a, L.damage, L.armorPierce ?? 0) * visibility(a, false, false),
  // The extractor deals no damage: it is judged by its payback in waves (config levels, rule R2h/R3.6), never per credit of damage.
  extractor: () => 0,
  // The Radar deals no damage either: it is judged by the detection it gives (rule R2h's listed metric) and by its synergy row (R2i).
  radar: () => 0,
  // The Overclock's own flask only (its aura is valued with the support rules, R2i): a blast on the bug and the pack round it, the Howitzer's falloff.
  // The acid's corrosion is left out, as the advisor's table does.
  overclock: (L, a) => L.rate * (hit(a, L.damage) + extra(a, 2 * (L.splash ?? 0)) * hit(a, 0.775 * L.damage)) * visibility(a, false, true),
  pulse: (L, a) => L.rate * hit(a, L.damage) * visibility(a, false, false),
  flak: (L, a) => {
    const shards = L.shards ?? 8;
    const inDisc = Math.min(a.pack, 1 + (2 * L.range) / a.sigma);
    const hits = Math.min(shards * FLAK_CROSSING, inDisc * Math.max(1, (shards * a.radius) / Math.PI));
    const burn = L.dot ? Math.min(inDisc, hits) * L.dot : 0;
    return (L.rate * hits * hit(a, L.damage) + burn) * visibility(a, false, true);
  },
  // Bugs along one leg of the blade's line: the stretch of path it covers beyond the first (1.2 / 1.4 / 1.6 tiles at the three levels, keyed by the hit cap).
  disc: (L, a) => {
    const cap = L.hits ?? 3;
    return L.rate * 2 * Math.min(cap, 1 + extra(a, DISC_LEG[cap] ?? 1.2)) * hit(a, L.damage, L.armorPierce ?? 0) * visibility(a, false, true);
  },
  // Control first: the formula values only the acid (true damage on every coated bug, steady state); the slow is valued with the control towers.
  polymer: (L, a) => {
    const coated = Math.min(a.pack, L.rate * (L.dotTime ?? 4) * (1 + extra(a, 2 * (L.splash ?? 0)) * 0.775));
    return coated * (L.dot ?? 0) * visibility(a, false, true);
  },
  // A splash on the pack plus, at level 3, napalm: half the crowd walks through the pool (min(1, rate x pool time) pools are alive on average).
  mortar: (L, a) => {
    const acc = a.boss || a.id === 'armored' ? 1 : MORTAR_ACCURACY;
    const n = 1 + extra(a, 2 * (L.splash ?? 0));
    const shell = L.rate * acc * (hit(a, L.damage) + extra(a, 2 * (L.splash ?? 0)) * hit(a, 0.775 * L.damage));
    const pool = L.dot ? Math.min(1, L.rate * (L.dotTime ?? 3)) * n * 0.5 * L.dot : 0;
    return (shell + pool) * visibility(a, false, true);
  },
  // A single-target instant hit; the critical cycle enters as its share of the hits (3 in 10 is 0.3). A detector, so camouflaged and buried bugs are fully visible.
  optical: (L, a) => L.rate * hit(a, L.damage, L.armorPierce ?? 0, 1, L.crit ? (L.critHits ?? 1) / L.crit : 0, L.critMul ?? 1) * visibility(a, true, false),
  // The first strike and its hops (each 0.8 of the last, 1.5 times as hard on a shield), as far as the crowd is close enough for a hop (1.7 tiles between bugs).
  // Not a detector, so a hidden bug is only hit when the chain runs through it (half the crowd); the stun is valued with the control, not here.
  tesla: (L, a) => {
    const targets = a.sigma <= TESLA_REACH ? Math.min(L.chain ?? 1, a.pack) : 1;
    let sum = 0;
    for (let i = 0; i < targets; i++) sum += hit(a, L.damage * TESLA_FALLOFF ** i, L.armorPierce ?? 0, TESLA_SHIELD);
    return L.rate * sum * visibility(a, false, true);
  },
  cryo: (L, a) => L.rate * Math.min(a.pack, 1 + (2 * L.range) / a.sigma) * hit(a, L.damage) * visibility(a, false, true),
  nova: (L, a) => L.rate * (hit(a, L.damage) + extra(a, 2 * (L.splash ?? 0)) * hit(a, 0.775 * L.damage)) * visibility(a, false, true),
  rail: (L, a) => L.rate * (1 + extra(a, 1.0)) * hit(a, L.damage, 1) * visibility(a, false, false),
  arc: (L, a) => {
    const targets = a.sigma <= 1.7 ? Math.min(L.chain ?? 1, a.pack) : 1;
    let sum = 0;
    for (let i = 0; i < targets; i++) sum += hit(a, L.damage * 0.78 ** i, 0, 2);
    return L.rate * sum * visibility(a, false, false);
  },
};

/** Cost of owning the tower at that level (the level's price plus every earlier level). */
export function cumulativeCost(kind: TowerKind, level: 0 | 1 | 2): number {
  let total = 0;
  for (let i = 0; i <= level; i++) total += TOWERS[kind].levels[i].cost;
  return total;
}

/** A tower level with Field Orders applied, the base taken as whole (the sim applies the same function in `stats`). */
export function applyCards(level: TowerLevel, kind: TowerKind, cards: readonly CardId[]): TowerLevel {
  return cards.length ? applyTowerMods(level, stackMods(cards, kind), true) : level;
}

/** Cumulative cost with Field Orders: Requisition Priority takes its share off every upgrade, rounded down as the sim does. */
export function cardCost(kind: TowerKind, level: 0 | 1 | 2, cards: readonly CardId[]): number {
  const discount = cardSum(cards, (c) => c.economy?.upgradeDiscount);
  let total = TOWERS[kind].levels[0].cost;
  for (let i = 1; i <= level; i++) total += discount ? Math.floor(TOWERS[kind].levels[i].cost * (1 - discount)) : TOWERS[kind].levels[i].cost;
  return total;
}

/** Saturated effective damage per second of one tower at a level against one archetype (notes B2), with any Field Orders. */
export function effectiveDps(kind: TowerKind, level: 0 | 1 | 2, arch: Archetype, mode: Mode, cards: readonly CardId[] = []): number {
  const formula = FORMULAS[kind];
  if (!formula) throw new Error(`economics: no formula for tower "${kind}" yet`);
  return formula(applyCards(TOWERS[kind].levels[level], kind, cards), arch, mode);
}

/** Effective damage per second for each credit spent to reach that level, with any Field Orders. */
export function perCredit(kind: TowerKind, level: 0 | 1 | 2, arch: Archetype, mode: Mode, cards: readonly CardId[] = []): number {
  return effectiveDps(kind, level, arch, mode, cards) / (cards.length ? cardCost(kind, level, cards) : cumulativeCost(kind, level));
}

/**
 * The Orbital Strike as one more gun: its damage at this wave (true damage) on every bug of the pack its blast reaches, over its recharge,
 * with the Strike cards (spec 5.7). Hidden bugs count as for any area weapon.
 */
export function strikeDps(arch: Archetype, _mode: Mode, wave: number, cards: readonly CardId[] = []): number {
  const damage = (STRIKE.damage + STRIKE.damagePerWave * wave) * (1 + cardSum(cards, (c) => c.base?.strikeDamage));
  const recharge = STRIKE.cooldown / (1 + cardSum(cards, (c) => c.base?.strikeRecharge));
  return ((1 + extra(arch, 2 * STRIKE.radius)) * hit(arch, damage, 1) * visibility(arch, false, true)) / recharge;
}

/**
 * Credits the economy cards of a list bring over a phase, taken at the offer after wave `from`: Supply Drop at once, Salvage Crews on the
 * kills and War Bonds on the clear bonuses of the waves after it (the final wave's clear excluded, as it buys nothing).
 */
export function cardCredits(stage: LaneStage | SiegeStage, cards: readonly CardId[], from: number): number {
  let credits = cardSum(cards, (c) => c.economy?.credits);
  const kills = cardSum(cards, (c) => c.economy?.killCredits);
  const bonus = cardSum(cards, (c) => c.economy?.clearBonus);
  for (let w = from + 1; w <= stage.waves.length; w++) {
    const clear = isLane(stage) ? stage.bonus?.[w - 1] ?? CLEAR_BONUS.base + CLEAR_BONUS.perWave * w : stage.bonus?.[w - 1] ?? CLEAR_REWARD.base + CLEAR_REWARD.perWave * w;
    credits += kills * (income(stage, w) - clear);
    if (w < stage.waves.length) credits += bonus * clear;
  }
  return credits;
}

// ---------------------------------------------------------------------------------------------------------------------
// Coverage: how much path a tower can reach (notes B3)

const isLane = (stage: LaneStage | SiegeStage): stage is LaneStage => 'waypoints' in stage;
const coverageMemo = new WeakMap<LaneStage, Map<number, number>>();

/** Path length (in tiles) within `range` of a pad, as the mean over the 15 best pads of the stage's lane map. */
export function coverage(stage: LaneStage, range: number): number {
  let byRange = coverageMemo.get(stage);
  if (!byRange) { byRange = new Map(); coverageMemo.set(stage, byRange); }
  const known = byRange.get(range);
  if (known !== undefined) return known;
  const map = laneMapFor(stage);
  // Densify the path so a tile count is a length: one sample every 0.05 tiles.
  const step = 0.05;
  const pts: { x: number; z: number }[] = [];
  // Every road of the stage, each stretch once (LaneMap.roads); a one-trail stage is its main path, as always.
  for (const road of map.roads) for (let i = 1; i < road.length; i++) {
    const a = road[i - 1], b = road[i];
    const n = Math.ceil((b.d - a.d) / step);
    for (let k = 0; k < n; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  const reach: number[] = [];
  for (let c = 0; c < map.cols; c++) {
    for (let r = 0; r < map.rows; r++) {
      const type = map.tileType(c, r);
      if (type !== 'pad' && type !== 'amp') continue;
      const x = map.tileX(c), z = map.tileZ(r);
      let n = 0;
      for (const p of pts) if (Math.hypot(p.x - x, p.z - z) <= range) n++;
      reach.push(n * step);
    }
  }
  reach.sort((p, q) => q - p);
  const best = reach.slice(0, 15);
  const value = best.reduce((sum, x) => sum + x, 0) / best.length;
  byRange.set(range, value);
  return value;
}

// ---------------------------------------------------------------------------------------------------------------------
// Waves: what they pay, how hard they push, and the pressure index (notes A, A3)

/** Threat weight of kinds that are worse than their hit points say. Keys are enemy kinds added by this program. */
const KIND_WEIGHT: Partial<Record<string, number>> = { stalker: 1.3, burrower: 1.2 };

/** Credits a cleared wave pays: every kill reward plus the clear bonus. */
export function income(stage: LaneStage | SiegeStage, wave: number): number {
  if (isLane(stage)) {
    const kills = stage.waves[wave - 1].reduce((sum, g) => sum + ENEMIES[g.kind].reward * g.count, 0);
    return kills + (stage.bonus?.[wave - 1] ?? CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave);
  }
  const kills = Math.round(stage.waves[wave - 1].reduce((sum, g) => sum + SIEGE_ENEMIES[g.kind].reward * swellReward(wave, stage.swell) * g.count, 0));
  return kills + (stage.bonus?.[wave - 1] ?? CLEAR_REWARD.base + CLEAR_REWARD.perWave * wave);
}

/** Credits the player could own at the start of a wave: the starting credits plus every payout before it. */
export function creditsAvailable(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): number {
  let credits = stage.economy[d].credits;
  for (let w = 1; w < wave; w++) credits += income(stage, w);
  return credits;
}

/** The wave's threat split by bug kind (the keys are the kinds present). Rule 1 reads the share of one kind off this. */
export function threatByKind(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): Record<string, number> {
  const stageHp = stage.hp?.[d] ?? 1;
  const out: Record<string, number> = {};
  const lane = isLane(stage);
  const scale = lane ? DIFFICULTY[d].hp * stageHp * waveHpScale(wave, d) : SIEGE_DIFFICULTY[d].hp * stageHp * siegeHpScale(wave) * swellHp(wave, (stage as SiegeStage).swell);
  for (const g of stage.waves[wave - 1]) {
    const e = ENEMIES[g.kind];
    const body = lane ? 1 : SIEGE_ENEMIES[g.kind].hp;
    out[g.kind] = (out[g.kind] ?? 0) + g.count * g.hpScale * scale * body * (e.hp * (1 + 0.06 * e.armor) + e.shield) * (KIND_WEIGHT[g.kind] ?? 1);
  }
  return out;
}

/** Hit points to chew through in a wave, hardened by armor and counting shields, on that difficulty. */
export function threat(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): number {
  return Object.values(threatByKind(stage, d, wave)).reduce((sum, x) => sum + x, 0);
}

/** Pressure index constants: the exponent is the log-log fit of phases 1-3; k is each mode's Commander pressure-wave level. */
export const PI = { b: 1.55, k: { lane: 0.175, siege: 0.087 } };

/** Threat over what the credits can afford: near 1 is a pressure wave, 0.65 or less is a breather. */
export function pressureIndex(stage: LaneStage | SiegeStage, d: Difficulty, wave: number): number {
  const k = isLane(stage) ? PI.k.lane : PI.k.siege;
  return threat(stage, d, wave) / (k * creditsAvailable(stage, d, wave) ** PI.b);
}

/**
 * The shape of a stage's sawtooth on Commander: the index with the stage's own Commander hp factor divided out (notes A3: a stage hp multiplier
 * scales the threat uniformly, so it keeps the shape). The law's `k` was fitted on phases 1-3 with one or two guns; a stage whose arsenal it
 * underrates (phase 5: at the law the role-aware bots win every difficulty) hardens Commander with `hp.commander`, which is that stage's own
 * refit of `k`, and rule R3 judges the shape. A stage with no factor has shape = index.
 */
export function pressureShape(stage: LaneStage | SiegeStage, wave: number): number {
  return pressureIndex(stage, 'commander', wave) / (stage.hp?.commander ?? 1);
}
