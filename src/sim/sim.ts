import { CLEAR_BONUS, DIFFICULTY, ENEMIES, TRAITS, TOWERS, WAVE_BREAK, waveHpScale, type Difficulty, type Champion, type EnemyKind, type TowerKind } from './config.ts';
import { CombatSim, RAM, type Enemy, type MineSpot, type SimEvent, type Tower, type WavePreview } from './combat.ts';
import { CommanderUnit, type HeroGround } from './commander.ts';
import { thin } from './siege/config.ts';
import { ARCING, TERRAIN } from './dynamics.ts';
import { laneMapFor, type LaneMap, type Route } from './laneMap.ts';
import { FREE_LANE_STAGE, type Carry, type LaneStage } from './stage.ts';

/** The lane mode: bugs walk one trench to the base, towers stand on pads beside it. */

export { CombatSim, SPEED, muzzleHeight, muzzleReach } from './combat.ts';
export type { BossPhase, BossState, Enemy, Phase, Projectile, Ray, Side, SimEvent, Strike, Tower, WavePreview, Zone } from './combat.ts';

/** How far down the road a boss lays its clutch: past the guns that are shooting at it. */
const CLUTCH_AHEAD = 2.4;

interface Spawn { time: number; kind: EnemyKind; hpScale: number; route: number; swell?: number; elite?: Champion }

export class Sim extends CombatSim {
  readonly mode = 'lane';
  private queue: Spawn[] = [];
  private waveTime = 0;
  private waveActive = false;
  /** The vent that burns (LaneMap.vents): lit when its wave is called, out when the field is clear again. */
  private burning = -1;
  private readonly probe = { x: 0, z: 0, dx: 0, dz: 0 };
  readonly stage: LaneStage;
  readonly map: LaneMap;
  /** Where the route turns, for the Ram's charges. */
  private readonly corners: { distance: number; x: number; z: number }[];
  protected readonly core: { x: number; z: number };
  /** Fractions of a life owed by the small bugs of a multiplied wave. */
  private owed = 0;

  constructor(difficulty: Difficulty = 'commander', seed = 1, stage: LaneStage = FREE_LANE_STAGE, carry?: Carry) {
    super(difficulty, seed);
    this.stage = stage;
    this.map = laneMapFor(stage);
    this.corners = this.map.bends();
    this.arsenal = stage.arsenal;
    this.strikeEnabled = stage.strike;
    this.cardPlan = stage.cards;
    this.dynamics = stage.dynamics;
    this.provision(stage.economy[difficulty]);
    this.map.samplePath(this.map.pathLength, this.probe);
    this.core = { x: this.probe.x, z: this.probe.z };
    this.hero = stage.dynamics?.commander ? new CommanderUnit(this, this.nextId++, this.heroGround()) : null;
    this.arrive(carry, stage.caches, stage.pay);
    this.hero?.train();
  }

  /** He walks the whole board; his post is a pad-side spot a tile and a half before the base, a little off the trench (on the side with more room). */
  private heroGround(): HeroGround {
    const m = this.map, p = { x: 0, z: 0, dx: 0, dz: 0 };
    m.samplePath(Math.max(0, m.pathLength - 1.5), p);
    const side = (sx: number, sz: number) => Math.min(m.cols / 2 - Math.abs(sx), m.rows / 2 - Math.abs(sz));
    const a = { x: p.x - p.dz * 0.9, z: p.z + p.dx * 0.9 }, b = { x: p.x + p.dz * 0.9, z: p.z - p.dx * 0.9 };
    return { home: side(a.x, a.z) >= side(b.x, b.z) ? a : b, minX: m.tileX(0) - 0.5, maxX: m.tileX(m.cols - 1) + 0.5, minZ: m.tileZ(0) - 0.5, maxZ: m.tileZ(m.rows - 1) + 0.5 };
  }

  /** Lives lost to a bug that got through; the small ones of a multiplied wave add up to whole lives. */
  private breach(e: Enemy): number {
    const due = this.leakOf(e) + this.owed;
    const whole = Math.floor(due + 1e-9);
    this.owed = Math.max(0, due - whole);
    return whole;
  }

  /** In a lane a glob jams the nearest gun within reach for a moment. */
  private spitAtGuns(e: Enemy): void {
    let best: Tower | null = null, near: number = TRAITS.spitter.range;
    for (const t of this.towers) { const d = Math.hypot(t.x - e.x, t.z - e.z); if (d <= near) { near = d; best = t; } }
    if (!best) return;
    best.jam = TRAITS.spitter.jam * (e.elite ? 1.6 : 1);
    this.spit(e, best.x, best.z);
  }

  protected burst(e: Enemy, count: number, hp: number): void {
    for (let i = 0; i < count; i++) this.hatch(e, hp, Math.max(0, e.dist - 0.1 - i * 0.16));
  }

  /** On the road ahead of her, if there is road enough left. */
  protected nursery(e: Enemy): { x: number; z: number } | null {
    const at = e.dist + CLUTCH_AHEAD;
    if (e.dist < 1 || at + 2 > this.routeOf(e).length) return null;
    this.routeOf(e).samplePath(at, this.probe);
    return { x: this.probe.x, z: this.probe.z };
  }

  protected lay(e: Enemy, count: number): void {
    for (let i = 0; i < count; i++) this.hatch(e, TRAITS.bloater.hp, e.dist + CLUTCH_AHEAD + (i - (count - 1) / 2) * 0.24);
  }

  private hatch(e: Enemy, hp: number, dist: number): void {
    const mite = this.spawn('mite', waveHpScale(this.wave, this.difficulty) * hp * thin.hp(e.swell ?? 1), dist, e.route ?? 0);
    mite.swell = e.swell;
    mite.newborn = !!this.dynamics; // free play keeps its own rule: the same blast reaches them
  }

  get totalWaves(): number { return this.stage.waves.length; }
  /** The break after the wave just played: the standard one, plus whatever the stage adds for it. */
  get breakLength(): number { return WAVE_BREAK + (this.stage.breaks?.[this.wave - 1] ?? 0); }
  /** A new wave may be called once the current one has finished spawning. */
  get canCallWave(): boolean { return !this.over && !this.offer && this.queue.length === 0 && this.wave < this.stage.waves.length; }
  private get clearBonus(): number { return this.stage.bonus?.[this.wave - 1] ?? CLEAR_BONUS.base + this.wave * CLEAR_BONUS.perWave; }
  /**
   * Credits paid for calling now: the time skipped during a break, or, while the current
   * wave is still being fought, its clear bonus (which would otherwise merge into the next).
   */
  get earlyBonus(): number {
    if (Number.isFinite(this.nextWaveIn)) return Math.ceil(this.nextWaveIn) * 2;
    // A merged call pays that clear now, War Bonds included (the time-skip bonus of a break never takes them).
    return this.waveActive && this.canCallWave ? this.clearPay(this.clearBonus) + this.income : 0;
  }

  preview(waveIndex: number): WavePreview[] { return this.stage.waves[waveIndex] ?? []; }

  canBuild(col: number, row: number): boolean {
    const type = this.map.tileType(col, row);
    return (type === 'pad' || type === 'amp' || type === 'high') && !this.towerAt(col, row);
  }

  place(kind: TowerKind, col: number, row: number): Tower | null {
    if (this.over || !this.canUse(kind) || this.atLimit(kind) || !this.canBuild(col, row) || this.credits < TOWERS[kind].levels[0].cost) return null;
    const tower = this.createTower(kind, col, row, this.map.tileX(col), this.map.tileZ(row), this.map.tileType(col, row) === 'amp');
    if (this.map.tileType(col, row) === 'high') tower.high = true;
    return tower;
  }

  /** In a stage with walls a direct-fire gun needs a clear line; lobbed fire, aircraft and mines go over, and high ground looks over. */
  sight(t: Tower, e: Enemy): boolean {
    // Under a roof nothing can be picked out, whatever the gun.
    if (this.map.covered(e.x, e.z)) return false;
    return !this.map.walls || !!t.high || ARCING.includes(t.kind) || this.map.sees(t.col, t.row, e.x, e.z);
  }

  /** The vent burning this wave and the one that burns next wave (indices in LaneMap.vents), -1 for none. */
  get ventNow(): number { return this.burning; }
  get ventNext(): number { return this.wave < this.stage.waves.length ? this.map.ventOn(this.wave + 1) : -1; }

  /**
   * A tower beside the burning vent is shut down until that wave is cleared. What it already has out on the field is not: the Mine seeder and the
   * Combat engineer keep working (their mines and minis stand elsewhere), which is why they are the answer to a vent.
   */
  offline(t: Tower): boolean {
    return this.burning >= 0 && t.kind !== 'mines' && t.kind !== 'engineer' && this.map.nearVent(this.burning, t.x, t.z);
  }

  /** On ice a walking bug is faster and nothing slows it; a stunned one still stands, and what flies or digs never touches the ice. */
  protected pace(e: Enemy): number {
    if (this.map.ice.length && e.stun <= 0 && !e.underground && (e.route ?? 0) !== this.map.airRoute && this.map.onIce(e.x, e.z)) return 1 + TERRAIN.iceSpeed;
    return super.pace(e);
  }

  canStandMini(col: number, row: number): boolean {
    const type = this.map.tileType(col, row);
    return type !== null && type !== 'path' && !this.towerAt(col, row);
  }

  tileCentre(col: number, row: number): { x: number; z: number } {
    return { x: this.map.tileX(col), z: this.map.tileZ(row) };
  }

  /** Points of the road every half tile within reach: the main road whole, each side road up to where it joins. */
  mineSpots(x: number, z: number, range: number): MineSpot[] {
    const out: MineSpot[] = [];
    const probe = { x: 0, z: 0, dx: 0, dz: 0 };
    this.map.routes.forEach((r, i) => {
      const end = i === 0 ? r.length : r.merge;
      for (let d = 0.25; d < end; d += 0.5) {
        r.samplePath(d, probe);
        if (Math.hypot(probe.x - x, probe.z - z) <= range) out.push({ x: probe.x, z: probe.z, weight: 1 });
      }
    });
    return out;
  }

  sell(id: number): boolean {
    const index = this.towers.findIndex((t) => t.id === id);
    if (index < 0 || this.over) return false;
    const [tower] = this.towers.splice(index, 1);
    this.towersChanged();
    const value = this.sellValue(tower);
    this.credits += value;
    this.events.push({ type: 'sell', tower, value });
    return true;
  }

  callWave(): boolean {
    if (!this.canCallWave) return false;
    // Calling on while a wave is still being fought pays its clear now (the two clears would merge): the bonus, and what the towers pay.
    const merged = this.waveActive;
    const bonus = this.earlyBonus;
    if (Number.isFinite(this.nextWaveIn)) this.earlyCut(Math.ceil(this.nextWaveIn));
    const mods = this.dynamics ? this.waveMods() : null;
    this.credits += merged ? bonus - this.income : bonus;
    if (merged) this.collectIncome(true);
    const groups = this.stage.waves[this.wave];
    this.wave += 1;
    if (this.map.ventOn(this.wave) >= 0) this.burning = this.map.ventOn(this.wave);
    this.phase = 'running';
    this.waveTime = 0;
    this.waveActive = true;
    this.nextWaveIn = Infinity;
    this.pressIn = Infinity;
    const swell = this.stage.swell?.[this.wave - 1] ?? 1;
    for (const group of groups) {
      // A mutator taken for this wave: more bugs (never the boss), tighter gaps, thicker hides.
      const count = mods && group.kind !== 'ram' && group.kind !== 'leviathan' && !group.elite ? Math.ceil(group.count * mods.count) : group.count;
      const gap = mods ? group.gap * mods.gap : group.gap;
      const alone = group.elite || group.kind === 'ram' || group.kind === 'leviathan';
      const hp = group.hpScale * waveHpScale(this.wave, this.difficulty) * (mods ? mods.hp : 1) * (alone || swell === 1 ? 1 : thin.hp(swell));
      for (let i = 0; i < count; i++) this.queue.push({ time: group.delay + i * gap, kind: group.kind, hpScale: hp, route: group.path ?? 0, ...(alone || swell === 1 ? {} : { swell }), ...(group.elite ? { elite: group.elite } : {}) });
    }
    this.queue.sort((a, b) => a.time - b.time);
    this.events.push({ type: 'waveStart', wave: this.wave, bonus, boss: groups.some((x) => x.kind === 'leviathan' || x.kind === 'ram' || x.elite?.rank === 'boss'), champion: groups.find((x) => x.elite)?.elite, bossKind: groups.some((x) => x.kind === 'ram') ? 'ram' : groups.some((x) => x.kind === 'leviathan') ? 'leviathan' : undefined });
    return true;
  }

  incoming(max: number): { kind: EnemyKind; route?: number }[] {
    const next = (this.stage.waves[this.wave] ?? []).flatMap((g) => Array.from({ length: g.count }, (_, i) => ({ kind: g.kind, route: g.path ?? 0, at: g.delay + i * g.gap })))
      .sort((a, b) => a.at - b.at);
    return [...this.queue, ...next].slice(0, max);
  }

  /** Drops the spawns still waiting in this wave (the test crowd replaces them). */
  clearIncoming(): void { this.queue.length = 0; }

  /** `route`: which road of the stage it walks (LaneMap.routes), the main trail when absent. */
  spawn(kind: EnemyKind, hpScale: number, dist = 0, route = 0): Enemy {
    // A multiplied swarm fills the road from kerb to kerb instead of marching in file.
    const lane = kind === 'leviathan' || kind === 'ram' ? 0 : (this.rng() - 0.5) * (this.stage.swell ? (kind === 'mite' ? 0.78 : kind === 'bulwark' || kind === 'bloater' ? 0.4 : 0.64) : kind === 'mite' ? 0.46 : 0.24);
    const enemy = this.createEnemy(kind, hpScale * DIFFICULTY[this.difficulty].hp * (this.stage.hp?.[this.difficulty] ?? 1), dist, lane);
    if (route) enemy.route = route;
    this.locate(enemy);
    this.enemies.push(enemy);
    this.events.push({ type: 'spawn', kind, x: enemy.x, z: enemy.z });
    return enemy;
  }

  step(dt: number): void {
    if (this.over) return;
    this.towersChanged();
    if (this.phase === 'ready') {
      for (const t of this.towers) t.age += dt;
      // He can take up his position before the first wave.
      this.hero?.step(dt);
      return;
    }
    this.waveTime += dt;
    // While Field Orders wait, nothing moves: the Strike does not recharge and the combat clock stands.
    if (!this.offer) {
      this.time += dt;
      this.tickCooldowns(dt);
    }

    while (this.queue.length && this.queue[0].time <= this.waveTime) {
      const s = this.queue.shift()!;
      const e = this.spawn(s.kind, s.hpScale, 0, s.route);
      if (s.swell) e.swell = s.swell;
      if (s.elite) this.crown(e, s.elite);
    }

    this.stepEnemies(dt);
    if (this.over) return;
    // While Field Orders wait he stands still too.
    if (!this.offer) this.stepField(dt);
    this.stepTowers(dt);
    this.stepProjectiles(dt);
    this.stepStrikes(dt);
    this.stepZones(dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    if (this.waveActive && this.tide(dt, this.queue.length > 0, this.stage.press)) this.callWave();
    if (this.waveActive && this.queue.length === 0 && this.enemies.length === 0) {
      this.waveActive = false;
      this.burning = -1;
      const bonus = this.clearPay(this.clearBonus);
      this.credits += bonus;
      this.score += bonus * 4;
      const income = this.collectIncome();
      this.hero?.rest();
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

  /** The road a bug walks: the main trail unless it came by another. */
  private routeOf(e: Enemy): Route { return this.map.routes[e.route ?? 0]; }

  /** How far along it is, measured back from the base on the main trail: two bugs as far from the base are as advanced, whichever road they took. */
  protected progress(e: Enemy): number { return e.route ? e.dist - (this.routeOf(e).length - this.map.pathLength) : e.dist; }

  protected predict(e: Enemy, seconds: number, out: { x: number; z: number }): void {
    // The Ram stands still while it warns, is stunned or hits the base, and charges faster than it walks.
    const rate = this.held(e) ? 0 : e.boss ? (e.boss.phase === 'charge' ? ENEMIES.ram.speed * RAM.charge : e.boss.phase === 'walk' ? ENEMIES.ram.speed * this.pace(e) : 0) : ENEMIES[e.kind].speed * (this.map.ice.length ? this.pace(e) : 1 - e.slow);
    this.routeOf(e).samplePath(e.dist + rate * seconds, this.probe);
    out.x = this.probe.x - this.probe.dz * e.lane;
    out.z = this.probe.z + this.probe.dx * e.lane;
  }

  protected brood(e: Enemy): void {
    for (let i = 0; i < 6; i++) this.hatch(e, 1, Math.max(0, e.dist - 0.2 - i * 0.18));
  }

  private locate(e: Enemy): void {
    this.routeOf(e).samplePath(e.dist, this.probe);
    e.x = this.probe.x - this.probe.dz * e.lane;
    e.z = this.probe.z + this.probe.dx * e.lane;
    e.dx = this.probe.dx;
    e.dz = this.probe.dz;
  }

  private bossEvent(op: Extract<SimEvent, { type: 'boss' }>['op'], e: Enemy): void {
    this.events.push({ type: 'boss', op, x: e.x, z: e.z });
  }

  /** Where the Ram's next charge would end: the next bend with room for a run, else the base; null while a bend is too close. */
  private chargeTarget(dist: number): number | null {
    const bend = this.corners.find((b) => b.distance > dist + 1e-6);
    if (!bend) return this.map.pathLength;
    return bend.distance - dist >= RAM.minRun ? bend.distance : null;
  }

  /** The Ram never leaves: it walks, warns, charges, is stunned, and at the last straight it hits the base until it dies. */
  private stepRam(e: Enemy, b: NonNullable<Enemy['boss']>, dt: number): void {
    const spec = ENEMIES.ram;
    if (!b.enraged && e.hp < e.maxHp / 2) { b.enraged = true; this.bossEvent('rage', e); }
    switch (b.phase) {
      case 'walk': {
        e.dist = Math.min(this.map.pathLength, e.dist + spec.speed * this.pace(e) * dt);
        b.timer += dt;
        if (b.timer < (b.enraged ? RAM.enragedInterval : RAM.interval)) break;
        const to = this.chargeTarget(e.dist);
        if (to === null) break;
        b.phase = 'warn';
        b.timer = RAM.warn;
        b.from = e.dist;
        b.to = to;
        this.bossEvent('warn', e);
        break;
      }
      case 'warn':
        b.timer -= dt;
        if (b.timer <= 0) { b.phase = 'charge'; this.bossEvent('charge', e); }
        break;
      case 'charge': {
        e.dist = Math.min(b.to, e.dist + spec.speed * RAM.charge * dt);
        if (e.dist < b.to) break;
        e.dist = b.to;
        this.locate(e);
        this.bossEvent('impact', e);
        if (b.to >= this.map.pathLength - 1e-6) {
          this.lives = Math.max(0, this.lives - RAM.baseDamage);
          this.events.push({ type: 'leak', kind: 'ram', damage: RAM.baseDamage, x: e.x, z: e.z });
          if (this.lives <= 0) { this.finish(false); return; }
        }
        b.phase = 'stun';
        b.timer = RAM.stun;
        b.armorOff = true;
        this.bossEvent('stun', e);
        break;
      }
      case 'stun':
        b.timer -= dt;
        if (b.timer > 0) break;
        b.armorOff = false;
        b.charges += 1;
        this.bossEvent('recover', e);
        if (e.dist >= this.map.pathLength - 1e-6) {
          b.phase = 'base';
          e.attacking = true;
          this.bossEvent('base', e);
        } else {
          b.phase = 'walk';
          b.timer = 0;
        }
        break;
      case 'base':
        b.drain += RAM.baseDps * dt;
        while (b.drain >= 1) {
          b.drain -= 1;
          this.lives = Math.max(0, this.lives - 1);
          this.events.push({ type: 'leak', kind: 'ram', damage: 1, x: e.x, z: e.z });
          if (this.lives <= 0) { this.finish(false); return; }
        }
        break;
    }
  }

  private stepEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const spec = ENEMIES[e.kind];
      this.recover(e, dt);
      if (!e.alive) continue;
      if (e.boss) {
        this.stepRam(e, e.boss, dt);
        if (this.over) return;
        this.locate(e);
        continue;
      }
      e.dist += spec.speed * this.pace(e) * dt;
      this.locate(e);
      if (e.kind === 'spitter' && !e.trait && e.stun <= 0 && !this.held(e)) this.spitAtGuns(e);
      if (e.dist >= this.routeOf(e).length) {
        e.alive = false;
        const damage = this.breach(e);
        this.lives = Math.max(0, this.lives - damage);
        this.leaked += 1;
        if (damage > 0) this.events.push({ type: 'leak', kind: e.kind, damage, x: e.x, z: e.z });
        if (this.lives <= 0) { this.finish(false); return; }
      }
    }
  }
}
