/**
 * How fast the crew goes, against the speeds in `rides.ts` and `trip.ts`. A ride sets off and stops
 * as gently at any tempo: it is the open stretch between that takes less time.
 */
export interface Tempo {
  /** On foot. */
  walk: number;
  /** On a ride's open stretch. */
  ride: number;
  /** Getting on and off, and waiting for each other. */
  change: number;
}

/** To compare: only the test version can choose, with `?speed=2` to `4` on `/voyage`. */
const TEMPOS: readonly Tempo[] = [
  { walk: 1, ride: 1, change: 1 },
  { walk: 1.2, ride: 1.2, change: 1.25 },
  { walk: 1.4, ride: 1.4, change: 1.5 },
  { walk: 1.65, ride: 1.65, change: 1.8 },
];
export const USUAL = TEMPOS[0];

export const tempoFor = (search: string): Tempo =>
  TEMPOS[Number(new URLSearchParams(search).get('speed')) - 1] ?? USUAL;
