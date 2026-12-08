import type { Difficulty } from '../sim/config.ts';
import type { LookId } from '../render/looks.ts';
import type { LaneStage, SiegeStage } from '../sim/stage.ts';
import { PHASE1 } from './stages/phase1.ts';
import { PHASE2 } from './stages/phase2.ts';
import { PHASE3 } from './stages/phase3.ts';
import { PHASE4 } from './stages/phase4.ts';
import { PHASE5 } from './stages/phase5.ts';
import { PHASE6 } from './stages/phase6.ts';
import { PHASE7 } from './stages/phase7.ts';
import { PHASE8 } from './stages/phase8.ts';
import { PHASE9 } from './stages/phase9.ts';
import { PHASE10 } from './stages/phase10.ts';

/** The journey: ten phases in four acts, alternating the trench (Lane) and the walled base (Siege). */

export type Medal = 0 | 1 | 2 | 3;
/** Best medal per phase and difficulty, keyed "phase-3:ace". */
export type CampaignProgress = Record<string, Medal>;

export interface Phase {
  n: number;
  id: string;
  name: string;
  act: 1 | 2 | 3 | 4;
  mode: 'lane' | 'siege';
  look: LookId;
  /** Two or three lines shown before the phase. */
  story: string[];
  stage: LaneStage | SiegeStage;
  /** False: shown on the journey as still ahead, and cannot be started. */
  playable: boolean;
}

export const ACTS: { n: 1 | 2 | 3 | 4; name: string }[] = [
  { n: 1, name: 'The Silence' },
  { n: 2, name: 'Below' },
  { n: 3, name: 'Who Remains' },
  { n: 4, name: 'The Origin' },
];

export const PHASES: Phase[] = [
  {
    n: 1, id: 'phase-1', name: 'Aurora Road', act: 1, mode: 'lane', look: 'aurora', playable: true,
    story: [
      'Planet Hadra. The colony stopped answering weeks ago.',
      'You land at the end of Aurora Road. The outpost at the far end does not pick up.',
      'Something is coming up the trench. Cover the bends.',
    ],
    stage: PHASE1,
  },
  {
    n: 2, id: 'phase-2', name: 'Salt Flats', act: 1, mode: 'siege', look: 'salt', playable: true,
    story: [
      'The pump at the Salt Flats is the only water for a hundred miles.',
      'The crew is pinned inside the wall, and the swarm comes from the north and the south.',
      'Close the gaps, fix what breaks, and make them walk the long way round.',
    ],
    stage: PHASE2,
  },
  {
    n: 3, id: 'phase-3', name: 'Echo Canyon', act: 1, mode: 'lane', look: 'canyon', playable: true,
    story: [
      'The radio repeats a call for help, days old. It is coming from the end of Echo Canyon.',
      'The walls throw every sound back at you: the swarm is around the bend before you hear it.',
      'Something heavy has been walking this road. Cryo slows them down; the Sentinels do the rest.',
    ],
    stage: PHASE3,
  },
  {
    n: 4, id: 'phase-4', name: 'Mine Seven', act: 2, mode: 'siege', look: 'salt', playable: true,
    story: [
      'Mine Seven stopped sending ore counts nine days ago. The last line in the log reads: the floor opened from below.',
      'The crew is inside the wall, and the swarm is coming up two shafts, one east and one west.',
      'The Artillery, the Flak and the Polymer cannon came on the same transport. Use them: the heavy ones are armored.',
    ],
    stage: PHASE4,
  },
  {
    n: 5, id: 'phase-5', name: 'Fungus Grove', act: 2, mode: 'lane', look: 'canyon', playable: true,
    story: [
      'Fungus Grove was a research station: three long sheds along one road, and every shed is full of eggs.',
      'This attack is organised. Something at the far end is giving the orders, and it is not a soldier.',
      'The Sniper, the Disc launcher and the Extractor came on the next transport. The Extractor pays only to those who can wait for it.',
    ],
    stage: PHASE5,
  },
  {
    n: 6, id: 'phase-6', name: 'Acid Marsh', act: 3, mode: 'siege', look: 'salt', playable: true,
    story: [
      'The research team at Acid Marsh is alive, walled in, and they have been watching the swarm for a month.',
      'Their notes say some of the bugs travel under the mud and come up where the wall is weakest. Only a sharp eye sees them below.',
      'The Optical and the Mortar came on this transport, and a squad of soldiers with them. Hold the three burrows.',
    ],
    stage: PHASE6,
  },
  {
    n: 7, id: 'phase-7', name: 'Ice Plateau', act: 3, mode: 'lane', look: 'aurora', playable: true,
    story: [
      'Only from the Ice Plateau does the fleet hear you: the relay antenna still stands at the top, under a crust of frost.',
      'Two roads climb to it, and the swarm has learned to use both. Some of them come by air now, shielded and slow.',
      'The Tesla, the Vulcan and the Incinerator came up with the research team. Hold the antenna until the call goes out.',
    ],
    stage: PHASE7,
  },
  {
    n: 8, id: 'phase-8', name: 'Fallen City', act: 3, mode: 'siege', look: 'salt', playable: true,
    story: [
      'The call went out, and the city answered: there are survivors in the ruins, and a transport is coming down for them.',
      'The swarm comes out of every street at once now. Some of it you will not see until it is on the wall.',
      'The Drone, the Radar and the Overclock came down with the transport crew. Hold the square until the last of them is aboard.',
    ],
    stage: PHASE8,
  },
  {
    n: 9, id: 'phase-9', name: 'Ash Fields', act: 4, mode: 'lane', look: 'canyon', playable: true,
    story: [
      'The transport is away. What is left of the line marches on the nest, across ground the swarm has already burnt.',
      'Nothing grows here and nothing will take a gun but the strip beside the road. Make every position count.',
      'The Furnace, the Engineer and the Minelayer came off the last supply drop. The Engineer works where no pad is; the mines need none.',
    ],
    stage: PHASE9,
  },
  {
    n: 10, id: 'phase-10', name: 'Mother Nest', act: 4, mode: 'siege', look: 'salt', playable: true,
    story: [
      'This is where everything comes from. The base is dug in over the nest itself, and every burrow opens at once.',
      'The Gunship flew in last, so the whole arsenal is yours. You will need all of it.',
      'Hold until the Queen comes up. When she falls, the swarm has nowhere left to come from.',
    ],
    stage: PHASE10,
  },
];

/** What the last phase of an act closes on, shown before the journey. Only Act I has its closing so far. */
export const ACT_ENDINGS: Partial<Record<Phase['act'], { title: string; text: string[] }>> = {
  1: {
    title: 'The canyon goes quiet',
    text: ['Aurora Road, the Salt Flats, Echo Canyon: three places where every voice had stopped. The squad has just left that silence behind. The radio repeats nothing now, and the ground under the trench has begun to hum. Whatever answers next is coming from below.'],
  },
  4: {
    title: 'The nest is sealed',
    text: ['The Queen is down and the burrows have stopped breathing. For the first time since Aurora Road the ground is still under the base. The squad counts what it has left, and the radio carries one word back up the line: clear. Hadra will take years to heal, but nothing is coming up from below any more.'],
  },
};

/** The closing that follows a win of this phase, if it is the last of its act and that act has one. */
export const endingOf = (phase: Phase) => (PHASES[phase.n]?.act !== phase.act ? ACT_ENDINGS[phase.act] : undefined);

const DIFFICULTIES: Difficulty[] = ['cadet', 'commander', 'ace'];
const key = (phase: Phase, difficulty: Difficulty) => `${phase.id}:${difficulty}`;

/** Phase 1 is always open; a later phase opens when the one before it was won on any difficulty. */
export function isOpen(progress: CampaignProgress, n: number): boolean {
  if (n <= 1) return true;
  const before = PHASES[n - 2];
  return !!before && DIFFICULTIES.some((d) => (progress[key(before, d)] ?? 0) > 0);
}

/** 1 for a win, 2 with half the base integrity left, 3 with four fifths; 0 for a defeat. */
export function medalFor(lives: number, maxLives: number, won: boolean): Medal {
  if (!won) return 0;
  const kept = maxLives > 0 ? lives / maxLives : 0;
  return kept >= 0.8 ? 3 : kept >= 0.5 ? 2 : 1;
}

/** Keeps the best medal ever earned for the phase on that difficulty. */
export function recordResult(progress: CampaignProgress, phase: Phase, difficulty: Difficulty, medal: Medal): void {
  const k = key(phase, difficulty);
  if (medal > (progress[k] ?? 0)) progress[k] = medal;
}
