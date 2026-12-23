/** What a step of the intro lights up; the element carries it as `data-intro`. */
export type IntroPart = 'region' | 'games' | 'header' | 'header-row';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface IntroLayout {
  /** The lit part, in page px, a little larger than the element. */
  lit: Box;
  /** The card's corner in page px; or, `pinned`, at the bottom of the screen. */
  card: { left: number; top: number } | { left: number; pinned: true };
  /** Where the page is scrolled to as the step starts. */
  scrollTop: number;
}

/** Between the card and what it is about, and the edges of the screen, px. */
const GAP = 16;
/** The lit part's distance from the top of a screen it is scrolled to, px. */
const TOP = 14;
/** From here down a screen is a phone's (37.5rem, as in the CSS), px. */
const PHONE_WIDTH = 600;

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(value, Math.max(low, high)));

/**
 * Where a step's light and card go (ADR 0051): the card beside the region book or, where
 * there is no room, below it; above the games, or at the bottom of a phone's screen; below
 * the header. `part`'s box is in page px. Where the card would end up below the screen, it
 * is pinned to the bottom of it. `show` is what the region step has to keep in sight (the
 * regions): on a low, wide screen the card goes over the book beside it (ADR 0058).
 */
export function introLayout(
  part: IntroPart,
  element: Box,
  card: { width: number; height: number },
  view: { width: number; height: number },
  show?: Box,
): IntroLayout {
  const inHeader = part === 'header' || part === 'header-row';
  const margin = inHeader ? 2 : 8;
  const left = Math.max(4, element.left - margin);
  const top = Math.max(4, element.top - margin);
  const lit = {
    left,
    top,
    width: Math.min(view.width - 4, element.left + element.width + margin) - left,
    height: element.top + element.height + margin - top,
  };
  const right = lit.left + lit.width;
  const bottom = lit.top + lit.height;
  const across = (x: number) => clamp(x, GAP, view.width - GAP - card.width);
  const centred = across((view.width - card.width) / 2);
  const below = bottom + GAP;

  if (part === 'games') {
    if (view.width <= PHONE_WIDTH) {
      return {
        lit,
        card: { left: centred, pinned: true },
        scrollTop: Math.max(0, lit.top - TOP),
      };
    }
    const cardTop = lit.top - card.height - GAP - 8;
    // All of the games if they fit under the card, else as much as fits.
    const scrollTop = Math.max(0, Math.min(bottom + GAP - view.height, cardTop - GAP));
    return { lit, card: { left: centred, top: Math.max(GAP, cardTop) }, scrollTop };
  }

  if (inHeader) {
    return { lit, card: { left: across(right - card.width), top: below }, scrollTop: 0 };
  }

  const beside = lit.left - card.width - 6;
  const isBeside = beside >= GAP;
  const end = (isBeside ? bottom : below + card.height) + GAP;
  const scrollTop = end <= view.height ? 0 : lit.top - TOP;
  if (isBeside) return { lit, card: { left: beside, top: lit.top + 90 }, scrollTop };
  if (end - scrollTop > view.height) {
    const over = across(right - card.width - GAP);
    if (show && show.left + show.width <= over) {
      const middle = show.top + show.height / 2;
      return {
        lit,
        card: { left: over, pinned: true },
        scrollTop: Math.max(0, middle - view.height / 2),
      };
    }
    return { lit, card: { left: centred, pinned: true }, scrollTop };
  }
  return { lit, card: { left: centred, top: below }, scrollTop };
}
