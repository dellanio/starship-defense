import type { CombatSim, Enemy } from './combat.ts';
import { ENEMIES } from './config.ts';
import { COMMANDER } from './dynamics.ts';

/**
 * The Commander (docs/superpowers/plans/2026-12-10-dinamica.md, phase 4): one hero on foot in the lane campaign phases.
 * He walks straight to the spot he is sent to, rallies the towers around him (they fire faster), watches the nearest bug,
 * and is bitten by the ground bugs that reach him. He does not shoot: see `COMMANDER.range`. The fields mirror a soldier's so the same view can draw him.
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

  private walk(dt: number): void {
    const c = this.unit;
    if (!c.goal) return;
    const dx = c.goal.x - c.x, dz = c.goal.z - c.z, d = Math.hypot(dx, dz);
    const stride = Math.min(d, COMMANDER.speed * dt);
    if (d > 1e-4) { c.dx = dx / d; c.dz = dz / d; }
    const solid = this.ground.solid;
    if (solid?.(c.x + c.dx * stride, c.z + c.dz * stride) && !solid(c.x, c.z)) {
      // Slides along what stops him; with no way on he stays where he is.
      const alongX = !solid(c.x + Math.sign(dx) * stride, c.z) && Math.abs(dx) > 0.05, alongZ = !solid(c.x, c.z + Math.sign(dz) * stride) && Math.abs(dz) > 0.05;
      if (!alongX && !alongZ) { c.goal = null; return; }
      if (alongX && (!alongZ || Math.abs(dx) >= Math.abs(dz))) { c.x += Math.sign(dx) * stride; c.dx = Math.sign(dx); c.dz = 0; }
      else { c.z += Math.sign(dz) * stride; c.dx = 0; c.dz = Math.sign(dz); }
    } else if (stride >= d - 1e-6) { c.x = c.goal.x; c.z = c.goal.z; c.goal = null; }
    else { c.x += c.dx * stride; c.z += c.dz * stride; }
    c.walked += stride;
    if (stride > 1e-4) c.moving = true;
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
