import type { Centre } from '../start/globeDrawing';

/**
 * How a country is marked beside the question, like on the map game's map:
 * `right` and `reveal` the answer (green; `reveal` after a miss), `picked` the country
 * chosen by mistake, `past-right` and `past-wrong` earlier questions' countries.
 */
export type MarkKind = 'right' | 'reveal' | 'picked' | 'past-right' | 'past-wrong';

export interface InsetMark {
  id: string;
  kind: MarkKind;
  /** Hatching, so a mark is never told by its colour alone (ADR 0005). */
  hatch: 'ok' | 'wrong' | undefined;
  /** Part of the question on screen: it gets a ring when it is too small to see. */
  current: boolean;
  /** The middle of its largest part. */
  lonLat: Centre;
  /** The larger side of its largest part, in map units. */
  span: number;
}
