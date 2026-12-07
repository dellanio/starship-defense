import type { CardId, Family, OfferCard } from '../sim/cards.ts';
import { towerIcon } from './towerIcons.ts';

/**
 * Pictures of the Field Orders cards. Until the card art is generated (plan task C6) every card wears its family's emblem, drawn here as a
 * stencil; the four tower cards show the tower's own picture, and Prototype Clearance the tower it lends.
 */
const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const EMBLEMS: Record<Family, string> = {
  // A supply crate with its strapping.
  logistics: svg('<path d="M8 16l16-8 16 8v18l-16 8-16-8z"/><path d="M8 16l16 8 16-8M24 24v18M16 12l16 8"/>'),
  // A shell standing on its base.
  ballistics: svg('<path d="M18 40V20c0-7 3-12 6-14 3 2 6 7 6 14v20z"/><path d="M15 40h18M18 26h12"/>'),
  // A reactor coil: a bolt through a ring.
  technology: svg('<circle cx="24" cy="24" r="15"/><path d="M26 10l-8 15h8l-4 13 10-17h-8z"/>'),
  // A bulkhead shield quartered by its plate seams.
  fortification: svg('<path d="M24 6l15 6v11c0 9-6 15-15 19C15 38 9 32 9 23V12z"/><path d="M24 6v36M9 20h30"/>'),
  // Command chevrons under a star.
  command: svg('<path d="M24 6l3 6 6.5 1-4.7 4.5 1.1 6.5L24 21l-5.9 3 1.1-6.5L14.5 13l6.5-1z"/><path d="M11 30l13 7 13-7M11 37l13 7 13-7"/>'),
};

/** Cards that show a tower's picture instead of the emblem. */
const TOWER_CARDS: Partial<Record<CardId, string>> = { 'chain-amplifier': 'tesla', 'cryo-saturation': 'cryo', 'heavy-shells': 'nova' };

/** The picture of one card on offer. */
export function cardPicture(card: OfferCard, family: Family): string {
  const tower = card.prototype ?? TOWER_CARDS[card.id];
  return tower ? towerIcon(tower) : EMBLEMS[family];
}
