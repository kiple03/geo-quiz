/**
 * The shapes of the Outlines game (ADR 0076): one per country, turned to its own middle and ready
 * to draw, in `frontend/public/data/outlines/`.
 */
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoDistance } from 'd3-geo';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import {
  hasOutline,
  OUTLINE_SIZE,
  parseOutlines,
  TILE_OUTLINES,
  type Outline,
} from '../frontend/src/data/outlines.ts';
import type { Country } from '../frontend/src/data/types.ts';

/** OpenStreetMap's countries to 10 m, from 2017 (ODbL): one feature a line. */
const OSM_FILE = path.join(
  import.meta.dirname,
  'node_modules/@geo-maps/countries-land-10m/map.geo.json',
);
/** Monaco is broken in that file; this one is OpenStreetMap's too. */
const MONACO_FILE = path.join(import.meta.dirname, 'monaco.json');

/** Natural Earth's 1:10m is too coarse for these when they fill a screen: OpenStreetMap instead. */
const FROM_OSM = new Set(
  (
    'AND ATG BHR BRB COM CPV DMA FSM GRD KIR KNA LCA LIE MDV MHL MLT MUS PLW SMR STP SYC TON TTO ' +
    'TUV VAT VCT VUT WSM ' +
    // Territories.
    'ABW AIA ASM BLM BMU CUW CYM FRO GGY GUM HKG HMD IMN JEY MAC MAF PYF SGS SPM SXM TCA VGB VIR'
  ).split(' '),
);
/** Groups so spread out that their islands would be dots: each is drawn larger, in its place. */
const ENLARGED = new Set(['FSM', 'KIR', 'MDV', 'MHL', 'SYC', 'TON', 'TUV']);

const EARTH_KM = 6371;
/**
 * A part of a country is left out when it is farther from the rest than this share of the size
 * of what is kept, and than this many km: French Guiana, the Canary Islands.
 */
const FAR_SHARE = 0.35;
const FAR_KM = 180;
/** Alaska is close by that rule. */
const FAR_SHARES: Readonly<Record<string, number>> = { USA: 0.12 };
/** If the kept parts are less of the country than this, it is an island group: all is shown. */
const LEAST_KEPT = 0.8;
/** How far a line may move, of `OUTLINE_SIZE`: under a pixel on a phone, and on a home tile. */
const TOLERANCE = 2;
const TILE_TOLERANCE = 4;
/** Islets under this don't show, in the shape's units². */
const LEAST_ISLET = 2;
/** With less of its box filled than this, a shape is drawn with a heavier line. */
const SCATTERED = 0.03;

interface Part {
  rings: Position[][];
  /** Steradians. */
  area: number;
}

type Shape = Polygon | MultiPolygon;

/** A geometry's parts, the largest first, each ring as d3-geo reads it: an outer one clockwise. */
function partsOf(shape: Shape): Part[] {
  const polygons = shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates;
  return polygons
    .map((rings) => {
      const turned = rings.map((ring, i) => {
        const inside = geoArea({ type: 'Polygon', coordinates: [ring] }) > 2 * Math.PI;
        return inside === (i === 0) ? ring.toReversed() : ring;
      });
      return { rings: turned, area: geoArea({ type: 'Polygon', coordinates: turned }) };
    })
    .sort((a, b) => b.area - a.area);
}

/** Roughly the distance between two rings, in radians: between some of their points. */
function gapBetween(a: Position[], b: Position[]): number {
  const stepA = Math.ceil(a.length / 60);
  const stepB = Math.ceil(b.length / 20);
  let gap = Infinity;
  for (let i = 0; i < a.length; i += stepA) {
    for (let j = 0; j < b.length; j += stepB) {
      gap = Math.min(gap, geoDistance(a[i] as [number, number], b[j] as [number, number]));
    }
  }
  return gap;
}

/** The parts that make the country's shape: the largest, and what is near what is kept. */
function withoutFarParts(id: string, parts: Part[]): Part[] {
  const share = FAR_SHARES[id] ?? FAR_SHARE;
  const kept = [parts[0]];
  let area = parts[0].area;
  let rest = parts.slice(1).map((part) => ({ part, gap: Infinity }));
  let measured = 0;
  for (;;) {
    for (; measured < kept.length; measured++) {
      for (const other of rest) {
        other.gap = Math.min(other.gap, gapBetween(kept[measured].rings[0], other.part.rings[0]));
      }
    }
    const reach = Math.max(share * Math.sqrt(area), FAR_KM / EARTH_KM);
    const near = rest.filter(({ gap }) => gap < reach);
    if (near.length === 0) break;
    rest = rest.filter(({ gap }) => gap >= reach);
    for (const { part } of near) {
      kept.push(part);
      area += part.area;
    }
  }
  const all = parts.reduce((sum, part) => sum + part.area, 0);
  return area / all < LEAST_KEPT ? parts : kept;
}

type Box = [number, number, number, number];
const boxOf = (points: Iterable<Position>): Box => {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
};

/** Islands this near each other are one atoll, km. */
const ATOLL_KM = 13;

/**
 * An island group with each island, or atoll, drawn larger round its own middle: the small ones
 * most, and none so large that it meets its neighbour.
 */
function enlarged(parts: Part[]): Part[] {
  // Kiribati lies on both sides of 180°.
  const eastward = parts.some(({ rings }) => rings[0][0][0] > 150);
  const isles = parts.map(({ rings, area }) => ({
    area,
    rings: rings.map((ring) =>
      ring.map(([lon, lat]) => [eastward && lon < 0 ? lon + 360 : lon, lat]),
    ),
  }));
  const near = (a: Part, b: Part) =>
    a.rings[0].some((p, i) => {
      if (i % 4 > 0) return false;
      return b.rings[0].some(
        (q, j) =>
          j % 4 === 0 &&
          geoDistance(p as [number, number], q as [number, number]) < ATOLL_KM / EARTH_KM,
      );
    });
  const atolls: Part[][] = [];
  for (const isle of isles) {
    const joined = atolls.filter((atoll) => atoll.some((other) => near(isle, other)));
    for (const atoll of joined) atolls.splice(atolls.indexOf(atoll), 1);
    atolls.push([isle, ...joined.flat()]);
  }
  const placed = atolls.map((atoll) => {
    const [w, s, e, n] = boxOf(atoll.flatMap(({ rings }) => rings[0]));
    return { atoll, x: (w + e) / 2, y: (s + n) / 2, radius: Math.max(e - w, n - s) / 2 };
  });
  const [w, s, e, n] = boxOf(placed.map(({ x, y }) => [x, y]));
  const span = Math.max(e - w, n - s);
  return placed.flatMap(({ atoll, x, y, radius }) => {
    // A larger atoll stays larger than a small one.
    const wanted = span * 0.07 * Math.min(1.3, Math.max(0.6, radius / (span * 0.012)));
    let factor = Math.min(20, Math.max(1, radius > span * 0.008 ? wanted / radius : 4));
    for (const other of placed) {
      if (other.atoll === atoll) continue;
      const apart = Math.hypot(other.x - x, other.y - y);
      factor = Math.min(factor, Math.max(1, (apart * 0.46) / radius));
    }
    return atoll.map(({ area, rings }) => ({
      area,
      rings: rings.map((ring) =>
        ring.map(([lon, lat]) => [x + (lon - x) * factor, y + (lat - y) * factor]),
      ),
    }));
  });
}

/** Douglas and Peucker's simplification of a closed ring. */
export function simplified(ring: Position[], tolerance: number): Position[] {
  const last = ring.length - 1;
  const keep = new Set([0, last]);
  let far = 0;
  let farthest = 0;
  ring.forEach(([x, y], i) => {
    const distance = Math.hypot(x - ring[0][0], y - ring[0][1]);
    if (distance > farthest) [farthest, far] = [distance, i];
  });
  keep.add(far);
  const open: [number, number][] = [
    [0, far],
    [far, last],
  ];
  while (open.length > 0) {
    const [from, to] = open.pop()!;
    const [x1, y1] = ring[from];
    const [x2, y2] = ring[to];
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    let most = 0;
    let at = 0;
    for (let i = from + 1; i < to; i++) {
      const [x, y] = ring[i];
      const off = Math.abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / length;
      if (off > most) [most, at] = [off, i];
    }
    if (most <= tolerance) continue;
    keep.add(at);
    open.push([from, at], [at, to]);
  }
  return ring.filter((_, i) => keep.has(i));
}

export const areaOf = (ring: Position[]) =>
  Math.abs(
    ring.reduce((sum, [x, y], i) => {
      const [x2, y2] = ring[(i + 1) % ring.length];
      return sum + x * y2 - x2 * y;
    }, 0) / 2,
  );

/** A closed ring as path data, in whole numbers from point to point: half the size of the plain one. */
export function pathOf(ring: Position[]): string {
  const points = ring.slice(0, -1).map(([x, y]) => [Math.round(x), Math.round(y)]);
  let [x, y] = points[0];
  let d = `M${x} ${y}l`;
  let first = true;
  for (const [nextX, nextY] of points.slice(1)) {
    if (nextX === x && nextY === y) continue;
    for (const step of [nextX - x, nextY - y]) {
      d += `${!first && step >= 0 ? ' ' : ''}${step}`;
      first = false;
    }
    [x, y] = [nextX, nextY];
  }
  // An islet smaller than a step.
  return first ? `M${x} ${y}h1v1z` : `${d}z`;
}

/** A country's shape: north up in its middle, the longer side `OUTLINE_SIZE`. */
function outlineOf(id: string, shape: Shape, tolerance = TOLERANCE): Outline {
  let parts = withoutFarParts(id, partsOf(shape));
  if (ENLARGED.has(id)) parts = enlarged(parts);
  let centre = geoCentroid({
    type: 'MultiPolygon',
    coordinates: parts.map(({ rings }) => rings),
  });
  const project = () => {
    const projection = geoAzimuthalEqualArea()
      .rotate([-centre[0], -centre[1]])
      .scale(1e6)
      .translate([0, 0]);
    const drawn = parts.map(({ rings }) =>
      rings.map((ring) => ring.map((p) => projection(p as [number, number])!)),
    );
    const box = boxOf(drawn.flatMap((rings) => rings[0]));
    return { projection, drawn, box };
  };
  // The middle of its box is not the middle of its land: a few turns settle it.
  for (let i = 0; i < 3; i++) {
    const { projection, box } = project();
    centre = projection.invert!([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2])!;
  }
  const {
    drawn,
    box: [left, top, right, bottom],
  } = project();
  const scale = OUTLINE_SIZE / Math.max(right - left, bottom - top);
  const width = Math.round((right - left) * scale);
  const height = Math.round((bottom - top) * scale);
  const polygons = drawn.map((rings) =>
    rings.map((ring) => ring.map(([x, y]) => [(x - left) * scale, (y - top) * scale])),
  );
  const land = polygons.reduce((sum, [outer]) => sum + areaOf(outer), 0);
  const scattered = land < SCATTERED * width * height;
  const d = polygons
    .flatMap((rings) =>
      rings.filter((ring, i) => areaOf(ring) >= LEAST_ISLET || (scattered && i === 0)),
    )
    .map((ring) => pathOf(simplified(ring, tolerance)))
    .join('');
  return { width, height, d, ...(scattered ? { scattered } : {}) };
}

/** The land alone: the file cuts out lakes and reservoirs too. */
const withoutHoles = (shape: Shape): Shape => ({
  type: 'MultiPolygon',
  coordinates: (shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates).map(
    ([outer]) => [outer],
  ),
});

/** The wanted countries' shapes from OpenStreetMap, read line by line: the file is 168 MB. */
async function osmShapes(wanted: ReadonlySet<string>): Promise<Map<string, Shape>> {
  const shapes = new Map<string, Shape>();
  for await (const line of createInterface({ input: createReadStream(OSM_FILE) })) {
    if (!line.startsWith('{"type":"Feature",')) continue;
    const id = /"([A-Z]{3})"/.exec(line.slice(line.lastIndexOf('"properties"')))?.[1];
    if (id && wanted.has(id)) {
      shapes.set(id, withoutHoles(JSON.parse(line.trim().replace(/,$/, '')).geometry as Shape));
    }
  }
  return shapes;
}

/**
 * The files of `frontend/public/data/outlines/`: every country's shape, and those of the home
 * page. `shapes` are the map's own, at their finest.
 */
export async function buildOutlines(
  countries: readonly Country[],
  shapes: ReadonlyMap<string, Shape>,
): Promise<Map<string, string>> {
  const osm = await osmShapes(FROM_OSM);
  const monaco = JSON.parse(await readFile(MONACO_FILE, 'utf8')) as { geometry: Shape };
  osm.set('MCO', monaco.geometry);
  const shapeOf = (id: string) => {
    const shape = FROM_OSM.has(id) || id === 'MCO' ? osm.get(id) : shapes.get(id);
    if (!shape) throw new Error(`${id} has no shape for the Outlines game (data/outlines.ts).`);
    return shape;
  };
  const drawn = countries.map(({ id }) => id).filter(hasOutline);
  const file = (ids: readonly string[], tolerance?: number) => {
    const lines = ids.map(
      (id) => `"${id}":${JSON.stringify(outlineOf(id, shapeOf(id), tolerance))}`,
    );
    const content = `{\n${lines.join(',\n')}\n}\n`;
    parseOutlines(JSON.parse(content)); // the check the frontend makes too
    return content;
  };
  return new Map([
    ['shapes.json', file(drawn)],
    ['tiles.json', file(TILE_OUTLINES, TILE_TOLERANCE)],
  ]);
}
