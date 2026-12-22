import { geoDistance } from 'd3-geo';
import { globePoint, RADIUS, type Centre } from '../start/globeDrawing';

/** The names lettered along the parallels of a printed globe (ADR 0048), clear of the land. */
export interface OceanName {
  text: string;
  /** `[longitude, latitude]` of its middle. */
  at: Centre;
  /** Letter size, as a share of the largest. */
  size: number;
}

export const OCEAN_NAMES: readonly OceanName[] = [
  { text: 'ATLANTIC', at: [-42, 27], size: 1 },
  { text: 'OCEAN', at: [-36, 18], size: 1 },
  { text: 'SOUTH ATLANTIC', at: [-14, -26], size: 0.85 },
  { text: 'INDIAN OCEAN', at: [76, -14], size: 0.85 },
  { text: 'PACIFIC OCEAN', at: [-135, 8], size: 1 },
  { text: 'SOUTH PACIFIC', at: [-118, -32], size: 0.85 },
  { text: 'PACIFIC OCEAN', at: [165, 20], size: 0.85 },
];

/** A globe's box has to be this large (px) for names to be readable. */
export const NAMES_FROM = 300;

/** Letter size in the globe's units, at `unit` units per screen px. */
export const letterSize = (size: number, unit: number) => Math.max(RADIUS * 0.058 * size, 8 * unit);

/** Half the length of the line a name stands on, degrees: more than the longest needs. */
const HALF_LINE = 44;
/** A name shows whole up to this far from the middle of the globe, and is gone at `GONE`. */
const WHOLE = (50 * Math.PI) / 180;
const GONE = (60 * Math.PI) / 180;

/** The line a name stands on, on the globe facing `centre`, and how clearly it shows (0 to 1). */
export function namePlace({ at }: OceanName, centre: Centre): { d: string; opacity: number } {
  const opacity = Math.max(0, Math.min(1, (GONE - geoDistance(at, centre)) / (GONE - WHOLE)));
  if (opacity === 0) return { d: '', opacity };
  const points: string[] = [];
  let from = -HALF_LINE;
  let to = HALF_LINE;
  const point = (along: number) => globePoint([at[0] + along, at[1]], centre);
  // The same on both sides, so that the middle of the line stays the middle of the name.
  while (from < 0 && (!point(from) || !point(to))) [from, to] = [from + 2, to - 2];
  for (let along = from; along <= to; along += 2) {
    const [x, y] = point(along)!;
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return { d: `M${points.join('L')}`, opacity };
}
