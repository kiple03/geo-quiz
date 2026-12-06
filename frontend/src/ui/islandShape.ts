/**
 * The player's island (ADR 0018, Screens: "A motif per page"): a coastline, contour lines
 * and a highest point grown from the username, the same for the same name on every
 * device. It marks the player: on Register as they type, on the account page, in the
 * header's menu and on their leaderboard row. Pure, no d3: `islandShape` takes
 * d3-contour's `contours`, which loads lazily.
 */
import { hashSeed, valueNoise } from './contourTerrain';
import type { Contours } from './loadContours';

/** The field's grid points across and down. */
export const COLUMNS = 72;
export const ROWS = 46;

/** The coast's height; land is at or above it. */
export const COAST = 0.3;

/** The coast and the contour lines on land. */
export const LAND_LEVELS: readonly number[] = [COAST, 0.4, 0.5, 0.6, 0.7];

/** Lines offshore, fading out to sea (nearest first). */
export const SEA_LEVELS: readonly number[] = [0.23, 0.16, 0.09];

/** The four country tints (`--tint-*`); the name picks one. */
export const TINTS = ['rose', 'ochre', 'sage', 'lilac'] as const;
export type Tint = (typeof TINTS)[number];

/** Viewbox units per grid cell in the full island. */
export const SCALE = 5;

/** The tallest island's highest point never falls below this. */
const LOWEST_PEAK = 0.55;

/** Names that differ only in case or spaces around them (one account) get one island. */
export function islandKey(name: string): string {
  return name.trim().toLowerCase();
}

export interface IslandField {
  values: Float64Array;
  tint: Tint;
  /** The highest grid point. */
  peak: { x: number; y: number; value: number };
}

/**
 * The heights of a name's island: seeded noise over a dome that sinks under the sea well
 * before the field's edge, so the coast never runs off it; raised if needed, so every
 * name has land.
 */
export function islandField(name: string): IslandField {
  const seed = hashSeed(islandKey(name));
  const noise = valueNoise(seed);
  const values = new Float64Array(COLUMNS * ROWS);
  const midX = (COLUMNS - 1) / 2;
  const midY = (ROWS - 1) / 2;
  let peak = { x: 0, y: 0, value: -Infinity };
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLUMNS; x++) {
      const dx = (x - midX) / midX;
      const dy = (y - midY) / midY;
      const r = Math.hypot(dx, dy);
      const value = noise(x / 9, y / 9) * 1.15 + 0.05 - r * r * 0.55 - Math.max(0, r - 0.8) * 5;
      values[y * COLUMNS + x] = value;
      if (value > peak.value) peak = { x, y, value };
    }
  }
  const lift = Math.max(0, LOWEST_PEAK - peak.value);
  if (lift > 0) {
    for (let i = 0; i < values.length; i++) values[i] += lift;
    peak = { ...peak, value: peak.value + lift };
  }
  return { values, tint: TINTS[seed % TINTS.length], peak };
}

/** A d3-contour MultiPolygon's coordinates. */
export type Coordinates = number[][][][];

/** One level as an SVG path, and its longest ring's length (for drawing it in). */
export interface IslandPath {
  d: string;
  longest: number;
}

export interface IslandShape {
  tint: Tint;
  /** Full island, in a COLUMNS × ROWS × SCALE viewbox. */
  sea: IslandPath[];
  coast: IslandPath;
  /** Contour lines on land, lowest first. */
  levels: IslandPath[];
  /** The highest point and its height in metres, or null for a low island. */
  peak: { x: number; y: number; metres: number } | null;
  /** The small mark: the largest piece of land's coast, in grid units, fitted. */
  mark: { d: string; viewBox: string };
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A level's SVG path at scale units per grid cell, and its longest ring's length. */
export function pathOf(coordinates: Coordinates, scale: number): IslandPath {
  let d = '';
  let longest = 0;
  for (const polygon of coordinates) {
    for (const ring of polygon) {
      let length = 0;
      ring.forEach(([x, y], i) => {
        d += `${i === 0 ? 'M' : 'L'}${round(x * scale)} ${round(y * scale)}`;
        if (i > 0) length += Math.hypot(x - ring[i - 1][0], y - ring[i - 1][1]) * scale;
      });
      d += 'Z';
      longest = Math.max(longest, length);
    }
  }
  return { d, longest: Math.ceil(longest) };
}

/** A ring's area (shoelace), unsigned. */
function area(ring: number[][]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return Math.abs(sum / 2);
}

/** The largest piece of land's outline (no lakes, no islets), fitted in its viewbox. */
function markOf(coast: Coordinates): IslandShape['mark'] {
  let outline: number[][] = [];
  for (const polygon of coast) if (area(polygon[0]) > area(outline)) outline = polygon[0];
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const pad = 0.8;
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad;
  const width = Math.max(...xs) + pad - left;
  const height = Math.max(...ys) + pad - top;
  const d = outline.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`).join('');
  return { d: `${d}Z`, viewBox: `${round(left)} ${round(top)} ${round(width)} ${round(height)}` };
}

/** A name's island as SVG paths, with d3-contour's `contours`. */
export function islandShape(contours: Contours, name: string): IslandShape {
  const field = islandField(name);
  const values = Array.from(field.values);
  const lines = (levels: readonly number[]) =>
    contours()
      .size([COLUMNS, ROWS])
      .thresholds([...levels])(values);
  const land = lines(LAND_LEVELS);
  const coast = land[0].coordinates as Coordinates;
  const { peak } = field;
  return {
    tint: field.tint,
    sea: lines(SEA_LEVELS).map((level) => pathOf(level.coordinates as Coordinates, SCALE)),
    coast: pathOf(coast, SCALE),
    levels: land.slice(1).map((level) => pathOf(level.coordinates as Coordinates, SCALE)),
    // A point, not a cell: d3-contour puts grid value i at i + 0.5.
    peak:
      peak.value >= 0.5
        ? {
            x: round((peak.x + 0.5) * SCALE),
            y: round((peak.y + 0.5) * SCALE),
            metres: Math.round(peak.value * 1400),
          }
        : null,
    mark: markOf(coast),
  };
}
