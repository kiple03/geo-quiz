import type { LandPart, LandShape } from './globeLand';
import { clamp } from '../globeView';

const RAD = Math.PI / 180;

type Box = Pick<LandPart, 'west' | 'east' | 'south' | 'north'>;

/** Land with one flag over it. */
export interface FlagPlace extends Box {
  parts: LandPart[];
}

/** A part joins the flag of a larger one this near: a share of that one's size, in degrees. */
const REACH = 0.45;
const LEAST_REACH = 0.6;
/** Smaller parts than this share of the largest don't stretch the flag. */
const COUNTS_FROM = 0.01;

/** One flag for a mainland and the islands near it, and one each for parts far away. */
export function flagPlaces({ parts }: Pick<LandShape, 'parts'>): FlagPlace[] {
  let left = [...parts].sort((a, b) => b.area - a.area);
  const places: FlagPlace[] = [];
  while (left.length > 0) {
    const [first, ...rest] = left;
    const { west, east, south, north } = first;
    const place: FlagPlace = { west, east, south, north, parts: [first] };
    const reach = Math.max(LEAST_REACH, Math.sqrt(first.area) * REACH);
    left = rest;
    // Each part that joins can bring others within reach.
    for (let joined = true; joined;) {
      const near = left.filter((part) => isNear(part, place, reach));
      joined = near.length > 0;
      left = left.filter((part) => !near.includes(part));
      place.parts.push(...near);
      for (const part of near) {
        if (part.area <= first.area * COUNTS_FROM) continue;
        place.west = Math.min(place.west, part.west);
        place.east = Math.max(place.east, part.east);
        place.south = Math.min(place.south, part.south);
        place.north = Math.max(place.north, part.north);
      }
    }
    places.push(place);
  }
  return places;
}

const isNear = (a: Box, b: Box, reach: number) =>
  a.west < b.east + reach &&
  a.east > b.west - reach &&
  a.south < b.north + reach &&
  a.north > b.south - reach;

/** A flag is 4:3; to cover its place it may be squeezed this much, and stretched this much. */
const NARROWEST = 4 / 3 / 1.75;
const WIDEST = (4 / 3) * 1.6;

/** Where the flag goes, in degrees, y down: it covers all of its place. */
export function flagBox({ west, east, south, north }: Box) {
  const [x, y] = [(west + east) / 2, -(south + north) / 2];
  const across = Math.max(0.25, Math.cos(y * RAD));
  const [wide, high] = [(east - west) * across, north - south];
  const ratio = clamp(wide / high, NARROWEST, WIDEST);
  const height = Math.max(high, wide / ratio) * 1.01;
  const width = (height * ratio) / across;
  return { x: x - width / 2, y: y - height / 2, width, height };
}

/** How far the flags' colours are toned down, as if printed on the page's paper. */
const TONE = 0.3;
const PAPER = [243, 233, 210];
const INK = [62, 50, 38];

/** Tones a flag's pixels in place: less colour, white as paper and black as ink. */
export function toneFlag(data: Uint8ClampedArray): void {
  const much = Math.min(1, TONE * 1.7);
  const black = INK.map((value) => value * much);
  const white = PAPER.map((value) => 255 + (value - 255) * much);
  for (let i = 0; i < data.length; i += 4) {
    const grey = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    for (let n = 0; n < 3; n++) {
      const muted = data[i + n] + (grey - data[i + n]) * TONE;
      data[i + n] = black[n] + (muted / 255) * (white[n] - black[n]);
    }
  }
}
