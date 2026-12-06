import { loadOnce } from './lazy';

/**
 * d3-contour, loaded on first use in its own chunk (the game never waits for it): the
 * contour paper and the players' islands share it.
 */
export const loadContours = loadOnce(() => import('d3-contour').then((m) => m.contours));

export type Contours = typeof import('d3-contour').contours;
