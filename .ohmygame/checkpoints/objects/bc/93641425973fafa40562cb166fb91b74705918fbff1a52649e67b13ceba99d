import type { Enemy, Side } from '../combat.ts';
import { ENEMIES } from '../config.ts';
import { SOLDIER } from './config.ts';
import {
  COLS, ROWS, SIDES, START, colAt, index, inside, inYard, isBase, rowAt, tileX, tileZ, type Tile,
} from './map.ts';
import { flowField } from './nav.ts';
import type { SiegeSim } from './siege.ts';

/** The soldiers: where they walk, which gates they use and how they fight. `orders.ts` decides where they go. */

export type Stance = 'ground' | 'climbing' | 'wall' | 'down';
export type Order = { kind: 'home' } | { kind: 'ground'; tile: Tile } | { kind: 'wall'; tile: Tile };

/** Height of the grated walkway on top of a wall. */
export const WALKWAY = 0.56;
const SHOULDER = 0.56;
const MUZZLE = 0.29;
/** How much room a man takes when a bug reaches for him. */
const GIRTH = 0.2;

export interface Soldier {
  id: number; x: number; y: number; z: number; dx: number; dz: number; hp: number; maxHp: number;
  stance: Stance; order: Order; moving: boolean;
  /** Distance covered, for the walk cycle. */
  walked: number;
  /** 0 on the ground, 1 on the walkway. */
  climb: number;
  /** The wall tile he is on or climbing, and the ground he climbed from. */
  perch: Tile | null; foot: Tile | null;
  side: Side | null;
  /** The swarm reached the wall, or him: stays on the wall of this side. */
  holding: boolean;
  /** What he was last sent to do, and the seconds before he looks around again. */
  duty: 'base' | 'yard' | 'side' | 'wait'; think: number;
  cooldown: number; burst: number; recoil: number; respawnIn: number;
  /** The tile being walked to; a stride is always finished before the route is weighed again. */
  step: number | null;
  /** Seconds before looking for a route again after finding none. */
  wait: number;
  /** The gate picked to come home by when none is quiet. */
  gate: Side | null;
}

/** Where they stand between waves, in hiring order. */
export const HOME: Tile[] = [{ col: 11, row: 7 }, { col: 14, row: 10 }, { col: 13, row: 11 }, { col: 10, row: 8 }];

const sideOfGate = (t: Tile): Side => (t.row === 4 ? 'N' : t.row === 14 ? 'S' : t.col === 7 ? 'W' : 'E');
export const GATES: Record<Side, Tile[]> = { N: [], E: [], S: [], W: [] };
for (const s of START) if (s.kind === 'gate') GATES[sideOfGate(s)].push({ col: s.col, row: s.row });

const centred = (s: Soldier, t: Tile): boolean => Math.hypot(s.x - tileX(t.col), s.z - tileZ(t.row)) < 1e-3;

export class Squad {
  readonly soldiers: Soldier[] = [];
  private readonly field: SiegeSim;
  /** The biggest open stretch of yard, worked out again when the field changes. */
  private yard: Tile[] = [];
  private yardRevision = -1;
  /** Scratch for the flood fill: no allocation while a way is looked for. */
  private readonly seen = new Uint8Array(COLS * ROWS);
  private readonly queue = new Int16Array(COLS * ROWS);

  constructor(field: SiegeSim) { this.field = field; }

  /** Adds a soldier at home; a bought one costs credits. */
  hire(free = false): Soldier | null {
    const sim = this.field;
    if (this.soldiers.length >= SOLDIER.max || (!free && (sim.over || sim.credits < SOLDIER.cost))) return null;
    if (!free) sim.credits -= SOLDIER.cost;
    const at = this.homeTile(this.soldiers.length);
    const s: Soldier = {
      id: sim.takeId(), x: tileX(at.col), y: 0, z: tileZ(at.row), dx: 0, dz: 1, hp: SOLDIER.hp, maxHp: SOLDIER.hp,
      stance: 'ground', order: { kind: 'home' }, moving: false, walked: 0, climb: 0, perch: null, foot: null,
      side: null, holding: false, duty: 'wait', think: 0,
      cooldown: 0, burst: 0, recoil: 0, respawnIn: 0, step: null, wait: 0, gate: null,
    };
    this.soldiers.push(s);
    if (!free) sim.events.push({ type: 'soldier', op: 'hire', x: s.x, z: s.z });
    return s;
  }

  order(s: Soldier, order: Order): void {
    const same = s.order.kind === order.kind && (order.kind === 'home'
      || (s.order.kind !== 'home' && s.order.tile.col === order.tile.col && s.order.tile.row === order.tile.row));
    if (same) return;
    s.order = order;
    s.wait = 0;
  }

  /** Whether a soldier stands on this tile, so nothing may be built there. */
  occupies(col: number, row: number): boolean {
    return this.soldiers.some((s) => s.stance !== 'down' && colAt(s.x) === col && rowAt(s.z) === row);
  }

  /** Gate leaves drop for a soldier passing; the swarm still finds them shut. */
  gateOpen(col: number, row: number): boolean {
    if (this.field.structureAt(col, row)?.kind !== 'gate') return false;
    return this.soldiers.some((s) => s.stance !== 'down' && ((colAt(s.x) === col && rowAt(s.z) === row)
      || (s.moving && Math.hypot(s.x - tileX(col), s.z - tileZ(row)) < 1.1)));
  }

  /** The wave is over: everyone is patched up and heads home, or simply turns up there if cut off. */
  rest(): void {
    this.soldiers.forEach((s, i) => {
      if (s.stance === 'down') this.revive(s, i);
      s.hp = s.maxHp;
      s.side = null;
      s.holding = false;
      s.duty = 'wait';
      s.think = 0;
      this.order(s, { kind: 'home' });
      const home = this.homeTile(i);
      // A man still on a wall will set off from its foot.
      const from = s.perch ? this.landing(s, i) : null;
      const here = from ? index(from.col, from.row) : this.tileOf(s);
      if (!this.linked(here, home, SIDES)) this.moveTo(s, home);
    });
  }

  step(dt: number): void {
    this.soldiers.forEach((s, i) => {
      s.moving = false;
      s.recoil = Math.max(0, s.recoil - dt * 5);
      s.cooldown = Math.max(-dt, s.cooldown - dt);
      if (s.stance === 'down') {
        s.respawnIn -= dt;
        if (s.respawnIn <= 0) this.revive(s, i);
        return;
      }
      s.wait = Math.max(0, s.wait - dt);
      // His wall may have been sold or replaced under him.
      if (s.perch && this.field.structureAt(s.perch.col, s.perch.row)?.kind !== 'wall') this.moveTo(s, this.landing(s, i));
      if (s.perch) this.mount(s, i, dt);
      else this.march(s, i, dt);
      if (!s.moving && s.stance !== 'climbing') this.fight(s);
    });
  }

  // ----------------------------------------------------------------- walls

  /** The open ground on the building's side of a wall tile, where one climbs up. */
  footOf(wall: Tile): Tile | null {
    const far = (col: number, row: number) => Math.max(Math.abs(tileX(col)), Math.abs(tileZ(row)));
    const here = far(wall.col, wall.row);
    for (const [dc, dr] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const col = wall.col + dc, row = wall.row + dr;
      if (far(col, row) < here && this.passable(col, row, [])) return { col, row };
    }
    return null;
  }

  /** On the ground: walk to where the order says, then start up the wall if it says so. */
  private march(s: Soldier, i: number, dt: number): void {
    s.stance = 'ground';
    if (s.order.kind !== 'wall') {
      const goal = s.order.kind === 'home' ? this.homeTile(i) : s.order.tile;
      this.walk(s, goal, dt);
      // In a break, whoever has no way back turns up at the building.
      if (s.order.kind === 'home' && !this.field.fighting && s.wait > 0) this.moveTo(s, goal);
      return;
    }
    const wall = s.order.tile;
    if (this.field.structureAt(wall.col, wall.row)?.kind !== 'wall') return;
    const foot = this.footOf(wall);
    if (!foot) return;
    this.walk(s, foot, dt);
    // One man to a tile.
    const taken = this.soldiers.some((o) => o !== s && o.perch?.col === wall.col && o.perch.row === wall.row);
    if (!taken && s.step === null && centred(s, foot)) {
      s.perch = { ...wall };
      s.foot = foot;
      s.climb = 0;
      s.stance = 'climbing';
      s.moving = false;
    }
  }

  /** Up while the order still points at this wall, down otherwise. */
  private mount(s: Soldier, i: number, dt: number): void {
    const perch = s.perch!, foot = s.foot!;
    const wanted = s.order.kind === 'wall' && s.order.tile.col === perch.col && s.order.tile.row === perch.row;
    if (wanted && s.climb >= 1) return;
    s.climb = Math.max(0, Math.min(1, s.climb + ((wanted ? 1 : -1) * dt) / SOLDIER.climb));
    if (!wanted && s.climb <= 0) { this.moveTo(s, this.landing(s, i)); return; }
    s.stance = s.climb >= 1 ? 'wall' : 'climbing';
    s.x = tileX(foot.col) + (tileX(perch.col) - tileX(foot.col)) * s.climb;
    s.z = tileZ(foot.row) + (tileZ(perch.row) - tileZ(foot.row)) * s.climb;
    s.y = WALKWAY * s.climb;
    // Facing out over the wall.
    const dx = tileX(perch.col) - tileX(foot.col), dz = tileZ(perch.row) - tileZ(foot.row);
    s.dx = Math.sign(dx); s.dz = Math.sign(dz);
  }

  /** Where he comes down: the foot of the wall, or the nearest thing to it that is still open. */
  private landing(s: Soldier, i: number): Tile {
    const spots = [s.foot, s.perch].filter((t): t is Tile => !!t);
    return spots.find((t) => this.passable(t.col, t.row, [])) ?? this.homeTile(i);
  }

  /** A wall was destroyed: whoever was on it, or on the way up, falls inside. */
  wallGone(col: number, row: number): void {
    this.soldiers.forEach((s, i) => {
      if (s.perch?.col !== col || s.perch.row !== row) return;
      this.moveTo(s, this.landing(s, i));
      s.think = 0;
      this.field.events.push({ type: 'soldier', op: 'fall', x: s.x, z: s.z });
      this.hurt(s, s.maxHp * SOLDIER.fallShare);
    });
  }

  // ----------------------------------------------------------------- fighting

  /** Bugs at the building first, otherwise the nearest one in reach. */
  private fight(s: Soldier): void {
    const reach = s.stance === 'wall' ? SOLDIER.wallRange : SOLDIER.range;
    let best: Enemy | null = null, score = Infinity;
    for (const e of this.field.enemies) {
      // A soldier picks his target like a gun that is not a detector: a camouflaged bug only while something has revealed it.
      if (!e.alive || e.underground || (e.camo && e.reveal <= 0)) continue;
      const d = Math.hypot(e.x - s.x, e.z - s.z);
      if (d > reach + ENEMIES[e.kind].radius * 0.5) continue;
      const rank = e.attacking && this.field.atBase(e) ? d - 100 : d;
      if (rank < score) { best = e; score = rank; }
    }
    if (!best) return;
    const gap = Math.hypot(best.x - s.x, best.z - s.z) || 1;
    s.dx = (best.x - s.x) / gap;
    s.dz = (best.z - s.z) / gap;
    if (s.cooldown > 0) return;
    s.burst = (s.burst + 1) % SOLDIER.burst;
    s.cooldown += s.burst === 0 ? SOLDIER.pause : SOLDIER.gap;
    s.recoil = 1;
    // Never start a round beyond its own target.
    const lead = Math.min(MUZZLE, gap * 0.7);
    this.field.rifle(s.id, { x: s.x + s.dx * lead, y: s.y + SHOULDER, z: s.z + s.dz * lead }, best, SOLDIER.damage);
  }

  /** The soldier a ground bug at this spot can sink its jaws into. */
  biteTarget(e: Enemy, reach: number): Soldier | null {
    return this.soldiers.find((s) => s.stance === 'ground' && Math.hypot(s.x - e.x, s.z - e.z) <= reach + GIRTH) ?? null;
  }

  hurt(s: Soldier, amount: number): void {
    if (s.stance === 'down') return;
    s.hp -= amount;
    if (s.hp > 0) return;
    s.hp = 0;
    s.stance = 'down';
    s.respawnIn = SOLDIER.respawn;
    s.moving = false;
    s.perch = s.foot = null;
    s.step = null;
    s.climb = 0;
    s.y = 0;
    this.field.events.push({ type: 'soldier', op: 'down', x: s.x, z: s.z });
  }

  /** The Queen's blows reach everyone around her, walls or no walls. */
  batter(x: number, z: number, radius: number, amount: number): void {
    for (const s of this.soldiers) if (Math.hypot(s.x - x, s.z - z) <= radius) this.hurt(s, amount);
  }

  private revive(s: Soldier, i: number): void {
    s.stance = 'ground';
    s.hp = s.maxHp;
    s.respawnIn = 0;
    s.order = { kind: 'home' };
    s.side = null;
    s.holding = false;
    this.moveTo(s, this.homeTile(i));
    this.field.events.push({ type: 'soldier', op: 'return', x: s.x, z: s.z });
  }

  // ----------------------------------------------------------------- routes

  /** Open yard or field, gates not included. */
  open(t: Tile): boolean { return this.passable(t.col, t.row, []); }

  /** Whether he could set off for this tile now: there is a way that needs only quiet gates. */
  canReach(s: Soldier, goal: Tile): boolean {
    const from = s.perch && s.foot ? index(s.foot.col, s.foot.row) : this.tileOf(s);
    return this.linked(from, goal, this.quietGates());
  }

  /** Whether there is any way from a tile to the goal using these gates. */
  private linked(from: number, goal: Tile, gates: readonly Side[]): boolean {
    const to = index(goal.col, goal.row);
    if (from === to) return true;
    if (!this.passable(goal.col, goal.row, gates)) return false;
    return this.flood(from, gates, to);
  }

  /** Marks in `seen` everything linked to `from`, stopping early on reaching `to`; true if it did. */
  private flood(from: number, gates: readonly Side[], to = -1): boolean {
    const seen = this.seen, queue = this.queue;
    seen.fill(0);
    seen[from] = 1;
    queue[0] = from;
    for (let head = 0, tail = 1; head < tail; head++) {
      const at = queue[head], col = at % COLS, row = (at - col) / COLS;
      for (let n = 0; n < 4; n++) {
        // Straight neighbours are enough: a diagonal is only ever walked where both straight ones are open.
        const c = col + (n === 0 ? 1 : n === 1 ? -1 : 0), r = row + (n === 2 ? 1 : n === 3 ? -1 : 0);
        if (!inside(c, r)) continue;
        const next = index(c, r);
        if (seen[next] || !this.passable(c, r, gates)) continue;
        if (next === to) return true;
        seen[next] = 1;
        queue[tail++] = next;
      }
    }
    return false;
  }

  private tileOf(s: Soldier): number {
    return index(Math.max(0, Math.min(COLS - 1, colAt(s.x))), Math.max(0, Math.min(ROWS - 1, rowAt(s.z))));
  }

  /** Open ground, or one of the gates he may use. */
  private passable(col: number, row: number, gates: readonly Side[]): boolean {
    if (!inside(col, row) || this.field.map.isRock(col, row) || this.field.map.isAcid(col, row) || isBase(col, row)) return false;
    const there = this.field.structureAt(col, row);
    return !there || (there.kind === 'gate' && gates.includes(sideOfGate(there)));
  }

  /** Distance from a standing gate to the nearest ground bug outside the yard; null if that gate is gone. */
  private gateMargin(side: Side): number | null {
    const standing = GATES[side].filter((t) => this.field.structureAt(t.col, t.row)?.kind === 'gate');
    if (!standing.length) return null;
    let near = Infinity;
    for (const e of this.field.enemies) {
      if (!e.alive || e.kind === 'warden' || inYard(e.x, e.z)) continue;
      for (const t of standing) near = Math.min(near, Math.hypot(e.x - tileX(t.col), e.z - tileZ(t.row)));
    }
    return near;
  }

  private quietGates(): Side[] {
    return SIDES.filter((side) => (this.gateMargin(side) ?? 0) >= SOLDIER.gateClear);
  }

  /** The first tile of the shortest way from `from` to the goal using these gates; null if there is none. */
  private nextTile(from: number, goal: Tile, gates: readonly Side[]): number | null {
    if (!this.linked(from, goal, gates)) return null;
    const cost = new Float32Array(COLS * ROWS).fill(Infinity);
    const solid = new Uint8Array(COLS * ROWS).fill(1);
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const i = index(col, row);
      // The tile he is on always counts, even a gate that has just become busy.
      if (i === from || this.passable(col, row, gates)) { cost[i] = 1; solid[i] = 0; }
    }
    const next = flowField(COLS, cost, solid, [index(goal.col, goal.row)]).next[from];
    return next < 0 ? null : next;
  }

  /** Going out takes a quiet gate or nothing; coming home falls back on the gate farthest from the bugs. */
  private route(s: Soldier, goal: Tile): number | null {
    const from = this.tileOf(s);
    const quiet = this.nextTile(from, goal, this.quietGates());
    const homebound = !inYard(s.x, s.z) && inYard(tileX(goal.col), tileZ(goal.row));
    if (quiet !== null || !homebound) { s.gate = null; return quiet; }
    if (s.gate !== null) {
      const kept = this.nextTile(from, goal, [s.gate]);
      if (kept !== null) return kept;
    }
    let far: Side | null = null, margin = -1;
    for (const side of SIDES) {
      const m = this.gateMargin(side);
      if (m !== null && m > margin && this.linked(from, goal, [side])) { far = side; margin = m; }
    }
    s.gate = far;
    return this.nextTile(from, goal, far ? [far] : SIDES);
  }

  private walk(s: Soldier, goal: Tile, dt: number): void {
    let budget = SOLDIER.speed * dt;
    while (budget > 1e-6) {
      if (s.step !== null && !this.passable(s.step % COLS, Math.floor(s.step / COLS), SIDES)) s.step = null;
      if (s.step === null) {
        if (centred(s, goal) || s.wait > 0) return;
        const here = this.tileOf(s);
        s.step = here === index(goal.col, goal.row) ? here : this.route(s, goal);
        if (s.step === null) { s.wait = 0.25; return; }
      }
      const x = tileX(s.step % COLS), z = tileZ(Math.floor(s.step / COLS));
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
      const stride = Math.min(d, budget);
      if (d > 1e-4) { s.dx = dx / d; s.dz = dz / d; }
      if (stride >= d - 1e-6) { s.x = x; s.z = z; s.step = null; }
      else { s.x += s.dx * stride; s.z += s.dz * stride; }
      budget -= stride;
      s.walked += stride;
      if (stride > 1e-4) s.moving = true;
    }
  }

  /** Puts him on open ground, off any wall. */
  private moveTo(s: Soldier, t: Tile): void {
    s.x = tileX(t.col); s.z = tileZ(t.row); s.y = 0;
    s.step = null;
    s.perch = s.foot = null;
    s.climb = 0;
    if (s.stance !== 'down') s.stance = 'ground';
  }

  /** The i-th home tile, or another in the open part of the yard if that one was built on or walled off. */
  private homeTile(i: number): Tile {
    const yard = this.mainYard();
    const has = (t: Tile) => yard.some((o) => o.col === t.col && o.row === t.row);
    if (has(HOME[i])) return HOME[i];
    const spare = yard.filter((t) => !HOME.some((h) => h.col === t.col && h.row === t.row));
    return spare[Math.min(i, spare.length - 1)] ?? HOME[i];
  }

  /** Towers can fence off corners of the yard: nobody is sent to wait in one. */
  private mainYard(): Tile[] {
    if (this.yardRevision === this.field.revision) return this.yard;
    this.yardRevision = this.field.revision;
    const left = new Set<number>();
    for (let row = 5; row <= 13; row++) for (let col = 8; col <= 16; col++) if (this.passable(col, row, [])) left.add(index(col, row));
    let best: Tile[] = [];
    for (const start of left) {
      this.flood(start, []);
      const part: Tile[] = [];
      for (const i of left) {
        if (!this.seen[i]) continue;
        part.push({ col: i % COLS, row: Math.floor(i / COLS) });
        left.delete(i);
      }
      if (part.length > best.length) best = part;
    }
    this.yard = best;
    return best;
  }
}
