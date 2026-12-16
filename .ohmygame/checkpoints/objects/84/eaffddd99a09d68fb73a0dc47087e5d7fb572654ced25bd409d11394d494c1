import { TOWERS, type Division, type TowerKind } from '../sim/config.ts';

/** What the build menu calls each catalog division. */
export const DIVISION_NAME: Record<Division, string> = { 1: 'Light', 2: 'Heavy', 3: 'Special', 4: 'Support' };

/** Three letters for a tab on a screen too narrow for the name. */
export const DIVISION_SHORT: Record<Division, string> = { 1: 'LGT', 2: 'HVY', 3: 'SPC', 4: 'SUP' };

/** One row holds this many cards (and the digit keys 1-5 reach them); a longer arsenal is grouped into division tabs. */
export const ROW = 5;

const DIVISIONS: readonly Division[] = [1, 2, 3, 4];

export interface Dock {
  /** More towers than one row holds: the cards are grouped by division and one tab shows at a time. */
  tabbed: boolean;
  /** The divisions that have at least one tower, in order; a tab with no tower is not offered. */
  tabs: Division[];
  /** The towers of each division, in arsenal order. */
  cards: Record<Division, TowerKind[]>;
}

export function dockOf(arsenal: readonly TowerKind[]): Dock {
  const cards: Record<Division, TowerKind[]> = { 1: [], 2: [], 3: [], 4: [] };
  for (const kind of arsenal) cards[TOWERS[kind].div].push(kind);
  return { tabbed: arsenal.length > ROW, tabs: DIVISIONS.filter((d) => cards[d].length > 0), cards };
}

/** The tab to show: the one asked for if it still has towers, else the first that has. */
export function activeOf(dock: Dock, wanted: Division | null): Division {
  return wanted !== null && dock.tabs.includes(wanted) ? wanted : dock.tabs[0] ?? 1;
}

/** The cards on show: the whole arsenal in one row, or the active division. */
export function shown(dock: Dock, arsenal: readonly TowerKind[], active: Division): readonly TowerKind[] {
  return dock.tabbed ? dock.cards[active] : arsenal;
}

/** The tower a digit key (1-5) picks: the nth card on show. */
export function digitKind(dock: Dock, arsenal: readonly TowerKind[], active: Division, digit: number): TowerKind | undefined {
  return digit >= 1 && digit <= ROW ? shown(dock, arsenal, active)[digit - 1] : undefined;
}

/** The next tab to the right (step 1) or left (-1), wrapping around. */
export function neighbour(dock: Dock, active: Division, step: 1 | -1): Division {
  const i = dock.tabs.indexOf(active);
  return dock.tabs[(i + step + dock.tabs.length) % dock.tabs.length] ?? active;
}
