import {
  geoArea,
  geoDistance,
  geoGraticule,
  geoOrthographic,
  geoPath,
  type GeoContext,
} from 'd3-geo';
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

type Vector = [number, number, number];

/** One piece of land, prepared for drawing from any side. */
interface GlobePart {
  polygon: Polygon;
  /** Each ring's points on the unit sphere: x, y, z, x, y, z, ... (not closed). */
  rings: Float64Array[];
  middle: Vector;
  /** The angle from `middle` to the farthest point, in radians. */
  reach: number;
}

const toVector = ([lon, lat]: Position): Vector => {
  const [l, p] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
};
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (cosine: number) => Math.acos(Math.max(-1, Math.min(1, cosine)));

/** Edges longer than this (degrees) get points between, so they bend with the globe. */
const LONGEST_EDGE = 4;

function toPart(coordinates: Position[][]): GlobePart {
  const rings = coordinates.map((ring) => {
    const points: Vector[] = [];
    for (let i = 0; i + 1 < ring.length; i++) {
      const [a, b] = [toVector(ring[i]), toVector(ring[i + 1])];
      points.push(a);
      const pieces = Math.ceil((angle(dot(a, b)) * 180) / Math.PI / LONGEST_EDGE);
      for (let j = 1; j < pieces; j++) {
        const t = j / pieces;
        const mixed = a.map((v, k) => v + (b[k] - v) * t) as Vector;
        const length = Math.hypot(...mixed);
        points.push(mixed.map((v) => v / length) as Vector);
      }
    }
    return points;
  });
  const sum: Vector = [0, 0, 0];
  for (const point of rings[0]) for (let k = 0; k < 3; k++) sum[k] += point[k];
  const length = Math.hypot(...sum) || 1;
  const middle = sum.map((v) => v / length) as Vector;
  return {
    polygon: { type: 'Polygon', coordinates },
    rings: rings.map((points) => Float64Array.from(points.flat())),
    middle,
    reach: Math.max(...rings[0].map((point) => angle(dot(point, middle)))),
  };
}

const preparedParts = new WeakMap<Feature, GlobePart[]>();

function partsOf(shape: Feature): GlobePart[] {
  let parts = preparedParts.get(shape);
  if (!parts) {
    const { geometry } = shape;
    const polygons =
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.type === 'MultiPolygon'
          ? geometry.coordinates
          : [];
    parts = polygons.map(toPart);
    preparedParts.set(shape, parts);
  }
  return parts;
}

/** The globe's axes facing `centre`: towards the viewer, to the right and up. */
function axes(centre: Centre): { front: Vector; east: Vector; north: Vector } {
  const [l, p] = [(centre[0] * Math.PI) / 180, (centre[1] * Math.PI) / 180];
  return {
    front: toVector(centre),
    east: [-Math.sin(l), Math.cos(l), 0],
    north: [-Math.sin(p) * Math.cos(l), -Math.sin(p) * Math.sin(l), Math.cos(p)],
  };
}

/** Parts closer to the globe's edge than this (radians) are left to d3-geo. */
const EDGE = 0.01;
const round = (value: number) => Math.round(value * 10) / 10;

/** What a globe's lines are drawn with: a canvas, or `pathPen` for SVG path data. */
export interface Pen {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
}

/** A pen that writes SVG path data, to a tenth of a unit. */
function pathPen(): Pen & { d: string } {
  return {
    d: '',
    moveTo(x, y) {
      this.d += `M${round(x)},${round(y)}`;
    },
    lineTo(x, y) {
      this.d += `L${round(x)},${round(y)}`;
    },
    closePath() {
      this.d += 'Z';
    },
  };
}

/**
 * Draws the shapes on the globe facing `centre`. d3-geo works out the globe's edge for
 * every shape, which took most of a frame; only those on the edge need it. The others are
 * wholly hidden, or wholly in sight and placed directly, which more than halves the time.
 */
export function traceLand(pen: Pen, shapes: readonly Feature[], centre: Centre): void {
  const { front, east, north } = axes(centre);
  const onEdge: Position[][][] = [];
  for (const shape of shapes) {
    for (const { polygon, rings, middle, reach } of partsOf(shape)) {
      const away = angle(dot(front, middle));
      if (away - reach > Math.PI / 2) continue;
      if (away + reach > Math.PI / 2 - EDGE) {
        onEdge.push(polygon.coordinates);
        continue;
      }
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i += 3) {
          const [x, y, z] = [ring[i], ring[i + 1], ring[i + 2]];
          const px = SIZE / 2 + RADIUS * (east[0] * x + east[1] * y);
          const py = SIZE / 2 - RADIUS * (north[0] * x + north[1] * y + north[2] * z);
          if (i === 0) pen.moveTo(px, py);
          else pen.lineTo(px, py);
        }
        pen.closePath();
      }
    }
  }
  if (onEdge.length === 0) return;
  // Polygons only need the pen's three strokes; d3-geo's type also has arcs, for points.
  const edge = geoPath(globeProjection(centre), pen as unknown as GeoContext);
  edge({ type: 'MultiPolygon', coordinates: onEdge });
}

/** The shapes' path on the globe facing `centre`, as SVG path data (`traceLand`). */
export function landPath(shapes: readonly Feature[], centre: Centre): string {
  const pen = pathPen();
  traceLand(pen, shapes, centre);
  return pen.d;
}

const globeProjection = (centre: Centre) =>
  geoOrthographic()
    .rotate([-centre[0], -centre[1]])
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .precision(1);

/** The degree lines as points on the unit sphere, a few degrees apart. */
const graticuleLines = graticule.coordinates.map((line) =>
  line.flatMap((point, i) => {
    if (i === 0) return [toVector(point)];
    const before = line[i - 1];
    const pieces = Math.ceil(
      Math.max(Math.abs(point[0] - before[0]), Math.abs(point[1] - before[1])) / LONGEST_EDGE,
    );
    return Array.from({ length: pieces }, (_, j) => {
      const t = (j + 1) / pieces;
      return toVector([
        before[0] + (point[0] - before[0]) * t,
        before[1] + (point[1] - before[1]) * t,
      ]);
    });
  }),
);

/** Draws the degree lines on the globe facing `centre`, cut off at its edge. */
export function traceGraticule(pen: Pen, centre: Centre): void {
  const { front, east, north } = axes(centre);
  const add = (command: 'M' | 'L', v: Vector) => {
    const x = SIZE / 2 + RADIUS * dot(east, v);
    const y = SIZE / 2 - RADIUS * dot(north, v);
    if (command === 'M') pen.moveTo(x, y);
    else pen.lineTo(x, y);
  };
  for (const line of graticuleLines) {
    let last: Vector | undefined;
    let lastDepth = 0;
    for (const v of line) {
      const depth = dot(front, v);
      // Where the line goes round the edge, between this point and the last.
      if (last && depth > 0 !== lastDepth > 0) {
        const t = lastDepth / (lastDepth - depth);
        const edge = last.map((a, k) => a + (v[k] - a) * t) as Vector;
        add(depth > 0 ? 'M' : 'L', edge);
        if (depth > 0) add('L', v);
      } else if (depth > 0) {
        add(last ? 'L' : 'M', v);
      }
      last = v;
      lastDepth = depth;
    }
  }
}

/** Draws lines of points on the unit sphere (x, y, z, x, y, z...), where they are in sight. */
export function traceLines(pen: Pen, lines: readonly Float64Array[], centre: Centre): void {
  const { front, east, north } = axes(centre);
  for (const line of lines) {
    let drawing = false;
    for (let i = 0; i < line.length; i += 3) {
      const [x, y, z] = [line[i], line[i + 1], line[i + 2]];
      const inSight = front[0] * x + front[1] * y + front[2] * z > 0;
      if (inSight) {
        const px = SIZE / 2 + RADIUS * (east[0] * x + east[1] * y);
        const py = SIZE / 2 - RADIUS * (north[0] * x + north[1] * y + north[2] * z);
        if (drawing) pen.lineTo(px, py);
        else pen.moveTo(px, py);
      }
      drawing = inSight;
    }
  }
}

/** The degree lines on the globe facing `centre`, as SVG path data. */
export function graticulePath(centre: Centre): string {
  const pen = pathPen();
  traceGraticule(pen, centre);
  return pen.d;
}

/** Where a place is on the globe facing `centre`; null when it is on the far side. */
export function globePoint(position: Centre, centre: Centre): [number, number] | null {
  if (geoDistance(position, centre) > Math.PI / 2) return null;
  return globeProjection(centre)(position);
}

/** The globe's paths facing `centre`. */
export function drawGlobe(scene: GlobeScene, centre: Centre): GlobeFrame {
  // Only the capitals on the near side (a little inside the edge, so none sits on it).
  const near = scene.capitals.flatMap((position) => {
    if (geoDistance(position, centre) > Math.PI / 2 - 0.05) return [];
    const xy = globePoint(position, centre);
    return xy ? [xy] : [];
  });
  return {
    graticule: graticulePath(centre),
    tinted: landPath(scene.tinted.features, centre),
    plain: landPath(scene.plain.features, centre),
    capitalRings: near.map((xy) => circle(xy, MARK_RING)).join(''),
    capitalDots: near.map((xy) => circle(xy, MARK_DOT)).join(''),
  };
}
