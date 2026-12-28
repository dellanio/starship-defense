import type { BlowMark } from '../blows.ts';
import { ELITE, ENEMIES, SELL_REFUND, TOWERS, TRAITS, type Champion, type Difficulty, type EnemyKind, type TowerKind } from '../config.ts';
import { CombatSim, type Enemy, type MineSpot, type Side, type Tower, type WavePreview } from '../combat.ts';
import {
  BUILD_CLEARANCE, CLEAR_REWARD, MAX_ALIVE, REPAIR_RATE, SIEGE_BREAK, SIEGE_DIFFICULTY, SIEGE_ENEMIES,
  SOLDIER, START_HP, TOWER_HP, WALL, siegeHpScale, thin,
} from './config.ts';
import {
  BASE_TILES, COLS, ROWS, START, colAt, index, inside, isBase, rowAt, tileX, tileZ,
  type Tile,
} from './map.ts';
import { siegeMapFor, type SiegeMap } from './siegeMap.ts';
import { FREE_SIEGE_STAGE, type Carry, type SiegeStage } from '../stage.ts';
import { CommanderUnit, type HeroGround } from '../commander.ts';
import { ARCING, TERRAIN } from '../dynamics.ts';
import { flowField, passCost, type FlowField } from './nav.ts';
import { decide } from './orders.ts';
import { Squad, type Soldier } from './soldiers.ts';

/** The siege mode: a walled base on open ground, a swarm that walks around the wall or chews through it. */

export interface Structure {
  id: number; kind: 'wall' | 'gate' | 'post' | 'tower'; col: number; row: number; x: number; z: number;
  hp: number; maxHp: number; invested: number;
  /** Id of the tower standing here. */
  tower: number | null;
  /** Part of the weak perimeter the run began with; selling it pays nothing. */
  starting: boolean;
  /** Last time a hit was announced, to keep effects and sound in check. */
  hitAt: number;
}

export interface Convoy {
  x: number; z: number; dx: number; dz: number; hp: number; maxHp: number;
  /** The route it drives and the index of the tile it is heading for. */
  route: Tile[]; leg: number; hitAt: number;
}

interface Spawn { time: number; kind: EnemyKind; side: Side; hpScale: number; hole?: number; elite?: Champion }

const FIELD_REFRESH = 0.5;
const QUEEN_REACH = 1.6;

/** Distance from a point to the square of a tile; zero inside it. */
const toTile = (x: number, z: number, col: number, row: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - tileX(col)) - 0.5), Math.max(0, Math.abs(z - tileZ(row)) - 0.5));
/** How close a bug must get to bite. */
/** The widest gap two bugs keep (the largest pair of radii); a pair farther apart than this on either axis never touches. */
const SEPARATION_REACH = Math.max(0.36, (Math.max(...Object.values(ENEMIES).map((e) => e.radius)) * 2) * 0.95);
const bite = (kind: EnemyKind): number => 0.14 + ENEMIES[kind].radius * 0.4;

export class SiegeSim extends CombatSim {
  readonly mode = 'siege';
  structures: Structure[] = [];
  /** Tiles still covered by wreckage; they clear when the wave is over. */
  rubble: Tile[] = [];
  /** Changes whenever structures or rubble do, so the view knows when to rebuild. */
  revision = 0;
  private readonly grid: (Structure | undefined)[] = new Array(COLS * ROWS);
  private field!: FlowField;
  /** The Burrowers' own routes where there is acid: they cross under it. */
  private deep: FlowField | null = null;
  /** The holes the swarm has dug so far, and the ones it will: `plan[i]` opens when wave `stage.ground.holes.waves[i]` is called. */
  holes: Tile[] = [];
  private readonly plan: Tile[] = [];
  /** The second thing to defend (the pump of the Salt Flats), null where the stage has none. */
  outpost: { col: number; row: number; x: number; z: number; hp: number; maxHp: number; hitAt: number } | null = null;
  /** The survivors' transport on the field, null between runs. */
  convoy: Convoy | null = null;
  /** Transports brought in and lost so far. */
  saved = 0;
  lost = 0;
  private fieldStale = true;
  private fieldAge = 0;
  private queenSeen: { key: string; path: Tile[] } | null = null;
  private queue: Spawn[] = [];
  private waveTime = 0;
  private waveActive = false;
  private baseDamage = 0;
  private baseTimer = 0;
  protected readonly core = { x: 0, z: 0 };
  /** The soldiers; they act on their own. */
  readonly squad: Squad;

  readonly stage: SiegeStage;
  readonly map: SiegeMap;

  constructor(difficulty: Difficulty = 'commander', seed = 1, stage: SiegeStage = FREE_SIEGE_STAGE, carry?: Carry) {
    super(difficulty, seed);
    this.stage = stage;
    this.map = siegeMapFor(stage);
    this.arsenal = stage.arsenal;
    this.strikeEnabled = stage.strike;
    this.cardPlan = stage.cards;
    this.dynamics = stage.dynamics;
    this.provision(stage.economy[difficulty]);
    for (const s of START) this.addStructure(s.kind, s.col, s.row, START_HP[s.kind], 0, null, true);
    const post = stage.ground?.outpost;
    if (post) this.outpost = { col: post.tile[0], row: post.tile[1], x: tileX(post.tile[0]), z: tileZ(post.tile[1]), hp: post.hp, maxHp: post.hp, hitAt: -1 };
    const dig = stage.ground?.holes;
    if (dig) {
      // Drawn now, without repeats, so the next hole can be shown a wave before it opens.
      const spots = [...dig.spots];
      for (let i = 0; i < dig.waves.length && spots.length; i++) {
        const [col, row] = spots.splice(Math.floor(this.rng() * spots.length), 1)[0];
        this.plan.push({ col, row });
      }
    }
    this.squad = new Squad(this);
    if (stage.soldiers) for (let i = 0; i < SOLDIER.free; i++) this.squad.hire(true);
    this.hero = stage.dynamics?.commander ? new CommanderUnit(this, this.nextId++, this.heroGround()) : null;
    this.arrive(carry, stage.caches, stage.pay);
    this.hero?.train();
  }

  /** He starts in the yard and goes anywhere but rock, acid and the building; a wall in his way is climbed over. */
  private heroGround(): HeroGround {
    return {
      home: { x: 0, z: 2.6 }, minX: tileX(0), maxX: tileX(COLS - 1), minZ: tileZ(0), maxZ: tileZ(ROWS - 1),
      solid: (x, z) => { const c = colAt(x), r = rowAt(z); return !inside(c, r) || this.map.isRock(c, r) || isBase(c, r) || this.map.isAcid(c, r); },
      height: (x, z) => { const s = this.structureAt(colAt(x), rowAt(z)); return !s || s.kind === 'gate' ? 0 : s.kind === 'tower' ? 0.3 : 0.62; },
    };
  }

  /** Field Repairs puts every damaged wall, gate and post back to full the moment it is taken. */
  protected override applyBase(base: Parameters<CombatSim['applyBase']>[0]): void {
    super.applyBase(base);
    if (!base?.repairWalls) return;
    for (const s of this.structures) if (s.kind !== 'tower' && s.hp < s.maxHp) s.hp = s.maxHp;
    this.changed();
  }

  /** Where the hole of the next wave will open, null when that wave digs none. */
  get holeNext(): Tile | null {
    const at = this.stage.ground?.holes?.waves.indexOf(this.wave + 1) ?? -1;
    return at >= 0 && !this.over ? this.plan[at] ?? null : null;
  }

  /** The route of the transport that sets out with the next wave, null when that wave brings none. */
  get escortNext(): Tile[] | null {
    const plan = this.stage.ground?.escort, at = plan?.waves.indexOf(this.wave + 1) ?? -1;
    return plan && at >= 0 && !this.over ? plan.routes[at % plan.routes.length].map(([col, row]) => ({ col, row })) : null;
  }

  /** The way the Queen will take when the next wave brings her: from her burrow to the building. Null on any other wave, and in free play. */
  get queenPath(): Tile[] | null {
    // Free play keeps its field as it was: only the redesigned sieges show it.
    const queen = !this.stage.ground || this.over || this.waveActive ? undefined : this.stage.waves[this.wave]?.find((g) => g.kind === 'leviathan');
    const from = queen && this.map.burrows[queen.side];
    if (!from) return null;
    const key = `${this.wave}:${this.revision}`;
    if (this.queenSeen?.key === key) return this.queenSeen.path;
    // A look at the field must not move the sim's own clock: a run on screen and one without a screen refresh the field on the same ticks.
    if (this.fieldStale) { const age = this.fieldAge; this.buildField(); this.fieldAge = age; this.fieldStale = true; }
    const path: Tile[] = [];
    for (let i = index(from.col, from.row), guard = 0; i >= 0 && guard < COLS + ROWS; guard++) {
      const col = i % COLS, row = (i - col) / COLS;
      path.push({ col, row });
      if (isBase(col, row)) break;
      i = this.field.next[i];
    }
    this.queenSeen = { key, path };
    return path;
  }

  private onOutpost(col: number, row: number): boolean { return !!this.outpost && this.outpost.col === col && this.outpost.row === row; }

  /** Guns do not see past the city's buildings; the ones that fire in an arc do. */
  override sight(t: Tower, e: Enemy): boolean {
    return !this.map.walled || ARCING.includes(t.kind) || this.map.sees(t.x, t.z, e.x, e.z);
  }

  private hurtOutpost(e: Enemy, dt: number): void {
    const post = this.outpost!;
    this.face(e, post.x, post.z);
    this.gnaw(e, dt);
    post.hp -= SIEGE_ENEMIES[e.kind].base * this.jaws(e) * this.pace(e) * dt;
    if (this.time - post.hitAt >= 0.6) { post.hitAt = this.time; this.events.push({ type: 'wall', op: 'hit', x: post.x, z: post.z }); }
    if (post.hp <= 0) { post.hp = 0; this.events.push({ type: 'wall', op: 'down', x: post.x, z: post.z }); this.finish(false); }
  }

  /** A bug near the transport turns on it; returns whether it did. */
  private hunt(e: Enemy, dt: number): boolean {
    const c = this.convoy;
    if (!c || e.underground) return false;
    const d = Math.hypot(c.x - e.x, c.z - e.z);
    if (d > TERRAIN.escortLure) return false;
    if (d > bite(e.kind) + 0.45) { this.walk(e, c.x, c.z, dt); return true; }
    this.face(e, c.x, c.z);
    this.gnaw(e, dt);
    c.hp -= SIEGE_ENEMIES[e.kind].structure * this.jaws(e) * this.pace(e) * dt;
    if (this.time - c.hitAt >= 0.6) { c.hitAt = this.time; this.events.push({ type: 'wall', op: 'hit', x: c.x, z: c.z }); }
    if (c.hp <= 0) {
      this.convoy = null;
      this.lost += 1;
      this.events.push({ type: 'escort', op: 'lost', x: c.x, z: c.z });
      if (this.lost >= this.stage.ground!.escort!.lose) this.finish(false);
    }
    return true;
  }

  private drive(dt: number): void {
    const c = this.convoy;
    if (!c) return;
    let step = TERRAIN.escortSpeed * dt;
    while (step > 0 && c.leg < c.route.length) {
      const tx = tileX(c.route[c.leg].col), tz = tileZ(c.route[c.leg].row), d = Math.hypot(tx - c.x, tz - c.z);
      if (d > 1e-4) { c.dx = (tx - c.x) / d; c.dz = (tz - c.z) / d; }
      const go = Math.min(step, d);
      c.x += c.dx * go; c.z += c.dz * go;
      step -= go;
      if (d - go < 1e-4) c.leg += 1; else break;
    }
    if (c.leg >= c.route.length) {
      const pay = this.stage.ground!.escort!.pay;
      this.convoy = null;
      this.saved += 1;
      this.credits += pay;
      this.events.push({ type: 'escort', op: 'saved', x: c.x, z: c.z, pay });
    }
  }

  /** On a hole or beside it: nothing stands there. */
  private holed(col: number, row: number): boolean {
    return this.holes.some((h) => Math.max(Math.abs(h.col - col), Math.abs(h.row - row)) <= 1);
  }

  private dig(hole: Tile): void {
    this.holes.push(hole);
    for (const s of [...this.structures]) {
      if (Math.max(Math.abs(s.col - hole.col), Math.abs(s.row - hole.row)) > 1) continue;
      this.removeStructure(s);
      this.events.push({ type: 'wall', op: 'down', x: s.x, z: s.z });
      this.squad.wallGone(s.col, s.row);
    }
    this.changed();
  }

  /** On mud a bug on the ground steps slower; what flies or digs does not. Only the step: its bite is as hard as anywhere. */
  private mud(e: Enemy): number {
    return this.map.mudList.length && e.kind !== 'warden' && !e.underground && this.map.isMud(colAt(e.x), rowAt(e.z)) ? 1 - TERRAIN.mudSlow : 1;
  }

  /** A fresh id, for what the squad adds to the field. */
  takeId(): number { return this.nextId++; }

  hireSoldier(): Soldier | null { return this.stage.soldiers ? this.squad.hire() : null; }

  get totalWaves(): number { return this.stage.waves.length; }
  /** The break after the wave just played: the standard one, plus whatever the stage adds for it. */
  get breakLength(): number { return SIEGE_BREAK + (this.stage.breaks?.[this.wave - 1] ?? 0); }
  /** Waves never overlap, except within a tide (`press`): there the next one may be called once this one is all out. */
  get canCallWave(): boolean { return !this.over && !this.offer && (!this.waveActive || (!!this.stage.press?.[this.wave - 1] && this.queue.length === 0)) && this.wave < this.stage.waves.length; }
  private get clearBonus(): number { return this.stage.bonus?.[this.wave - 1] ?? CLEAR_REWARD.base + this.wave * CLEAR_REWARD.perWave; }
  get earlyBonus(): number {
    if (Number.isFinite(this.nextWaveIn)) return Math.ceil(this.nextWaveIn) * 2;
    return this.waveActive && this.canCallWave ? this.clearPay(this.clearBonus) + this.income : 0;
  }

  preview(waveIndex: number): WavePreview[] {
    const merged = new Map<string, Required<WavePreview>>();
    for (const g of this.stage.waves[waveIndex] ?? []) {
      const key = `${g.side}:${g.kind}`;
      const entry = merged.get(key) ?? { kind: g.kind, count: 0, side: g.side };
      entry.count += g.count;
      merged.set(key, entry);
    }
    return [...merged.values()];
  }

  incoming(max: number): { kind: EnemyKind; side?: Side }[] {
    const next = (this.stage.waves[this.wave] ?? []).flatMap((g) => Array.from({ length: g.count }, (_, i) => ({ kind: g.kind, side: g.side, at: g.delay + i * g.gap })))
      .sort((a, b) => a.at - b.at);
    return [...this.queue.filter((s) => s.hole === undefined), ...next].slice(0, max);
  }

  // ----------------------------------------------------------------- structures

  structureAt(col: number, row: number): Structure | undefined {
    return inside(col, row) ? this.grid[index(col, row)] : undefined;
  }

  private addStructure(kind: Structure['kind'], col: number, row: number, hp: number, invested: number, tower: number | null, starting: boolean): Structure {
    const s: Structure = {
      id: this.nextId++, kind, col, row, x: tileX(col), z: tileZ(row), hp, maxHp: hp, invested, tower, starting, hitAt: -1,
    };
    this.structures.push(s);
    this.grid[index(col, row)] = s;
    this.changed();
    return s;
  }

  private removeStructure(s: Structure): void {
    this.structures.splice(this.structures.indexOf(s), 1);
    this.grid[index(s.col, s.row)] = undefined;
    if (s.tower !== null) { this.towers = this.towers.filter((t) => t.id !== s.tower); this.towersChanged(); }
    this.changed();
  }

  private changed(): void {
    this.fieldStale = true;
    this.revision += 1;
  }

  /** Free ground, or a piece of the starting wall to be replaced; never on wreckage or next to a bug. */
  canBuild(col: number, row: number): boolean {
    if (this.over || !this.map.buildable(col, row) || this.holed(col, row) || this.onOutpost(col, row)) return false;
    const there = this.structureAt(col, row);
    if (there && !there.starting) return false;
    if (this.rubble.some((r) => r.col === col && r.row === row) || this.squad.occupies(col, row)) return false;
    const x = tileX(col), z = tileZ(row);
    return !this.enemies.some((e) => e.alive && e.kind !== 'warden' && Math.hypot(e.x - x, e.z - z) < BUILD_CLEARANCE);
  }

  private clearFor(col: number, row: number): void {
    const there = this.structureAt(col, row);
    if (there) this.removeStructure(there);
  }

  place(kind: TowerKind, col: number, row: number): Tower | null {
    const cost = TOWERS[kind].levels[0].cost;
    if (!this.canUse(kind) || this.atLimit(kind) || !this.canBuild(col, row) || this.credits < cost) return null;
    this.clearFor(col, row);
    const tower = this.createTower(kind, col, row, tileX(col), tileZ(row), this.map.isAmp(col, row));
    this.addStructure('tower', col, row, TOWER_HP[0], cost, tower.id, false);
    return tower;
  }

  /** Price of a new wall, with Field Repairs. */
  get wallCost(): number {
    const discount = (this.cards.length ? this.cardSum((c) => c.base?.wallDiscount) : 0) + this.skillSum((s) => s.base?.wallDiscount);
    return discount ? Math.round(WALL.cost * (1 - discount)) : WALL.cost;
  }

  placeWall(col: number, row: number): boolean {
    const cost = this.wallCost;
    if (!this.canBuild(col, row) || this.credits < cost) return false;
    this.clearFor(col, row);
    this.credits -= cost;
    this.freeTile(col, row);
    const s = this.addStructure('wall', col, row, WALL.hp, cost, null, false);
    this.events.push({ type: 'wall', op: 'place', x: s.x, z: s.z });
    return true;
  }

  /** A straight run from one tile towards another, along whichever axis is longer. */
  static row(from: Tile, to: Tile): Tile[] {
    const across = Math.abs(to.col - from.col) >= Math.abs(to.row - from.row);
    const length = across ? to.col - from.col : to.row - from.row;
    return Array.from({ length: Math.abs(length) + 1 }, (_, i) => {
      const step = i * Math.sign(length);
      return across ? { col: from.col + step, row: from.row } : { col: from.col, row: from.row + step };
    });
  }

  /** Builds as much of a wall row as the credits allow, in order; returns how many went up. */
  placeRow(tiles: readonly Tile[]): number {
    let built = 0;
    for (const t of tiles) if (this.placeWall(t.col, t.row)) built++;
    return built;
  }

  structureValue(s: Structure): number {
    return s.starting ? 0 : Math.floor(s.invested * SELL_REFUND * (s.hp / s.maxHp));
  }

  override sellValue(tower: Tower): number {
    const s = this.structureAt(tower.col, tower.row);
    return s ? this.structureValue(s) : 0;
  }

  sell(towerId: number): boolean {
    const s = this.structures.find((x) => x.tower === towerId);
    return !!s && this.sellStructure(s.id);
  }

  sellStructure(id: number): boolean {
    const s = this.structures.find((x) => x.id === id);
    if (!s || this.over) return false;
    const value = this.structureValue(s);
    const tower = this.towers.find((t) => t.id === s.tower);
    this.removeStructure(s);
    this.credits += value;
    if (tower) this.events.push({ type: 'sell', tower, value });
    else this.events.push({ type: 'wall', op: 'sell', x: s.x, z: s.z });
    return true;
  }

  override upgrade(towerId: number): boolean {
    if (!super.upgrade(towerId)) return false;
    const tower = this.towers.find((t) => t.id === towerId)!;
    const s = this.structureAt(tower.col, tower.row)!;
    s.hp += TOWER_HP[tower.level] - s.maxHp;
    s.maxHp = TOWER_HP[tower.level];
    s.invested = tower.spent;
    this.changed();
    return true;
  }

  /** A wave is under way; false in the breaks. */
  get fighting(): boolean { return this.waveActive; }

  /** Repairs happen between waves only. */
  get canRepair(): boolean { return !this.over && !this.waveActive; }

  repairCost(s: Structure): number {
    if (s.hp >= s.maxHp) return 0;
    const price = s.starting ? WALL.cost : s.invested;
    return Math.ceil((REPAIR_RATE * price * (s.maxHp - s.hp)) / s.maxHp);
  }

  repair(id: number): boolean {
    const s = this.structures.find((x) => x.id === id);
    if (!s || !this.canRepair) return false;
    const cost = this.repairCost(s);
    if (cost === 0 || this.credits < cost) return false;
    this.credits -= cost;
    s.hp = s.maxHp;
    this.changed();
    this.events.push({ type: 'wall', op: 'repair', x: s.x, z: s.z });
    return true;
  }

  repairAllCost(): number { return this.structures.reduce((sum, s) => sum + this.repairCost(s), 0); }

  /** Repairs the most damaged first, as far as the credits reach. */
  repairAll(): boolean {
    let any = false;
    for (const s of [...this.structures].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)) any = this.repair(s.id) || any;
    return any;
  }

  damageStructure(s: Structure, amount: number): void {
    if (s.hp <= 0) return;
    s.hp -= amount;
    if (s.hp <= 0) {
      this.removeStructure(s);
      this.rubble.push({ col: s.col, row: s.row });
      this.events.push({ type: 'wall', op: 'down', x: s.x, z: s.z });
      this.squad.wallGone(s.col, s.row);
      return;
    }
    if (this.time - s.hitAt >= 0.45) {
      s.hitAt = this.time;
      this.events.push({ type: 'wall', op: 'hit', x: s.x, z: s.z });
    }
  }

  // ----------------------------------------------------------------- navigation

  private buildField(): void {
    const cost = new Float32Array(COLS * ROWS).fill(1);
    const solid = new Uint8Array(COLS * ROWS);
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const i = index(col, row), s = this.grid[i];
      if (this.map.isRock(col, row)) { cost[i] = Infinity; solid[i] = 1; }
      else if (s) { cost[i] = passCost(s.hp); solid[i] = 1; }
    }
    const goals = BASE_TILES.map((t) => index(t.col, t.row));
    if (this.outpost) goals.push(index(this.outpost.col, this.outpost.row));
    if (this.map.acidList.length) {
      // The Burrowers' field first, with the pools as open ground; then the pools close for everything else.
      this.deep = flowField(COLS, cost, solid, goals);
      for (const t of this.map.acidList) { const i = index(t.col, t.row); cost[i] = Infinity; solid[i] = 1; }
    }
    this.field = flowField(COLS, cost, solid, goals);
    this.fieldStale = false;
    this.fieldAge = 0;
  }

  canStandMini(col: number, row: number): boolean {
    return this.canBuild(col, row);
  }

  tileCentre(col: number, row: number): { x: number; z: number } {
    return { x: tileX(col), z: tileZ(row) };
  }

  /**
   * Open tiles within reach that the swarm crosses on its way in, weighted by how many burrows' roads cross them (the road from each burrow
   * follows the flow field to the base, so a tile where two roads share the way counts twice).
   */
  mineSpots(x: number, z: number, range: number): MineSpot[] {
    if (this.fieldStale) this.buildField();
    const traffic = new Map<number, number>();
    for (const b of Object.values(this.map.burrows)) {
      if (!b) continue;
      let i = index(b.col, b.row);
      for (let guard = 0; i >= 0 && guard < COLS * ROWS; guard++) {
        traffic.set(i, (traffic.get(i) ?? 0) + 1);
        i = this.field.next[i];
      }
    }
    const out: MineSpot[] = [];
    for (const [i, weight] of [...traffic].sort((a, b) => a[0] - b[0])) {
      const col = i % COLS, row = Math.floor(i / COLS);
      const tx = tileX(col), tz = tileZ(row);
      if (Math.hypot(tx - x, tz - z) > range || this.blocked(tx, tz)) continue;
      out.push({ x: tx, z: tz, weight });
    }
    return out;
  }

  /** Cost still to travel to the base from a tile, as the swarm sees it. */
  distanceAt(col: number, row: number): number {
    if (this.fieldStale) this.buildField();
    return this.field.dist[index(col, row)];
  }

  /** Whether ground bugs cannot stand at this point. */
  private blocked(x: number, z: number, wades = false): boolean {
    const col = colAt(x), row = rowAt(z);
    return !inside(col, row) || this.map.isRock(col, row) || isBase(col, row) || !!this.grid[index(col, row)] || (!wades && this.map.isAcid(col, row)) || this.onOutpost(col, row);
  }

  // ----------------------------------------------------------------- bugs

  private get alive(): number { return this.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0); }

  /** Where a bug appears when nothing says otherwise: the first burrow of the stage. */
  private firstBurrow(): { x: number; z: number } {
    const b = Object.values(this.map.burrows)[0]!;
    return { x: tileX(b.col), z: tileZ(b.row) };
  }

  spawn(kind: EnemyKind, hpScale: number, where?: number | { x: number; z: number }): Enemy {
    const at = typeof where === 'object' ? where : this.firstBurrow();
    const scale = hpScale * SIEGE_ENEMIES[kind].hp * SIEGE_DIFFICULTY[this.difficulty].hp * (this.stage.hp?.[this.difficulty] ?? 1);
    const lane = kind === 'leviathan' ? 0 : (this.rng() - 0.5) * 0.6;
    const enemy = this.createEnemy(kind, scale, 0, lane);
    enemy.x = at.x; enemy.z = at.z;
    const length = Math.hypot(at.x, at.z) || 1;
    enemy.dx = -at.x / length; enemy.dz = -at.z / length;
    const swell = this.swellNow(kind);
    if (swell !== 1) enemy.swell = swell;
    this.enemies.push(enemy);
    this.events.push({ type: 'spawn', kind, x: at.x, z: at.z });
    return enemy;
  }

  private emerge(s: Spawn): void {
    const e = this.climbOut(s);
    if (s.elite) this.crown(e, s.elite);
  }

  private climbOut(s: Spawn): Enemy {
    if (s.hole !== undefined) {
      const h = this.holes[s.hole];
      return this.spawn(s.kind, s.hpScale, { x: tileX(h.col) + (this.rng() - 0.5) * 0.8, z: tileZ(h.row) + (this.rng() - 0.5) * 0.8 });
    }
    const burrow = this.map.burrows[s.side] ?? Object.values(this.map.burrows)[0]!;
    const across = s.side === 'N' || s.side === 'S';
    const spread = s.kind === 'leviathan' ? 0 : (this.rng() - 0.5) * 2.2;
    return this.spawn(s.kind, s.hpScale, { x: tileX(burrow.col) + (across ? spread : 0), z: tileZ(burrow.row) + (across ? 0 : spread) });
  }

  /** How many times the wave now coming up was multiplied, for a bug of this kind; the Queen is never scaled. */
  private swellNow(kind: EnemyKind): number { return kind === 'leviathan' || this.wave < 1 ? 1 : this.stage.swell[this.wave - 1] ?? 1; }

  /** How hard this bug bites: softer in a multiplied wave, harder for a champion. */
  private jaws(e: Enemy): number { return thin.bite(e.swell ?? 1) * (e.elite && e.kind !== 'leviathan' ? ELITE[e.elite.rank].bite : 1); }

  protected override reward(e: Enemy): number { return this.shared(SIEGE_ENEMIES[e.kind].reward, e); }

  protected burst(e: Enemy, count: number, hp: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2, x = e.x + Math.cos(a) * 0.4, z = e.z + Math.sin(a) * 0.4;
      const mite = this.spawn('mite', siegeHpScale(this.wave) * hp * thin.hp(e.swell ?? 1), this.blocked(x, z) ? { x: e.x, z: e.z } : { x, z });
      mite.swell = e.swell;
      mite.newborn = !!this.dynamics; // free play keeps its own rule: the same blast reaches them
    }
  }

  protected nursery(e: Enemy): { x: number; z: number } | null { return { x: e.x, z: e.z }; }
  protected lay(e: Enemy, count: number): void { this.burst(e, Math.min(count, MAX_ALIVE - this.alive), TRAITS.bloater.hp); }
  protected override builtNear(x: number, z: number, r: number): boolean { return this.structures.some((s) => Math.hypot(s.x - x, s.z - z) <= r); }
  protected override wound(mark: BlowMark, share: number): void {
    for (const s of [...this.structures]) if (mark.tower !== undefined ? s.tower === mark.tower : Math.hypot(s.x - mark.x, s.z - mark.z) <= mark.r) this.damageStructure(s, s.maxHp * share);
  }

  /** A Spitter stands off and spits over whatever is between it and the nearest wall or tower. Says whether it is standing. */
  private standOff(e: Enemy): boolean {
    let best: Structure | null = null, near: number = TRAITS.spitter.range;
    for (const s of this.structures) { const d = Math.hypot(s.x - e.x, s.z - e.z); if (d <= near) { near = d; best = s; } }
    if (!best) return false;
    this.face(e, best.x, best.z);
    if (!e.trait && e.stun <= 0 && !this.held(e)) {
      this.spit(e, best.x, best.z);
      this.damageStructure(best, SIEGE_ENEMIES.spitter.structure * TRAITS.spitter.every * this.jaws(e));
    }
    return true;
  }

  protected progress(e: Enemy): number {
    if (e.kind === 'warden') return -Math.hypot(e.x, e.z);
    const col = Math.max(0, Math.min(COLS - 1, colAt(e.x))), row = Math.max(0, Math.min(ROWS - 1, rowAt(e.z)));
    // A Burrower under the acid is on its own field: on the common one that tile has no distance, and it would rank last.
    const d = e.kind === 'burrower' && this.deep ? (this.distanceAt(col, row), this.deep.dist[index(col, row)]) : this.distanceAt(col, row);
    return Number.isFinite(d) ? -d : -1000;
  }

  protected predict(e: Enemy, seconds: number, out: { x: number; z: number }): void {
    const travel = e.attacking || this.held(e) ? 0 : ENEMIES[e.kind].speed * (1 - e.slow) * seconds;
    out.x = e.x + e.dx * travel;
    out.z = e.z + e.dz * travel;
  }

  protected brood(e: Enemy): void {
    for (let i = 0; i < 6 && this.alive < MAX_ALIVE; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = e.x + Math.cos(a) * 0.8, z = e.z + Math.sin(a) * 0.8;
      this.spawn('mite', siegeHpScale(this.wave) * thin.hp(this.swellNow('mite')), this.blocked(x, z) ? { x: e.x, z: e.z } : { x, z });
    }
  }

  private face(e: Enemy, x: number, z: number): void {
    const dx = x - e.x, dz = z - e.z, length = Math.hypot(dx, dz);
    if (length > 1e-4) { e.dx = dx / length; e.dz = dz / length; }
  }

  private gnaw(e: Enemy, dt: number): void {
    e.attacking = true;
    // The limbs keep working while it chews.
    e.dist += dt * 0.7;
  }

  private attackStructure(e: Enemy, s: Structure, dt: number, share = 1): void {
    this.face(e, s.x, s.z);
    this.gnaw(e, dt);
    this.damageStructure(s, SIEGE_ENEMIES[e.kind].structure * this.jaws(e) * share * this.pace(e) * dt);
  }

  private attackBase(e: Enemy, dt: number): void {
    this.face(e, 0, 0);
    this.gnaw(e, dt);
    this.baseDamage += SIEGE_ENEMIES[e.kind].base * this.jaws(e) * this.pace(e) * dt;
    if (this.baseTimer >= 1 || this.baseDamage >= this.lives) this.settleBase(e);
  }

  /** Damage to the base is announced in one lump per second. */
  private settleBase(e: Enemy): void {
    const damage = Math.min(this.lives, Math.floor(this.baseDamage));
    if (damage < 1) return;
    this.baseDamage -= damage;
    this.baseTimer = 0;
    this.lives -= damage;
    this.leaked += 1;
    this.events.push({ type: 'leak', kind: e.kind, damage, x: e.x, z: e.z });
    if (this.lives <= 0) this.finish(false);
  }

  /** Walks towards a point without ever entering solid ground. */
  private walk(e: Enemy, x: number, z: number, dt: number): void {
    this.face(e, x, z);
    const step = ENEMIES[e.kind].speed * this.pace(e) * this.mud(e) * dt;
    const nx = e.x + e.dx * step, nz = e.z + e.dz * step, wades = e.kind === 'burrower';
    if (!this.blocked(nx, nz, wades)) { e.x = nx; e.z = nz; }
    else if (!this.blocked(nx, e.z, wades)) e.x = nx;
    else if (!this.blocked(e.x, nz, wades)) e.z = nz;
    else {
      // Wedged on a corner: back towards the middle of its own tile.
      const cx = tileX(colAt(e.x)), cz = tileZ(rowAt(e.z)), d = Math.hypot(cx - e.x, cz - e.z) || 1;
      e.x += ((cx - e.x) / d) * Math.min(step, d);
      e.z += ((cz - e.z) / d) * Math.min(step, d);
    }
    e.dist += step;
  }

  /** Close enough to the building to bite it. */
  atBase(e: Enemy): boolean { return BASE_TILES.some((t) => toTile(e.x, e.z, t.col, t.row) <= bite(e.kind)); }

  private fly(e: Enemy, dt: number): void {
    if (this.atBase(e)) { this.attackBase(e, dt); return; }
    this.face(e, e.lane, -e.lane);
    const step = ENEMIES[e.kind].speed * this.pace(e) * dt;
    e.x += e.dx * step;
    e.z += e.dz * step;
    e.dist += step;
  }

  /** Bulwarks stop to wreck a tower they are brushing past; the Queen batters everything around her. */
  private rampage(e: Enemy, dt: number): boolean {
    const col = colAt(e.x), row = rowAt(e.z);
    if (e.kind === 'bulwark' || e.elite) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = this.structureAt(col + dc, row + dr);
        if (s?.kind === 'tower' && toTile(e.x, e.z, s.col, s.row) <= bite(e.kind) + 0.2) { this.attackStructure(e, s, dt); return true; }
      }
    }
    if (e.kind === 'leviathan') {
      for (const s of [...this.structures]) {
        if (Math.hypot(s.x - e.x, s.z - e.z) <= QUEEN_REACH) this.damageStructure(s, SIEGE_ENEMIES.leviathan.structure * 0.4 * this.pace(e) * dt);
      }
      this.squad.batter(e.x, e.z, QUEEN_REACH, SIEGE_ENEMIES.leviathan.structure * 0.4 * this.pace(e) * dt);
    }
    return false;
  }

  private march(e: Enemy, dt: number): void {
    if (this.rampage(e, dt)) return;
    if (e.kind === 'spitter' && this.standOff(e)) return;
    // A soldier within reach is bitten where the bug stands; nothing goes out of its way for one.
    const man = this.squad.biteTarget(e, bite(e.kind));
    if (man) {
      this.face(e, man.x, man.z);
      this.gnaw(e, dt);
      this.squad.hurt(man, SIEGE_ENEMIES[e.kind].structure * this.jaws(e) * this.pace(e) * dt);
      return;
    }
    if (this.convoy && this.hunt(e, dt)) return;
    // Touching the building counts, whichever tile the route was aiming for.
    if (this.atBase(e)) { this.attackBase(e, dt); return; }
    if (this.outpost && toTile(e.x, e.z, this.outpost.col, this.outpost.row) <= bite(e.kind)) { this.hurtOutpost(e, dt); return; }
    if (this.fieldStale) this.buildField();
    const col = Math.max(0, Math.min(COLS - 1, colAt(e.x))), row = Math.max(0, Math.min(ROWS - 1, rowAt(e.z)));
    const next = (e.kind === 'burrower' && this.deep ? this.deep : this.field).next[index(col, row)];
    if (next < 0) { this.walk(e, 0, 0, dt); return; }
    const nc = next % COLS, nr = (next - nc) / COLS;
    const target = this.grid[next];
    const base = isBase(nc, nr) || this.onOutpost(nc, nr);
    if (target || base) {
      if (toTile(e.x, e.z, nc, nr) <= bite(e.kind)) {
        if (target) this.attackStructure(e, target, dt);
        else if (this.onOutpost(nc, nr)) this.hurtOutpost(e, dt);
        else this.attackBase(e, dt);
        return;
      }
      // Spread along the face instead of queueing at its middle.
      const horizontal = nr !== row;
      this.walk(e, tileX(nc) + (horizontal ? e.lane : 0), tileZ(nr) + (horizontal ? 0 : e.lane), dt);
      return;
    }
    // A bug that has drifted sideways heads for its own lane through the next tile.
    const horizontal = nr !== row;
    this.walk(e, tileX(nc) + (horizontal ? e.lane * 0.6 : 0), tileZ(nr) + (nc !== col ? e.lane * 0.6 : 0), dt);
  }

  /** Bugs shoulder each other apart so a pack reads as many bodies, never onto solid ground. */
  private separate(dt: number): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      const aWarden = a.kind === 'warden', aRadius = ENEMIES[a.kind].radius;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || aWarden !== (b.kind === 'warden')) continue;
        let dx = b.x - a.x, dz = b.z - a.z;
        // No pair reaches farther than SEPARATION_REACH on either axis: the exact test below would turn them away too, only later.
        if (dx >= SEPARATION_REACH || dx <= -SEPARATION_REACH || dz >= SEPARATION_REACH || dz <= -SEPARATION_REACH) continue;
        // Even the smallest keep a gap, or a pack of hatchlings turns into one dark blot.
        const reach = Math.max(0.36, (aRadius + ENEMIES[b.kind].radius) * 0.95);
        const d2 = dx * dx + dz * dz;
        if (d2 >= reach * reach) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) { dx = Math.cos(a.id); dz = Math.sin(a.id); d = 1; }
        const push = Math.min(0.5, dt * 9) * (reach - Math.min(d, reach)) * 0.5;
        this.shove(a, (-dx / d) * push, (-dz / d) * push);
        this.shove(b, (dx / d) * push, (dz / d) * push);
      }
    }
  }

  private shove(e: Enemy, x: number, z: number): void {
    if (e.kind === 'leviathan') return;
    if (e.kind === 'warden' || !this.blocked(e.x + x, e.z + z, e.kind === 'burrower')) { e.x += x; e.z += z; }
  }

  // ----------------------------------------------------------------- waves

  /** Empties the burrows of the wave under way; used to stage scenes. */
  clearIncoming(): void { this.queue.length = 0; }

  callWave(): boolean {
    if (!this.canCallWave) return false;
    // Within a tide the wave still being fought pays its clear now, as in a lane.
    const merged = this.waveActive;
    const bonus = this.earlyBonus;
    this.credits += merged ? bonus - this.income : bonus;
    if (merged) this.collectIncome(true);
    if (Number.isFinite(this.nextWaveIn)) this.earlyCut(Math.ceil(this.nextWaveIn));
    const mods = this.dynamics ? this.waveMods() : null;
    const groups = this.stage.waves[this.wave];
    this.wave += 1;
    this.phase = 'running';
    this.waveTime = 0;
    this.waveActive = true;
    this.nextWaveIn = Infinity;
    this.pressIn = Infinity;
    const escort = this.stage.ground?.escort, run = escort?.waves.indexOf(this.wave) ?? -1;
    if (escort && run >= 0) {
      const route = escort.routes[run % escort.routes.length].map(([col, row]) => ({ col, row }));
      this.convoy = { x: tileX(route[0].col), z: tileZ(route[0].row), dx: 0, dz: 1, hp: escort.hp, maxHp: escort.hp, route, leg: 1, hitAt: -1 };
      this.events.push({ type: 'escort', op: 'out', x: this.convoy.x, z: this.convoy.z });
    }
    const opens = this.stage.ground?.holes?.waves.indexOf(this.wave) ?? -1;
    if (opens >= 0 && this.plan[opens]) this.dig(this.plan[opens]);
    let born = 0;
    for (const g of groups) {
      const hpScale = g.hpScale * siegeHpScale(this.wave) * (g.elite ? 1 : thin.hp(this.swellNow(g.kind))) * (mods ? mods.hp : 1);
      const count = mods && g.kind !== 'leviathan' && !g.elite ? Math.ceil(g.count * mods.count) : g.count;
      const gap = mods ? g.gap * mods.gap : g.gap;
      for (let i = 0; i < count; i++) {
        // With holes open, one bug in every few comes out of one of them, the holes taking turns; the Queen and the Flyers keep to their burrow.
        const viaHole = this.holes.length > 0 && g.kind !== 'leviathan' && g.kind !== 'warden' && !g.elite && born++ % TERRAIN.holeShare === TERRAIN.holeShare - 1;
        this.queue.push({ time: g.delay + i * gap, kind: g.kind, side: g.side, hpScale, ...(viaHole ? { hole: Math.floor(born / TERRAIN.holeShare) % this.holes.length } : {}), ...(g.elite ? { elite: g.elite } : {}) });
      }
    }
    this.queue.sort((a, b) => a.time - b.time);
    this.events.push({ type: 'waveStart', wave: this.wave, bonus, boss: groups.some((x) => x.kind === 'leviathan' || x.elite?.rank === 'boss'), champion: groups.find((x) => x.elite)?.elite });
    return true;
  }

  step(dt: number): void {
    if (this.over) return;
    this.towersChanged();
    if (this.phase === 'ready') {
      for (const t of this.towers) t.age += dt;
      this.hero?.step(dt);
      return;
    }
    this.waveTime += dt;
    // While Field Orders wait, nothing moves: the Strike does not recharge and the combat clock stands.
    if (!this.offer) {
      this.time += dt;
      this.tickCooldowns(dt);
    }
    this.baseTimer += dt;
    this.fieldAge += dt;
    // Wounded structures get cheaper to break, so routes are weighed again twice a second.
    if (this.fieldStale || this.fieldAge >= FIELD_REFRESH) this.buildField();

    let alive = this.alive;
    while (this.queue.length && this.queue[0].time <= this.waveTime && alive < MAX_ALIVE) {
      this.emerge(this.queue.shift()!);
      alive++;
    }

    // Index loop: a bug born mid-step (brood) waits for the next one.
    const count = this.enemies.length;
    for (let i = 0; i < count; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      this.recover(e, dt);
      if (!e.alive) continue;
      e.attacking = false;
      if (e.kind === 'warden') this.fly(e, dt);
      else this.march(e, dt);
      if (this.over) return;
    }
    this.separate(dt);
    this.drive(dt);
    if (this.over) return;
    if (this.waveActive) decide(this, dt);
    this.squad.step(dt);
    if (!this.offer) this.stepField(dt);
    this.stepTowers(dt);
    this.stepProjectiles(dt);
    this.stepStrikes(dt);
    this.stepZones(dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    if (this.waveActive && this.tide(dt, this.queue.length > 0, this.stage.press)) this.callWave();
    if (this.waveActive && this.queue.length === 0 && this.enemies.length === 0 && !this.convoy) {
      this.waveActive = false;
      this.baseDamage = 0;
      const bonus = this.clearPay(this.clearBonus);
      this.credits += bonus;
      this.score += bonus * 4;
      this.rubble = [];
      this.revision += 1;
      this.squad.rest();
      const income = this.collectIncome();
      this.events.push({ type: 'waveClear', wave: this.wave, bonus, ...(income > 0 ? { income } : {}) });
      // The last wave's income is paid like any other, but the score leaves it out (income is never scored).
      if (this.wave >= this.stage.waves.length) this.finish(true, income);
      else { this.nextWaveIn = this.breakLength; this.maybeOffer(); }
    }
    if (!this.over && !this.offer && Number.isFinite(this.nextWaveIn)) {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) { this.nextWaveIn = 0; this.callWave(); }
    }
  }
}
