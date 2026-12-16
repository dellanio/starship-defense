import { TOWERS, type Kit, type TowerKind, type TowerLevel } from './config.ts';

/**
 * Field Orders: in campaign phases whose stage declares `cards`, after two marked waves the run stops on three cards drawn from this deck; the
 * one picked holds until the end of that phase (docs/superpowers/specs/2026-12-07-cartas-design.md). Cards are data: the sim reads the tower
 * modifiers through `stackMods`, and the economy and base effects through the fields below.
 */

export type CardId =
  | 'salvage-crews' | 'supply-drop' | 'requisition-priority' | 'war-bonds'
  | 'ballistic-ammunition' | 'rapid-feed' | 'depleted-uranium' | 'heavy-shells'
  | 'capacitor-banks' | 'reactor-overcharge' | 'chain-amplifier' | 'cryo-saturation' | 'corrosive-mix'
  | 'reinforced-bulkheads' | 'field-repairs' | 'strike-recalibration' | 'targeting-uplink'
  | 'full-mobilization' | 'orbital-priority' | 'prototype-clearance';
export type Rarity = 'standard' | 'rare' | 'epic' | 'legendary';
export type Family = 'logistics' | 'ballistics' | 'technology' | 'fortification' | 'command';

/** What a card does to the towers it reaches. Multipliers are added fractions (0.1 = +10%); pierce, chain and slow are added as they are. */
export interface TowerMods {
  /** Only towers of this group (absent, with no `kinds`: every tower). */
  kit?: Kit;
  /** Only these towers. */
  kinds?: readonly TowerKind[];
  damage?: number;
  rate?: number;
  range?: number;
  splash?: number;
  dot?: number;
  armorPierce?: number;
  chain?: number;
  slow?: number;
  /** Extra damage while the base has lost no integrity. */
  damageWhileIntact?: number;
}

export interface EconomyMods {
  /** Added fraction of the credits for each kill. */
  killCredits?: number;
  /** Credits paid at once when the card is taken. */
  credits?: number;
  /** Fraction taken off every upgrade's price. */
  upgradeDiscount?: number;
  /** Added fraction of the clear bonus (never the early-call bonus). */
  clearBonus?: number;
}

export interface BaseMods {
  /** Integrity added to the base in the lane. */
  lives?: number;
  /** Fraction of the base's integrity added in the siege. */
  livesShare?: number;
  /** Added fraction of the Strike's recharge speed (0.25: the cooldown is divided by 1.25). */
  strikeRecharge?: number;
  /** Added fraction of the Strike's damage. */
  strikeDamage?: number;
  /** Fraction taken off the price of walls. */
  wallDiscount?: number;
  /** Damaged walls are restored to full when the card is taken. */
  repairWalls?: boolean;
}

export interface DrawContext {
  mode: 'lane' | 'siege';
  /** The towers the phase may build. */
  arsenal: readonly TowerKind[];
  /** Cards already picked this phase. */
  taken: readonly CardId[];
  offerIndex: 0 | 1;
  /** Waves after this offer that still pay a clear bonus (the final wave does not count). */
  wavesLeftWithBonus: number;
  /** Towers Prototype Clearance may lend here (src/sim/stage.ts prototypeCandidates). */
  prototypeCandidates: readonly TowerKind[];
}

export interface CardDef {
  id: CardId;
  name: string;
  family: Family;
  rarity: Rarity;
  /** One or two short lines for the card face. */
  text: string;
  /** Only drawn while at least this many waves with a clear bonus remain. */
  minWavesLeft?: number;
  /** Only drawn in the first offer of a phase. */
  firstOfferOnly?: boolean;
  /** Further condition to be drawn. */
  needs?: (ctx: DrawContext) => boolean;
  tower?: TowerMods;
  economy?: EconomyMods;
  base?: BaseMods;
}

/** One card of an offer; Prototype Clearance names the tower it lends. */
export interface OfferCard { id: CardId; prototype?: TowerKind }

export const RARITY_WEIGHT: Record<Rarity, number> = { standard: 60, rare: 28, epic: 10, legendary: 5 };
const RARITIES: Rarity[] = ['standard', 'rare', 'epic', 'legendary'];

const hasKit = (kit: Kit) => (ctx: DrawContext) => ctx.arsenal.some((k) => TOWERS[k].kit?.includes(kit));
const hasAny = (...kinds: TowerKind[]) => (ctx: DrawContext) => ctx.arsenal.some((k) => kinds.includes(k));

const deck: CardDef[] = [
  { id: 'salvage-crews', name: 'Salvage Crews', family: 'logistics', rarity: 'standard', text: '+15% credits for every kill.', minWavesLeft: 3, economy: { killCredits: 0.15 } },
  { id: 'supply-drop', name: 'Supply Drop', family: 'logistics', rarity: 'standard', text: '+80 credits now.', economy: { credits: 80 } },
  { id: 'requisition-priority', name: 'Requisition Priority', family: 'logistics', rarity: 'rare', text: 'Upgrades cost 15% less.', economy: { upgradeDiscount: 0.15 } },
  { id: 'war-bonds', name: 'War Bonds', family: 'logistics', rarity: 'rare', text: 'Wave clear bonus +50%.', minWavesLeft: 3, economy: { clearBonus: 0.5 } },
  { id: 'ballistic-ammunition', name: 'Ballistic Ammunition', family: 'ballistics', rarity: 'standard', text: 'Ballistic towers deal +8% damage.', needs: hasKit('ballistic'), tower: { kit: 'ballistic', damage: 0.08 } },
  { id: 'rapid-feed', name: 'Rapid Feed', family: 'ballistics', rarity: 'rare', text: 'Ballistic towers fire 10% faster.', needs: hasKit('ballistic'), tower: { kit: 'ballistic', rate: 0.1 } },
  { id: 'depleted-uranium', name: 'Depleted Uranium Rounds', family: 'ballistics', rarity: 'rare', text: 'Ballistic rounds ignore 15% more armor.', needs: hasKit('ballistic'), tower: { kit: 'ballistic', armorPierce: 0.15 } },
  { id: 'heavy-shells', name: 'Heavy Shells', family: 'ballistics', rarity: 'epic', text: 'Blast radius +20%.', needs: hasAny('nova', 'mortar'), tower: { splash: 0.2 } },
  { id: 'capacitor-banks', name: 'Capacitor Banks', family: 'technology', rarity: 'standard', text: 'Energy towers fire 8% faster.', needs: hasKit('energy'), tower: { kit: 'energy', rate: 0.08 } },
  { id: 'reactor-overcharge', name: 'Reactor Overcharge', family: 'technology', rarity: 'rare', text: 'Energy towers reach 12% farther.', needs: hasKit('energy'), tower: { kit: 'energy', range: 0.12 } },
  { id: 'chain-amplifier', name: 'Chain Amplifier', family: 'technology', rarity: 'epic', text: 'Tesla discharges jump 2 more times.', needs: hasAny('tesla'), tower: { kinds: ['tesla'], chain: 2 } },
  { id: 'cryo-saturation', name: 'Cryo Saturation', family: 'technology', rarity: 'epic', text: 'Cryo slows 10 points more.', needs: hasAny('cryo'), tower: { kinds: ['cryo'], slow: 0.1 } },
  { id: 'corrosive-mix', name: 'Corrosive Mix', family: 'technology', rarity: 'rare', text: 'Chemical towers deal +20% damage per second.', needs: hasKit('chemical'), tower: { kit: 'chemical', damage: 0.2, dot: 0.2 } },
  { id: 'reinforced-bulkheads', name: 'Reinforced Bulkheads', family: 'fortification', rarity: 'standard', text: 'Base integrity up; +5% damage while it is whole.', tower: { damageWhileIntact: 0.05 }, base: { lives: 3, livesShare: 0.15 } },
  { id: 'field-repairs', name: 'Field Repairs', family: 'fortification', rarity: 'rare', text: 'Walls cost 30% less; damaged walls restored now.', needs: (ctx) => ctx.mode === 'siege', base: { wallDiscount: 0.3, repairWalls: true } },
  { id: 'strike-recalibration', name: 'Strike Recalibration', family: 'fortification', rarity: 'rare', text: 'Orbital Strike recharges 25% faster.', base: { strikeRecharge: 0.25 } },
  { id: 'targeting-uplink', name: 'Targeting Uplink', family: 'fortification', rarity: 'epic', text: 'Every tower reaches 10% farther.', tower: { range: 0.1 } },
  { id: 'full-mobilization', name: 'Full Mobilization', family: 'command', rarity: 'legendary', text: 'Every tower fires 20% faster.', tower: { rate: 0.2 } },
  { id: 'orbital-priority', name: 'Orbital Priority', family: 'command', rarity: 'legendary', text: 'Strike recharges 50% faster and hits 35% harder.', base: { strikeRecharge: 0.5, strikeDamage: 0.35 } },
  { id: 'prototype-clearance', name: 'Prototype Clearance', family: 'command', rarity: 'legendary', text: 'Field-test a tower from the next transport, this phase only.', firstOfferOnly: true, needs: (ctx) => ctx.prototypeCandidates.length > 0 },
];

export const CARDS = Object.fromEntries(deck.map((c) => [c.id, c])) as Record<CardId, CardDef>;

/** Whether a card's tower modifiers reach this tower. */
function reaches(mods: TowerMods, kind: TowerKind): boolean {
  if (mods.kinds) return mods.kinds.includes(kind);
  if (mods.kit) return TOWERS[kind].kit?.includes(mods.kit) ?? false;
  return true;
}

/** The tower modifiers of a list of cards for one tower, added together (the sim and the economics both read this). */
export function stackMods(cards: readonly CardId[], kind: TowerKind): TowerMods {
  const out: TowerMods = {};
  const keys = ['damage', 'rate', 'range', 'splash', 'dot', 'armorPierce', 'chain', 'slow', 'damageWhileIntact'] as const;
  for (const id of cards) {
    const mods = CARDS[id].tower;
    if (!mods || !reaches(mods, kind)) continue;
    for (const key of keys) if (mods[key]) out[key] = (out[key] ?? 0) + mods[key];
  }
  return out;
}

function eligible(card: CardDef, ctx: DrawContext, picked: readonly CardId[]): boolean {
  if (ctx.taken.includes(card.id) || picked.includes(card.id)) return false;
  if (card.minWavesLeft !== undefined && ctx.wavesLeftWithBonus < card.minWavesLeft) return false;
  if (card.firstOfferOnly && ctx.offerIndex !== 0) return false;
  return card.needs ? card.needs(ctx) : true;
}

/**
 * Three different cards. Each draws a rarity by weight, then a card of it uniformly; a rarity with nothing left falls to the one below
 * (and from Standard upward). Among legendary draws Prototype Clearance, when it may appear, takes half and the other legendaries share the rest.
 */
export function drawOffer(ctx: DrawContext, rng: () => number): OfferCard[] {
  const picked: OfferCard[] = [];
  const total = RARITIES.reduce((sum, r) => sum + RARITY_WEIGHT[r], 0);
  for (let n = 0; n < 3; n++) {
    let roll = rng() * total;
    let index = 0;
    while (index < RARITIES.length - 1 && roll >= RARITY_WEIGHT[RARITIES[index]]) roll -= RARITY_WEIGHT[RARITIES[index++]];
    const order = [...RARITIES.slice(0, index + 1).reverse(), ...RARITIES.slice(index + 1)];
    let card: CardDef | undefined;
    for (const rarity of order) {
      const pool = deck.filter((c) => c.rarity === rarity && eligible(c, ctx, picked.map((p) => p.id)));
      if (pool.length === 0) continue;
      const proto = pool.find((c) => c.id === 'prototype-clearance');
      const others = pool.filter((c) => c !== proto);
      if (proto && (others.length === 0 || rng() < 0.5)) card = proto;
      else card = others[Math.floor(rng() * others.length)];
      break;
    }
    if (!card) break;
    picked.push(card.id === 'prototype-clearance'
      ? { id: card.id, prototype: ctx.prototypeCandidates[Math.floor(rng() * ctx.prototypeCandidates.length)] }
      : { id: card.id });
  }
  return picked;
}

/** A tower level with stacked card modifiers applied (`intact`: the base has lost no integrity). The sim and the economics both use it. */
export function applyTowerMods(level: TowerLevel, m: TowerMods, intact: boolean): TowerLevel {
  const damage = (m.damage ?? 0) + (m.damageWhileIntact && intact ? m.damageWhileIntact : 0);
  const out: TowerLevel = { ...level };
  if (damage) out.damage = level.damage * (1 + damage);
  if (m.rate) out.rate = level.rate * (1 + m.rate);
  if (m.range) out.range = level.range * (1 + m.range);
  if (m.splash && level.splash) out.splash = level.splash * (1 + m.splash);
  if (m.dot && level.dot) out.dot = level.dot * (1 + m.dot);
  if (m.armorPierce) out.armorPierce = Math.min(1, (level.armorPierce ?? 0) + m.armorPierce);
  if (m.chain && level.chain !== undefined) out.chain = level.chain + m.chain;
  if (m.slow && level.slow !== undefined) out.slow = level.slow + m.slow;
  return out;
}

/** The sum of one numeric field over a list of cards. */
export function cardSum(cards: readonly CardId[], of: (card: CardDef) => number | undefined): number {
  let sum = 0;
  for (const id of cards) sum += of(CARDS[id]) ?? 0;
  return sum;
}
