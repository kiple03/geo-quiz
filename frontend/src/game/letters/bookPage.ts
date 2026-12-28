/**
 * The curve of the open book's pages (ADR 0077). The pages' edges and the letters printed on them
 * both follow it, so it is only here: the stylesheet gets it as custom properties.
 */

/** How far the paper lies down (px; up if negative), from the page's outer edge (0) to the fold (1). */
export const curve = (t: number) =>
  -6 * Math.sin(Math.PI * Math.min(t / 0.92, 1) ** 1.25) + 19 * t ** 6;

/** The edges at the outer side, px from the page's top and from its foot. */
const TOP = 6.4;
const FOOT = 19.6;
/** Closer where it bends more. */
const STEPS = [
  0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.83,
  0.86, 0.89, 0.92, 0.95, 0.975, 1,
];

/** A page's shape, for `clip-path`. */
export function pageShape(side: 'left' | 'right'): string {
  const x = (t: number) => `${+((side === 'left' ? t : 1 - t) * 100).toFixed(1)}%`;
  const top = STEPS.map((t) => `${x(t)} ${(TOP + curve(t)).toFixed(1)}px`);
  const foot = STEPS.map((t) => `${x(t)} calc(100% - ${(FOOT - curve(t)).toFixed(1)}px)`);
  return `polygon(${[...top, ...foot.reverse()].join(', ')})`;
}

/**
 * How something printed on the right page is moved (px) and slanted (radians), as the paper is under
 * it: `left` and `width` are its place on the page before that, `page` is the page's width.
 */
export function printedAt(left: number, width: number, page: number) {
  const before = curve(1 - left / page);
  const after = curve(1 - (left + width) / page);
  return { shift: (before + after) / 2, slant: Math.atan2(after - before, width) };
}
