import {
  geoArea,
  geoCentroid,
  geoConicEqualArea,
  geoContains,
  geoDistance,
  geoGraticule,
  geoPath,
  geoTransform,
  type GeoPath,
  type GeoPermissibleObjects,
} from 'd3-geo';
import type { Feature, Geometry, Polygon, Position } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { WorldTopology } from '../data/types';
import { KM_PER_UNIT, PLANES, type Plane, type PlaneId } from './planes';
import { toCommonLon, toWorldLon, WORLD_EAST, WORLD_WEST } from './worldEdge';

/**
 * Width of the map's coordinate system (the SVG viewBox): once round the world, from the
 * Bering Strait (`WORLD_WEST`). The map repeats every `MAP_WIDTH` units (ADR 0043).
 */
export const MAP_WIDTH = 1000;

/** How far north and south the map goes: past all coasts (Antarctica's reach 85.2° S). */
const MAP_LATITUDE = 85.5;

const UNITS_PER_DEGREE = MAP_WIDTH / 360;
const UNITS_PER_RADIAN = MAP_WIDTH / (2 * Math.PI);
const RADIANS = Math.PI / 180;

/** Map units north of the equator (Miller's projection). */
const millerY = (lat: number) =>
  1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * RADIANS)) * UNITS_PER_RADIAN;

const EQUATOR_Y = millerY(MAP_LATITUDE);

/** Height of the viewBox. */
export const MAP_HEIGHT = 2 * EQUATOR_Y;

/** A longitude as it is (so 190 is right of 180, and -190 left of the map) and a latitude. */
const flat = (lon: number, lat: number): [number, number] => [
  (lon - WORLD_WEST) * UNITS_PER_DEGREE,
  EQUATOR_Y - millerY(Math.max(-MAP_LATITUDE, Math.min(MAP_LATITUDE, lat))),
];

/** Antarctica ends at the world's cut, not at a coast (longitudes there are rounded a bit). */
const onCut = (lon: number, lat: number) =>
  lat < -60 && Math.min(Math.abs(lon - WORLD_WEST), Math.abs(lon - WORLD_EAST)) < 0.002;
/** Antarctica's land goes on to the pole: nothing between its coast and 90° S. */
const inland = (lat: number) => lat < -86;
/** How far Antarctica reaches over the next copy of the map at most, so no seam shows. */
const OVERLAP = 1;
/** Far below any frame: where Antarctica's land ends. */
const FAR_SOUTH = 1e4;

/** Where a point is drawn: as `flat`, with Antarctica going on below the map. */
const drawn = (lon: number, lat: number): [number, number] => {
  const [x, y] = flat(lon, lat);
  return [x, inland(lat) ? FAR_SOUTH : y];
};

/**
 * A ring in viewBox units. Where Antarctica's land ends at the map's cut it goes on a little,
 * over the next copy. Not at its coast, but more and more inland: zoomed in, the land would
 * stick out into the sea on the other side.
 */
function drawnRing(ring: readonly Position[]): Position[] {
  return ring.flatMap(([lon, lat], i) => {
    const from = drawn(lon, lat);
    const next = ring[i + 1];
    if (!next || !onCut(lon, lat) || !onCut(next[0], next[1])) return [from];
    const to = drawn(next[0], next[1]);
    const along = to[1] - from[1];
    const reach = Math.min(OVERLAP, Math.abs(along) / 4);
    const x = from[0] + (from[0] < MAP_WIDTH / 2 ? -reach : reach);
    const inset = 2 * reach * Math.sign(along);
    return [from, [x, from[1] + inset], [x, to[1] - inset]];
  });
}

/** d3-geo's paths and measures on the flat map, without its cutting at 180°. */
const pathWith = (place: (lon: number, lat: number) => [number, number]) =>
  geoPath(
    geoTransform({
      point(lon, lat) {
        this.stream.point(...place(lon, lat));
      },
    }),
  );
const measures = pathWith(flat);
const drawing = pathWith(drawn);

/** `[[left, top], [right, bottom]]` in viewBox units. */
export type MapBounds = [[number, number], [number, number]];

/**
 * An area in degrees, `[[west, south], [east, north]]`, e.g. a region's frame. West is
 * less than east: an area across 180° has an east of more than 180.
 */
export type GeoBox = [[number, number], [number, number]];

export interface MapShape {
  /** A `Country.id`, or a neutral-land code (ADR 0002). */
  id: string;
  /** SVG path data in viewBox units. */
  d: string;
  /**
   * Antarctica's coast, as lines: its shape ends at the map's cut, which gets no outline.
   * Other shapes have none: their whole outline is coast or border.
   */
  coast?: string;
  /** Projected area in viewBox units², i.e. how big the shape looks on the map. */
  area: number;
  /** Area-weighted center, in viewBox units; where a marker for a tiny shape goes. */
  centroid: [number, number];
  /**
   * Center of the shape's largest part, in viewBox units: where the country "is" for
   * keyboard navigation (ADR 0005). Unlike `centroid`, it is not pulled away by
   * far-off parts (Alaska and Hawaii for the US, French Guiana for France).
   */
  labelPoint: [number, number];
  /** Bounds of the shape's largest part; what the map moves into view for the cursor. */
  labelBounds: MapBounds;
  /**
   * How wide the shape's largest part looks, in viewBox units: 4 × area / outline, so a
   * square's side, a circle's diameter and about twice the width of a thin strip (Gambia).
   */
  breadth: number;
  /** Area of the shape's largest part on the globe, in km²: the same on any map. */
  mainKm2: number;
  bounds: MapBounds;
}

/** A map as it is drawn: the world, or the areas of one country (ADR 0069). */
export interface MapGeometry {
  /**
   * Which map it is: 'world', or its plane. Views and drawings carry over between maps of the
   * same one only.
   */
  key: 'world' | PlaneId;
  /** Screen readers' name of the map. */
  label: string;
  width: number;
  height: number;
  shapes: MapShape[];
  /** The width of a map that goes round (ADR 0043); Infinity for one with edges. */
  around: number;
  /** What it starts on, unless a round is about a region. */
  home: MapBounds;
  /** Places whose largest part is under this many km² get a dot; undefined: the usual. */
  smallKm2?: number;
  /** The grid's lines, as path data, where they aren't straight (`paper/drawPaper.ts`). */
  grid?: string;
  toPoint: (lonLat: [number, number]) => [number, number];
  toLonLat: (point: [number, number]) => [number, number];
}

/** Whether the map goes round, so its shapes are drawn twice. */
export const goesRound = ({ around }: Pick<MapGeometry, 'around'>) => Number.isFinite(around);

/**
 * What a round of the whole world starts on: all the land up to 84° N and down to Cape Horn.
 * A frame as wide as the map's height allows shows Antarctica too.
 */
export const WORLD_VIEW: MapBounds = [flat(WORLD_WEST, 84), flat(WORLD_EAST, -56)];

/** Mean radius of the Earth, km. */
export const EARTH_RADIUS_KM = 6371;

interface Cached {
  geometry: MapGeometry;
  /** Each shape in degrees, by id (for distances on the globe). */
  features: Map<string, Feature>;
}

const cache = new WeakMap<WorldTopology, Cached>();

/** A feature's largest polygon, or the feature itself if it has only one part. */
function largestPart(feature: Feature, path: GeoPath): Feature | Polygon {
  const { geometry } = feature;
  if (geometry?.type !== 'MultiPolygon') return feature;
  let largest: Polygon | null = null;
  let largestArea = -1;
  for (const coordinates of geometry.coordinates) {
    const part: Polygon = { type: 'Polygon', coordinates };
    const area = path.area(part);
    if (area > largestArea) {
      largest = part;
      largestArea = area;
    }
  }
  return largest ?? feature;
}

/**
 * Projects the world to SVG paths (Miller: straight sides, so copies of the map join;
 * ADR 0043). The result is cached per topology, so the map and the game modes share one computation.
 */
export function getMapGeometry(world: WorldTopology): MapGeometry {
  return compute(world).geometry;
}

/** The viewBox bounds of a lon/lat box. One across 180° may reach past the map's width. */
export function projectBox([[west, south], [east, north]]: GeoBox): MapBounds {
  return [flat(west, north), flat(east, south)];
}

/** A shape in degrees (GeoJSON), e.g. to measure a distance on the globe. */
export function geoShapeOf(world: WorldTopology, id: string): Feature | undefined {
  return compute(world).features.get(id);
}

/** A viewBox point, on any copy of the map, as `[longitude, latitude]` (-180 to 180). */
export function toLonLat([x, y]: [number, number]): [number, number] {
  const around = ((x % MAP_WIDTH) + MAP_WIDTH) % MAP_WIDTH;
  const north = (EQUATOR_Y - y) / UNITS_PER_RADIAN;
  const lat = (2.5 * Math.atan(Math.exp(0.8 * north)) - 0.625 * Math.PI) / RADIANS;
  return [toCommonLon(WORLD_WEST + around / UNITS_PER_DEGREE), Math.max(-90, Math.min(90, lat))];
}

/** SVG path data for a shape in degrees, in the map's projection and viewBox units. */
export function pathFor(object: GeoPermissibleObjects): string {
  const geometry = (
    object.type === 'Feature' ? (object as Feature).geometry : object
  ) as Geometry | null;
  if (geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon') {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    if (polygons.flat(2).some(([lon, lat]) => onCut(lon, lat))) {
      const coordinates = polygons.map((rings) => rings.map(drawnRing));
      return geoPath()({ type: 'MultiPolygon', coordinates }) ?? '';
    }
  }
  return drawing(object) ?? '';
}

/** A `[longitude, latitude]` as a point of the viewBox. */
export function toMapPoint([lon, lat]: [number, number]): [number, number] {
  return flat(toWorldLon(lon), lat);
}

/** Antarctica's coast (see `MapShape.coast`); undefined for a shape that isn't on the cut. */
function coastOf({ geometry }: Feature): string | undefined {
  const rings =
    geometry?.type === 'Polygon'
      ? geometry.coordinates
      : geometry?.type === 'MultiPolygon'
        ? geometry.coordinates.flat()
        : [];
  if (!rings.some((ring) => ring.some(([lon, lat]) => onCut(lon, lat)))) return undefined;
  const noCoast = ([lon, lat]: Position) => onCut(lon, lat) || inland(lat);
  const lines = rings.flatMap((ring) => {
    const parts: Position[][] = [[ring[0]]];
    for (const [i, point] of ring.entries()) {
      if (i === 0) continue;
      if (noCoast(point) && noCoast(ring[i - 1])) parts.push([point]);
      else parts[parts.length - 1].push(point);
    }
    return parts.filter((part) => part.length > 1);
  });
  return drawing({ type: 'MultiLineString', coordinates: lines }) ?? undefined;
}

/**
 * The viewBox bounds of the part of a country that holds `lonLat` (e.g. its capital),
 * or the part nearest to it: South Tarawa's atoll for Kiribati, not Kiritimati, its
 * largest. Undefined for an id with no shape.
 */
export function partBoundsAt(
  world: WorldTopology,
  id: string,
  lonLat: [number, number],
): MapBounds | undefined {
  const shape = compute(world).features.get(id);
  if (!shape?.geometry) return undefined;
  const { geometry } = shape;
  if (geometry.type !== 'MultiPolygon') return measures.bounds(shape);
  const parts = geometry.coordinates.map((coordinates): Polygon => ({
    type: 'Polygon',
    coordinates,
  }));
  const holding = parts.find((part) => geoContains(part, lonLat));
  const nearest =
    holding ??
    parts.reduce((a, b) =>
      geoDistance(geoCentroid(b), lonLat) < geoDistance(geoCentroid(a), lonLat) ? b : a,
    );
  return measures.bounds(nearest);
}

function compute(world: WorldTopology): Cached {
  const cached = cache.get(world);
  if (cached) return cached;

  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const collection = feature(topology, topology.objects.world);
  const features = new Map(collection.features.map((f) => [String(f.id), f]));
  if (world.plane) {
    const geometry = planeGeometry(world.plane, collection.features);
    const result = { geometry, features };
    cache.set(world, result);
    return result;
  }

  const geometry: MapGeometry = {
    key: 'world',
    label: 'World map',
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    around: MAP_WIDTH,
    home: WORLD_VIEW,
    toPoint: toMapPoint,
    toLonLat,
    shapes: collection.features.map((f) => {
      const main = largestPart(f, measures);
      const outline = measures.measure(main);
      return {
        id: String(f.id),
        d: pathFor(f),
        coast: coastOf(f),
        area: measures.area(f),
        centroid: measures.centroid(f),
        labelPoint: measures.centroid(main),
        labelBounds: measures.bounds(main),
        breadth: outline > 0 ? (4 * measures.area(main)) / outline : 0,
        mainKm2: geoArea(main) * EARTH_RADIUS_KM ** 2,
        bounds: measures.bounds(f),
      };
    }),
  };
  const result = { geometry, features };
  cache.set(world, result);
  return result;
}

/** Room round the places on a map of one country's areas, as a share of its larger side. */
const PLANE_MARGIN = 0.03;
/** Finer than d3-geo's usual: their maps are zoomed in on a single county. */
const PLANE_DIGITS = 4;

/** Its places, as `data/areas.ts` names them ("NO-46"): the rest is land around them. */
const isPlace = (feature: Feature) => String(feature.id).includes('-');

/** A map of one country's areas (ADR 0069): laid flat as `PLANES` says, fitted to them. */
function planeGeometry(id: PlaneId, all: readonly Feature[]): MapGeometry {
  const plane: Plane = PLANES[id];
  const projection = geoConicEqualArea()
    .parallels([...plane.parallels])
    .rotate([-plane.meridian, 0])
    .scale(EARTH_RADIUS_KM / KM_PER_UNIT)
    .translate([0, 0]);
  const path = geoPath(projection);
  const fit = plane.fit;
  const places = all.filter(isPlace);
  const [[x0, y0], [x1, y1]] = path.bounds(
    fit
      ? {
          type: 'MultiPoint',
          coordinates: [
            [fit[0], fit[3]],
            [fit[2], fit[1]],
          ],
        }
      : { type: 'FeatureCollection', features: places },
  );
  const margin = PLANE_MARGIN * Math.max(x1 - x0, y1 - y0);
  const [width, height] = [x1 - x0 + 2 * margin, y1 - y0 + 2 * margin];
  projection.translate([margin - x0, margin - y0]);
  const drawing = geoPath(projection).digits(PLANE_DIGITS);

  return {
    key: id,
    label: plane.label,
    width,
    height,
    around: Infinity,
    home: [
      [0, 0],
      [width, height],
    ],
    smallKm2: plane.smallKm2,
    grid:
      drawing(
        geoGraticule()
          .step([...plane.grid])
          .extent([
            [-180, -10],
            [180, 89],
          ])(),
      ) ?? undefined,
    toPoint: (lonLat) => projection(lonLat) ?? [NaN, NaN],
    toLonLat: (point) => projection.invert?.(point) ?? [NaN, NaN],
    shapes: all.map((f) => {
      const main = largestPart(f, path);
      const area = path.area(main);
      return {
        id: String(f.id),
        d: drawing(f) ?? '',
        area: path.area(f),
        centroid: path.centroid(f),
        labelPoint: path.centroid(main),
        labelBounds: path.bounds(main),
        // Not from the outline, as the world's: a coast of fjords is far longer than the
        // county is wide.
        breadth: 0.8 * Math.sqrt(area),
        mainKm2: geoArea(main) * EARTH_RADIUS_KM ** 2,
        bounds: path.bounds(f),
      };
    }),
  };
}
