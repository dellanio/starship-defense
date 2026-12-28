/**
 * What a boss does besides being large. Every so often it stops and braces, marks on the ground what it is about to hit (the warning), strikes, and then stands
 * with its guard down for a moment: no armor, and every round bites deeper. An artillery Strike that lands on it or an EMP during the warning breaks the
 * blow, and leaves it open for longer. The Ram and the Queen have fights of their own (sim.ts, combat.ts).
 */
export const BLOW = {
  /** Seconds from its coming out to the first warning, between blows, and between them once it is below half health. */
  first: 5, every: 9, hurried: 6,
  warn: 2.2,
  /** Seconds with its guard down, after a blow and after a broken one, and what a hit is worth meanwhile. */
  open: 3, broken: 5, bare: 1.3,
  /** What a hit is worth during the warning: it braces, so standing still is no gift. */
  braced: 0.5,
} as const;

export type BlowId = 'rally' | 'barrage' | 'quake' | 'clutch' | 'undermine' | 'downdraft' | 'reap';
export interface BlowSpec {
  id: BlowId;
  /** What the warning calls it. */
  title: string;
  /** How far it looks for a target, or how far the blow reaches round it. */
  reach: number;
  /** Seconds the guns it hits cannot fire. */
  jam?: number;
  /** Siege only: the share of its full health a wall or a gun loses. */
  wound?: number;
  /** Rally: seconds the bugs round it run. Clutch: how many it lays. */
  haste?: number;
  brood?: number;
}

/** By the name on the health bar: a boss that comes back in a later phase brings its blow with it. */
export const BLOWS: Record<string, BlowSpec> = {
  'Pack Leader': { id: 'rally', title: 'Rallying the pack', reach: 4, haste: 5 },
  'Salt Tyrant': { id: 'barrage', title: 'Acid barrage', reach: 6, jam: 4, wound: 0.15 },
  Foreman: { id: 'quake', title: 'Ground slam', reach: 2.6, jam: 2.5, wound: 0.2 },
  Matriarch: { id: 'clutch', title: 'Laying a clutch', reach: 2.4, brood: 6 },
  Tunneler: { id: 'undermine', title: 'Digging under a tower', reach: 7, jam: 6, wound: 0.3 },
  Stormwing: { id: 'downdraft', title: 'Downdraft', reach: 3, jam: 3.5 },
  Reaper: { id: 'reap', title: 'Marking a tower', reach: 5, jam: 7, wound: 0.35 },
};
/** Guns an acid barrage falls on at once. */
export const BARRAGE_GUNS = 3;

/** A spot marked on the ground; `tower` is the gun it is meant for, if it is one. */
export interface BlowMark { x: number; z: number; r: number; tower?: number }
/** Where a boss is in its cycle: `ready` counts down to the next warning. */
export interface BlowState { phase: 'ready' | 'warn' | 'open'; timer: number; marks: BlowMark[] }
