import type { CombatSim, Enemy } from './combat.ts';
import { ENEMIES } from './config.ts';
import { COMMANDER } from './dynamics.ts';

/**
 * The Commander (docs/superpowers/plans/2026-12-10-dinamica.md, phase 4): one hero on foot in the campaign phases.
 * He walks to the spot he is sent to (round what is solid), rallies the towers around him (they fire faster), shoots the nearest bug
 * where the stage gives him his rifle, and is bitten by the ground bugs that reach him. The fields mirror a soldier's so the same view can draw him.
 */
export interface Commander {
  id: number; x: number; y: number; z: number; dx: number; dz: number; hp: number; maxHp: number;
  stance: 'ground' | 'down'; moving: boolean;
  /** Distance covered, for the walk cycle; `climb` is always 0 (he never mounts a wall). */
  walked: number; climb: number;
  /** Always 0: kept so the soldiers' view can draw him. */
  recoil: number;
  respawnIn: number;
  /** Where he was sent; null once there. */
  goal: { x: number; z: number } | null;
  /** His post beside the trench near the base, where he starts and comes back to. */
  home: { x: number; z: number };
  /** Seconds since the last bite. */
  calm: number;
}

/** The ground he walks on, as each mode sees it. */
export interface HeroGround {
  /** Where he starts and comes back to. */
  home: { x: number; z: number };
  /** The edges of the field. */
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** Ground he cannot enter (rock, the base). Absent: he goes anywhere. */
  solid?: (x: number, z: number) => boolean;
  /** What he stands on at this point: 0 on the ground, the height of a wall he is crossing. */
  height?: (x: number, z: number) => number;
}

export class CommanderUnit {
  readonly unit: Commander;

  /** Seconds until his next round. */
  private reload = 0;

  // Written out in full: node runs the balance scripts by stripping types, which parameter properties do not survive.
  private readonly sim: CombatSim;
  private readonly ground: HeroGround;

  constructor(sim: CombatSim, id: number, ground: HeroGround) {
    this.sim = sim;
    this.ground = ground;
    const home = ground.home;
    this.unit = {
      id, x: home.x, y: 0, z: home.z, dx: 0, dz: 1, hp: COMMANDER.hp, maxHp: COMMANDER.hp, stance: 'ground', moving: false,
      walked: 0, climb: 0, recoil: 0, respawnIn: 0, goal: null, home, calm: COMMANDER.regenDelay,
    };
  }

  /** The rifleman's training reaches him once the run knows its skills. */
  train(): void {
    const extra = this.sim.skillSum((s) => s.hero?.hp);
    if (extra) this.unit.hp = this.unit.maxHp = Math.round(COMMANDER.hp * (1 + extra));
  }

  /** Sends him to a spot of the field (clamped to its edges); false while he is down. */
  order(x: number, z: number): boolean {
    const c = this.unit;
    if (c.stance === 'down') return false;
    const { minX, maxX, minZ, maxZ } = this.ground;
    c.goal = { x: Math.max(minX, Math.min(maxX, x)), z: Math.max(minZ, Math.min(maxZ, z)) };
    this.corners = this.open(c.x, c.z, c.goal.x, c.goal.z) ? [] : this.way(c.goal);
    // What he was sent to may be solid: he goes to the nearest ground he can stand on.
    const end = this.corners.at(-1);
    if (end) c.goal = { x: end.x, z: end.z };
    this.sim.events.push({ type: 'command', x: c.goal.x, z: c.goal.z });
    return true;
  }

  /** The wave is over: he is patched up (and back on his feet if he was down). */
  rest(): void {
    const c = this.unit;
    if (c.stance === 'down') this.revive();
    c.hp = c.maxHp;
  }

  step(dt: number): void {
    const c = this.unit;
    c.moving = false;
    if (c.stance === 'down') {
      c.respawnIn -= dt;
      if (c.respawnIn <= 0) this.revive();
      return;
    }
    this.walk(dt);
    if (this.ground.height) c.y = this.ground.height(c.x, c.z);
    this.reload = Math.max(0, this.reload - dt);
    c.recoil = Math.max(0, c.recoil - dt * 8);
    if (this.bitten(dt) && !c.moving) this.watch();
  }

  /** Corners still ahead of him on the way to his goal, when something solid stands on the straight line. */
  private corners: { x: number; z: number }[] = [];

  private walk(dt: number): void {
    const c = this.unit;
    if (!c.goal) return;
    const at = this.corners[0] ?? c.goal;
    const dx = at.x - c.x, dz = at.z - c.z, d = Math.hypot(dx, dz);
    const stride = Math.min(d, COMMANDER.speed * dt);
    if (d > 1e-4) { c.dx = dx / d; c.dz = dz / d; }
    const solid = this.ground.solid;
    // The ground can close in front of him (a shaft opens, a wall of rock comes up): he looks for another way, or stops.
    if (solid?.(c.x + c.dx * stride, c.z + c.dz * stride) && !solid(c.x, c.z)) {
      this.corners = this.way(c.goal);
      // A way whose first step is barred too is no way: he stays, instead of looking again on every step.
      const next = this.corners[0], far = next ? Math.hypot(next.x - c.x, next.z - c.z) : 0;
      if (!next || (far > 1e-4 && solid(c.x + ((next.x - c.x) / far) * Math.min(far, stride), c.z + ((next.z - c.z) / far) * Math.min(far, stride)))) { c.goal = null; this.corners = []; }
      return;
    }
    if (stride >= d - 1e-6) {
      c.x = at.x; c.z = at.z;
      if (this.corners.length) this.corners.shift(); else c.goal = null;
      if (this.corners.length === 0 && c.goal && Math.hypot(c.goal.x - c.x, c.goal.z - c.z) < 1e-6) c.goal = null;
    } else { c.x += c.dx * stride; c.z += c.dz * stride; }
    c.walked += stride;
    if (stride > 1e-4) c.moving = true;
  }

  /** Whether he can walk straight from one point to the other. */
  private open(ax: number, az: number, bx: number, bz: number): boolean {
    const solid = this.ground.solid;
    if (!solid) return true;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
    for (let i = 1; i <= n; i++) if (solid(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    return true;
  }

  /**
   * The corners of a way round what is solid, the last one being where he ends: the goal, or the nearest ground to it that he can stand on.
   * Empty when he can go nowhere nearer. A flood over half-tile steps, then only the corners a straight walk needs.
   */
  private way(goal: { x: number; z: number }): { x: number; z: number }[] {
    const c = this.unit, solid = this.ground.solid;
    if (!solid) return [];
    const S = 0.5, { minX, maxX, minZ, maxZ } = this.ground;
    const cols = Math.floor((maxX - minX) / S) + 1, rows = Math.floor((maxZ - minZ) / S) + 1;
    const px = (i: number) => minX + (i % cols) * S, pz = (i: number) => minZ + Math.floor(i / cols) * S;
    const from = new Int32Array(cols * rows).fill(-1);
    const clamp = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
    let start = -1, near = Infinity;
    const cc = Math.round((c.x - minX) / S), cr = Math.round((c.z - minZ) / S);
    for (let r = clamp(cr - 1, rows); r <= clamp(cr + 1, rows); r++) for (let k = clamp(cc - 1, cols); k <= clamp(cc + 1, cols); k++) {
      const i = r * cols + k, d = Math.hypot(px(i) - c.x, pz(i) - c.z);
      if (d < near && !solid(px(i), pz(i)) && this.open(c.x, c.z, px(i), pz(i))) { near = d; start = i; }
    }
    if (start < 0) return [];
    from[start] = start;
    const queue = [start];
    let best = start, gap = Infinity;
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head], k = i % cols, r = Math.floor(i / cols), d = Math.hypot(px(i) - goal.x, pz(i) - goal.z);
      if (d < gap - 1e-9) { gap = d; best = i; }
      for (const [dk, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = k + dk, nr = r + dr, j = nr * cols + nk;
        if (nk < 0 || nr < 0 || nk >= cols || nr >= rows || from[j] >= 0 || solid(px(j), pz(j)) || solid(px(i) + (dk * S) / 2, pz(i) + (dr * S) / 2)) continue;
        from[j] = i;
        queue.push(j);
      }
    }
    if (gap >= Math.hypot(goal.x - c.x, goal.z - c.z) - 1e-6 && gap > S) return [];
    const steps = [{ x: px(best), z: pz(best) }];
    for (let i = best; from[i] !== i; i = from[i]) steps.push({ x: px(from[i]), z: pz(from[i]) });
    steps.reverse();
    if (this.open(px(best), pz(best), goal.x, goal.z)) steps.push({ x: goal.x, z: goal.z });
    const out: { x: number; z: number }[] = [];
    for (let at: { x: number; z: number } = c, i = 0; i < steps.length;) {
      let far = i;
      for (let j = steps.length - 1; j > i; j--) if (this.open(at.x, at.z, steps[j].x, steps[j].z)) { far = j; break; }
      at = steps[far];
      out.push(at);
      i = far + 1;
    }
    return out;
  }

  /** Ground bugs within reach bite; he heals once he has been left alone for a while. False if the bites put him down. */
  private bitten(dt: number): boolean {
    const c = this.unit;
    let bite = 0;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.underground || e.kind === 'warden') continue;
      if (Math.hypot(e.x - c.x, e.z - c.z) <= ENEMIES[e.kind].radius + COMMANDER.girth) bite += ENEMIES[e.kind].leak * COMMANDER.bite;
    }
    if (bite > 0) {
      c.calm = 0;
      c.hp -= bite * dt;
      if (c.hp > 0) return true;
      this.fall();
      return false;
    }
    c.calm += dt;
    if (c.calm >= COMMANDER.regenDelay) c.hp = Math.min(c.maxHp, c.hp + COMMANDER.regen * dt);
    return true;
  }

  /** Turns to face the nearest bug he can see within reach. */
  private watch(): void {
    const c = this.unit;
    let best: Enemy | null = null, near = Infinity;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.underground || (e.camo && e.reveal <= 0)) continue;
      const d = Math.hypot(e.x - c.x, e.z - c.z);
      if (d > (this.sim.dynamics?.rifle ? COMMANDER.rifleRange : COMMANDER.range) || d >= near) continue;
      best = e; near = d;
    }
    if (!best || near < 1e-4) return;
    c.dx = (best.x - c.x) / near;
    c.dz = (best.z - c.z) / near;
    if (!this.sim.dynamics?.rifle || this.reload > 0 || this.sim.phase !== 'running') return;
    this.reload = 1 / COMMANDER.rifleRate;
    c.recoil = 1;
    const damage = (COMMANDER.rifle + COMMANDER.riflePerWave * this.sim.wave) * (1 + this.sim.skillSum((s) => s.hero?.rifle));
    this.sim.rifle(c.id, { x: c.x + c.dx * 0.35, y: c.y + 0.55, z: c.z + c.dz * 0.35 }, best, damage);
  }

  private fall(): void {
    const c = this.unit;
    c.hp = 0;
    c.stance = 'down';
    c.respawnIn = COMMANDER.respawn;
    c.goal = null;
    c.moving = false;
    this.sim.events.push({ type: 'soldier', op: 'down', x: c.x, z: c.z });
  }

  private revive(): void {
    const c = this.unit;
    c.stance = 'ground';
    c.hp = c.maxHp;
    c.respawnIn = 0;
    c.calm = COMMANDER.regenDelay;
    c.x = c.home.x; c.z = c.home.z;
    c.goal = null;
    this.sim.events.push({ type: 'soldier', op: 'return', x: c.x, z: c.z });
  }
}
