import { geoDistance, geoInterpolate } from 'd3-geo';
import type { Position } from 'geojson';
import type { WorldTopology } from '../data/types';
import { EARTH_RADIUS_KM, geoShapeOf, toLonLat, toMapPoint } from './geometry';

/** Longest step along an edge when looking for its nearest point: 1 km, in radians. */
const MAX_STEP = 1 / EARTH_RADIUS_KM;

/** The eight compass points, clockwise from north. */
export const DIRECTIONS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** How far a wrong answer was from the right country (ADR 0018, Quiz page). */
export interface Miss {
  /** Whole km on the globe to the country's nearest edge; at least 1. */
  km: number;
  /** Which way that edge lies from the answer. */
  direction: Direction;
  /**
   * The nearest edge, as a viewBox point: where the distance line ends. Null when the
   * short way there crosses the 180° meridian: on the map, the two points are at
   * opposite sides, and a straight line between them would cross the whole world.
   */
  edge: [number, number] | null;
}

/** Whether the short way on the globe between two lon/lat points crosses the 180° meridian. */
export function crossesAntimeridian(from: Position, to: Position): boolean {
  return Math.abs(to[0] - from[0]) > 180;
}

/** The compass point nearest the initial bearing from `from` to `to` (both lon/lat). */
export function compassDirection(from: Position, to: Position): Direction {
  const rad = Math.PI / 180;
  const [l1, f1, l2, f2] = [from[0], from[1], to[0], to[1]].map((v) => v * rad);
  const y = Math.sin(l2 - l1) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(l2 - l1);
  const degrees = (Math.atan2(y, x) / rad + 360) % 360;
  return DIRECTIONS[Math.round(degrees / 45) % 8];
}

/** Every ring of a Polygon or MultiPolygon. */
function ringsOf(geometry: GeoJSON.Geometry | null): Position[][] {
  if (geometry?.type === 'Polygon') return geometry.coordinates;
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates.flat();
  return [];
}

/**
 * How far the viewBox point `from` (where the player answered) is from country `id`:
 * along the globe to the nearest point of its outline (every part, so France's overseas
 * parts count), and in which direction. Measured on `outline`, its finer lines in degrees
 * when they are loaded (ADR 0042), else on the map's shape. Null if either can't be placed.
 */
export function missDistance(
  world: WorldTopology,
  id: string,
  from: [number, number],
  outline?: Position[][],
): Miss | null {
  const start = toLonLat(world, from);
  const rings = outline ?? ringsOf(geoShapeOf(world, id)?.geometry ?? null);
  if (!start || rings.length === 0) return null;
  // An object: TypeScript doesn't follow assignments made inside `consider`.
  const found: { point: [number, number] | null; d: number } = { point: null, d: Infinity };
  const consider = (point: [number, number]) => {
    const d = geoDistance(start, point);
    if (d < found.d) {
      found.d = d;
      found.point = point;
    }
    return d;
  };
  // The outline's points, plus points along any long edge (the map's edges are short, a
  // straight border may not be), so the nearest point stands for the nearest edge. All
  // points first: then most edges are too far off to look along (Canada has 1 000s).
  const distances = rings.map((ring) => ring.map((point) => consider(point as [number, number])));
  for (const [r, ring] of rings.entries()) {
    ring.forEach((point, i) => {
      if (i === 0) return;
      const here = point as [number, number];
      const previous = ring[i - 1] as [number, number];
      // No point of an edge is nearer than this (the triangle inequality): first with a
      // rough length that is never too short, as most edges need no better one.
      const ends = distances[r][i - 1] + distances[r][i];
      const atMost =
        (Math.abs(here[0] - previous[0]) + Math.abs(here[1] - previous[1])) * (Math.PI / 180);
      if ((ends - atMost) / 2 >= found.d) return;
      const length = geoDistance(previous, here);
      const steps = Math.ceil(length / MAX_STEP);
      if (steps < 2 || (ends - length) / 2 >= found.d) return;
      const along = geoInterpolate(previous, here);
      for (let s = 1; s < steps; s++) consider(along(s / steps));
    });
  }
  const nearest = found.point;
  const edge = nearest && toMapPoint(world, nearest);
  if (!nearest || !edge) return null;
  return {
    km: Math.max(1, Math.round(found.d * EARTH_RADIUS_KM)),
    direction: compassDirection(start, nearest),
    edge: crossesAntimeridian(start, nearest) ? null : edge,
  };
}

/** Km as maps print them: a thin space between thousands ("1 240"), never a line break. */
export function formatKm(km: number): string {
  return km.toLocaleString('en-GB').replace(/,/g, '\u202f');
}
