import {
  geoArea,
  geoAzimuthalEqualArea,
  geoCentroid,
  geoCircle,
  geoEqualEarth,
  geoGraticule,
  geoPath,
  type GeoPath,
  type GeoProjection,
} from 'd3-geo';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import { feature, merge } from 'topojson-client';
import type {
  GeometryCollection,
  MultiPolygon as TopoMultiPolygon,
  Polygon as TopoPolygon,
  Topology,
} from 'topojson-specification';
import type { Country, WorldTopology } from '../../data/types';
import type { Region } from '../../game/regions';
import { thinPolygon } from '../../game/start/globeDrawing';

/**
 * Geometry for the home page's drawings (ADR 0024): the region book's sketches and the
 * game tiles' pictures, from the map's own shapes.
 */

type World = Topology<{ world: GeometryCollection }>;
const asTopology = (world: WorldTopology) => world as unknown as World;

/** A sketch needs less than the map: a point every this many degrees along the coast. */
const SKETCH_STEP = 0.4;

/** `[[x0, y0], [x1, y1]]` in a drawing's viewBox units. */
export type Box = [[number, number], [number, number]];

const outlines = new WeakMap<WorldTopology, Map<string, MultiPolygon>>();

/**
 * A region's land as one outline (its countries merged, so no borders inside), thinned
 * for a sketch; for null, the whole world's but Antarctica's, which would fill the
 * bottom of the page. Cached per world map and region.
 */
export function regionOutline(
  world: WorldTopology,
  countries: readonly Country[],
  region: Region | null,
): MultiPolygon {
  const key = region?.name ?? '';
  let cache = outlines.get(world);
  if (!cache) outlines.set(world, (cache = new Map()));
  const cached = cache.get(key);
  if (cached) return cached;

  const ids = new Set(
    countries
      .filter((c) => (region ? c.region === region.name : c.region !== 'Antarctic'))
      .map((c) => c.id),
  );
  const topology = asTopology(world);
  const geometries = topology.objects.world.geometries.filter(
    (g): g is TopoPolygon | TopoMultiPolygon =>
      (g.type === 'Polygon' || g.type === 'MultiPolygon') && ids.has(String(g.id)),
  );
  const merged = merge(topology, geometries);
  const outline: MultiPolygon = {
    type: 'MultiPolygon',
    coordinates: merged.coordinates
      .map((rings) => thinPolygon(rings, SKETCH_STEP))
      .filter((part): part is Position[][] => part !== null),
  };
  cache.set(key, outline);
  return outline;
}

/** The parts of a shape that are bigger than `minArea` square units once drawn. */
export function largeParts(shape: MultiPolygon, path: GeoPath, minArea: number): MultiPolygon {
  return {
    type: 'MultiPolygon',
    coordinates: shape.coordinates.filter(
      (part) => path.area({ type: 'Polygon', coordinates: part }) > minArea,
    ),
  };
}

/**
 * The projection for a sketch of a region filling `box`: fitted to the region's larger
 * parts within its frame, so that far-off parts (Russia's east, for Europe) run off the
 * page rather than making the region small. For null, the whole world.
 */
export function sketchProjection(outline: MultiPolygon, region: Region | null, box: Box) {
  if (!region) return geoEqualEarth().fitExtent(box, { type: 'Sphere' });
  const rotate: [number, number] = [-region.centre[0], 0];
  const [[west, south], [east, north]] = region.frame;
  const first = geoEqualEarth()
    .rotate(rotate)
    .fitExtent(box, geoGraticule().extent(region.frame).outline());
  const inFrame = (part: Position[][]) => {
    const [lon, lat] = geoCentroid({ type: 'Polygon', coordinates: part });
    return lon >= west && lon <= east && lat >= south && lat <= north;
  };
  const kept = largeParts(outline, geoPath(first), 30).coordinates.filter(inFrame);
  if (kept.length === 0) return first;
  return geoEqualEarth().rotate(rotate).fitExtent(box, { type: 'MultiPolygon', coordinates: kept });
}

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
