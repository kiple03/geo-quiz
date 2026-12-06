/**
 * The land at the edge of the map, for the not found page (ADR 0018, "A motif per page":
 * off the map). Seeded noise that sinks towards the right, so the land runs out there.
 * Always the same land: the page's contour paper behind it already differs per path. Pure,
 * no d3: `edgeShape` takes d3-contour's `contours`, which loads lazily.
 */
import { valueNoise } from '../../ui/contourTerrain';
import { pathOf, type Coordinates, type IslandPath } from '../../ui/islandShape';
import type { Contours } from '../../ui/loadContours';

/** The field's grid points across and down, and viewBox units per grid cell. */
export const COLUMNS = 80;
export const ROWS = 38;
export const SCALE = 8;

/** The coast, then the contour lines on land. */
const LEVELS = [0.35, 0.45, 0.55, 0.65];

/** Chosen for the shape it gives: a coast with bays, high ground on the left. */
const SEED = 41;

/** Grid cells from the top, left and bottom edges over which the land sinks into the sea. */
const EDGE_CELLS = 9;

export function edgeField(): number[] {
  const noise = valueNoise(SEED);
  const values: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLUMNS; x++) {
      // Sinks to the right (the land runs out) and near the other edges, so the coast
      // never runs along the field's edge.
      const nearEdge = Math.min(x, y, ROWS - 1 - y);
      const shore = Math.max(0, 1 - nearEdge / EDGE_CELLS) ** 1.5 * 1.4;
      const east = Math.max(0, (x - 54) / 30) * 0.9;
      values.push(noise(x / 10, y / 10) * 1.1 - east - shore);
    }
  }
  return values;
}

export interface EdgeShape {
  coast: IslandPath;
  /** Contour lines on land, lowest first. */
  levels: IslandPath[];
}

export function edgeShape(contours: Contours): EdgeShape {
  const [coast, ...levels] = contours()
    .size([COLUMNS, ROWS])
    .thresholds(LEVELS)(edgeField())
    .map((level) => pathOf(level.coordinates as Coordinates, SCALE));
  return { coast, levels };
}
