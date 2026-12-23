import { dynamicsFor } from '../../sim/dynamics.ts';
import { ENEMIES, type Difficulty, type EnemyKind, type WaveGroup } from '../../sim/config.ts';
import { FREE_LANE_STAGE, arsenalFor, prototypeCandidates, type LaneStage } from '../../sim/stage.ts';
import { thin } from '../../sim/siege/config.ts';
import type { LookId } from '../../render/looks.ts';
import { pressFor } from './survival.ts';

/**
 * The way in to each phase: short lane sectors on other ground, fought before the phase itself. Three waves and a mini boss, a card after the second;
 * what is left of the integrity turns into credits for the next sector, and the card stays. The colony's streets come back again and again, further gone.
 */
export interface Sector { name: string; look: LookId; line: string; stage: LaneStage }

type Point = [number, number];

/** Ground for a road of this shape: pads in a loose checker beside it, two hills and two amps in its bends, and blocks standing back from it. */
function ground(waypoints: Point[], seed: number): Pick<LaneStage, 'amps' | 'blocked' | 'terrain'> {
  const road = new Set<string>();
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [c0, r0] = waypoints[i], [c1, r1] = waypoints[i + 1];
    for (let s = 0; s <= Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0)); s++) road.add(`${c0 + Math.sign(c1 - c0) * s},${r0 + Math.sign(r1 - r0) * s}`);
  }
  const gap = (c: number, r: number) => { let near = 99; for (const key of road) { const [x, y] = key.split(',').map(Number); near = Math.min(near, Math.max(Math.abs(x - c), Math.abs(y - r))); } return near; };
  const reach = (c: number, r: number) => { let n = 0; for (const key of road) { const [x, y] = key.split(',').map(Number); if (Math.hypot(x - c, y - r) <= 2.6) n++; } return n; };
  const pads: Point[] = [], beside: Point[] = [], blocked: Point[] = [];
  for (let r = 0; r < 11; r++) for (let c = 0; c < 18; c++) {
    const d = gap(c, r);
    if (d === 1) { beside.push([c, r]); if ((c + r * 2 + seed) % 3 !== 0) pads.push([c, r]); }
    // Blocks two tiles wide with alleys between them, never against the base or the way in.
    else if (d >= 2 && (c + seed) % 4 < 2 && (r + seed) % 3 !== 0 && c > 0 && c < 17) blocked.push([c, r]);
  }
  const best = beside.sort((a, b) => reach(b[0], b[1]) - reach(a[0], a[1]) || a[0] - b[0] || a[1] - b[1]);
  const chosen: Point[] = [];
  for (const t of best) if (chosen.length < 4 && chosen.every((o) => Math.hypot(o[0] - t[0], o[1] - t[1]) > 2.9)) chosen.push(t);
  const taken = new Set(chosen.map(String));
  return { amps: chosen.filter((_, i) => i % 2 === 1), blocked, terrain: { pads: pads.filter((p) => !taken.has(String(p))), high: chosen.filter((_, i) => i % 2 === 0), sight: false } };
}

const g = (kind: EnemyKind, count: number, gap: number, delay = 0): WaveGroup => ({ kind, count, gap, delay, hpScale: 1 });

/** The bugs of a phase's way in: what the player has met so far, and its mini boss. */
interface Cast { heavy?: EnemyKind; swarm: EnemyKind; chief: [EnemyKind, string]; support?: EnemyKind }

function sector(phase: number, name: string, look: LookId, line: string, waypoints: Point[], cast: Cast, hp: Record<Difficulty, number>, part = 0): Sector {
  const n = phase + part * 2;
  const raw: WaveGroup[][] = [
    [g('skitter', 10 + n, 0.7), g('strider', 3 + Math.ceil(n / 2), 1.1, 4)],
    [g(cast.swarm, cast.swarm === 'mite' ? 22 + n : 12 + n, cast.swarm === 'mite' ? 0.25 : 0.5), g('strider', 6 + Math.ceil(n / 2), 0.9, 3), ...(cast.support ? [g(cast.support, 2 + Math.floor(n / 4), 1.6, 6)] : [])],
    [g('strider', 9 + n, 0.7), g(cast.swarm, cast.swarm === 'mite' ? 26 + n : 14 + n, cast.swarm === 'mite' ? 0.22 : 0.45, 3), ...(cast.heavy ? [g(cast.heavy, 2 + Math.floor(n / 5), 1.8, 6)] : [])],
  ];
  const swell = [1.2, 1.35, 1.5 + n * 0.02];
  const waves = raw.map((groups, i) => groups.map((x) => ({ ...x, count: Math.round(x.count * swell[i]), gap: x.gap / swell[i] })));
  const total = waves[2].reduce((sum, x) => sum + x.count * ENEMIES[x.kind].hp * thin.hp(swell[2]), 0);
  waves[2].push({ ...g(cast.chief[0], 1, 1, 8), hpScale: Math.round((total * 0.22 / ENEMIES[cast.chief[0]].hp) * 100) / 100, elite: { rank: 'mini', name: cast.chief[1] } });
  return {
    name, look, line,
    stage: {
      ...FREE_LANE_STAGE, id: `phase-${phase}-way-${part + 1}`, waypoints, ...ground(waypoints, phase + part), waves, swell, press: [pressFor(phase), 0, 0],
      arsenal: arsenalFor(phase), strike: true, hp,
      economy: { cadet: { credits: 340 + phase * 14, lives: 25 }, commander: { credits: 280 + phase * 12, lives: 20 }, ace: { credits: 260 + phase * 10, lives: 15 } },
      cards: { after: [2], prototypes: prototypeCandidates(phase) },
      caches: [{ tile: nearRoad(waypoints), wave: 2, kind: 'credits' }],
      dynamics: { ...dynamicsFor(phase, 3), mutators: undefined, commander: true, rifle: true, veterans: true, lastStand: true },
    },
  };
}

/** Just off the first corner, far from the base: the crate is worth the walk or it is not. */
const nearRoad = (waypoints: Point[]): Point => { const [c, r] = waypoints[1]; return [Math.min(16, c + 1), r > 5 ? r - 2 : r + 2]; };


export const SECTORS: Record<number, Sector[]> = {
  1: [sector(1, 'Colony Gate', 'city', 'The first street of the colony. Nobody is at the gate.', [[0, 3], [7, 3], [7, 7], [17, 7]], { swarm: 'skitter', chief: ['skitter', 'Gate Runner'] }, { cadet: 0.882, commander: 1.423, ace: 1.561 })],
  2: [sector(2, 'Dry Wash', 'canyon', 'The pipeline runs through a dry wash. So do they.', [[0, 8], [5, 8], [5, 3], [11, 3], [11, 6], [17, 6]], { swarm: 'skitter', chief: ['strider', 'Wash Stalwart'] }, { cadet: 1.001, commander: 1.615, ace: 2.361 })],
  3: [sector(3, 'Relay District', 'city', 'The relay team lived on this street.', [[0, 5], [4, 5], [4, 2], [9, 2], [9, 8], [14, 8], [14, 5], [17, 5]], { swarm: 'mite', heavy: 'spitter', chief: ['strider', 'Old Scar'] }, { cadet: 1.17, commander: 1.887, ace: 3.131 })],
  4: [sector(4, 'Slag Road', 'ash', 'Ore trucks stand where their drivers left them.', [[0, 2], [6, 2], [6, 8], [13, 8], [13, 4], [17, 4]], { swarm: 'mite', heavy: 'spitter', chief: ['spitter', 'Slag Spitter'] }, { cadet: 1.121, commander: 1.808, ace: 2.941 })],
  5: [sector(5, 'Drowned Path', 'marsh', 'The way to the station goes through standing water.', [[0, 9], [4, 9], [4, 4], [9, 4], [9, 8], [15, 8], [15, 3], [17, 3]], { swarm: 'mite', heavy: 'bulwark', support: 'spitter', chief: ['bulwark', 'Mire Hulk'] }, { cadet: 1.001, commander: 1.615, ace: 2.316 })],
  6: [sector(6, 'Market Street', 'city', 'Stalls, crates, and something moving under the paving.', [[0, 2], [5, 2], [5, 6], [2, 6], [2, 9], [10, 9], [10, 4], [17, 4]], { swarm: 'mite', heavy: 'bulwark', support: 'bloater', chief: ['bloater', 'Market Sac'] }, { cadet: 1.212, commander: 1.955, ace: 2.987 })],
  7: [sector(7, 'Haul Road', 'mine', 'The old haul road is the only way up to the ice.', [[0, 7], [6, 7], [6, 3], [12, 3], [12, 9], [17, 9]], { swarm: 'mite', heavy: 'burrower', support: 'bloater', chief: ['burrower', 'Undertow'] }, { cadet: 1.178, commander: 1.9, ace: 2.175 })],
  8: [
    sector(8, 'North Avenue', 'city', 'Eight lanes of dead traffic, and the swarm walks between the cars.', [[0, 1], [8, 1], [8, 5], [3, 5], [3, 9], [13, 9], [13, 5], [17, 5]], { swarm: 'mite', heavy: 'bulwark', support: 'spitter', chief: ['bulwark', 'Avenue Breaker'] }, { cadet: 1.178, commander: 1.9, ace: 2.367 }),
    sector(8, 'Overgrown Park', 'grove', 'The park has grown over the last block before the landing zone.', [[0, 6], [5, 6], [5, 2], [11, 2], [11, 8], [17, 8]], { swarm: 'mite', heavy: 'burrower', support: 'bloater', chief: ['burrower', 'Root Digger'] }, { cadet: 1.072, commander: 1.73, ace: 2.432 }, 1),
  ],
  9: [sector(9, 'Last Block', 'city', 'The last houses of the colony. Past them everything has burnt.', [[0, 4], [3, 4], [3, 8], [8, 8], [8, 3], [14, 3], [14, 7], [17, 7]], { swarm: 'mite', heavy: 'stalker', support: 'bloater', chief: ['stalker', 'Quiet One'] }, { cadet: 1.364, commander: 2.2, ace: 2.518 })],
  10: [sector(10, 'Burnt Descent', 'ash', 'The ground slopes down, and it is warm.', [[0, 5], [6, 5], [6, 1], [12, 1], [12, 5], [9, 5], [9, 9], [17, 9]], { swarm: 'mite', heavy: 'bulwark', support: 'mender', chief: ['bulwark', 'Nest Warden'] }, { cadet: 1.364, commander: 2.2, ace: 2.362 })],
};
