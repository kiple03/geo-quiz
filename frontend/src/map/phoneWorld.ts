import type { CSSProperties } from 'react';
import { useNarrow } from '../ui/useNarrow';
import { projectBox, type GeoBox, type MapBounds } from './geometry';
import { nearestBounds } from './wrap';

/** Narrower than any layout with something beside the map. */
const PHONE = '(max-width: 560px)';

/**
 * The whole world on a phone (ADR 0081), for Fill the map: all 197 countries, from the
 * west coast of the US to the dot of Kiribati, with hardly any of Antarctica, so the land is
 * larger. Most of Alaska and some territories are beside it.
 */
export const PHONE_WORLD: GeoBox = [
  [-125, -66],
  [208, 85],
];

const [[left, top], [right, bottom]] = projectBox(PHONE_WORLD);

/**
 * Where a round of questions about the whole world starts on a phone (ADR 0087), whose map is as
 * high as the screen: Europe, Africa and the near half of Asia, with the land some three times as
 * wide as on `PHONE_WORLD`. The rest is a drag away. The height decides how close it is.
 */
export const PHONE_START: GeoBox = [
  [-12, -50],
  [52, 76],
];

/** For the map's frame: as high as that view is. */
export const PHONE_WORLD_STYLE = {
  '--world-ratio': ((right - left) / (bottom - top)).toFixed(3),
} as CSSProperties;

/** `PHONE_START`, on a phone and for a round of the whole world; else undefined. */
export const usePhoneStart = (wholeWorld: boolean): GeoBox | undefined =>
  useNarrow(PHONE) && wholeWorld ? PHONE_START : undefined;

/** `PHONE_WORLD`, on a phone and for a round of the whole world's countries; else undefined. */
export const usePhoneWorld = (wholeWorld: boolean): GeoBox | undefined =>
  useNarrow(PHONE) && wholeWorld ? PHONE_WORLD : undefined;

/**
 * A country's bounds, to bring it into view on a map that starts on `homeArea`: without what is
 * beside `PHONE_WORLD` (Canada's west), or the map would slide to a country already in view.
 */
export function boundsToShow(bounds: MapBounds, homeArea: GeoBox | undefined): MapBounds {
  if (homeArea !== PHONE_WORLD) return bounds;
  const [[x0, y0], [x1, y1]] = nearestBounds(bounds, (left + right) / 2);
  return [
    [Math.max(x0, left), y0],
    [Math.min(x1, right), y1],
  ];
}

/** The label of the button back to what a map starts on. */
export function resetLabelOf(homeArea: GeoBox | undefined): string {
  if (homeArea === PHONE_START) return 'Back to where the map started';
  return homeArea && homeArea !== PHONE_WORLD ? 'Show the whole region' : 'Show the whole map';
}
