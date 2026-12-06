/**
 * The terrain behind the contour paper (ADR 0018, Texture and ornament): seeded value
 * noise, the same for the same seed on every device. Pure, no d3: ContourPaper turns the
 * field into lines with d3-contour.
 */

/** The size of one grid cell of the field, in CSS pixels. */
export const CELL = 8;

/** The heights a contour line is drawn at (0.20 to 0.90); every fourth is an index line. */
export const THRESHOLDS: readonly number[] = Array.from({ length: 15 }, (_, i) =>
  Number((0.2 + i * 0.05).toFixed(2)),
);

/** FNV-1a: a page's path to its seed. */
export function hashSeed(text: string): number {
  let x = 2166136261;
  for (const c of text) {
    x ^= c.charCodeAt(0);
    x = Math.imul(x, 16777619);
  }
  return x >>> 0;
}

/** Smooth value noise, three octaves; values roughly 0 to 1. */
export function valueNoise(seed: number): (x: number, y: number) => number {
  const hash = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967295;
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const value = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(x - xi);
    const w = smooth(y - yi);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
  return (x, y) =>
    value(x, y) * 0.55 + value(x * 2.1 + 9, y * 2.1) * 0.3 + value(x * 4.3, y * 4.3 + 5) * 0.15;
}

export interface Field {
  values: Float64Array;
  /** Grid points across and down. */
  columns: number;
  rows: number;
}

/**
 * The heights for a box `width` × `height` pixels, one per CELL, with one more cell
 * round the edge: d3-contour closes every line along the field's border, and that
 * closing stroke then falls outside the box (draw the field shifted by -CELL).
 */
export function terrainField(seed: number, width: number, height: number): Field {
  const noise = valueNoise(seed);
  const columns = Math.ceil(width / CELL) + 3;
  const rows = Math.ceil(height / CELL) + 3;
  const values = new Float64Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) values[y * columns + x] = noise(x / 14, y / 14);
  }
  return { values, columns, rows };
}

export interface SpotHeight {
  x: number;
  y: number;
  metres: number;
}

/** A strip of the page, from `from` to `to` pixels across, where nothing is written. */
export interface Lane {
  from: number;
  to: number;
}

/** A spot height needs this much room across: the mark and four figures. */
export const SPOT_WIDTH = 48;

/**
 * About one spot height per 600 pixels of page, at least three, each in one of the
 * `lanes` (the margins beside the content: a spot height on a see-through table would
 * write over its text). None where no lane has room for one.
 */
export function spotHeights(seed: number, height: number, lanes: readonly Lane[]): SpotHeight[] {
  const room = lanes.filter((lane) => lane.to - lane.from >= SPOT_WIDTH);
  if (room.length === 0) return [];
  const random = valueNoise(seed + 7);
  const count = Math.max(3, Math.round(height / 600));
  return Array.from({ length: count }, (_, i) => {
    const lane = room[Math.floor(random(i * 1.7, 4) * 997) % room.length];
    // Each one in its own band down the page, so they spread over a tall one.
    const band = height / count;
    return {
      x: Math.round(lane.from + 8 + random(i * 3.1, 1) * (lane.to - lane.from - SPOT_WIDTH)),
      y: Math.round(i * band + (random(1, i * 2.7) * 0.8 + 0.1) * band),
      metres: 200 + Math.round(random(i, i) * 1500),
    };
  });
}

export interface GridLabels {
  /** Letters across the top, at the middle of each column. */
  columns: { label: string; x: number }[];
  /** Numbers down the left, at the middle of each row. */
  rows: { label: string; y: number }[];
}

/** The lettered grid: square cells, six across (four on a phone), numbered down the page. */
export function gridLabels(width: number, height: number): GridLabels {
  const across = width < 600 ? 4 : 6;
  const size = width / across;
  const down = Math.max(1, Math.ceil(height / size));
  return {
    columns: Array.from({ length: across }, (_, i) => ({
      label: String.fromCharCode(65 + i),
      x: Math.round((i + 0.5) * size),
    })),
    rows: Array.from({ length: down }, (_, i) => ({
      label: String(i + 1),
      y: Math.round((i + 0.5) * size),
    })),
  };
}

/** A d3-contour MultiPolygon as an SVG path, scaled by CELL and shifted by -CELL. */
export function contourPath(coordinates: number[][][][]): string {
  let d = '';
  for (const polygon of coordinates) {
    for (const ring of polygon) {
      ring.forEach(([x, y], i) => {
        d += `${i === 0 ? 'M' : 'L'}${Math.round((x - 1) * CELL)} ${Math.round((y - 1) * CELL)}`;
      });
      d += 'Z';
    }
  }
  return d;
}
