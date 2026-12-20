/**
 * The map goes round (ADR 0043): it repeats every `MAP_WIDTH` units, so a place has an `x`
 * on every copy, and a view is the same view one world further on. These pick the copy that
 * is meant. `view` is any zoom: map units → `k * x + view.x`.
 */
import { MAP_WIDTH, type MapBounds } from './geometry';

/** The way from one `x` to another the short way round: at most half the world. */
export const shortWay = (dx: number, around = MAP_WIDTH) => dx - around * Math.round(dx / around);

/** The copy of `x` nearest `to`. */
export const nearestX = (x: number, to: number) => to + shortWay(x - to);

/** `x` on the first copy of the map, from 0 up to its width. */
export const onFirstCopy = (x: number) => ((x % MAP_WIDTH) + MAP_WIDTH) % MAP_WIDTH;

/** The copy of some bounds whose middle is nearest `to`. */
export function nearestBounds([[x0, y0], [x1, y1]]: MapBounds, to: number): MapBounds {
  const middle = (x0 + x1) / 2;
  const shift = nearestX(middle, to) - middle;
  return [
    [x0 + shift, y0],
    [x1 + shift, y1],
  ];
}

/** The smallest bounds round all of these, each on its copy nearest the first. Null for none. */
export function unionBounds(boxes: readonly MapBounds[]): MapBounds | null {
  if (boxes.length === 0) return null;
  return boxes.reduce<MapBounds>((all, box) => {
    const [[x0, y0], [x1, y1]] = all;
    const [[a0, b0], [a1, b1]] = nearestBounds(box, (x0 + x1) / 2);
    return [
      [Math.min(x0, a0), Math.min(y0, b0)],
      [Math.max(x1, a1), Math.max(y1, b1)],
    ];
  }, boxes[0]);
}

interface View {
  x: number;
  y: number;
  k: number;
}

/** How far `view` has to move for its middle to be on the copy nearest `to`'s middle. */
export function shiftTowards(view: View, to: View, middle: number): number {
  const x = (middle - view.x) / view.k;
  return (x - nearestX(x, (middle - to.x) / to.k)) * view.k;
}

/** Kept free beside the cut, so a dot or label on it isn't cut off; in the view's own px. */
const CUT_MARGIN = 40;

/**
 * How far to move `view` so that what it shows, from `left` to `right`, starts on the first
 * copy of the map. At most one world is in view, so the first two copies then fill it.
 */
export function shiftToFirstCopy({ x, k }: View, left: number, right: number): number {
  const from = (left - x) / k;
  const across = (right - left) / k;
  const margin = Math.min(CUT_MARGIN / k, Math.max(0, MAP_WIDTH - across) / 2);
  // A hair's breadth, so a view that starts right on the cut stays there.
  return Math.floor((from - margin) / MAP_WIDTH + 1e-9) * MAP_WIDTH * k;
}

/** Whether a view shifted by `shiftToFirstCopy` shows anything of the second copy. */
export const needsSecondCopy = ({ x, k }: View, right: number) =>
  (right + CUT_MARGIN - x) / k > MAP_WIDTH;
