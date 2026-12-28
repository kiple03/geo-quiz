import type { RankedGameId } from '../../../game/games';
import Balloon from './Balloon';
import Globe from './Globe';
import type { Place } from './layout';
import Lighthouse from './Lighthouse';
import Monument from './Monument';
import Ship from './Ship';
import Signpost from './Signpost';

/** A thing beside the hills: which, where its middle is, how large, how far off the ground. */
interface Beside {
  place: Place;
  x: number;
  size: number;
  lift?: number;
}

/** A game's picture on the leaderboards (ADR 0063). */
interface ScenePicture {
  /** What there are three of, as large as 1st, 2nd and 3rd. */
  Thing: typeof Globe;
  /**
   * Where they stand beside the hills of a board's top three. The hills are in the middle, about
   * from 0 to 460; the drawing goes from -230 to 690.
   */
  beside: readonly Beside[];
  behind?: 'hills' | 'trees' | 'border' | 'gulls';
  /** At sea there is water for ground, in front of the hills' feet, and the things sail in. */
  atSea?: boolean;
}

export const pictures: Readonly<Record<RankedGameId, ScenePicture>> = {
  country: {
    Thing: Globe,
    beside: [
      { place: 1, x: -160, size: 0.8 },
      { place: 0, x: 600, size: 0.82 },
    ],
  },
  fill: {
    Thing: Balloon,
    beside: [
      { place: 1, x: -165, size: 0.85, lift: 12 },
      { place: 2, x: -62, size: 0.6, lift: 62 },
      { place: 0, x: 612, size: 0.78, lift: 12 },
      { place: 2, x: 517, size: 0.56, lift: 74 },
    ],
    behind: 'hills',
  },
  capitals: {
    Thing: Monument,
    beside: [
      { place: 2, x: -165, size: 0.9 },
      { place: 1, x: -72, size: 0.72 },
      { place: 0, x: 600, size: 0.8 },
    ],
    behind: 'trees',
  },
  flags: {
    Thing: Ship,
    beside: [
      { place: 0, x: -150, size: 0.72 },
      { place: 2, x: 520, size: 0.6 },
      { place: 1, x: 620, size: 0.68 },
    ],
    atSea: true,
  },
  outlines: {
    Thing: Lighthouse,
    beside: [
      { place: 2, x: -165, size: 0.9 },
      { place: 1, x: -72, size: 0.72 },
      { place: 0, x: 600, size: 0.8 },
    ],
    behind: 'gulls',
    atSea: true,
  },
  areas: {
    Thing: Signpost,
    beside: [
      { place: 1, x: -160, size: 0.85 },
      { place: 2, x: -78, size: 0.8 },
      { place: 0, x: 600, size: 0.8 },
    ],
    behind: 'border',
  },
};
