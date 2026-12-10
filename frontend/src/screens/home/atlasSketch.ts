import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoCircle, type GeoProjection } from 'd3-geo';
import type { Feature, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { WorldTopology } from '../../data/types';

/**
 * Geometry for the home page's game tiles' pictures (ADR 0024), from the map's own
 * shapes.
 */

type World = Topology<{ world: GeometryCollection }>;
const asTopology = (world: WorldTopology) => world as unknown as World;

/** `[[x0, y0], [x1, y1]]` in a drawing's viewBox units. */
export type Box = [[number, number], [number, number]];

const features = new WeakMap<WorldTopology, Feature[]>();

/** Every shape on the world map, at full detail, cached. */
export function worldFeatures(world: WorldTopology): Feature[] {
  const cached = features.get(world);
  if (cached) return cached;
  const topology = asTopology(world);
  const all = feature(topology, topology.objects.world).features;
  features.set(world, all);
  return all;
}

/** A shape's largest part, where a country's name would go. */
function mainPart(shape: Feature): Polygon | null {
  const { geometry } = shape;
  if (geometry?.type === 'Polygon') return geometry;
  if (geometry?.type !== 'MultiPolygon') return null;
  let best: Polygon | null = null;
  let bestArea = -1;
  for (const coordinates of geometry.coordinates) {
    const part: Polygon = { type: 'Polygon', coordinates };
    const area = geoArea(part);
    if (area > bestArea) [best, bestArea] = [part, area];
  }
  return best;
}

/**
 * A close-up of one country among its neighbours, filling `box`: centred on its main
 * part, wider for a larger country. Null for a country without a shape.
 */
export function countryCloseUp(
  world: WorldTopology,
  id: string,
  box: Box,
): { projection: GeoProjection; centre: [number, number] } | null {
  const shape = worldFeatures(world).find((f) => String(f.id) === id);
  const main = shape && mainPart(shape);
  if (!main) return null;
  const centre = geoCentroid(main);
  // The angle (in degrees) the country's own size spans, with room for its neighbours.
  const radius = Math.max(3, Math.min(26, Math.sqrt(geoArea(main)) * (180 / Math.PI) * 1.5));
  const projection = geoAzimuthalEqualArea()
    .rotate([-centre[0], -centre[1]])
    .fitExtent(box, geoCircle().center(centre).radius(radius)());
  return { projection, centre };
}

/**
 * Where the Capitals tile's country is drawn in its 240 × 120 picture: the middle, with
 * room on the sides for the capital's name.
 */
export const CAPITAL_PLATE: Box = [
  [45, 6],
  [195, 114],
];

/**
 * One country alone, its main part filling `box` (the Capitals tile). Null for a country
 * without a shape.
 */
export function countryAlone(world: WorldTopology, id: string, box: Box): GeoProjection | null {
  const shape = worldFeatures(world).find((f) => String(f.id) === id);
  const main = shape && mainPart(shape);
  if (!main) return null;
  const centre = geoCentroid(main);
  return geoAzimuthalEqualArea().rotate([-centre[0], -centre[1]]).fitExtent(box, main);
}
