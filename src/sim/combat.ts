import { BARRAGE_GUNS, BLOW, BLOWS, type BlowId, type BlowMark, type BlowSpec, type BlowState } from './blows.ts';
import { createSeededRandom } from '../utils/random.ts';
import { MECHANICS } from './mech/index.ts';
import { CARDS, applyTowerMods, cardSum, drawOffer, stackMods, type CardId, type OfferCard, type TowerMods } from './cards.ts';
import { ABILITIES, CACHE, COMBO, COMMANDER, MUTATORS, SQUAD, SQUAD_LINK, SQUAD_SIZE, STAND, TERRAIN, VETERAN, drawMutators, type CacheKind, type Dynamics, type MutatorId } from './dynamics.ts';
import { skillMods, skillSum, type SkillRanks } from './skills.ts';
import type { Cache, Carry } from './stage.ts';
import { CommanderUnit, type Commander } from './commander.ts';
import { thin } from './siege/config.ts';
import {
  AMP_BONUS, BURROW, ELITE, TRAITS, type Champion, DIFFICULTY, ENEMIES, SELL_REFUND, STRIKE, TOWERS, TOWER_ART, TOWER_ORDER,
  type Difficulty, type Division, type EnemyKind, type Kit, type TargetMode, type TowerKind, type TowerLevel,
} from './config.ts';

/** The rules both modes share: bugs, towers, projectiles and the artillery strike. Maps and movement differ. */

export interface Enemy {
  id: number; kind: EnemyKind; dist: number; lane: number;
  x: number; z: number; dx: number; dz: number;
  hp: number; maxHp: number; shield: number; maxShield: number;
  slow: number; slowTime: number; shieldDelay: number; hitFlash: number;
  age: number; phase: number; alive: boolean;
  /** Chewing on a structure or on the base (siege), or the Ram hitting the base. */
  attacking: boolean;
  /** The Ram's fight machine; only the Ram has one. */
  boss?: BossState;
  /** Fire: true damage per second until `time` runs out. Applying it again refreshes it, it never stacks. */
  burn: Burn | null;
  /** Acid coat: slows, ticks true damage and strips armor while it lasts. */
  coat: Coat | null;
  /** Seconds left stunned: the bug neither moves nor bites. Bosses are immune. */
  stun: number;
  /** Seconds left revealed to every tower, camouflaged or not. */
  reveal: number;
  /** Underground: only detectors reach it. Set by the bug's own movement. */
  underground: boolean;
  /** Camouflaged: invisible to towers until revealed or seen by a detector. */
  camo: boolean;
  /** Lane stages with more than one trail: the road it walks (LaneMap.routes; absent: the main trail). */
  route?: number;
  /** Campaign combos: seconds left chilled by a Cryo (a linked Tesla hits it twice as hard). Absent outside the campaign. */
  chill?: number;
  /** A mini boss or a boss (ELITE). */
  elite?: Champion;
  /** A boss with a blow of its own (blows.ts): where it is in the cycle. */
  blow?: BlowState;
  /** How many times its wave was multiplied: it is that much weaker, cheaper and softer (siege/config.ts thin). Absent: 1. */
  swell?: number;
  /** Seconds left driven on by a Howler. */
  haste?: number;
  /** Just out of a Broodsac: the blast that burst it does not touch it. Gone once it has aged a step. */
  newborn?: boolean;
  /** Seconds until a Spitter's next glob or a Mender's next pulse. */
  trait?: number;
}

/** A supply crate on the field: open once the Commander has stood by it long enough. */
export interface Crate { x: number; z: number; wave: number; kind: CacheKind; held: number; open: boolean }

/** Statuses carry the id of the tower that applied them (0: none) so kills are credited. */
export interface Burn { dps: number; time: number; owner: number }
export interface Coat { slow: number; dot: number; corrode: number; time: number; owner: number }

/** The Ram walks, warns, charges to the next bend, is stunned there, and on the last straight charges the base. */
export type BossPhase = 'walk' | 'warn' | 'charge' | 'stun' | 'base';
export interface BossState {
  phase: BossPhase;
  /** Seconds left in warn / stun, seconds since the last charge in walk. */
  timer: number;
  /** Path distances of the stretch being warned or charged. */
  from: number;
  to: number;
  armorOff: boolean;
  /** Health below half: the charges come twice as often. */
  enraged: boolean;
  charges: number;
  /** Base damage owed while it keeps hitting the base, in lives (whole lives are taken). */
  drain: number;
}

/** The Ram's rules. Timers run on simulation time only; speed multiples apply to its walking speed. */
export const RAM = {
  warn: 2, charge: 3.4, interval: 9, enragedInterval: 4.5, stun: 3,
  /** The shortest stretch worth a charge: with a bend closer than this ahead it keeps walking. */
  minRun: 2.5,
  baseDamage: 4, baseDps: 0.4, armor: ENEMIES.ram.armor,
};

export interface Tower {
  id: number; kind: TowerKind; level: number; col: number; row: number; x: number; z: number;
  cooldown: number; yaw: number; recoil: number; mode: TargetMode; amp: boolean;
  /** Stands on high ground (LaneTerrain.high): more range, and it sees over walls. Absent everywhere else. */
  high?: boolean;
  spent: number; kills: number; age: number;
  /** Credits this tower has paid out so far (economy towers). */
  earned: number;
  /** Bursts or hits fired so far by a tower whose rounds turn from one burst to the next (Flak) or whose hits run on a cycle (Optical). Absent until the first one. */
  burst?: number;
  /** Where the player pointed the reticle (Mortar), or null/absent for the automatic aim. */
  aim?: { x: number; z: number } | null;
  /** Vulcan: how fast the barrels turn, a quarter to full (absent until it first steps), and how long it has gone without a target. */
  spin?: number;
  idle?: number;
  /** Vulcan: the hit cycle's running sum of chances (a round hits each time it passes a whole one) and the misses so far. */
  aimSum?: number;
  misses?: number;
  /** Drone: its plane, from the step it takes off; it lives on the tower, so it goes the moment the strip is sold. */
  craft?: Aircraft;
  /** Radar: the level its auras were last laid out for (they are laid out again when it changes). */
  auraLevel?: number;
  /** Plasma: the bug it holds, how long it has held it (the ramp) and the seconds left before the stream reaches a new one. */
  lockId?: number;
  /** Minelayer: how many mines it has planted. Engineer: the same for its minis. */
  planted?: number;
  deploy?: number;
  lockTime?: number;
  retarget?: number;
  /** Useful damage dealt so far (shield taken plus hull, never past the bug's health), for the damage-share survey (rule R2j). Absent until the first. */
  dealt?: number;
  /** Veteran ranks past Mk III (VETERAN). */
  vet?: number;
  /** Seconds left jammed by a Spitter's acid. */
  jam?: number;
}

/**
 * A tower's aircraft (Drone): where it is (height `y`), which way it flies (`yaw`, the towers' convention), how far round its circle it is (`phase`,
 * radians), and the seconds left before the gun, the next bomb and the next missile volley. Nothing targets it.
 */
export interface Aircraft { x: number; y: number; z: number; yaw: number; phase: number; gun: number; bomb: number; missile: number }

/** Everything that deals damage travels: bullets, ricochet slugs, piercing slugs and shells. */
export interface Projectile {
  id: number; kind: 'pulse' | 'nova' | 'arc' | 'rail' | 'polymer' | 'disc' | 'mortar' | 'drone' | 'overclock' | 'gunship'; x: number; y: number; z: number;
  sx: number; sy: number; sz: number; tx: number; ty: number; tz: number;
  target: number; t: number; duration: number; damage: number; splash: number; owner: number; level: number;
  /** Bugs a ricochet or piercing slug has already struck. */
  struck: number[];
  /** Further hops a ricochet slug may still make. */
  bounces: number;
  /** Share (0 to 1) of armor the round ignores, for a round that carries its own numbers (the Disc). */
  pierce?: number;
  /** What a round of a tower with more than one kind of round is (the Drone's bombs and missiles). */
  role?: 'bomb' | 'missile';
  /** The coat a Polymer glob leaves, from the tower's numbers (level, Field Orders, auras) at the moment it was fired. */
  coat?: { slow: number; dot: number; corrode: number; time: number };
}

/** Muzzle velocity in tiles per second; the artillery shell has a fixed flight time instead. */
export const SPEED = { pulse: 15, arc: 18, rail: 30 } as const;
const SHELL_FLIGHT = 0.85;
const HOP_REACH = 1.7;
const HOP_FALLOFF = 0.78;

/**
 * A buff a tower gives to the strongest of its neighbours (Overclock, Radar). `rate` and `range` are fractions added to the target's
 * (0.2 is +20%), `damage` is added per projectile, shard or tick, `armorPierce` is the share of armor its shots ignore.
 * `damageSkip` lists kinds that only take the rate part.
 */
export interface Aura {
  owner: number;
  radius: number;
  max: number;
  rate: number;
  damage: number;
  range: number;
  armorPierce: number;
  damageSkip?: readonly TowerKind[];
  /** Only towers of this card group take it (the Radar's level 3 gift to the ballistic towers). Absent: every fighting tower. */
  kit?: Kit;
  /** Thermal vision: the towers it reaches target camouflaged and buried bugs as a detector does (the Radar from level 2). */
  detect?: boolean;
}

export interface Strike { x: number; z: number; time: number }

/**
 * Burning ground a tower leaves behind (the Mortar's napalm): every bug standing in it takes `dps` true damage and is revealed to every tower
 * for `reveal` seconds. It lasts `time` more seconds and goes with the tower that made it.
 */
export interface Zone { x: number; z: number; radius: number; time: number; dps: number; reveal: number; owner: number }

/** A mine on the road (the Mine seeder): it goes off under the first ground bug that steps on it. It carries the numbers of the level it was planted at. */
export interface Mine { id: number; x: number; z: number; owner: number; level: number; damage: number; splash: number; pierce: number }

/** A Combat engineer's mini-turret: it stands on a tile (never blocking it), shoots for `life` more seconds and goes with its engineer. */
export interface Mini { id: number; owner: number; col: number; row: number; x: number; z: number; life: number; cooldown: number; yaw: number }

/** A place a mine may go: a point of the road (lane) or a tile of the swarm's road (siege), and how much traffic it sees. */
export interface MineSpot { x: number; z: number; weight: number }

export type Side = 'N' | 'E' | 'S' | 'W';

/** One hitscan ray of a burst: where it ended (at the first bug it crossed, or at the end of its range). */
export interface Ray { x: number; z: number; hit: boolean }

export type SimEvent =
  | { type: 'shoot'; tower: Tower; tx: number; ty: number; tz: number; rays?: readonly Ray[]; crit?: boolean; from?: { x: number; y: number; z: number } }
  | { type: 'hit'; x: number; y: number; z: number; kind: TowerKind; shield: boolean; crit?: boolean }
  | { type: 'cryo'; tower: Tower; radius: number }
  /** A Tesla discharge: every bug it struck in order (the first, then each hop), and the EMP ring when this one carried it (radius 0 when it did not). */
  | { type: 'chain'; tower: Tower; points: readonly { x: number; y: number; z: number }[]; emp: boolean; radius: number }
  | { type: 'blast'; x: number; z: number; radius: number; acid?: boolean }
  | { type: 'kill'; kind: EnemyKind; x: number; y: number; z: number; reward: number }
  | { type: 'shieldBreak'; x: number; y: number; z: number }
  | { type: 'spawn'; kind: EnemyKind; x: number; z: number }
  | { type: 'leak'; kind: EnemyKind; damage: number; x: number; z: number }
  | { type: 'waveStart'; wave: number; bonus: number; boss: boolean; bossKind?: 'leviathan' | 'ram'; champion?: Champion }
  | { type: 'waveClear'; wave: number; bonus: number; income?: number }
  | { type: 'income'; tower: Tower; value: number }
  /** A Combat engineer set up a mini-turret there. */
  | { type: 'deploy'; tower: Tower; x: number; z: number }
  | { type: 'place'; tower: Tower; value: number }
  | { type: 'upgrade'; tower: Tower; value: number }
  | { type: 'sell'; tower: Tower; value: number }
  | { type: 'wall'; op: 'place' | 'sell' | 'repair' | 'hit' | 'down'; x: number; z: number }
  | { type: 'escort'; op: 'out' | 'saved' | 'lost'; x: number; z: number; pay?: number }
  | { type: 'soldier'; op: 'hire' | 'down' | 'return' | 'fall'; x: number; z: number }
  | { type: 'rifle'; id: number; x: number; y: number; z: number; yaw: number }
  /** The Commander was sent to this spot. */
  | { type: 'command'; x: number; z: number }
  | { type: 'strikeMark'; x: number; z: number }
  | { type: 'strikeImpact'; x: number; z: number; radius: number }
  | { type: 'bossPhase'; x: number; z: number }
  | { type: 'boss'; op: 'warn' | 'charge' | 'impact' | 'stun' | 'recover' | 'rage' | 'base'; x: number; z: number }
  /** A boss's blow: the warning with its marks, the hit, the warning broken by a Strike or an EMP, and its guard back up. */
  | { type: 'blow'; op: 'warn' | 'hit' | 'broken' | 'over'; name: string; id: BlowId; x: number; z: number; marks: readonly BlowMark[] }
  | { type: 'offer'; cards: OfferCard[] }
  /** A campaign combo went off on a bug: Thermal Shock carries the Cryo that chilled it and the Tesla that struck. */
  | { type: 'combo'; combo: 'thermal' | 'flashpoint'; x: number; y: number; z: number; from?: { x: number; z: number }; to?: { x: number; z: number }; radius?: number }
  /** A Tesla and a Cryo now stand side by side. */
  | { type: 'link'; a: Tower; b: Tower }
  /** A division's squad bonus turned on or off; `towers` are the division's towers standing. */
  | { type: 'squad'; div: Division; on: boolean; towers: readonly Tower[] }
  | { type: 'supply'; x: number; z: number; radius: number }
  | { type: 'emp' }
  | { type: 'mutators'; options: MutatorId[] }
  | { type: 'mutator'; id: MutatorId }
  | { type: 'card'; card: OfferCard }
  /** A Spitter's glob lands, a Mender's pulse, a Broodsac bursting. */
  | { type: 'trait'; trait: 'spit' | 'heal' | 'burst'; x: number; z: number; radius: number }
  | { type: 'lastStand'; x: number; z: number; radius: number }
  | { type: 'cache'; kind: CacheKind; x: number; z: number; value: number }
  | { type: 'end'; victory: boolean };

export type Phase = 'ready' | 'running' | 'won' | 'lost';

export const muzzleHeight = (kind: TowerKind): number => TOWER_ART[kind].muzzleHeight;
/** How far in front of the tower's centre each barrel ends. */
export const muzzleReach = (kind: TowerKind): number => TOWER_ART[kind].muzzleReach;

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface WavePreview { kind: EnemyKind; count: number; side?: Side }

export abstract class CombatSim {
  abstract readonly mode: 'lane' | 'siege';
  readonly difficulty: Difficulty;
  phase: Phase = 'ready';
  credits = 0;
  lives = 0;
  maxLives = 0;
  wave = 0;
  nextWaveIn = Infinity;
  strikeCooldown = 0;
  time = 0;
  kills = 0;
  leaked = 0;
  score = 0;
  enemies: Enemy[] = [];
  towers: Tower[] = [];
  projectiles: Projectile[] = [];
  /** Buffs towers give their neighbours; empty unless a tower registers one, and then `stats()` is today's object. */
  auras: Aura[] = [];
  strikes: Strike[] = [];
  /** Ground effects towers leave behind; empty unless a tower makes one. */
  zones: Zone[] = [];
  /** Mines on the road; empty unless a Mine seeder plants them. */
  mines: Mine[] = [];
  /** Mini-turrets on the field; empty unless a Combat engineer sets them up. */
  minis: Mini[] = [];
  events: SimEvent[] = [];
  protected nextId = 1;
  /** Ids of the mines and minis planted in this run, a counter of their own so the bugs' and rounds' ids are left as they were. */
  private plants = 0;
  /** A fresh id for a mine or a mini turret. */
  plantId(): number { return ++this.plants; }
  protected rng: () => number;
  /** A stream of its own for tower mechanics, so what they draw never moves the shared one that places bugs. */
  private readonly mechRng: () => number;
  /** Towers that may be built in this run, and whether the artillery strike is available. */
  arsenal: readonly TowerKind[] = TOWER_ORDER;
  strikeEnabled = true;
  /** Field Orders taken this phase (src/sim/cards.ts); empty outside the campaign phases that offer them. */
  cards: CardId[] = [];
  /** The three cards on offer, while the run waits for a pick between waves. */
  offer: OfferCard[] | null = null;
  /** Towers lent by Prototype Clearance for this phase. */
  prototypes: TowerKind[] = [];
  /** Waves after which an offer opens, and the towers Prototype Clearance may lend (the stage's `cards`; unset: never). */
  protected cardPlan: { after: readonly number[]; prototypes?: readonly TowerKind[] } | undefined;
  private offersMade = 0;
  /** Fractions of a credit Salvage Crews has earned, paid once they add up. */
  private salvage = 0;
  /** A stream of its own for the card draw, so the offers never move the streams of the bugs or the towers. */
  private readonly cardRng: () => number;
  /** Campaign dynamics (src/sim/dynamics.ts); unset in free play, where none of it runs. */
  dynamics: Dynamics | undefined;
  supplyCooldown = 0;
  empCooldown = 0;
  /** Supply Drops still in effect: towers within the radius fire faster until `time` runs out. */
  supplies: { x: number; z: number; time: number }[] = [];
  /** The two risks on offer in the break before a marked wave, and the one taken for the next wave. */
  mutatorOffer: MutatorId[] | null = null;
  mutator: MutatorId | null = null;
  private readonly mutatorRng: () => number;
  /** Divisions whose squad is on, and the Tesla-Cryo pairs standing, as last worked out. */
  private squadOn: Division[] = [];
  /** Towers standing in a squad formation (they take its bonus). */
  private squadIds = new Set<number>();
  private links = new Set<string>();
  /** The Commander's skills in force (src/sim/skills.ts); null in free play. */
  skills: SkillRanks | null = null;
  private skillTower: TowerMods | null = null;
  /** The Commander on foot, where the stage fields one. */
  protected hero: CommanderUnit | null = null;
  /** Acid globs in the air (Spitters): drawn as rounds, they never hurt a bug. */
  globs: Projectile[] = [];
  crates: Crate[] = [];
  /** Seconds until the tide brings the next wave onto a field still being fought over; Infinity when it waits for a clear field. */
  pressIn = Infinity;
  /** Seconds left of the Last Stand, and whether it has been spent. */
  standing = 0;
  stood = false;
  /** Fractions of a life owed by small bugs that got through (lanes with a multiplied swarm). */
  private bounty = 0;

  constructor(difficulty: Difficulty, seed: number) {
    this.difficulty = difficulty;
    this.rng = createSeededRandom(seed);
    this.mechRng = createSeededRandom((seed ^ 0x9e3779b9) >>> 0);
    this.cardRng = createSeededRandom((seed ^ 0x85ebca6b) >>> 0);
    this.mutatorRng = createSeededRandom((seed ^ 0xc2b2ae35) >>> 0);
  }

  // ----------------------------------------------------------------- campaign dynamics

  get abilitiesEnabled(): boolean { return !!this.dynamics?.abilities; }

  get commander(): Commander | null { return this.hero?.unit ?? null; }

  /** Sends the Commander to a spot of the field; false without one, while he is down or once the run is over. */
  commandTo(x: number, z: number): boolean { return !this.over && !!this.hero?.order(x, z); }

  /** Whether he stands close enough to rally this tower. */
  rallied(tower: Tower): boolean {
    const c = this.hero?.unit;
    return !!c && c.stance !== 'down' && Math.hypot(tower.x - c.x, tower.z - c.z) <= COMMANDER.rally + this.skillSum((s) => s.hero?.rally);
  }

  /** The sum of one number over the skill ranks in force (0 without any). */
  skillSum(of: Parameters<typeof skillSum>[1]): number { return this.skills ? skillSum(this.skills, of) : 0; }

  /** What the run brings with it: skills, and the cards and credits of the sector before. Called by each mode once its base stands. */
  protected arrive(carry: Carry | undefined, caches: readonly Cache[] | undefined, pay?: readonly number[]): void {
    this.payCurve = pay;
    for (const c of caches ?? []) this.crates.push({ ...this.tileCentre(c.tile[0], c.tile[1]), wave: c.wave, kind: c.kind, held: 0, open: false });
    if (!carry) return;
    this.credits += carry.credits ?? 0;
    for (const id of carry.cards ?? []) { this.cards.push(id); this.applyBase(CARDS[id].base); }
    if (!carry.skills) return;
    this.skills = carry.skills;
    this.skillTower = skillMods(carry.skills);
    this.credits += this.skillSum((s) => s.economy?.credits);
    const lives = this.mode === 'lane' ? this.skillSum((s) => s.base?.lives) : Math.ceil(this.maxLives * this.skillSum((s) => s.base?.livesShare));
    this.lives += lives;
    this.maxLives += lives;
  }

  /** The base, in world units: what the Last Stand is fought around. */
  protected abstract readonly core: { x: number; z: number };

  /** The Commander, the crates and the Last Stand, once a step while the field moves. */
  protected stepField(dt: number): void {
    this.hero?.step(dt);
    this.stepCrates(dt);
    for (const t of this.towers) if (t.jam) t.jam = Math.max(0, t.jam - dt);
    if (this.globs.length) this.stepGlobs(dt);
    if (this.standing > 0) this.standing = Math.max(0, this.standing - dt);
    if (this.dynamics?.lastStand && !this.stood && this.lives > 0 && this.lives <= this.maxLives * STAND.at) this.makeStand();
  }

  private makeStand(): void {
    this.stood = true;
    this.standing = STAND.time + this.skillSum((s) => s.hero?.stand);
    this.strikeCooldown = this.supplyCooldown = this.empCooldown = 0;
    this.lives = Math.min(this.maxLives, this.lives + Math.round(this.maxLives * this.skillSum((s) => s.hero?.standHeal)));
    for (const e of this.enemies) if (e.alive && !e.underground && Math.hypot(e.x - this.core.x, e.z - this.core.z) <= STAND.radius) this.applyStun(e, STAND.stun);
    this.events.push({ type: 'lastStand', x: this.core.x, z: this.core.z, radius: STAND.radius });
  }

  private stepCrates(dt: number): void {
    const c = this.hero?.unit;
    if (!c) return;
    for (const crate of this.crates) {
      if (crate.open || this.wave < crate.wave) continue;
      const near = c.stance !== 'down' && !c.moving && Math.hypot(crate.x - c.x, crate.z - c.z) <= CACHE.reach;
      crate.held = near ? crate.held + dt : 0;
      if (crate.held < CACHE.hold) continue;
      crate.open = true;
      let value = 0;
      if (crate.kind === 'credits') { value = CACHE.credits; this.credits += value; }
      else if (crate.kind === 'repair') { value = Math.min(this.maxLives - this.lives, Math.ceil(this.maxLives * CACHE.repair)); this.lives += value; }
      else this.strikeCooldown = this.supplyCooldown = this.empCooldown = 0;
      this.events.push({ type: 'cache', kind: crate.kind, x: crate.x, z: crate.z, value });
    }
  }

  /** The tide: counts down to the next wave once the last bug of this one is out. True on the step it is due. */
  protected tide(dt: number, spawning: boolean, press: readonly number[] | undefined): boolean {
    const wait = press?.[this.wave - 1] ?? 0;
    if (!wait || spawning || this.wave >= this.totalWaves || this.offer || Number.isFinite(this.nextWaveIn)) { this.pressIn = Infinity; return false; }
    this.pressIn = (Number.isFinite(this.pressIn) ? this.pressIn : wait) - dt;
    if (this.pressIn > 0) return false;
    this.pressIn = Infinity;
    return true;
  }

  // ----------------------------------------------------------------- the newer bugs

  /** Makes this bug a champion: tougher, dearer, hard to stop (its health comes from the wave). */
  crown(e: Enemy, champion: Champion): void {
    e.elite = champion;
    e.swell = 1;
    if (BLOWS[champion.name]) e.blow = { phase: 'ready', timer: BLOW.first, marks: [] };
  }

  /** A boss that warns or has its guard down stands where it is and does nothing else. */
  protected held(e: Enemy): boolean { return !!e.blow && e.blow.phase !== 'ready'; }

  private blowEvent(op: Extract<SimEvent, { type: 'blow' }>['op'], e: Enemy): void {
    const name = e.elite!.name;
    this.events.push({ type: 'blow', op, name, id: BLOWS[name].id, x: e.x, z: e.z, marks: e.blow!.marks });
  }

  /** What the blow would fall on from here, or nothing if it is not worth stopping for yet. */
  private aimBlow(e: Enemy, spec: BlowSpec): BlowMark[] {
    const near = this.towers.map((t) => ({ t, d: Math.hypot(t.x - e.x, t.z - e.z) })).filter((o) => o.d <= spec.reach).sort((a, b) => a.d - b.d || a.t.id - b.t.id);
    const on = ({ t }: { t: Tower }): BlowMark => ({ x: t.x, z: t.z, r: 0.55, tower: t.id });
    switch (spec.id) {
      case 'rally': return this.enemies.some((o) => o.alive && o !== e && Math.hypot(o.x - e.x, o.z - e.z) <= spec.reach) ? [{ x: e.x, z: e.z, r: spec.reach }] : [];
      case 'clutch': { const at = this.nursery(e); return at ? [{ ...at, r: 0.9 }] : []; }
      case 'barrage': return near.slice(0, BARRAGE_GUNS).map(on);
      case 'undermine': return near.slice(0, 1).map(on);
      case 'reap': return near.sort((a, b) => b.t.spent - a.t.spent || a.d - b.d || a.t.id - b.t.id).slice(0, 1).map(on);
      default: return near.length || this.builtNear(e.x, e.z, spec.reach) ? [{ x: e.x, z: e.z, r: spec.reach }] : [];
    }
  }

  private landBlow(e: Enemy, spec: BlowSpec): void {
    if (spec.id === 'rally') { for (const o of this.enemies) if (o.alive && o !== e && !o.boss && Math.hypot(o.x - e.x, o.z - e.z) <= spec.reach) o.haste = Math.max(o.haste ?? 0, spec.haste!); return; }
    if (spec.id === 'clutch') { this.lay(e, spec.brood!); return; }
    for (const mark of e.blow!.marks) {
      // A gun sold in time is out of the way; the spot is hit all the same.
      for (const t of this.towers) if (mark.tower !== undefined ? t.id === mark.tower : Math.hypot(t.x - mark.x, t.z - mark.z) <= mark.r) t.jam = Math.max(t.jam ?? 0, spec.jam!);
      if (spec.id === 'barrage') this.spit(e, mark.x, mark.z);
      if (spec.wound) this.wound(mark, spec.wound);
    }
  }

  private stepBlow(e: Enemy, b: BlowState, dt: number): void {
    const spec = BLOWS[e.elite!.name];
    b.timer -= dt;
    if (b.phase === 'ready') {
      if (b.timer > 0 || e.underground || e.stun > 0) return;
      b.marks = this.aimBlow(e, spec);
      if (!b.marks.length) return;
      b.phase = 'warn';
      b.timer = BLOW.warn;
      this.blowEvent('warn', e);
    } else if (b.timer > 0) this.reveal(e, 0.3); // Nothing hides while it does this.
    else if (b.phase === 'warn') {
      this.landBlow(e, spec);
      b.phase = 'open';
      b.timer = BLOW.open;
      this.blowEvent('hit', e);
    } else {
      b.phase = 'ready';
      b.timer = e.hp < e.maxHp / 2 ? BLOW.hurried : BLOW.every;
      this.blowEvent('over', e);
    }
  }

  /** An artillery Strike or an EMP during the warning: the blow never lands and its guard stays down for longer. */
  private breakBlow(e: Enemy): void {
    const b = e.blow;
    if (!e.alive || b?.phase !== 'warn') return;
    b.phase = 'open';
    b.timer = BLOW.broken;
    this.blowEvent('broken', e);
  }

  /** Where a boss would lay its clutch, or null if there is no room for it. */
  protected abstract nursery(e: Enemy): { x: number; z: number } | null;
  protected abstract lay(e: Enemy, count: number): void;
  /** Whether anything a blow could break stands there, guns apart. */
  protected builtNear(_x: number, _z: number, _r: number): boolean { return false; }
  /** Takes a share of the full health of whatever stands inside the mark; only a siege has such things. */
  protected wound(_mark: BlowMark, _share: number): void {}

  /** Lives a bug takes when it gets through, before fractions add up. */
  protected leakOf(e: Enemy): number {
    return (ENEMIES[e.kind].leak + (e.elite && !e.boss && e.kind !== 'leviathan' ? ELITE[e.elite.rank].leak : 0)) * thin.bite(e.swell ?? 1);
  }

  /** Menders heal and Howlers drive the bugs around them; a Spitter's timer runs here and each mode decides what it spits at. */
  private stepTrait(e: Enemy, dt: number): void {
    if (e.kind === 'mender') {
      e.trait = (e.trait ?? 1) - dt;
      if (e.trait > 0 || e.stun > 0) return;
      e.trait = 1;
      let healed = false;
      for (const o of this.enemies) {
        if (!o.alive || o === e || o.hp >= o.maxHp || Math.hypot(o.x - e.x, o.z - e.z) > TRAITS.mender.radius) continue;
        // A champion takes a fraction of it, or a pack of Menders would make it immortal.
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * TRAITS.mender.heal * (o.elite || o.boss || o.kind === 'leviathan' ? 0.15 : 1));
        healed = true;
      }
      if (healed) this.events.push({ type: 'trait', trait: 'heal', x: e.x, z: e.z, radius: TRAITS.mender.radius });
    } else if (e.kind === 'howler') {
      e.trait = (e.trait ?? 0) - dt;
      if (e.trait > 0 || e.stun > 0) return;
      e.trait = 0.4;
      for (const o of this.enemies) if (o.alive && o.kind !== 'howler' && !o.boss && Math.hypot(o.x - e.x, o.z - e.z) <= TRAITS.howler.radius) o.haste = 0.6;
    } else if (e.kind === 'spitter') e.trait = Math.max(0, (e.trait ?? TRAITS.spitter.every * 0.5) - dt);
  }

  /** Puts a glob in the air towards a point; what it does there is the caller's business (it has already happened to the rules). */
  protected spit(e: Enemy, x: number, z: number): void {
    e.trait = TRAITS.spitter.every;
    const y = ENEMIES.spitter.hover;
    this.globs.push({ id: this.plantId(), kind: 'polymer', x: e.x, y, z: e.z, sx: e.x, sy: y, sz: e.z, tx: x, ty: 0.4, tz: z, target: -1, t: 0, duration: TRAITS.spitter.flight, damage: 0, splash: 0, owner: 0, level: 0, struck: [], bounces: 0 });
  }

  private stepGlobs(dt: number): void {
    for (const g of this.globs) {
      g.t += dt / g.duration;
      const k = Math.min(1, g.t);
      g.x = g.sx + (g.tx - g.sx) * k;
      g.z = g.sz + (g.tz - g.sz) * k;
      g.y = g.sy + (g.ty - g.sy) * k + Math.sin(k * Math.PI) * 0.9;
      if (k >= 1) this.events.push({ type: 'trait', trait: 'spit', x: g.tx, z: g.tz, radius: 0.6 });
    }
    this.globs = this.globs.filter((g) => g.t < 1);
  }

  /** Hatchlings out of a Broodsac that has just burst. */
  protected abstract burst(e: Enemy, count: number, hp: number): void;

  /** Divisions with a squad formation standing (three towers side by side), lowest first. */
  squads(): Division[] { return this.squadOn; }

  /** Whether this tower stands in a squad formation. */
  inSquad(t: Tower): boolean { return this.squadIds.has(t.id); }

  /** Whether a Cryo stands next to this tower (Thermal Shock). */
  linkedCryo(t: Tower): boolean {
    return this.towers.some((c) => c.kind === 'cryo' && c.id !== t.id && Math.hypot(c.x - t.x, c.z - t.z) <= COMBO.link);
  }

  /** The Cryo beside a tower, for the wire drawn between them. */
  private cryoBeside(t: Tower): Tower | undefined {
    return this.towers.find((c) => c.kind === 'cryo' && Math.hypot(c.x - t.x, c.z - t.z) <= COMBO.link);
  }

  /** A Tesla's hit on a chilled bug with a Cryo beside it is doubled; the first such hit of a discharge shows the wire. */
  thermal(t: Tower, e: Enemy, damage: number, show: boolean): number {
    if (!this.dynamics?.combos || !((e.chill ?? 0) > 0)) return damage;
    const cryo = this.cryoBeside(t);
    if (!cryo) return damage;
    if (show) this.events.push({ type: 'combo', combo: 'thermal', x: e.x, y: ENEMIES[e.kind].hover, z: e.z, from: { x: cryo.x, z: cryo.z }, to: { x: t.x, z: t.z } });
    return damage * COMBO.thermalMult;
  }

  /** Flashpoint: fire on a coated bug uses up the coat, burns twice as long and bursts on everything around it. Says whether it went off. */
  flashpoint(e: Enemy, t: Tower, dps: number, time: number): boolean {
    if (!this.dynamics?.combos || !e.alive || !e.coat) return false;
    e.coat = null;
    this.applyBurn(e, dps, time * COMBO.flashBurn, t.id);
    const damage = COMBO.flashDamage + COMBO.flashPerLevel * t.level;
    const x = e.x, z = e.z;
    this.events.push({ type: 'combo', combo: 'flashpoint', x, y: ENEMIES[e.kind].hover, z, radius: COMBO.flashRadius });
    for (const o of this.enemies) {
      if (o.alive && !o.underground && Math.hypot(o.x - x, o.z - z) <= COMBO.flashRadius + ENEMIES[o.kind].radius * 0.5) this.damage(o, damage, t, true);
    }
    return true;
  }

  /** Works out the squads and the Tesla-Cryo links again, and announces what changed (rings and wires on the field). */
  private refreshDynamics(): void {
    const d = this.dynamics;
    if (!d) return;
    if (d.squads) {
      // A tower with two or more of its division beside it is in formation, and so are those beside it.
      const ids = new Set<number>();
      for (const t of this.towers) {
        const div = TOWERS[t.kind].div;
        const mates = this.towers.filter((o) => o.id !== t.id && TOWERS[o.kind].div === div && Math.hypot(o.x - t.x, o.z - t.z) <= SQUAD_LINK);
        if (mates.length + 1 >= SQUAD_SIZE) { ids.add(t.id); for (const m of mates) ids.add(m.id); }
      }
      const on: Division[] = [];
      for (const div of [1, 2, 3, 4] as Division[]) if (this.towers.some((t) => ids.has(t.id) && TOWERS[t.kind].div === div)) on.push(div);
      for (const div of [1, 2, 3, 4] as Division[]) {
        const formed = this.towers.filter((t) => ids.has(t.id) && TOWERS[t.kind].div === div);
        const grew = formed.some((t) => !this.squadIds.has(t.id));
        if (grew || this.squadOn.includes(div) !== on.includes(div)) this.events.push({ type: 'squad', div, on: on.includes(div), towers: formed });
      }
      this.squadOn = on;
      this.squadIds = ids;
    }
    if (d.combos) {
      const now = new Set<string>();
      for (const t of this.towers) {
        if (t.kind !== 'tesla') continue;
        for (const c of this.towers) {
          if (c.kind !== 'cryo' || Math.hypot(c.x - t.x, c.z - t.z) > COMBO.link) continue;
          const key = `${t.id}:${c.id}`;
          now.add(key);
          if (!this.links.has(key)) this.events.push({ type: 'link', a: c, b: t });
        }
      }
      this.links = now;
    }
  }

  /** How fast the abilities recharge: faster with a support squad. */
  private get rechargeRate(): number {
    return (this.squadOn.includes(4) ? 1 + (SQUAD[4].recharge ?? 0) : 1) + this.skillSum((s) => s.hero?.recharge);
  }

  /** The Strike's (and the abilities') recharge and the Supply Drops running out, on the combat clock. */
  protected tickCooldowns(dt: number): void {
    const step = this.squadOn.length || this.skills ? dt * this.rechargeRate : dt;
    this.strikeCooldown = Math.max(0, this.strikeCooldown - step);
    if (!this.dynamics?.abilities) return;
    this.supplyCooldown = Math.max(0, this.supplyCooldown - step);
    this.empCooldown = Math.max(0, this.empCooldown - step);
    if (this.supplies.length) {
      for (const s of this.supplies) s.time -= dt;
      this.supplies = this.supplies.filter((s) => s.time > 0);
    }
  }

  /** An early call during a break: every cooldown loses half the seconds skipped. */
  protected earlyCut(seconds: number): void {
    if (!this.dynamics?.earlyCall || seconds <= 0) return;
    const cut = seconds * ABILITIES.earlyCut;
    this.strikeCooldown = Math.max(0, this.strikeCooldown - cut);
    this.supplyCooldown = Math.max(0, this.supplyCooldown - cut);
    this.empCooldown = Math.max(0, this.empCooldown - cut);
  }

  /** Supply Drop: the towers within its radius fire faster for a while. */
  supply(x: number, z: number): boolean {
    if (!this.dynamics?.abilities || this.phase !== 'running' || this.supplyCooldown > 0) return false;
    this.supplyCooldown = ABILITIES.supply.cooldown;
    this.supplies.push({ x, z, time: ABILITIES.supply.time });
    this.events.push({ type: 'supply', x, z, radius: ABILITIES.supply.radius });
    return true;
  }

  /** EMP: every bug on the field is stunned; a boss shrugs the stun off and is only slowed. */
  emp(): boolean {
    if (!this.dynamics?.abilities || this.phase !== 'running' || this.empCooldown > 0) return false;
    this.empCooldown = ABILITIES.emp.cooldown;
    for (const e of this.enemies) {
      if (!e.alive || e.underground) continue;
      this.breakBlow(e);
      if (!this.applyStun(e, ABILITIES.emp.stun)) {
        e.slow = Math.max(e.slow, ABILITIES.emp.bossSlow);
        e.slowTime = Math.max(e.slowTime, ABILITIES.emp.stun);
      }
    }
    this.events.push({ type: 'emp' });
    return true;
  }

  /** Opens the mutator offer when the next wave is a marked one. */
  protected openMutators(): void {
    if (!this.dynamics?.mutators?.includes(this.wave + 1) || this.over) return;
    this.mutatorOffer = drawMutators(this.mutatorRng);
    this.events.push({ type: 'mutators', options: this.mutatorOffer });
  }

  /** Takes a risk for the next wave: its credits are paid now. */
  takeMutator(index: number): boolean {
    const id = this.mutatorOffer?.[index];
    if (!id) return false;
    this.mutatorOffer = null;
    this.mutator = id;
    this.credits += MUTATORS[id].reward;
    this.events.push({ type: 'mutator', id });
    return true;
  }

  /** What the wave being called is changed by (the mutator taken, if any); the offer and the mutator are used up. */
  protected waveMods(): { hp: number; count: number; gap: number } {
    const m = this.mutator ? MUTATORS[this.mutator] : null;
    this.mutatorOffer = null;
    this.mutator = null;
    return { hp: m?.hp ?? 1, count: m?.count ?? 1, gap: m?.gap ?? 1 };
  }

  /** The tower's numbers with its squad, any Supply Drop over it and the Commander's rally. */
  private dynamic(tower: Tower, level: TowerLevel): TowerLevel {
    let rate = 1, damage = 1, range = 1;
    if (this.squadIds.has(tower.id)) {
      const div = TOWERS[tower.kind].div;
      {
        const sq = SQUAD[div];
        rate += sq.rate ?? 0; damage += sq.damage ?? 0; range += sq.range ?? 0;
      }
    }
    for (const s of this.supplies) if (Math.hypot(tower.x - s.x, tower.z - s.z) <= ABILITIES.supply.radius) { rate *= ABILITIES.supply.rate; break; }
    if (this.rallied(tower)) rate *= 1 + COMMANDER.rallyRate + this.skillSum((s) => s.hero?.rallyRate);
    if (this.standing > 0) rate *= STAND.rate;
    if (rate === 1 && damage === 1 && range === 1) return level;
    return { ...level, rate: level.rate * rate, damage: level.damage * damage, range: level.range * range };
  }

  // ----------------------------------------------------------------- field orders

  /** Opens an offer if a marked wave has been cleared since the last one (called by each mode after its clear, unless the run is over). */
  protected maybeOffer(): void {
    this.openMutators();
    const marked = this.cardPlan?.after[this.offersMade];
    if (marked === undefined || this.wave < marked || this.over) return;
    this.offer = drawOffer({
      mode: this.mode, arsenal: this.arsenal, taken: this.cards, offerIndex: this.offersMade === 0 ? 0 : 1,
      wavesLeftWithBonus: Math.max(0, this.totalWaves - this.wave - 1), prototypeCandidates: this.cardPlan?.prototypes ?? [],
    }, this.cardRng);
    this.offersMade += 1;
    this.events.push({ type: 'offer', cards: this.offer });
  }

  /** Takes the card in this slot of the pending offer: it holds until the end of the phase. */
  takeCard(index: number): boolean {
    const card = this.offer?.[index];
    if (!card) return false;
    this.offer = null;
    this.cards.push(card.id);
    const def = CARDS[card.id];
    if (def.economy?.credits) this.credits += def.economy.credits;
    if (card.prototype) this.prototypes.push(card.prototype);
    this.applyBase(def.base);
    // A Strike card shortens the recharge already running too, so the wait is never longer than the new recharge.
    this.strikeCooldown = Math.min(this.strikeCooldown, this.strikeRecharge);
    this.events.push({ type: 'card', card });
    return true;
  }

  /** What a card does to the base when it is taken; the siege adds the walls. */
  protected applyBase(base: (typeof CARDS)[CardId]['base']): void {
    if (base?.lives && this.mode === 'lane') { this.lives += base.lives; this.maxLives += base.lives; }
    if (base?.livesShare && this.mode === 'siege') {
      const extra = Math.ceil(this.maxLives * base.livesShare);
      this.lives += extra;
      this.maxLives += extra;
    }
  }

  /** The sum of one numeric field over the cards taken. */
  protected cardSum(of: (card: (typeof CARDS)[CardId]) => number | undefined): number { return cardSum(this.cards, of); }

  /** A wave's clear bonus with War Bonds (also when a merged early call pays it; never the time skipped in a break). */
  /** The stage's pay in the wave being fought (`pay`). */
  private payCurve: readonly number[] | undefined;
  private get payRate(): number { return this.payCurve?.[Math.max(0, this.wave - 1)] ?? 1; }

  protected clearPay(base: number): number {
    const bonus = Math.round(base * this.payRate);
    const extra = this.cardSum((c) => c.economy?.clearBonus);
    return extra ? Math.round(bonus * (1 + extra)) : bonus;
  }

  /** A kill's credits with Salvage Crews; the fractions add up across kills. */
  private killPay(reward: number): number {
    const extra = this.cardSum((c) => c.economy?.killCredits) + this.skillSum((s) => s.economy?.killCredits);
    if (!extra) return reward;
    this.salvage += reward * extra;
    const paid = Math.floor(this.salvage + 1e-9);
    this.salvage -= paid;
    return reward + paid;
  }

  /** Seconds the Strike takes to recharge. */
  get strikeRecharge(): number { return STRIKE.cooldown / (1 + this.cardSum((c) => c.base?.strikeRecharge)); }
  /** Damage of a Strike landing now. */
  get strikeDamage(): number { return (STRIKE.damage + STRIKE.damagePerWave * this.wave) * (1 + this.cardSum((c) => c.base?.strikeDamage)); }

  /** The next number of the mechanics' own random stream. */
  mechRandom(): number { return this.mechRng(); }

  /** Puts a round in the air for a tower mechanic: the sim numbers it, the mechanic's `land` hook decides what happens when it arrives. */
  launch(round: Omit<Projectile, 'id'>): Projectile {
    const p: Projectile = { id: this.nextId++, ...round };
    this.projectiles.push(p);
    return p;
  }

  /** Points a tower with a reticle at the ground, or (z null) hands it back to the automatic aim. */
  setAim(towerId: number, x: number, z: number | null): void {
    const tower = this.towers.find((t) => t.id === towerId);
    if (tower) tower.aim = z === null ? null : { x, z };
  }

  /** Where a bug will be after this many seconds, for a tower that lobs its rounds. */
  lead(e: Enemy, seconds: number, out: { x: number; z: number }): void { this.predict(e, seconds, out); }

  abstract get totalWaves(): number;
  /** Seconds of the countdown between waves. */
  abstract get breakLength(): number;
  /** Whether the player may start the next wave now. */
  abstract get canCallWave(): boolean;
  /** Credits paid for calling now. */
  abstract get earlyBonus(): number;
  abstract callWave(): boolean;
  /** Puts a bug of this kind on the field (lane: `where` is the distance along the path; siege: the point it climbs out at). Tests use it to set a scene. */
  abstract spawn(kind: EnemyKind, hpScale: number, where?: number | { x: number; z: number }): Enemy;
  /** The bugs still to come up, the next one first: the rest of the wave being fought, then the wave after it. For the view; it changes nothing. */
  abstract incoming(max: number): { kind: EnemyKind; side?: Side; route?: number }[];
  abstract canBuild(col: number, row: number): boolean;
  abstract place(kind: TowerKind, col: number, row: number): Tower | null;
  abstract sell(id: number): boolean;
  /** Where a Mine seeder at (x, z) may plant within `range`, with the traffic each place sees (the most first is not implied). */
  abstract mineSpots(x: number, z: number, range: number): MineSpot[];
  /** Whether an engineer's mini may stand on a tile: off the road and off every tower (the lane lets it stand where no pad is: notes C2, minis off-pad). */
  abstract canStandMini(col: number, row: number): boolean;
  /** Centre of a tile in world units. */
  abstract tileCentre(col: number, row: number): { x: number; z: number };
  /** A tile is taken by a tower or a wall: a mini standing there gives way. */
  protected freeTile(col: number, row: number): void {
    if (this.minis.length) this.minis = this.minis.filter((m) => m.col !== col || m.row !== row);
  }
  abstract step(dt: number): void;
  /** What the wave with this zero-based index brings. */
  abstract preview(waveIndex: number): WavePreview[];
  /** Higher means closer to doing harm; decides the 'first' target. */
  protected abstract progress(e: Enemy): number;
  /** How far along its way in a bug is (higher is closer to the base), for mechanics that aim at the first in line. */
  progressOf(e: Enemy): number { return this.progress(e); }
  /** Where a bug will be after this many seconds, for unguided rounds. */
  protected abstract predict(e: Enemy, seconds: number, out: { x: number; z: number }): void;
  /** The Queen releases hatchlings when badly hurt. */
  protected abstract brood(e: Enemy): void;
  protected reward(e: Enemy): number { return this.shared(ENEMIES[e.kind].reward, e); }

  /** A bug of a multiplied wave pays its share; the fractions add up across kills. */
  protected shared(reward: number, e: Enemy): number {
    const pay = this.payRate;
    if ((e.swell ?? 1) === 1 && this.bounty === 0 && pay === 1) return reward;
    this.bounty += reward * thin.reward(e.swell ?? 1) * pay;
    const paid = Math.floor(this.bounty + 1e-9);
    this.bounty = Math.max(0, this.bounty - paid);
    return paid;
  }

  canUse(kind: TowerKind): boolean { return this.arsenal.includes(kind) || this.prototypes.includes(kind); }

  /** What may be built now: the stage's arsenal and any tower lent by Prototype Clearance (the dock lays these out). */
  get buildable(): readonly TowerKind[] {
    return this.prototypes.length ? [...this.arsenal, ...this.prototypes.filter((k) => !this.arsenal.includes(k))] : this.arsenal;
  }

  /** True when the run already keeps as many towers of this kind as it may (`TowerSpec.limit`); selling one frees a slot. */
  atLimit(kind: TowerKind): boolean {
    const cap = TOWERS[kind].limit;
    return cap !== undefined && this.towers.filter((t) => t.kind === kind).length >= cap;
  }

  /** What the towers standing now pay when a wave is cleared (extractors). */
  get income(): number {
    return this.towers.reduce((sum, t) => sum + (TOWERS[t.kind].levels[t.level].income ?? 0), 0);
  }

  /** Credits a tower hands over (income towers, from their `clear` hook). */
  pay(tower: Tower, amount: number): void {
    if (amount <= 0) return;
    this.credits += amount;
    tower.earned += amount;
    this.events.push({ type: 'income', tower, value: amount });
  }

  /** Runs every tower's wave-clear hook; returns the credits they paid. Called by each mode right after its clear bonus. */
  protected collectIncome(early = false): number {
    const before = this.credits;
    for (const t of this.towers) MECHANICS[t.kind]?.clear?.(this, t, this.stats(t), early);
    return this.credits - before;
  }

  get over(): boolean { return this.phase === 'won' || this.phase === 'lost'; }

  stats(tower: Tower, level = tower.level, vet = tower.vet ?? 0): TowerLevel {
    const plain = TOWERS[tower.kind].levels[level];
    const base = vet ? { ...plain, damage: plain.damage * (1 + VETERAN.damage * vet), ...(plain.dot ? { dot: plain.dot * (1 + VETERAN.damage * vet) } : {}) } : plain;
    const boosted = tower.amp ? { ...base, damage: Math.round(base.damage * AMP_BONUS) } : base;
    const own = tower.high ? { ...boosted, range: boosted.range * (1 + TERRAIN.highRange) } : boosted;
    const aided = this.auras.length === 0 ? own : this.buffed(tower, own);
    const ordered = this.cards.length === 0 ? aided : this.ordered(tower.kind, aided);
    const skilled = this.skillTower ? applyTowerMods(ordered, this.skillTower, false) : ordered;
    return this.dynamics ? this.dynamic(tower, skilled) : skilled;
  }

  /** The tower's numbers with the Field Orders taken this phase, applied after the amp and the auras. */
  private ordered(kind: TowerKind, level: TowerLevel): TowerLevel {
    return applyTowerMods(level, stackMods(this.cards, kind), this.lives >= this.maxLives);
  }

  /** The tower's numbers with every aura that reaches it: only the strongest `max` neighbours of an aura's owner take it. */
  private buffed(tower: Tower, own: TowerLevel): TowerLevel {
    let rate = 0, damage = 0, range = 0, pierce = 0;
    for (const aura of this.auras) {
      if (aura.owner === tower.id) continue;
      const source = this.towers.find((t) => t.id === aura.owner);
      if (!source || Math.hypot(tower.x - source.x, tower.z - source.z) > aura.radius) continue;
      if (!this.reached(aura, source).includes(tower.id)) continue;
      rate += aura.rate;
      if (!aura.damageSkip?.includes(tower.kind)) damage += aura.damage;
      range += aura.range;
      pierce = Math.max(pierce, aura.armorPierce);
    }
    if (rate === 0 && damage === 0 && range === 0 && pierce === 0) return own;
    return { ...own, rate: own.rate * (1 + rate), damage: own.damage + damage, range: own.range * (1 + range), armorPierce: Math.max(own.armorPierce ?? 0, pierce) };
  }

  /** Who each aura reaches, worked out once per step (thermal vision asks for every hidden bug a tower looks at). */
  private readonly reach = new Map<Aura, number[]>();

  /** Forgets who the auras reach: called at the start of each step and whenever a tower is placed, upgraded, sold or destroyed. */
  protected towersChanged(): void {
    this.reach.clear();
    if (this.dynamics) this.refreshDynamics();
  }

  private reached(aura: Aura, source: Tower): number[] {
    let ids = this.reach.get(aura);
    if (!ids) { ids = this.auraTargets(aura, source); this.reach.set(aura, ids); }
    return ids;
  }

  /** Ids of the towers an aura reaches: those in its radius that fight (not economy or support), best damage per second first. */
  private auraTargets(aura: Aura, source: Tower): number[] {
    return this.towers
      .filter((t) => t.id !== source.id && Math.hypot(t.x - source.x, t.z - source.z) <= aura.radius
        && !TOWERS[t.kind].roles.some((r) => r === 'economy' || r === 'support') && (!aura.kit || !!TOWERS[t.kind].kit?.includes(aura.kit)))
      .map((t) => ({ id: t.id, dps: TOWERS[t.kind].levels[t.level].damage * TOWERS[t.kind].levels[t.level].rate }))
      .sort((a, b) => b.dps - a.dps || a.id - b.id)
      .slice(0, aura.max)
      .map((t) => t.id);
  }

  towerAt(col: number, row: number): Tower | undefined {
    return this.towers.find((t) => t.col === col && t.row === row);
  }

  /** Adds a paid-for tower to the field; each mode decides where that is allowed. */
  protected createTower(kind: TowerKind, col: number, row: number, x: number, z: number, amp: boolean): Tower {
    this.freeTile(col, row);
    const cost = TOWERS[kind].levels[0].cost;
    this.credits -= cost;
    const tower: Tower = {
      id: this.nextId++, kind, level: 0, col, row, x, z,
      cooldown: 0.25, yaw: -Math.PI / 2, recoil: 0, mode: kind === 'rail' || kind === 'plasma' ? 'strong' : 'first',
      amp, spent: cost, kills: 0, age: 0, earned: 0,
    };
    this.towers.push(tower);
    this.towersChanged();
    this.events.push({ type: 'place', tower, value: cost });
    return tower;
  }

  upgradeCost(tower: Tower): number | null {
    const levels = TOWERS[tower.kind].levels, vet = tower.vet ?? 0;
    // Past Mk III only a tower that fights has something to gain.
    if (tower.level >= 2 && (!this.dynamics?.veterans || vet >= VETERAN.max || !(levels[2].damage || levels[2].dot))) return null;
    const cost = tower.level >= 2 ? Math.round(levels[2].cost * VETERAN.cost[vet]) : levels[tower.level + 1].cost;
    const discount = (this.cards.length ? this.cardSum((c) => c.economy?.upgradeDiscount) : 0) + this.skillSum((s) => s.economy?.upgradeDiscount);
    return discount ? Math.floor(cost * (1 - discount)) : cost;
  }

  upgrade(id: number): boolean {
    const tower = this.towers.find((t) => t.id === id);
    if (!tower || this.over) return false;
    const cost = this.upgradeCost(tower);
    if (cost === null || this.credits < cost) return false;
    this.credits -= cost;
    tower.spent += cost;
    if (tower.level < 2) tower.level += 1; else tower.vet = (tower.vet ?? 0) + 1;
    this.towersChanged();
    this.events.push({ type: 'upgrade', tower, value: cost });
    return true;
  }

  sellValue(tower: Tower): number { return Math.floor(tower.spent * SELL_REFUND); }

  strike(x: number, z: number): boolean {
    if (!this.strikeEnabled || this.phase !== 'running' || this.strikeCooldown > 0) return false;
    this.strikeCooldown = this.strikeRecharge;
    this.strikes.push({ x, z, time: STRIKE.delay });
    this.events.push({ type: 'strikeMark', x, z });
    return true;
  }

  /** A new bug with full health, already scaled; the caller places it. */
  protected createEnemy(kind: EnemyKind, scale: number, dist: number, lane: number): Enemy {
    const spec = ENEMIES[kind];
    return {
      id: this.nextId++, kind, dist, lane,
      x: 0, z: 0, dx: 1, dz: 0,
      hp: spec.hp * scale, maxHp: spec.hp * scale, shield: spec.shield * scale, maxShield: spec.shield * scale,
      slow: 0, slowTime: 0, shieldDelay: 0, hitFlash: 0, age: 0, phase: 0, alive: true, attacking: false,
      burn: null, coat: null, stun: 0, reveal: 0, underground: false, camo: !!spec.camo,
      ...(kind === 'ram' ? { boss: { phase: 'walk', timer: 0, from: 0, to: 0, armorOff: false, enraged: false, charges: 0, drain: 0 } satisfies BossState } : {}),
    };
  }

  /** Armor against ordinary rounds: the Ram loses it while stunned, and acid corrodes it (never below zero). */
  protected armorOf(e: Enemy): number {
    const armor = e.boss?.armorOff || e.blow?.phase === 'open' ? 0 : ENEMIES[e.kind].armor + (e.elite && !e.boss && e.kind !== 'leviathan' ? ELITE[e.elite.rank].armor : 0);
    return e.coat && e.coat.corrode > 0 ? Math.max(0, armor - e.coat.corrode) : armor;
  }

  /** Fire: refreshes the timer and keeps the stronger burn; two flames never add up. */
  applyBurn(e: Enemy, dps: number, time: number, owner = 0): void {
    if (!e.alive) return;
    e.burn = e.burn ? { dps: Math.max(e.burn.dps, dps), time: Math.max(e.burn.time, time), owner: dps >= e.burn.dps ? owner : e.burn.owner } : { dps, time, owner };
  }

  /** Acid: every number keeps the strongest value applied; the timer refreshes. */
  applyCoat(e: Enemy, coat: { slow: number; dot: number; corrode: number }, time: number, owner = 0): void {
    if (!e.alive) return;
    const c = e.coat;
    e.coat = c
      ? { slow: Math.max(c.slow, coat.slow), dot: Math.max(c.dot, coat.dot), corrode: Math.max(c.corrode, coat.corrode), time: Math.max(c.time, time), owner: c.owner }
      : { ...coat, time, owner };
  }

  /** Stuns for the longer of the two times. The Queen and the Ram are immune; says whether the stun took. */
  applyStun(e: Enemy, seconds: number): boolean {
    if (!e.alive || e.kind === 'leviathan' || e.kind === 'ram' || e.elite?.rank === 'boss') return false;
    e.stun = Math.max(e.stun, e.elite ? seconds / 2 : seconds);
    return true;
  }

  /** Marks a bug as seen by every tower for a while (not an underground one: only detectors reach it). */
  reveal(e: Enemy, seconds: number): void {
    if (e.alive) e.reveal = Math.max(e.reveal, seconds);
  }

  /** Whether a tower sees hidden bugs: a detector itself, or inside the thermal aura of a Radar (only the towers that aura reaches). */
  detects(t: Tower): boolean {
    if (TOWERS[t.kind].roles.includes('detect')) return true;
    for (const aura of this.auras) {
      if (!aura.detect || aura.owner === t.id) continue;
      const source = this.towers.find((s) => s.id === aura.owner);
      if (source && Math.hypot(t.x - source.x, t.z - source.z) <= aura.radius && this.reached(aura, source).includes(t.id)) return true;
    }
    return false;
  }

  /** Whether the ground has shut the tower down for now. Never, except by a lava vent of a lane stage (Sim overrides it). */
  offline(_t: Tower): boolean { return false; }

  /** Whether the tower has a line of fire to the bug. Always, except in a lane stage with walls (Sim overrides it). */
  sight(_t: Tower, _e: Enemy): boolean { return true; }

  /** Whether a tower may pick this bug: it needs a line of fire, camouflaged bugs need a reveal or a detector, underground ones a detector. */
  canTarget(e: Enemy, t: Tower): boolean {
    if (!this.sight(t, e)) return false;
    if (!e.camo && !e.underground) return true;
    if (this.detects(t)) return true;
    return e.camo && !e.underground && e.reveal > 0;
  }

  /** Burn and acid tick true damage; neither flashes the bug, a DoT is not a hit. */
  private tickStatuses(e: Enemy, dt: number): void {
    if (e.burn) {
      const part = Math.min(dt, e.burn.time);
      const flash = e.hitFlash;
      this.damage(e, e.burn.dps * part, this.towers.find((t) => t.id === e.burn!.owner) ?? null, true);
      e.hitFlash = flash;
      if (e.alive) { e.burn.time -= dt; if (e.burn.time <= 0) e.burn = null; }
    }
    if (e.alive && e.coat) {
      const c = e.coat;
      e.slow = Math.max(e.slow, c.slow);
      e.slowTime = Math.max(e.slowTime, dt * 1.5);
      if (c.dot > 0) {
        const flash = e.hitFlash;
        this.damage(e, c.dot * Math.min(dt, c.time), this.towers.find((t) => t.id === c.owner) ?? null, true);
        e.hitFlash = flash;
      }
      if (e.alive) { c.time -= dt; if (c.time <= 0) e.coat = null; }
    }
    if (e.alive) {
      if (e.stun > 0) e.stun = Math.max(0, e.stun - dt);
      if (e.reveal > 0) e.reveal = Math.max(0, e.reveal - dt);
    }
  }

  /**
   * The Burrower's cycle runs on its own age: up for `BURROW.surfaced` seconds, down for `BURROW.underground`, up again. A bug that was biting
   * on the step before stays on the surface (in the siege it must surface to cross or chew a wall).
   */
  private cycle(e: Enemy): void {
    e.underground = !e.attacking && !this.held(e) && e.age % (BURROW.surfaced + BURROW.underground) >= BURROW.surfaced;
  }

  /** Hit flash, slow wearing off and shields recharging; the same in both modes. */
  protected recover(e: Enemy, dt: number): void {
    e.age += dt;
    if (ENEMIES[e.kind].burrow) this.cycle(e);
    e.hitFlash = Math.max(0, e.hitFlash - dt * 7);
    if (e.slowTime > 0) { e.slowTime -= dt; if (e.slowTime <= 0) e.slow = 0; }
    if (e.maxShield > 0) {
      e.shieldDelay -= dt;
      if (e.shieldDelay <= 0) e.shield = Math.min(e.maxShield, e.shield + e.maxShield * 0.12 * dt);
    }
    if (e.burn || e.coat || e.stun > 0 || e.reveal > 0) this.tickStatuses(e, dt);
    if (e.chill) e.chill = Math.max(0, e.chill - dt);
    if (e.haste) e.haste = Math.max(0, e.haste - dt);
    if (e.alive && ENEMIES[e.kind].special) this.stepTrait(e, dt);
    if (e.alive && e.blow) this.stepBlow(e, e.blow, dt);
  }

  /** How much of its speed a bug keeps while slowed; the Queen shrugs off half, and a stunned bug keeps none. */
  protected pace(e: Enemy): number {
    if (e.stun > 0 || this.held(e)) return 0;
    // Below ground a Burrower is faster and nothing slows it.
    if (e.underground) return BURROW.speed / ENEMIES[e.kind].speed;
    const pace = 1 - e.slow * (e.kind === 'leviathan' || e.kind === 'ram' || e.elite ? 0.5 : 1);
    return e.haste ? pace * (1 + TRAITS.howler.haste) : pace;
  }

  /** `unscored`: credits in hand that the score leaves out (the last wave's Extractor income: income is never scored). */
  protected finish(victory: boolean, unscored = 0): void {
    this.phase = victory ? 'won' : 'lost';
    if (victory) this.score += this.lives * 250 + this.credits - unscored;
    this.events.push({ type: 'end', victory });
  }

  /** The bug the tower would shoot; `accept` narrows the choice (a tower that prefers some bugs asks twice, narrow first). */
  pickTarget(t: Tower, range: number, accept?: (e: Enemy) => boolean): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = -Infinity;
    for (const e of this.enemies) {
      if (!e.alive || !this.canTarget(e, t) || (accept && !accept(e))) continue;
      const d = Math.hypot(e.x - t.x, e.z - t.z);
      if (d > range + ENEMIES[e.kind].radius * 0.5) continue;
      const score = t.mode === 'first' ? this.progress(e) : t.mode === 'strong' ? e.hp + e.shield + this.progress(e) * 0.001 : -d;
      if (score > bestScore) { best = e; bestScore = score; }
    }
    return best;
  }

  protected stepTowers(dt: number): void {
    if (this.auras.length > 0) this.auras = this.auras.filter((a) => this.towers.some((t) => t.id === a.owner));
    const aim = { x: 0, z: 0 };
    for (const t of this.towers) {
      t.age += dt;
      t.cooldown -= dt;
      t.recoil = Math.max(0, t.recoil - dt * 5);
      // Fresh towers deploy before they can fire.
      if (t.age < 0.4 || t.jam || this.offline(t)) continue;
      const s = this.stats(t);
      const mechanic = MECHANICS[t.kind];
      if (mechanic) { mechanic.step(this, t, s, dt); continue; }
      const target = this.pickTarget(t, s.range);
      if (!target) continue;
      aim.x = target.x; aim.z = target.z;
      const gap = Math.hypot(target.x - t.x, target.z - t.z);
      const duration = t.kind === 'nova' ? SHELL_FLIGHT : gap / SPEED[t.kind === 'arc' || t.kind === 'rail' ? t.kind : 'pulse'];
      // Unguided rounds lead the target.
      if (t.kind === 'nova' || t.kind === 'rail') this.predict(target, duration, aim);
      if (t.kind !== 'cryo' && t.kind !== 'arc') {
        const want = Math.atan2(aim.x - t.x, aim.z - t.z);
        const maxTurn = (t.kind === 'rail' ? 6 : 12) * dt;
        t.yaw += Math.max(-maxTurn, Math.min(maxTurn, wrapAngle(want - t.yaw)));
        if (Math.abs(wrapAngle(want - t.yaw)) > 0.3) continue;
      }
      if (t.cooldown > 0) continue;
      t.cooldown = 1 / s.rate;
      t.recoil = 1;
      this.fire(t, s, target, aim.x, aim.z, duration);
    }
  }

  private fire(t: Tower, s: TowerLevel, target: Enemy, ax: number, az: number, duration: number): void {
    const h = muzzleHeight(t.kind);
    const ay = ENEMIES[target.kind].hover;
    this.events.push({ type: 'shoot', tower: t, tx: ax, ty: ay, tz: az });
    const launch = (kind: Projectile['kind'], sx: number, sz: number, tx: number, ty: number, tz: number, flight: number) => {
      this.projectiles.push({
        id: this.nextId++, kind, x: sx, y: h, z: sz, sx, sy: h, sz, tx, ty, tz, target: target.id, t: 0,
        duration: Math.max(0.06, flight), damage: s.damage, splash: s.splash ?? 0, owner: t.id, level: t.level,
        struck: [], bounces: kind === 'arc' ? (s.chain ?? 1) - 1 : 0,
        // Only an aura gives a legacy gun a share of armor to ignore (the Radar's), so free play rounds carry none.
        ...(s.armorPierce ? { pierce: s.armorPierce } : {}),
      });
    };
    if (t.kind === 'pulse' || t.kind === 'nova') {
      // Never start a round beyond its own target.
      const lead = Math.min(muzzleReach(t.kind), Math.hypot(ax - t.x, az - t.z) * 0.7);
      launch(t.kind, t.x + Math.sin(t.yaw) * lead, t.z + Math.cos(t.yaw) * lead, ax, t.kind === 'nova' ? 0.12 : ay, az, duration);
    } else if (t.kind === 'cryo') {
      this.events.push({ type: 'cryo', tower: t, radius: s.range });
      for (const e of this.enemies) {
        if (!e.alive || Math.hypot(e.x - t.x, e.z - t.z) > s.range + ENEMIES[e.kind].radius * 0.5) continue;
        e.slow = Math.max(e.slow, s.slow ?? 0);
        e.slowTime = 1.4;
        if (this.dynamics?.combos) e.chill = COMBO.chill;
        this.damage(e, s.damage, t, false);
      }
    } else if (t.kind === 'arc') {
      t.yaw = Math.atan2(target.x - t.x, target.z - t.z);
      const lead = Math.min(muzzleReach('arc'), Math.hypot(target.x - t.x, target.z - t.z) * 0.7);
      launch('arc', t.x + Math.sin(t.yaw) * lead, t.z + Math.cos(t.yaw) * lead, target.x, ay, target.z, duration);
    } else {
      const dx = ax - t.x, dz = az - t.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = dx / len, nz = dz / len;
      const reach = s.range + 0.6;
      t.yaw = Math.atan2(nx, nz);
      launch('rail', t.x, t.z, t.x + nx * reach, ay, t.z + nz * reach, reach / SPEED.rail);
    }
  }

  /** A single rifle round from someone on foot or on a wall; it flies like a machine-gun bullet. */
  protected shoot(from: { x: number; y: number; z: number }, target: Enemy, damage: number): void {
    const { x, y, z } = from;
    this.projectiles.push({
      id: this.nextId++, kind: 'pulse', x, y, z, sx: x, sy: y, sz: z, tx: target.x, ty: ENEMIES[target.kind].hover, tz: target.z,
      target: target.id, t: 0, duration: Math.max(0.06, Math.hypot(target.x - x, target.z - z) / SPEED.pulse), damage,
      splash: 0, owner: 0, level: 0, struck: [], bounces: 0,
    });
  }

  /** A rifle on foot going off (a soldier's or the Commander's). */
  rifle(id: number, from: { x: number; y: number; z: number }, target: Enemy, damage: number): void {
    this.shoot(from, target, damage);
    this.events.push({ type: 'rifle', id, ...from, yaw: Math.atan2(target.x - from.x, target.z - from.z) });
  }

  /** `pierce` (0 to 1) is the share of armor the hit ignores; 0 is the ordinary rule. */
  damage(e: Enemy, amount: number, source: Tower | null, ignoreArmor: boolean, pierce = 0): void {
    if (e.newborn && e.age === 0) return;
    if (!e.alive) return;
    // Underground only a detector reaches it: not an ordinary tower, a splash, a strike or a soldier's round.
    // Mines are the exception: a buried bug that crosses one sets it off and takes the blast.
    if (e.underground && !(source && (source.kind === 'mines' || this.detects(source)))) return;
    const spec = ENEMIES[e.kind];
    e.hitFlash = 1;
    e.shieldDelay = 3;
    const guard = e.blow?.phase;
    let remaining = guard === 'open' ? amount * BLOW.bare : guard === 'warn' ? amount * BLOW.braced : amount;
    let taken = 0;
    if (e.shield > 0) {
      const absorbed = Math.min(e.shield, remaining);
      e.shield -= absorbed;
      remaining -= absorbed;
      taken = absorbed;
      if (e.shield <= 0) this.events.push({ type: 'shieldBreak', x: e.x, y: spec.hover, z: e.z });
    }
    if (remaining > 0 && !ignoreArmor) remaining = Math.max(remaining * 0.2, remaining - this.armorOf(e) * (1 - pierce));
    if (remaining > 0) taken += Math.min(remaining, e.hp);
    if (source) source.dealt = (source.dealt ?? 0) + taken;
    if (remaining <= 0) return;
    e.hp -= remaining;
    if ((e.kind === 'leviathan' || (e.kind === 'bloater' && e.elite?.rank === 'boss')) && e.hp > 0) {
      const phase = e.hp < e.maxHp / 3 ? 2 : e.hp < (e.maxHp * 2) / 3 ? 1 : 0;
      if (phase > e.phase) {
        e.phase = phase;
        this.brood(e);
        this.events.push({ type: 'bossPhase', x: e.x, z: e.z });
      }
    }
    if (e.hp <= 0) {
      const reward = this.killPay(this.reward(e)) + (e.elite ? ELITE[e.elite.rank].pay : 0);
      e.alive = false;
      e.burn = null; e.coat = null; e.stun = 0;
      this.credits += reward;
      this.kills += 1;
      this.score += reward * 10;
      if (source) source.kills += 1;
      this.events.push({ type: 'kill', kind: e.kind, x: e.x, y: spec.hover, z: e.z, reward });
      if (e.kind === 'bloater') {
        this.events.push({ type: 'trait', trait: 'burst', x: e.x, z: e.z, radius: 0.9 });
        this.burst(e, TRAITS.bloater.brood * (e.elite ? 2 : 1), TRAITS.bloater.hp);
      }
    }
  }

  protected stepProjectiles(dt: number): void {
    const keep: Projectile[] = [];
    for (const p of this.projectiles) {
      const mechanic = MECHANICS[p.kind];
      if (mechanic?.fly) {
        // A round that flies its own course: the mechanic moves it and says whether it is still in the air.
        if (mechanic.fly(this, p, this.towers.find((t) => t.id === p.owner) ?? null, dt)) keep.push(p);
        continue;
      }
      const before = Math.min(1, p.t);
      p.t += dt / p.duration;
      const homing = p.kind === 'pulse' || p.kind === 'arc' || p.kind === 'polymer';
      const target = homing ? this.enemies.find((e) => e.id === p.target && e.alive) : undefined;
      if (target) { p.tx = target.x; p.tz = target.z; p.ty = ENEMIES[target.kind].hover; }
      const k = Math.min(1, p.t);
      p.x = p.sx + (p.tx - p.sx) * k;
      p.z = p.sz + (p.tz - p.sz) * k;
      p.y = p.sy + (p.ty - p.sy) * k + (p.kind === 'nova' ? Math.sin(k * Math.PI) * 2.2 : p.kind === 'mortar' ? Math.sin(k * Math.PI) * 3.4 : p.kind === 'polymer' ? Math.sin(k * Math.PI) * 0.35 : p.kind === 'overclock' ? Math.sin(k * Math.PI) * 1.2 : 0);
      const owner = this.towers.find((t) => t.id === p.owner) ?? null;
      if (p.kind === 'rail') {
        this.pierce(p, before, k, owner);
        if (p.t < 1) keep.push(p);
        continue;
      }
      if (p.t < 1) { keep.push(p); continue; }
      if (mechanic?.land) { mechanic.land(this, p, owner); continue; }
      if (p.kind === 'nova') {
        this.events.push({ type: 'blast', x: p.tx, z: p.tz, radius: p.splash });
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - p.tx, e.z - p.tz);
          const reach = p.splash + ENEMIES[e.kind].radius * 0.5;
          if (e.alive && d <= reach) this.damage(e, p.damage * (1 - 0.45 * (d / reach)), owner, false, p.pierce ?? 0);
        }
        continue;
      }
      if (target) {
        const shield = target.shield > 0;
        this.events.push({ type: 'hit', x: p.x, y: p.y, z: p.z, kind: p.kind, shield });
        this.damage(target, p.kind === 'arc' && shield ? p.damage * 2 : p.damage, owner, false, p.pierce ?? 0);
      }
      if (p.kind === 'arc' && this.ricochet(p)) keep.push(p);
    }
    this.projectiles = keep;
  }

  /** Burning ground: each zone hurts and shows the bugs in it, then burns out; a zone whose tower is gone goes at once (like an aura). */
  protected stepZones(dt: number): void {
    // A seeder's mines go with it (sold or destroyed).
    if (this.mines.length) this.mines = this.mines.filter((m) => this.towers.some((t) => t.id === m.owner));
    if (this.minis.length) this.minis = this.minis.filter((m) => this.towers.some((t) => t.id === m.owner));
    if (this.zones.length === 0) return;
    this.zones = this.zones.filter((z) => this.towers.some((t) => t.id === z.owner));
    for (const z of this.zones) {
      const owner = this.towers.find((t) => t.id === z.owner) ?? null;
      const part = Math.min(dt, z.time);
      for (const e of this.enemies) {
        if (!e.alive || Math.hypot(e.x - z.x, e.z - z.z) > z.radius + ENEMIES[e.kind].radius * 0.5) continue;
        // Like any damage over time, standing in the fire does not flash the bug.
        const flash = e.hitFlash;
        this.damage(e, z.dps * part, owner, true);
        e.hitFlash = flash;
        if (z.reveal > 0) this.reveal(e, z.reveal);
      }
      z.time -= dt;
    }
    this.zones = this.zones.filter((z) => z.time > 0);
  }

  /** Damages every bug the piercing slug crossed during this step, each only once. */
  private pierce(p: Projectile, from: number, to: number, owner: Tower | null): void {
    const dx = p.tx - p.sx, dz = p.tz - p.sz;
    const length = Math.hypot(dx, dz) || 1;
    const nx = dx / length, nz = dz / length;
    for (const e of this.enemies) {
      if (!e.alive || p.struck.includes(e.id)) continue;
      const along = (e.x - p.sx) * nx + (e.z - p.sz) * nz;
      const off = Math.abs((e.x - p.sx) * nz - (e.z - p.sz) * nx);
      const slack = ENEMIES[e.kind].radius * 0.5;
      if (off > ENEMIES[e.kind].radius + 0.12 || along < Math.max(0, from * length - slack) || along > to * length + slack) continue;
      p.struck.push(e.id);
      this.events.push({ type: 'hit', x: e.x, y: ENEMIES[e.kind].hover, z: e.z, kind: 'rail', shield: e.shield > 0 });
      this.damage(e, p.damage, owner, true);
    }
  }

  /** Redirects a ricochet slug to the nearest bug it has not struck yet. */
  private ricochet(p: Projectile): boolean {
    p.struck.push(p.target);
    if (p.bounces <= 0) return false;
    let next: Enemy | null = null;
    let best = HOP_REACH;
    for (const e of this.enemies) {
      if (!e.alive || p.struck.includes(e.id)) continue;
      const d = Math.hypot(e.x - p.tx, e.z - p.tz);
      if (d < best) { best = d; next = e; }
    }
    if (!next) return false;
    p.bounces -= 1;
    p.damage *= HOP_FALLOFF;
    p.target = next.id;
    p.sx = p.tx; p.sy = p.ty; p.sz = p.tz;
    p.tx = next.x; p.ty = ENEMIES[next.kind].hover; p.tz = next.z;
    p.t = 0;
    p.duration = Math.max(0.06, best / SPEED.arc);
    return true;
  }

  protected stepStrikes(dt: number): void {
    for (const s of this.strikes) {
      s.time -= dt;
      if (s.time > 0) continue;
      this.events.push({ type: 'strikeImpact', x: s.x, z: s.z, radius: STRIKE.radius });
      for (const e of this.enemies) {
        if (e.alive && Math.hypot(e.x - s.x, e.z - s.z) <= STRIKE.radius + ENEMIES[e.kind].radius * 0.5) {
          this.damage(e, this.strikeDamage, null, true);
          // The shells show what they land on: a camouflaged bug is revealed to every tower for a few seconds (a buried one stays hidden).
          if (!e.underground) this.reveal(e, STRIKE.reveal);
          this.breakBlow(e);
        }
      }
    }
    this.strikes = this.strikes.filter((s) => s.time > 0);
  }

  /** Base integrity and starting money for this difficulty; the siege mode uses its own table. */
  protected provision(table: { credits: number; lives: number } = DIFFICULTY[this.difficulty]): void {
    this.credits = table.credits;
    this.lives = table.lives;
    this.maxLives = table.lives;
  }
}
