import { CARDS, type CardId, type Family, type OfferCard, type Rarity } from '../sim/cards.ts';
import { TOWERS } from '../sim/config.ts';
import { EMBLEMS, cardPicture, emblemPicture } from './cardArt.ts';

/** Markup of the Field Orders screen and of the active orders strip (spec 5.6). The screen is drawn by `Ui`; the picks go through `Game`. */

export const RARITY_NAME: Record<Rarity, string> = { standard: 'Field Standard', rare: 'Assault Tech', epic: 'Vanguard Prototype', legendary: 'Command Approval' };
export const FAMILY_NAME: Record<Family, string> = { logistics: 'Logistics', ballistics: 'Ballistics', technology: 'Technology', fortification: 'Fortification', command: 'Command' };

/** The effect line of a card; Prototype Clearance names the tower it lends. */
export function effectOf(card: OfferCard): string {
  return card.prototype ? `Field-test the ${TOWERS[card.prototype].name} this phase only.` : CARDS[card.id].text;
}

/** The three cards on offer. `picked`: the card a touch has highlighted, waiting for Confirm. */
export function offerMarkup(offer: readonly OfferCard[], picked: number | null, keys: boolean): string {
  return offer.map((card, i) => {
    const def = CARDS[card.id];
    return `
    <button class="order r-${def.rarity}" data-act="card" data-index="${i}" data-card="${card.id}" aria-pressed="${picked === i}" aria-label="${def.name}: ${effectOf(card)} ${RARITY_NAME[def.rarity]}">
      ${keys ? `<kbd>${i + 1}</kbd>` : ''}
      <span class="family"><i>${EMBLEMS[def.family]}</i>${FAMILY_NAME[def.family]}</span>
      <span class="art">${cardPicture(card, def.family)}</span>
      <b class="name">${def.name}</b>
      <span class="effect">${effectOf(card)}</span>
      <span class="rarity">${RARITY_NAME[def.rarity]}</span>
    </button>`;
  }).join('');
}

/** The small chips of the orders taken this phase, each naming its card and effect for the mouse and the screen reader. */
export function ordersMarkup(cards: readonly CardId[], prototypes: readonly string[]): string {
  let lent = 0;
  return cards.map((id) => {
    const def = CARDS[id];
    const text = id === 'prototype-clearance' && prototypes[lent] ? effectOf({ id, prototype: prototypes[lent++] as OfferCard['prototype'] }) : def.text;
    return `<span class="chip r-${def.rarity}" role="img" tabindex="0" title="${def.name}: ${text}" aria-label="${def.name}: ${text}"><i>${emblemPicture(def.family)}</i></span>`;
  }).join('');
}
