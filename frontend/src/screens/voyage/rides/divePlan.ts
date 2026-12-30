import { clamp, gently } from './rides';

/**
 * The submarine's way between two piers: it sails a little, dives, goes on under water and comes up
 * again. The view goes down with it, from the painting to the reef that lies under it. Pure.
 */

/** Where the sea's surface is, and so the top of the reef's picture, on the painting. */
export const SURFACE = 706;
/** So deep the submarine goes, from where it floats. */
const DEPTH = 482;

const SAILS_S = 1.1;
const DIVES_S = 2.3;
const STOPS_S = 1.3;
const SAILING = 170;
const UNDER_WATER = 360;

/** The area under `gently` from `from` to `to` seconds: how far it adds to the way at 1 px a second. */
function eased(t: number, from: number, to: number): number {
  const share = clamp((t - from) / (to - from));
  return (to - from) * (share ** 3 - share ** 4 / 2) + Math.max(0, t - to);
}

/** How long it takes for so many px, and when it is where. Times are from when it sets off. */
export function planDive(length: number, tempo = 1) {
  const underWater = UNDER_WATER * tempo;
  const down = SAILS_S + DIVES_S;
  /** All but what is added under water. */
  const always = SAILING * (down + DIVES_S + STOPS_S - (0.7 + STOPS_S) / 2);
  const reef = Math.max(1, (length - always) / underWater);
  const up = down + reef;
  const seconds = up + DIVES_S + STOPS_S;
  const way = (t: number) =>
    SAILING * (eased(t, 0, 0.7) - eased(t, up + DIVES_S, seconds)) +
    (underWater - SAILING) * (eased(t, down - 0.5, down + 0.5) - eased(t, up - 0.5, up + 0.5));
  const whole = way(seconds);
  return {
    seconds,
    /** Its share of the way. */
    share: (t: number) => way(clamp(t / seconds) * seconds) / whole,
    /** How far it has dived: 0 at the surface, 1 under water. */
    under: (t: number) => clamp((t - SAILS_S) / DIVES_S) - clamp((t - up) / DIVES_S),
  };
}

/** What is where when it has dived so far (`under`), in px of the painting. */
export const sunk = (under: number) => ({
  /** The painting is so far above the view. */
  view: SURFACE * gently((under - 0.12) / 0.88),
  submarine: DEPTH * gently((under - 0.1) / 0.9),
  /** The water comes up over the view from its bottom: so far below the surface. */
  water: (850 - SURFACE) * (1 - gently(under / 0.17)),
});
