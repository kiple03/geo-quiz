import { MAP_WIDTH, type MapBounds, type MapShape } from './geometry';

/** A drawn path of a shape: its bounds on its copy of the map, in map units. */
interface Culled {
  el: Element;
  bounds: MapBounds;
  hidden: boolean;
}

/** Kept around the view, so a border on its edge is whole; in viewBox units. */
const MARGIN = 10;

/**
 * The paths that may be hidden while they are out of view: those with `data-cull` (a shape's
 * id) in the copies of the map (`data-copy`, ADR 0043). The browser works out every shown
 * path again on each frame of a zoom, also those it doesn't paint, so two copies of the world
 * would cost twice as much as one. Read again after every render.
 */
export function culledPaths(root: Element, shapes: ReadonlyMap<string, MapShape>): Culled[] {
  return [...root.querySelectorAll('[data-copy]')].flatMap((copy) => {
    const left = Number(copy.getAttribute('data-copy')) * MAP_WIDTH;
    return [...copy.querySelectorAll('[data-cull]')].flatMap((el) => {
      const shape = shapes.get(el.getAttribute('data-cull') ?? '');
      if (!shape) return [];
      const [[x0, y0], [x1, y1]] = shape.bounds;
      // Antarctica's land goes on below the map (geometry.ts).
      const bottom = shape.coast ? Infinity : y1;
      const bounds: MapBounds = [
        [left + x0, y0],
        [left + x1, bottom],
      ];
      return [{ el, bounds, hidden: el.getAttribute('display') === 'none' }];
    });
  });
}

/** Hides the paths out of view and shows the others; touches only those that change. */
export function cull(
  paths: readonly Culled[],
  { x, y, k }: { x: number; y: number; k: number },
  [[left, top], [right, bottom]]: MapBounds,
): void {
  const margin = MARGIN / k;
  const [x0, x1] = [(left - x) / k - margin, (right - x) / k + margin];
  const [y0, y1] = [(top - y) / k - margin, (bottom - y) / k + margin];
  for (const path of paths) {
    const [[a, b], [c, d]] = path.bounds;
    const hidden = c < x0 || a > x1 || d < y0 || b > y1;
    if (hidden === path.hidden) continue;
    path.hidden = hidden;
    if (hidden) path.el.setAttribute('display', 'none');
    else path.el.removeAttribute('display');
  }
}

/**
 * Shows or hides the map's second copy (ADR 0043); true when it was hidden and now shows.
 * By the CSS rules its animations start again then (Chrome doesn't do it inside an SVG, other
 * browsers may): `still` (the answer's have already played) marks it `data-still`, which
 * switches them off until `playAgain`.
 */
export function showSecondCopy(root: Element, shown: boolean, still: boolean): boolean {
  const second = root.querySelector('[data-copy="1"]');
  if (!second) return false;
  const wasHidden = second.getAttribute('display') === 'none';
  if (!shown) second.setAttribute('display', 'none');
  else if (wasHidden) {
    if (still) second.setAttribute('data-still', '');
    second.removeAttribute('display');
  }
  return shown && wasHidden;
}

/** For a new answer: the second copy plays its animations again. */
export function playAgain(root: Element): void {
  root.querySelector('[data-copy="1"]')?.removeAttribute('data-still');
}
