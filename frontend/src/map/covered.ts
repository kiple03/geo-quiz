/** How much of a map lies under cards at its top and its foot, in px (ADR 0087). */
export interface Covered {
  top: number;
  bottom: number;
}

export const NOTHING_COVERED: Covered = { top: 0, bottom: 0 };

/** On what may lie over the map: `data-over-map="top"`, or "bottom". */
const CARDS = '[data-over-map]';

export const cardsOverMap = () => [...document.querySelectorAll<HTMLElement>(CARDS)];

/**
 * What the cards cover of the map in `box`. A card beside, above or under the map covers
 * nothing, so this is the same for every layout.
 */
export function coveredBy(cards: readonly HTMLElement[], box: DOMRect): Covered {
  let { top, bottom } = NOTHING_COVERED;
  for (const card of cards) {
    const { left, right, top: from, bottom: to } = card.getBoundingClientRect();
    const over = left < box.right && right > box.left && from < box.bottom && to > box.top;
    if (!over || from === to) continue;
    if (card.dataset.overMap === 'top') top = Math.max(top, to - box.top);
    else bottom = Math.max(bottom, box.bottom - from);
  }
  return { top, bottom };
}
