import type { CardId, Family, OfferCard } from '../sim/cards.ts';
import { towerIcon } from './towerIcons.ts';

/**
 * Pictures of the Field Orders cards. Sixteen cards wear a painted illustration (art/cards, tools/make_card_art.py); the four tower cards show
 * the tower's own picture, and Prototype Clearance the tower it lends. The family emblems are drawn here as stencils for the small card header;
 * the active-orders chips wear the painted emblem of the family. A picture that is missing falls back to the stencil.
 */
const files = import.meta.glob<string>('../assets/cards/*.webp', { eager: true, query: '?url', import: 'default' });
const ART = new Map<string, string>(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]));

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
// Rapid Feed's illustration was refused by the image tool's moderation; the Sentinel, the fast-firing ballistic gun, stands in.
const TOWER_CARDS: Partial<Record<CardId, string>> = { 'chain-amplifier': 'tesla', 'cryo-saturation': 'cryo', 'heavy-shells': 'nova', 'rapid-feed': 'pulse' };

/** The picture of one card on offer. */
export function cardPicture(card: OfferCard, family: Family): string {
  const tower = card.prototype ?? TOWER_CARDS[card.id];
  if (tower) return towerIcon(tower);
  const url = ART.get(card.id);
  return url ? `<img class="painted" src="${url}" alt="" width="224" height="224" draggable="false" decoding="async">` : EMBLEMS[family];
}

/** The emblem an active-orders chip wears: the painted one, or the stencil while it is missing. */
export function emblemPicture(family: Family): string {
  const url = ART.get(`emblem-${family}`);
  return url ? `<img src="${url}" alt="" width="96" height="96" draggable="false" decoding="async">` : EMBLEMS[family];
}
