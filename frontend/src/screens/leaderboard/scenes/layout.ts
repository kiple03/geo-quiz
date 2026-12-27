/**
 * A game's picture on the leaderboards (ADR 0063): three things of its kind, as large as their
 * place, in a drawing 460 × 172 with the ground at `BASE`.
 */
export const WIDTH = 460;
export const HEIGHT = 172;
export const BASE = 168;

/** 1st, 2nd or 3rd, from 0. */
export type Place = 0 | 1 | 2;
export const PLACES: readonly Place[] = [0, 1, 2];

/** The middle of each place's thing: 2nd, 1st, 3rd from the left. */
export const PLACE_X = [230, 98, 364] as const;
/** How large each is, of the 1st's. */
export const PLACE_SIZE = [1, 0.8, 0.63] as const;

/** Things go on past the drawing's sides, for the wide scene behind the hills. */
export const FAR_LEFT = -240;
export const FAR_RIGHT = 700;

/** A number in path data. */
export const f = (n: number) => String(Math.round(n * 10) / 10);
