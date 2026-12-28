import type { Difficulty, TowerKind } from '../sim/config.ts';
import type { CombatSim, SimEvent } from '../sim/combat.ts';
import type { LookId } from '../render/looks.ts';
import type { Carry, LaneStage, SiegeStage } from '../sim/stage.ts';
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
import { SECTORS, type Sector } from './stages/sectors.ts';
import { carryCredits, survive } from './stages/survival.ts';
import type { SkillRanks } from '../sim/skills.ts';

/** The journey: ten phases in four acts, alternating the trench (Lane) and the walled base (Siege). */

export type Medal = 0 | 1 | 2 | 3;
/** Best medal per phase and difficulty, keyed "phase-3:ace". */
export type CampaignProgress = Record<string, Medal>;
/** Challenges met, keyed "phase-3:flawless" and "phase-3:own". Met once on Commander or Ace, kept for good. */
export type ChallengeProgress = Record<string, true>;

/** What a run did, as far as the challenges ask. Kept by the game beside the simulation, which knows nothing of it. */
export interface RunLog {
  /** Most towers standing at one time. */
  peakTowers: number;
  /** Every kind of tower built at some point, sold or not. */
  kinds: TowerKind[];
  /** Artillery strikes called. */
  strikes: number;
  /** Wall pieces the player added (Siege). */
  walls: number;
  soldiersLost: number;
  /** The second structure of the phase took damage (Salt Flats). */
  outpostHurt: boolean;
  /** Transports brought in (Fallen City). */
  saved: number;
  lives: number;
  maxLives: number;
}

export const newRunLog = (): RunLog => ({ peakTowers: 0, kinds: [], strikes: 0, walls: 0, soldiersLost: 0, outpostHurt: false, saved: 0, lives: 0, maxLives: 0 });

/** Reads the field after a step of the simulation. */
export function watchRun(log: RunLog, sim: CombatSim): void {
  log.peakTowers = Math.max(log.peakTowers, sim.towers.length);
  for (const t of sim.towers) if (!log.kinds.includes(t.kind)) log.kinds.push(t.kind);
  log.lives = sim.lives;
  log.maxLives = sim.maxLives;
  const siege = sim as CombatSim & { outpost?: { hp: number; maxHp: number } | null; saved?: number };
  if (siege.outpost && siege.outpost.hp < siege.outpost.maxHp) log.outpostHurt = true;
  if (typeof siege.saved === 'number') log.saved = siege.saved;
}

/** Counts what only shows as an event. */
export function noteEvent(log: RunLog, event: SimEvent): void {
  if (event.type === 'strikeMark') log.strikes += 1;
  else if (event.type === 'soldier' && event.op === 'down') log.soldiersLost += 1;
  else if (event.type === 'wall' && event.op === 'place') log.walls += 1;
}

export interface Challenge {
  id: 'flawless' | 'own';
  name: string;
  /** One line, shown in the briefing. */
  text: string;
  met: (run: RunLog) => boolean;
}

/** The one every phase shares. */
export const FLAWLESS: Challenge = { id: 'flawless', name: 'Untouched', text: 'Win without losing any base integrity.', met: (run) => run.maxLives > 0 && run.lives >= run.maxLives };

const without = (...kinds: TowerKind[]) => (run: RunLog) => !kinds.some((k) => run.kinds.includes(k));
const own = (name: string, text: string, met: Challenge['met']): Challenge => ({ id: 'own', name, text, met });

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
  /** The way in: the sectors fought before `stage`, in order. */
  sectors: Sector[];
  /** False: shown on the journey as still ahead, and cannot be started. */
  playable: boolean;
  /** The challenge of this phase alone; the other one is FLAWLESS. */
  challenge: Challenge;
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
      'Something is coming up the trench. Guns stand only on the steel pads: pick the ones that cover the bends.',
    ],
    stage: survive(1, PHASE1), sectors: SECTORS[1],
    challenge: own('Short line', 'Win with no more than 8 towers standing at any time.', (run) => run.peakTowers <= 8),
  },
  {
    n: 2, id: 'phase-2', name: 'Salt Flats', act: 1, mode: 'siege', look: 'salt', playable: true,
    story: [
      'The pump at the Salt Flats is the only water for a hundred miles.',
      'The crew is pinned inside the wall, and the pump stands outside it, by the south-west corner. If the pump falls, the Flats are lost.',
      'The swarm comes from the north and the south, and the south goes for the pump. The Tesla, the Vulcan and the Incinerator came in with the water crew.',
    ],
    stage: survive(2, PHASE2), sectors: SECTORS[2],
    challenge: own('Dry powder', 'Win without the water pump taking a single hit.', (run) => !run.outpostHurt),
  },
  {
    n: 3, id: 'phase-3', name: 'Echo Canyon', act: 1, mode: 'lane', look: 'canyon', playable: true,
    story: [
      'The radio repeats a call for help, days old. It is coming from the end of Echo Canyon.',
      'Fins of rock cut the line of fire: a gun on the canyon floor sees only its own side. The ledges see over the rock, and shells fly over it.',
      'Something heavy has been walking this road. The Drone, the Radar and the Overclock came up the canyon with the relay team.',
    ],
    stage: survive(3, PHASE3), sectors: SECTORS[3],
    challenge: own('Straight shots', 'Win without building an Artillery or a Mortar.', without('nova', 'mortar')),
  },
  {
    n: 4, id: 'phase-4', name: 'Mine Seven', act: 2, mode: 'siege', look: 'mine', playable: true,
    story: [
      'Mine Seven stopped sending ore counts nine days ago. The last line in the log reads: the floor opened from below.',
      'The swarm is coming up two shafts, east and west, and it is still digging: twice more the floor will open, and a ring marks the spot one wave ahead. Rails and pits take no tower.',
      'The last transport brought the Furnace, the Engineer, the Minelayer and the Gunship: the whole arsenal is yours now. The heavy ones are armored.',
    ],
    stage: survive(4, PHASE4), sectors: SECTORS[4],
    challenge: own('Guns alone', 'Win without adding a single piece of wall.', (run) => run.walls === 0),
  },
  {
    n: 5, id: 'phase-5', name: 'Fungus Grove', act: 2, mode: 'lane', look: 'grove', playable: true,
    story: [
      'Fungus Grove was a research station: three long sheds along one road, and every shed is full of eggs.',
      'This attack is organised. Something at the far end is giving the orders, and it is not a soldier.',
      'The sheds open one after another, each further down the road, and nothing can be shot under a roof. Hold until the last one is empty.',
    ],
    stage: survive(5, PHASE5), sectors: SECTORS[5],
    challenge: own('A dozen guns', 'Win with no more than 12 towers standing at any time.', (run) => run.peakTowers <= 12),
  },
  {
    n: 6, id: 'phase-6', name: 'Acid Marsh', act: 3, mode: 'siege', look: 'marsh', playable: true,
    story: [
      'The research team at Acid Marsh is alive, walled in, and they have been watching the swarm for a month.',
      'Their notes say some of the bugs travel under the mud and come up where the wall is weakest. Only a sharp eye sees them below.',
      'Nothing is built on the acid and nothing walks through it, but the ones below cross under. A squad of soldiers came in with the team. Hold the three burrows.',
    ],
    stage: survive(6, PHASE6), sectors: SECTORS[6],
    challenge: own('Everyone home', 'Win without losing a soldier.', (run) => run.soldiersLost === 0),
  },
  {
    n: 7, id: 'phase-7', name: 'Ice Plateau', act: 3, mode: 'lane', look: 'plateau', playable: true,
    story: [
      'Only from the Ice Plateau does the fleet hear you: the relay antenna still stands at the top, under a crust of frost.',
      'Two roads climb to it. The north one is ice: they cross it fast and nothing slows them there. The Flyers skip both and come straight over the cliff.',
      'Hold the antenna until the call goes out.',
    ],
    stage: survive(7, PHASE7), sectors: SECTORS[7],
    challenge: own('Feet on the ice', 'Win without building a Drone or a Gunship.', without('drone', 'gunship')),
  },
  {
    n: 8, id: 'phase-8', name: 'Fallen City', act: 3, mode: 'siege', look: 'city', playable: true,
    story: [
      'The call went out, and the city answered: there are survivors in the ruins, and a transport is coming down for them.',
      'The swarm comes out of every street at once now. Some of it you will not see until it is on the wall.',
      'Four transports will drive in along the streets, each marked a wave ahead. The swarm turns on them, and the blocks hide it from your guns. Lose two and it is over.',
    ],
    stage: survive(8, PHASE8), sectors: SECTORS[8],
    challenge: own('No one left behind', 'Bring in all four transports.', (run) => run.saved >= 4),
  },
  {
    n: 9, id: 'phase-9', name: 'Ash Fields', act: 4, mode: 'lane', look: 'ash', playable: true,
    story: [
      'The transport is away. What is left of the line marches on the nest, across ground the swarm has already burnt.',
      'Nothing will take a gun but the strip beside the road, and three vents still burn in it: when one wakes, the pads round it go dark for a wave.',
      'The Engineer works where no pad is; the mines need none.',
    ],
    stage: survive(9, PHASE9), sectors: SECTORS[9],
    challenge: own('Pads only', 'Win without building an Engineer or a Minelayer.', without('engineer', 'mines')),
  },
  {
    n: 10, id: 'phase-10', name: 'Mother Nest', act: 4, mode: 'siege', look: 'nest', playable: true,
    story: [
      'This is where everything comes from. The base is dug in over the nest itself, and every burrow opens at once.',
      'Twice the nest will break through inside your wall. A ring marks the spot one wave ahead: what stands there is lost.',
      'Hold until the Queen comes up. When she falls, the swarm has nowhere left to come from.',
    ],
    stage: survive(10, PHASE10), sectors: SECTORS[10],
    challenge: own('No fire support', 'Win without calling an artillery strike.', (run) => run.strikes === 0),
  },
];

/** What the last phase of an act closes on, shown before the journey. */
export const ACT_ENDINGS: Record<Phase['act'], { title: string; text: string[] }> = {
  1: {
    title: 'The canyon goes quiet',
    text: ['Aurora Road, the Salt Flats, Echo Canyon: three places where every voice had stopped. The squad has just left that silence behind. The radio repeats nothing now, and the ground under the trench has begun to hum. Whatever answers next is coming from below.'],
  },
  2: {
    title: 'The floor holds',
    text: ['Mine Seven and the Grove have gone still. The shafts are shut, the sheds are empty, and the squad knows now what it is fighting: not a plague, but something that digs, breeds and gives orders. On the way out the radio finds a living voice for the first time. It comes from the marsh, and it is counting the days.'],
  },
  3: {
    title: 'Someone answered',
    text: ['The team at the marsh, the call from the Plateau, the transports out of the city: there are people left on Hadra, and tonight they are in the air. The line does not go with them. Every trail the squad has crossed since Aurora Road runs the same way, down through burnt ground, to the place it all comes from.'],
  },
  4: {
    title: 'The nest is sealed',
    text: ['The Queen is down and the burrows have stopped breathing. For the first time since Aurora Road the ground is still under the base. The squad counts what it has left, and the radio carries one word back up the line: clear. Hadra will take years to heal, but nothing is coming up from below any more.'],
  },
};

/** The closing that follows a win of this phase, if it is the last of its act. */
export const endingOf = (phase: Phase): { title: string; text: string[] } | undefined => (PHASES[phase.n]?.act !== phase.act ? ACT_ENDINGS[phase.act] : undefined);

const key = (phase: Phase, difficulty: Difficulty) => `${phase.id}:${difficulty}`;

/** Every phase of the journey is open to pick, in any order (plan 2026-12-08-arsenal-aberto); `progress` only keeps the medals. */
export function isOpen(_progress: CampaignProgress, n: number): boolean {
  return n >= 1 && n <= PHASES.length;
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

/** The two challenges of a phase: the shared one first. */
export const challengesOf = (phase: Phase): Challenge[] => [FLAWLESS, phase.challenge];

/** Challenges count on Commander and Ace: Cadet is the way to see the story without the squeeze. */
export const challengesCount = (difficulty: Difficulty): boolean => difficulty !== 'cadet';

/** The challenges a won run met; none on a defeat or on Cadet. */
export function challengesMet(phase: Phase, difficulty: Difficulty, won: boolean, run: RunLog): Challenge['id'][] {
  if (!won || !challengesCount(difficulty)) return [];
  return challengesOf(phase).filter((c) => c.met(run)).map((c) => c.id);
}

export function recordChallenges(progress: ChallengeProgress, phase: Phase, met: readonly Challenge['id'][]): void {
  for (const id of met) progress[`${phase.id}:${id}`] = true;
}

/** Skill points earned: the best medal of each phase on any difficulty (bronze 1, silver 2, gold 3) and one for each challenge met. */
export function skillPoints(medals: CampaignProgress, challenges: ChallengeProgress): number {
  let points = 0;
  for (const phase of PHASES) {
    points += Math.max(...(['cadet', 'commander', 'ace'] as Difficulty[]).map((d) => medals[key(phase, d)] ?? 0));
    for (const c of challengesOf(phase)) if (challenges[`${phase.id}:${c.id}`]) points += 1;
  }
  return points;
}

/** What a won sector hands to the next one. */
export const carryOn = (phase: Phase, sim: CombatSim, before: Carry): Carry =>
  ({ skills: before.skills, credits: (before.credits ?? 0) + carryCredits(phase.n, sim.maxLives > 0 ? sim.lives / sim.maxLives : 0), cards: sim.cards.filter((id) => id !== 'prototype-clearance') });

export const freshCarry = (skills: SkillRanks): Carry => ({ skills });
