import { CATALOG_ORDER, WAVES, type Difficulty, type EnemyKind, type TowerKind, type WaveGroup } from '../sim/config.ts';
import type { CombatSim } from '../sim/combat.ts';
import { SOLDIER } from '../sim/siege/config.ts';
import { START } from '../sim/siege/map.ts';
import { SiegeSim } from '../sim/siege/siege.ts';
import { Sim } from '../sim/sim.ts';
import { FREE_SIEGE_CATALOG } from '../sim/catalog.ts';

export const TEST_STATES = ['menu', 'start', 'building', 'active-play', 'tower-selected', 'boss', 'stress', 'paused', 'victory', 'defeat', 'siege-start', 'siege-battle', 'siege-swarm', 'siege-soldiers', 'catalog-swarm'] as const;
export type TestState = (typeof TEST_STATES)[number];

const LOADOUT: [TowerKind, number, number, number][] = [
  ['pulse', 2, 3, 1], ['pulse', 3, 3, 2], ['cryo', 5, 7, 1], ['nova', 6, 5, 2], ['arc', 7, 6, 1],
  ['pulse', 9, 3, 0], ['rail', 11, 5, 2], ['arc', 12, 3, 2], ['cryo', 12, 6, 0], ['nova', 10, 4, 0],
  ['pulse', 14, 6, 1], ['rail', 15, 5, 0],
];
const EXTRA: [TowerKind, number, number, number][] = [
  ['pulse', 1, 1, 2], ['arc', 3, 6, 2], ['cryo', 5, 4, 2], ['pulse', 7, 3, 2], ['nova', 9, 6, 2],
  ['pulse', 10, 1, 1], ['arc', 14, 3, 2], ['rail', 3, 9, 1], ['pulse', 16, 6, 2], ['nova', 6, 9, 2],
];

const SIEGE_LOADOUT: [TowerKind, number, number, number][] = [
  ['pulse', 12, 5, 1], ['pulse', 16, 9, 1], ['pulse', 12, 13, 0], ['pulse', 8, 9, 1], ['nova', 9, 6, 1],
  ['cryo', 15, 6, 0], ['arc', 15, 12, 1], ['nova', 9, 12, 0], ['rail', 14, 5, 0], ['pulse', 8, 7, 2],
];

/** A siege mid-wave: towers up, part of the wall renewed, part of it failing. */
export function buildSiege(state: 'siege-start' | 'siege-battle' | 'siege-swarm', difficulty: Difficulty, seed: number): SiegeSim {
  const sim = new SiegeSim(difficulty, seed);
  if (state === 'siege-start') return sim;
  sim.credits = 100_000;
  for (let i = 1; i < SOLDIER.max; i++) sim.hireSoldier();
  for (const [kind, col, row, level] of SIEGE_LOADOUT) {
    const tower = sim.place(kind, col, row);
    if (tower) for (let i = 0; i < level; i++) sim.upgrade(tower.id);
  }
  START.forEach((s, i) => { if (i % 3 === 0 && s.kind === 'wall') sim.placeWall(s.col, s.row); });
  sim.credits = 385;
  if (state === 'siege-swarm') return crowd(sim);
  sim.wave = 7;
  sim.callWave();
  const lives = sim.lives;
  for (let i = 0; i < 17 * 60; i++) {
    sim.step(1 / 60);
    sim.lives = lives;
    if (sim.phase !== 'running') break;
    sim.events.length = 0;
  }
  // Show wear on a few pieces whatever the fight did.
  [3, 11, 24, 31].forEach((i, n) => {
    const piece = sim.structureAt(START[i].col, START[i].row);
    if (piece) piece.hp = Math.min(piece.hp, piece.maxHp * (n % 2 ? 0.25 : 0.55));
  });
  sim.events.length = 0;
  return sim;
}

/** One soldier of each kind of moment: outside the wall, up on it, on the way up and fallen. */
function squadShowcase(difficulty: Difficulty, seed: number): SiegeSim {
  const sim = new SiegeSim(difficulty, seed);
  sim.credits = 100_000;
  for (let i = 1; i < SOLDIER.max; i++) sim.hireSoldier();
  const [out, up, rising, fallen] = sim.squad.soldiers;
  const walk = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) sim.squad.step(1 / 60); };
  sim.squad.order(out, { kind: 'ground', tile: { col: 12, row: 2 } });
  sim.squad.order(up, { kind: 'wall', tile: { col: 9, row: 4 } });
  walk(9);
  sim.squad.order(rising, { kind: 'wall', tile: { col: 15, row: 14 } });
  for (let i = 0; i < 900 && !(rising.stance === 'climbing' && rising.climb > 0.45); i++) sim.squad.step(1 / 60);
  sim.squad.hurt(fallen, 1e9);
  out.hp = out.maxHp * 0.55;
  sim.credits = 385;
  sim.events.length = 0;
  return sim;
}

/** The heaviest moment the siege allows: the living cap, pressing on the wall from every side. */
export function crowd(sim: SiegeSim): SiegeSim {
  const mix: [EnemyKind, number][] = [['mite', 80], ['skitter', 46], ['strider', 44], ['bulwark', 15], ['warden', 14], ['leviathan', 1]];
  sim.wave = Math.min(8, sim.totalWaves - 1);
  sim.callWave();
  sim.clearIncoming();
  const walls = sim.structures.map((s) => [s, s.hp] as const);
  let n = 0;
  for (const [kind, count] of mix) {
    for (let i = 0; i < count; i++, n++) {
      // Spread around the four faces of the perimeter, a few tiles out.
      const side = n % 4, along = ((n * 37) % 100) / 100 * 10 - 5, out = 6.3 + ((n * 53) % 100) / 100 * 2.2;
      const x = side === 1 ? out : side === 3 ? -out : along, z = side === 0 ? -out : side === 2 ? out : along;
      // Tough enough to stay on the field while it is looked at.
      sim.spawn(kind, 60, { x: Math.max(-11.5, Math.min(11.5, x)), z: Math.max(-8.5, Math.min(8.5, z)) });
    }
  }
  const lives = sim.lives;
  for (let i = 0; i < 4 * 60; i++) {
    sim.step(1 / 60);
    sim.lives = lives;
    for (const [piece, hp] of walls) piece.hp = Math.max(piece.hp, hp * 0.8);
    sim.events.length = 0;
  }
  return sim;
}

/**
 * Builds a reproducible mid-run board through the public simulation API.
 * Used by the menu backdrop and by the screenshot test hooks.
 */
/**
 * The heaviest catalog moment (plan C3): the Catalog siege with sixteen towers of sixteen kinds at level 2 (every division atlas, the aircraft, the mines
 * and the engineer's minis on the field) and the two-hundred-bug crowd.
 */
export function catalogSwarm(difficulty: Difficulty, seed: number): SiegeSim {
  const sim = new SiegeSim(difficulty, seed, FREE_SIEGE_CATALOG);
  sim.credits = 1_000_000;
  const open: [number, number][] = [];
  for (let c = 0; c < 40; c++) for (let r = 0; r < 40; r++) if (sim.canBuild(c, r)) open.push([c, r]);
  const cx = open.reduce((a, [c]) => a + c, 0) / open.length, cy = open.reduce((a, [, r]) => a + r, 0) / open.length;
  open.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  const kinds = CATALOG_ORDER.filter((k) => k !== 'extractor' && k !== 'radar' && k !== 'overclock' && k !== 'polymer');
  const used: [number, number][] = [];
  for (const kind of kinds) {
    const spot = open.find((t) => used.every((u) => Math.max(Math.abs(u[0] - t[0]), Math.abs(u[1] - t[1])) >= 2) && sim.canBuild(t[0], t[1]));
    if (!spot) break;
    used.push(spot);
    const tower = sim.place(kind, spot[0], spot[1]);
    if (tower) sim.upgrade(tower.id);
  }
  sim.credits = 385;
  return crowd(sim);
}

export function buildScenario(state: Exclude<TestState, 'menu'>, difficulty: Difficulty, seed: number): CombatSim {
  if (state === 'catalog-swarm') return catalogSwarm(difficulty, seed);
  if (state === 'siege-soldiers') return squadShowcase(difficulty, seed);
  if (state === 'siege-start' || state === 'siege-battle' || state === 'siege-swarm') return buildSiege(state, difficulty, seed);
  const sim = new Sim(difficulty, seed);
  if (state === 'start' || state === 'building') {
    if (state === 'building') sim.place('pulse', 3, 3);
    return sim;
  }
  const loadout = state === 'stress' ? [...LOADOUT, ...EXTRA] : LOADOUT;
  for (const [kind, col, row, level] of loadout) {
    sim.credits = 10_000;
    const tower = sim.place(kind, col, row);
    if (!tower) continue;
    for (let i = 0; i < level; i++) sim.upgrade(tower.id);
  }
  sim.credits = 385;
  const wave = state === 'boss' ? 15 : state === 'stress' ? 14 : state === 'victory' ? WAVES.length : 7;
  sim.wave = wave - 1;
  sim.callWave();
  const seconds = state === 'boss' ? 15 : state === 'stress' ? 17 : 9;
  const lives = sim.lives;
  for (let i = 0; i < seconds * 60; i++) {
    sim.step(1 / 60);
    sim.lives = lives;
    if (sim.phase !== 'running') break;
    sim.events.length = 0;
  }
  if (state === 'boss' && !sim.enemies.some((e) => e.kind === 'leviathan')) sim.spawn('leviathan', 1.5, 9);
  if (state === 'victory') {
    sim.phase = 'won'; sim.lives = Math.round(sim.maxLives * 0.85); sim.kills = 491; sim.time = 512; sim.score = 48250;
    sim.enemies = []; sim.projectiles = [];
  }
  if (state === 'defeat') { sim.phase = 'lost'; sim.lives = 0; sim.kills = 188; sim.leaked = 24; sim.time = 301; sim.score = 11940; }
  sim.events.length = 0;
  return sim;
}

/**
 * The lane counterpart of `crowd` (plan 2026-12-08-cenarios-4-10, Task 8): ninety tough bugs strung along the first part of the trail, so a
 * lane look can be judged with the swarm on it. They start in the first 60% of the road, at least 14 tiles from the base, and are tough, so none leaks while it is looked at.
 */
export function laneCrowd(sim: Sim): Sim {
  const mix: [EnemyKind, number][] = [['mite', 36], ['skitter', 24], ['strider', 22], ['bulwark', 8]];
  sim.callWave();
  sim.clearIncoming();
  // Far enough from the base that the fastest of them is still on the road after seven seconds (a leak tints the screen red).
  const length = Math.max(4, Math.min(sim.map.pathLength * 0.6, sim.map.pathLength - 14));
  let n = 0;
  for (const [kind, count] of mix) for (let i = 0; i < count; i++, n++) sim.spawn(kind, 60, 0.5 + ((n * 37) % 90) / 90 * length);
  const lives = sim.lives;
  for (let i = 0; i < 60; i++) {
    sim.step(1 / 60);
    sim.lives = lives;
    sim.events.length = 0;
  }
  return sim;
}

/** Guns for a stage that is only looked at: a dozen of the phase's own towers, on the pads that see the most of the fight. */
export function armStage(sim: CombatSim): void {
  const kinds = (['pulse', 'incin', 'nova', 'vulcan', 'pulse', 'arc', 'rail', 'incin', 'pulse', 'tesla', 'nova', 'vulcan'] as TowerKind[]).map((k) => (sim.canUse(k) ? k : 'pulse'));
  const spots: { col: number; row: number; worth: number }[] = [];
  const lane = sim.mode === 'lane' ? (sim as Sim).map : null;
  const probe = { x: 0, z: 0, dx: 0, dz: 0 };
  for (let col = 0; col < 30; col++) for (let row = 0; row < 30; row++) {
    if (!sim.canBuild(col, row)) continue;
    let worth = 0;
    if (lane) for (let d = 0; d < lane.pathLength; d += 0.5) { lane.samplePath(d, probe); if (Math.hypot(probe.x - lane.tileX(col), probe.z - lane.tileZ(row)) < 3) worth++; }
    else { const out = Math.max(Math.abs(col - 12), Math.abs(row - 9)); worth = out <= 4 ? out : -out; }
    spots.push({ col, row, worth });
  }
  spots.sort((a, b) => b.worth - a.worth || a.col * 31 % 17 - b.col * 31 % 17 || a.row - b.row);
  const used: { col: number; row: number }[] = [];
  const credits = sim.credits;
  for (const kind of kinds) {
    const spot = spots.find((s) => sim.canBuild(s.col, s.row) && used.every((u) => Math.hypot(u.col - s.col, u.row - s.row) >= 1.9));
    if (!spot) break;
    used.push(spot);
    sim.credits = 100_000;
    const tower = sim.place(kind, spot.col, spot.row);
    if (tower) sim.upgrade(tower.id);
  }
  sim.credits = credits;
}

/** The boss of the stage out on the field, near the guns and with health to spare: its blow comes at once. */
export function faceBoss(sim: Sim | SiegeSim): void {
  const seat = (sim.stage.waves as WaveGroup[][]).flat().filter((g) => g.elite?.rank === 'boss').at(-1);
  if (!seat) throw new Error('This stage has no such boss');
  sim.lives = sim.maxLives = 9999;
  if (sim.wave === 0) sim.callWave();
  const boss = sim instanceof SiegeSim ? sim.spawn(seat.kind, seat.hpScale, { x: 6.5, z: 0 }) : sim.spawn(seat.kind, seat.hpScale, sim.map.pathLength * 0.4);
  boss.hp = boss.maxHp *= 20;
  sim.crown(boss, seat.elite!);
  // A slow machine should not have to play out the seconds before it.
  if (boss.blow) boss.blow.timer = 0.5;
}
