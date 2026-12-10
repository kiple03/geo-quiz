import { geoArea, geoDistance, geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Country, WorldTopology } from '../../data/types';
import { findRegionByName, WORLD_CENTRE } from '../regions';

/**
 * The globes (the start screen's, ADR 0018, Screens; the region book's, ADR 0028), drawn
 * from the map's own shapes. The 1:50m shapes are thinned first: a point every degree
 * (about 5px on a large globe) is plenty for a large country. A small one keeps a point
 * every eighth of its own size, so Djibouti or Luxembourg keep their outline; only shapes
 * too small to see at all are left out.
 */

/** The globe's coordinate system: a viewBox of SIZE × SIZE, the globe RADIUS round its middle. */
export const SIZE = 1000;
export const RADIUS = 480;

/** Points closer than this (in degrees, along the ground) to the last kept one are dropped. */
const MIN_STEP = 1;
/** A ring keeps at least this many points along its size (if it has them). */
const POINTS_ACROSS = 8;
/**
 * Rings smaller than this (in degrees across) are left out: under 1px on the book's
 * globe. Luxembourg (0.8°) and Singapore (0.4°) stay; Monaco and the Vatican go.
 */
const MIN_SIZE = 0.3;

/** `[longitude, latitude]` the globe faces. */
export type Centre = [number, number];

/** What one globe shows: its shapes split into tinted and plain, and its capital marks. */
export interface GlobeScene {
  tinted: FeatureCollection;
  plain: FeatureCollection;
  /** Marked capitals, `[lon, lat]` (the Capitals game's globe; else empty). */
  capitals: Centre[];
}

/** The drawn paths for one rotation, in viewBox units (SVG path data). */
export interface GlobeFrame {
  graticule: string;
  tinted: string;
  plain: string;
  capitalRings: string;
  capitalDots: string;
}

const thinned = new WeakMap<WorldTopology, Feature[]>();

/** A ring's size in degrees along the ground: its larger side. */
function ringSize(ring: Position[]): number {
  let [west, east, south, north] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [lon, lat] of ring) {
    [west, east] = [Math.min(west, lon), Math.max(east, lon)];
    [south, north] = [Math.min(south, lat), Math.max(north, lat)];
  }
  const midLat = ((south + north) / 2) * (Math.PI / 180);
  return Math.max((east - west) * Math.cos(midLat), north - south);
}

function thinRing(ring: Position[], maxStep: number): Position[] | null {
  const size = ringSize(ring);
  if (size < MIN_SIZE) return null;
  const step = Math.min(maxStep, size / POINTS_ACROSS);
  const kept: Position[] = [ring[0]];
  for (const point of ring.slice(1, -1)) {
    const [lon0, lat0] = kept[kept.length - 1];
    const dLon = (point[0] - lon0) * Math.cos((lat0 * Math.PI) / 180);
    if (Math.hypot(dLon, point[1] - lat0) >= step) kept.push(point);
  }
  // Too few points left to make a shape: left out.
  if (kept.length < 3) return null;
  kept.push(ring[0]);
  return kept;
}

/**
 * A polygon with points closer than `step` degrees (along the ground, less for a small
 * ring) to the last kept one dropped; null if too small to see.
 */
export function thinPolygon(rings: Position[][], step = MIN_STEP): Position[][] | null {
  const outer = thinRing(rings[0], step);
  if (!outer) return null;
  const holes = rings.slice(1).map((ring) => thinRing(ring, step));
  const polygon = [outer, ...holes.filter((ring): ring is Position[] => ring !== null)];
  // Thinning can turn a ring round: d3-geo then fills the rest of the sphere instead
  // (more than half of it). Such a part is wound back.
  if (geoArea({ type: 'Polygon', coordinates: polygon }) > 2 * Math.PI) {
    return polygon.map((ring) => [...ring].reverse());
  }
  return polygon;
}

/** The world's shapes, thinned, cached per topology. Tiny shapes have no geometry left. */
export function globeShapes(world: WorldTopology): Feature[] {
  const cached = thinned.get(world);
  if (cached) return cached;
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const shapes = feature(topology, topology.objects.world).features.flatMap((f): Feature[] => {
    const { geometry } = f;
    const polygons =
      geometry?.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry?.type === 'MultiPolygon'
          ? geometry.coordinates
          : [];
    const parts = polygons
      .map((rings) => thinPolygon(rings))
      .filter((part): part is Position[][] => part !== null);
    if (parts.length === 0) return [];
    const thin: MultiPolygon | Polygon =
      parts.length === 1
        ? { type: 'Polygon', coordinates: parts[0] }
        : { type: 'MultiPolygon', coordinates: parts };
    return [{ type: 'Feature', id: f.id, properties: null, geometry: thin }];
  });
  thinned.set(world, shapes);
  return shapes;
}

/**
 * The scene for a round's regions (empty: the whole world): their countries tinted, or,
 * with `marks: 'capitals'`, their capitals marked and nothing tinted.
 */
export function globeScene(
  world: WorldTopology,
  countries: readonly Country[],
  regions: readonly string[],
  marks: 'countries' | 'capitals',
): GlobeScene {
  const inRound = (country: Country) => regions.length === 0 || regions.includes(country.region);
  const roundIds = new Set(countries.filter(inRound).map((country) => country.id));
  const shapes = globeShapes(world);
  const tint = marks === 'countries';
  return {
    tinted: {
      type: 'FeatureCollection',
      features: tint ? shapes.filter((s) => roundIds.has(String(s.id))) : [],
    },
    plain: {
      type: 'FeatureCollection',
      features: tint ? shapes.filter((s) => !roundIds.has(String(s.id))) : shapes,
    },
    capitals: tint ? [] : countries.filter(inRound).flatMap((country) => country.capitalPositions),
  };
}

/** Where the globe faces for these regions: a region's centre, or the middle of several. */
export function centreFor(regions: readonly string[]): Centre {
  const centres = regions
    .map((name) => findRegionByName(name)?.centre)
    .filter((centre): centre is Centre => centre !== undefined);
  if (centres.length === 0) return WORLD_CENTRE;
  if (centres.length === 1) return centres[0];
  // The mean of the points on the sphere, back to degrees.
  let x = 0;
  let y = 0;
  let z = 0;
  for (const [lon, lat] of centres) {
    const [l, p] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
    x += Math.cos(p) * Math.cos(l);
    y += Math.cos(p) * Math.sin(l);
    z += Math.sin(p);
  }
  return [(Math.atan2(y, x) * 180) / Math.PI, (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI];
}

const graticule = geoGraticule().step([15, 15])();
const MARK_RING = 7;
const MARK_DOT = 2.6;

const circle = ([x, y]: [number, number], r: number) =>
  `M${(x - r).toFixed(1)},${y.toFixed(1)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;

/** The globe's paths facing `centre`. */
export function drawGlobe(scene: GlobeScene, centre: Centre): GlobeFrame {
  const projection = geoOrthographic()
    .rotate([-centre[0], -centre[1]])
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .precision(1);
  const path = geoPath(projection).digits(1);
  // Only the capitals on the near side (a little inside the edge, so none sits on it).
  const near = scene.capitals.flatMap((position) => {
    if (geoDistance(position, centre) > Math.PI / 2 - 0.05) return [];
    const xy = projection(position);
    return xy ? [xy] : [];
  });
  return {
    graticule: path(graticule) ?? '',
    tinted: path(scene.tinted) ?? '',
    plain: path(scene.plain) ?? '',
    capitalRings: near.map((xy) => circle(xy, MARK_RING)).join(''),
    capitalDots: near.map((xy) => circle(xy, MARK_DOT)).join(''),
  };
}
