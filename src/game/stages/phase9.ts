import { dynamicsFor } from '../../sim/dynamics.ts';
import { CLEAR_BONUS, type WaveGroup } from '../../sim/config.ts';
import { FREE_LANE_STAGE, arsenalFor, prototypeCandidates, type LaneStage } from '../../sim/stage.ts';
import { laneMapFor } from '../../sim/laneMap.ts';

/**
 * Phase 9, Ash Fields (Lane): the march to the nest across burnt ground. A short road, and only the strip of ground beside it will take a gun: few
 * positions, so what each pad carries matters. The Plasma, the Combat engineer and the Mine seeder arrive together: the lance melts the heavy bugs
 * from one pad, the engineer sets its minis on the ash where no pad is, and the mines need no pad at all. Six waves in the sawtooth O P P B P F, every
 * bug the swarm has shown so far and no boss; the start is rich so a Plasma is an opening choice. Sizes are tuned against the simulated players in
 * tests/campaign-balance.spec.ts.
 */
const g = (kind: WaveGroup['kind'], count: number, gap: number, delay = 0): WaveGroup => ({ kind, count, gap, delay, hpScale: 1 });

/** Per-wave health scale, calibrated so the Commander pressure shape follows .5 1.0 1.05 .6 1.05 1.15. */
const S = [1.011, 1.195, 0.89, 1.817, 1.289, 1.246];

const RAW: WaveGroup[][] = [
  // O: Scouts, then a few Striders.
  [g('skitter', 14, 0.7), g('strider', 4, 1.4, 5)],
  // P: a swarm and a line, three Stalkers at the back.
  [g('mite', 36, 0.2), g('strider', 12, 0.9, 3), g('stalker', 3, 1.2, 8)],
  // P: Bulwarks behind a line, Scouts, Burrowers last.
  [g('strider', 16, 0.7), g('bulwark', 3, 2.2, 4), g('skitter', 18, 0.4, 7), g('burrower', 4, 1.4, 10)],
  // B: slow Striders and a thin swarm, rich in credits.
  [g('strider', 14, 1.0), g('mite', 24, 0.25, 4)],
  // P: Flyers and Bulwarks together, Stalkers in the swarm.
  [g('warden', 4, 2), g('bulwark', 4, 2, 3), g('stalker', 6, 0.9, 6), g('mite', 36, 0.18, 8), g('strider', 16, 0.6, 10)],
  // F: everything at once.
  [g('bulwark', 5, 1.8), g('strider', 20, 0.5, 2), g('warden', 5, 1.5, 5), g('burrower', 6, 1.2, 7), g('stalker', 8, 0.8, 9), g('mite', 40, 0.16, 11)],
];

const WAVES: WaveGroup[][] = RAW.map((wave, i) => wave.map((group) => ({ ...group, hpScale: S[i] })));

const WAYPOINTS: [number, number][] = [[0, 5], [5, 5], [5, 2], [11, 2], [11, 8], [17, 8]];

/** Three lava vents in the strip: on waves 2, 4 and 6 one of them, in turn, burns and shuts down the pads round it (LaneStage.vents). */
// The first sits in the pocket of the first bend, beside the amp; the others at the second and the last bend.
const VENTS: [number, number][] = [[7, 4], [12, 1], [9, 8]];

/** Every tile more than this far from the road is ash a pad will not take: only the strip along the road holds guns. */
const STRIP = 1.5;
const BLOCKED: [number, number][] = (() => {
  const open = laneMapFor({ ...FREE_LANE_STAGE, id: 'ash-probe', waypoints: WAYPOINTS, amps: [], blocked: [] });
  const out: [number, number][] = [...VENTS];
  for (let c = 0; c < open.cols; c++) for (let r = 0; r < open.rows; r++) {
    if (open.tileType(c, r) !== 'pad') continue;
    let near = Infinity;
    for (const p of open.path) near = Math.min(near, Math.hypot(open.tileX(c) - p.x, open.tileZ(r) - p.z));
    if (near > STRIP) out.push([c, r]);
  }
  return out;
})();

const std = (wave: number) => CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave;

export const PHASE9: LaneStage = {
  ...FREE_LANE_STAGE,
  id: 'phase-9',
  waypoints: WAYPOINTS,
  amps: [[6, 4], [12, 3]],
  blocked: BLOCKED,
  vents: VENTS,
  waves: WAVES,
  dynamics: dynamicsFor(9, WAVES.length),
  arsenal: arsenalFor(9),
  strike: true,
  economy: {
    cadet: { credits: 560, lives: 25 },
    commander: { credits: 480, lives: 20 },
    ace: { credits: 440, lives: 15 },
  },
  // The breather (wave 4) pays at least what wave 3 did; the rest keep the standard clear bonus.
  bonus: [std(1), std(2), std(3), 250, std(5), std(6)],
  // Tuned with the lane kit bots (tests/campaign-balance.spec.ts).
  // Measured 2026-12-12 with 20 seeds: Commander 1.5 expert 100%, casual 30%, random pads 50%; Ace 1.8 expert 85%, casual 0%.
  // Stage 4 of the challenging-phases design (2026-12-12): Commander expert 65-85%, Ace expert 30-60%. The win rate falls off a cliff
  // within a few hundredths of these factors, so they are re-measured (tests/campaign-balance.spec.ts) whenever the phase changes.
  hp: { cadet: 0.75, commander: 2.11, ace: 1.92 },
  pattern: 'OPPBPF',
  // Field Orders after waves 2 and 4; Prototype Clearance lends the tower of phase 10.
  cards: { after: [2, 4], prototypes: prototypeCandidates(9) },
};
