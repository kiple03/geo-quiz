import type { CSSProperties } from 'react';
import { useNarrow } from '../ui/useNarrow';
import { projectBox, type GeoBox } from './geometry';

/** Narrower than any layout with something beside the map. */
const PHONE = '(max-width: 560px)';

/**
 * What a round of the whole world starts on on a phone (ADR 0081): all 197 countries, from the
 * west coast of the US to the dot of Kiribati, with hardly any of Antarctica, so the land is
 * larger. Most of Alaska and some territories are beside it.
 */
export const PHONE_WORLD: GeoBox = [
  [-125, -66],
  [208, 85],
];

const [[left, top], [right, bottom]] = projectBox(PHONE_WORLD);

/** For the map's frame: as high as that view is. */
export const PHONE_WORLD_STYLE = {
  '--world-ratio': ((right - left) / (bottom - top)).toFixed(3),
} as CSSProperties;

/** That view, on a phone and for a round of the whole world's countries; else undefined. */
export const usePhoneWorld = (wholeWorld: boolean): GeoBox | undefined =>
  useNarrow(PHONE) && wholeWorld ? PHONE_WORLD : undefined;

/** The label of the button back to what a map starts on. */
export const resetLabelOf = (homeArea: GeoBox | undefined) =>
  homeArea && homeArea !== PHONE_WORLD ? 'Show the whole region' : 'Show the whole map';
