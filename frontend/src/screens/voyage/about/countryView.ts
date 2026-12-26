import { geoAzimuthalEqualArea, geoDistance, type GeoProjection } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { DegreeBox, WorldTopology } from '../../../data/types';

/**
 * The maps of a country's page (pure): the country with what is round it, and its shape laid
 * over another one's. Flat and true to size round the country's middle, so it works anywhere,
 * also at the poles and across 180°.
 */
type Point = [number, number];
/** One piece of land: its outline, then its holes. */
export type Land = Position[][];

export interface CountryLand {
  id: string;
  lands: Land[];
}

/** On the globe, in km. */
const EARTH_KM = 6371;
/** Land this far from the main part belongs in the picture, or this share of the main part. */
const NEAR_KM = 300;
const NEAR_SHARE = 0.22;
/** A capital further away than this from the largest part is what the picture is about. */
const APART_KM = 1500;
/** Land on the other side of the globe would lie all round the picture. */
const HALF_WAY_KM = 10_000;
/** Of a country laid over another one, at least this share has to be in the picture. */
const MOST = 0.75;
/** Points closer than this are left out (viewBox units). */
const MIN_STEP = 0.8;

/** Every country's land on the map. */
export function worldLands(world: WorldTopology): CountryLand[] {
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  return feature(topology, topology.objects.world).features.map((shape) => ({
    id: String(shape.id),
    lands: landsOf(shape as Feature<Polygon | MultiPolygon>),
  }));
}

export const landsOf = ({ geometry }: Feature<Polygon | MultiPolygon>): Land[] =>
  geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;

type Box = readonly [left: number, top: number, right: number, bottom: number];

const boxOf = (points: readonly Point[]): Box => [
  Math.min(...points.map(([x]) => x)),
  Math.min(...points.map(([, y]) => y)),
  Math.max(...points.map(([x]) => x)),
  Math.max(...points.map(([, y]) => y)),
];
const join = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];
const gap = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
const size = ([left, top, right, bottom]: Box) => Math.hypot(right - left, bottom - top);

/** Twice the area, with a sign for the way round. */
const areaOf = (points: readonly Point[]) =>
  points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    return sum + x * nextY - nextX * y;
  }, 0);

/** In km, with `middle` in the middle. */
const kmFrom = ([lon, lat]: Position): GeoProjection =>
  geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(EARTH_KM).translate([0, 0]).precision(0);

const place = (projection: GeoProjection, position: Position): Point =>
  projection(position as Point) ?? [0, 0];

/**
 * The part of a country a picture is about, without islands an ocean away: its largest piece,
 * the one with the capital, and all that lies near them.
 */
export function mainPart(
  lands: readonly Land[],
  capital: Position | undefined,
): { lands: Land[]; middle: Position; share: number } {
  const projection = kmFrom(capital ?? lands[0][0][0]);
  const pieces = lands.map((land) => {
    const points = land[0].map((position) => place(projection, position));
    return { land, box: boxOf(points), area: Math.abs(areaOf(points)) };
  });
  const largest = pieces.reduce((a, b) => (b.area > a.area ? b : a));
  const home: Box = [0, 0, 0, 0];
  const around = capital
    ? pieces.reduce((a, b) => (gap(b.box, home) < gap(a.box, home) ? b : a))
    : largest;
  const start = gap(largest.box, around.box) > APART_KM ? around : largest;
  const near = Math.max(NEAR_KM, NEAR_SHARE * size(start.box));
  const chosen = new Set([start, around]);
  let box = join(start.box, around.box);
  for (let grown = true; grown;) {
    grown = false;
    for (const piece of pieces) {
      if (chosen.has(piece) || gap(piece.box, box) > near) continue;
      chosen.add(piece);
      box = join(box, piece.box);
      grown = true;
    }
  }
  const area = (some: Iterable<{ area: number }>) =>
    [...some].reduce((sum, piece) => sum + piece.area, 0);
  return {
    lands: [...chosen].map(({ land }) => land),
    /** How much of the whole country it is. */
    share: area(chosen) / (area(pieces) || 1),
    middle: projection.invert?.([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]) ?? [0, 0],
  };
}

function boundsIn(projection: GeoProjection, lands: readonly Land[]): Box {
  return lands
    .map((land) => boxOf(land[0].map((position) => place(projection, position))))
    .reduce(join);
}

/** Lines through the points, as a path; closed for land. */
function pathOf(projection: GeoProjection, lines: readonly Position[][], closed = true): string {
  let path = '';
  for (const line of lines) {
    const points: string[] = [];
    let last: Point | null = null;
    for (const position of line) {
      const point = place(projection, position);
      if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < MIN_STEP) continue;
      points.push(`${point[0].toFixed(1)} ${point[1].toFixed(1)}`);
      last = point;
    }
    // Too small to have an outline: a dot, so no island is missing.
    if (points.length < 3 && closed) points.push(points[0], points[0]);
    if (points.length > 1) path += `M${points.join('L')}${closed ? 'Z' : ''}`;
  }
  return path;
}

export const MAP_WIDTH = 640;
export const MAP_HEIGHT = 440;
const MARGIN_X = 70;
const MARGIN_Y = 45;
/** The smallest countries are shown with at least this much round them. */
const LEAST_KM = 40;

export interface CountryView {
  /** Its size on the globe: finer shapes show only on a small one. */
  km: number;
  place(position: Position): Point;
  path(lands: readonly Land[]): string;
  lines(lines: readonly Position[][]): string;
  /** What lies near enough to be seen, also beside the frame on a wide screen. */
  near(lands: readonly Land[]): Land[];
  /** All that is seen, in degrees. */
  boxes: DegreeBox[];
  grid: string;
}

/** The map of a country, with its main part in the middle. */
export function countryView(lands: readonly Land[], capital: Position | undefined): CountryView {
  const { lands: main, middle } = mainPart(lands, capital);
  const projection = kmFrom(middle);
  const [left, top, right, bottom] = boundsIn(projection, main);
  const scale = Math.min(
    (MAP_WIDTH - 2 * MARGIN_X) / Math.max(LEAST_KM, right - left),
    (MAP_HEIGHT - 2 * MARGIN_Y) / Math.max(LEAST_KM, bottom - top),
  );
  projection
    .scale(EARTH_KM * scale)
    .translate([
      MAP_WIDTH / 2 - ((left + right) / 2) * scale,
      MAP_HEIGHT / 2 - ((top + bottom) / 2) * scale,
    ]);
  const seen: Box = [-MAP_WIDTH / 2, -20, MAP_WIDTH * 1.5, MAP_HEIGHT + 20];
  return {
    km: size([left, top, right, bottom]),
    place: (position) => place(projection, position),
    path: (some) => pathOf(projection, some.flat()),
    lines: (some) => pathOf(projection, some, false),
    near: (some) =>
      some.filter(
        ([outline]) =>
          gap(boxOf(outline.map((position) => place(projection, position))), seen) === 0 &&
          outline.some((position) => kmBetween(position, middle) < HALF_WAY_KM),
      ),
    boxes: boxesAround(middle, Math.hypot(MAP_WIDTH, MAP_HEIGHT / 2) / scale),
    grid: gridOf(projection, middle, MAP_WIDTH / scale),
  };
}

const kmBetween = (a: Position, b: Position) => geoDistance(a as Point, b as Point) * EARTH_KM;

/** The lines between which about six fit in the frame. */
const GRID_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15];
const KM_A_DEGREE = 111;

/** What lies this far round a place: one box, or one each side of 180°. */
function boxesAround([lon, lat]: Position, km: number): DegreeBox[] {
  const up = km / KM_A_DEGREE;
  const [south, north] = [Math.max(-90, lat - up), Math.min(90, lat + up)];
  const wide =
    up / Math.max(0.01, Math.cos((Math.max(Math.abs(south), Math.abs(north)) * Math.PI) / 180));
  if (wide >= 180) return [[-180, south, 180, north]];
  const [west, east] = [lon - wide, lon + wide];
  if (west < -180) {
    return [
      [-180, south, east, north],
      [west + 360, south, 180, north],
    ];
  }
  if (east > 180) {
    return [
      [west, south, 180, north],
      [-180, south, east - 360, north],
    ];
  }
  return [[west, south, east, north]];
}

function gridOf(projection: GeoProjection, [lon, lat]: Position, km: number): string {
  const degrees = km / KM_A_DEGREE;
  const step = GRID_STEPS.find((d) => d * 7 >= degrees) ?? 20;
  const south = Math.max(-90, lat - degrees);
  const north = Math.min(90, lat + degrees);
  const wide = degrees / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  const [west, east] = wide > 170 ? [-180, 180] : [lon - wide, lon + wide];
  const between = (from: number, to: number, by: number) =>
    Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);
  const lines: Position[][] = [];
  for (let x = Math.ceil(west / step) * step; x <= east; x += step) {
    lines.push(between(south, north, step / 2).map((y) => [x, y]));
  }
  for (let y = Math.ceil(south / step) * step; y <= north; y += step) {
    lines.push(between(west, east, step / 2).map((x) => [x, y]));
  }
  return pathOf(projection, lines, false);
}

/** What a neighbour has to show of itself to get its name (viewBox units, squared). */
const NAMED_AREA = 7000;

/** Cuts a ring to the frame (Sutherland–Hodgman). */
function cutToFrame(ring: Point[]): Point[] {
  const sides: [axis: 0 | 1, at: number, sign: 1 | -1][] = [
    [0, 0, 1],
    [0, MAP_WIDTH, -1],
    [1, 0, 1],
    [1, MAP_HEIGHT, -1],
  ];
  return sides.reduce<Point[]>((points, [axis, at, sign]) => {
    const inside = (p: Point) => (p[axis] - at) * sign >= 0;
    return points.flatMap((point, i) => {
      const next = points[(i + 1) % points.length];
      const out: Point[] = inside(point) ? [point] : [];
      if (inside(point) !== inside(next)) {
        const t = (at - point[axis]) / (next[axis] - point[axis]);
        out.push([point[0] + (next[0] - point[0]) * t, point[1] + (next[1] - point[1]) * t]);
      }
      return out;
    });
  }, ring);
}

export interface Label {
  text: string;
  x: number;
  y: number;
}

/** Half the size of a name in the letters neighbours have. */
const halfWidth = (text: string) => text.length * 7.6 + 6;
const HALF_HEIGHT = 15;
/** Where along a name it is checked that it lies on its own land. */
const SPREAD = [-0.96, -0.5, 0, 0.5, 0.96];
/** Places for a name are tried this far apart. */
const TRY_X = 16;
const TRY_Y = 12;

/**
 * The names of what is seen of the countries round it, each on its own land as near its middle
 * as it fits; one that fits nowhere is left out.
 */
export function neighbourLabels(
  view: CountryView,
  own: readonly Land[],
  others: readonly { name: string; lands: readonly Land[] }[],
  /** What is written already, by its middle. */
  taken: readonly { x: number; y: number; halfWidth: number }[],
): Label[] {
  const cut = (land: Land) => thin(cutToFrame(land[0].map((p) => view.place(p))));
  const home = own.map(cut).filter((part) => part.length > 2);
  const used = [...taken];
  const labels: Label[] = [];
  const seen = others
    .map(({ name, lands }) => {
      const part = lands
        .map(cut)
        .reduce((a, b) => (Math.abs(areaOf(b)) > Math.abs(areaOf(a)) ? b : a), []);
      return { name, part, area: Math.abs(areaOf(part)) / 2 };
    })
    .filter(({ area }) => area > NAMED_AREA)
    .sort((a, b) => a.area - b.area);
  for (const { name, part } of seen) {
    const [cx, cy] = middleOf(part);
    const half = halfWidth(name);
    const fits = ([x, y]: Point) =>
      used.every(
        (label) =>
          Math.abs(label.x - x) > label.halfWidth + half || Math.abs(label.y - y) > 2 * HALF_HEIGHT,
      ) &&
      SPREAD.every((by) =>
        [-9, 9].every((up) => {
          const point: Point = [x + by * half, y + up];
          return isIn(part, point) && !home.some((land) => isIn(land, point));
        }),
      );
    const spot = placesFor(half)
      .map((point) => ({ point, far: Math.hypot(point[0] - cx, point[1] - cy) }))
      .sort((a, b) => a.far - b.far)
      .find(({ point }) => fits(point))?.point;
    if (!spot) continue;
    const [x, y] = spot;
    labels.push({ text: name, x, y: y + 6 });
    used.push({ x, y, halfWidth: half });
  }
  return labels;
}

function placesFor(half: number): Point[] {
  const places: Point[] = [];
  for (let x = Math.ceil(half + 4); x <= MAP_WIDTH - half - 4; x += TRY_X) {
    for (let y = 24; y <= MAP_HEIGHT - 20; y += TRY_Y) places.push([x, y]);
  }
  return places;
}

/** Fewer points: enough to know what is inside. */
function thin(points: Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const last = kept.at(-1);
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 4) kept.push(point);
  }
  return kept;
}

function middleOf(points: readonly Point[]): Point {
  const area = areaOf(points);
  let [x, y] = [0, 0];
  points.forEach(([px, py], i) => {
    const [qx, qy] = points[(i + 1) % points.length];
    const cross = px * qy - qx * py;
    x += (px + qx) * cross;
    y += (py + qy) * cross;
  });
  return [x / (3 * area), y / (3 * area)];
}

const isIn = (points: readonly Point[], [x, y]: Point) =>
  points.reduce((inside, [px, py], i) => {
    const [qx, qy] = points[(i + 1) % points.length];
    return py > y !== qy > y && x < ((qx - px) * (y - py)) / (qy - py) + px ? !inside : inside;
  }, false);

export const OVER_SIZE = 300;

/**
 * Two countries at one scale, each with its middle in the middle; null when one lies so
 * scattered that the picture would show too little of it.
 */
export function sizeOver(
  front: { lands: readonly Land[]; capital?: Position },
  back: { lands: readonly Land[]; capital?: Position },
): { front: string; back: string } | null {
  const parts = [front, back].map(({ lands, capital }) => {
    const { lands: main, middle, share } = mainPart(lands, capital);
    return { main, middle, share, box: boundsIn(kmFrom(middle), main) };
  });
  if (parts.some(({ share }) => share < MOST)) return null;
  const km = Math.max(
    ...parts.map(({ box: [left, top, right, bottom] }) => Math.max(right - left, bottom - top)),
  );
  const scale = (OVER_SIZE - 16) / km;
  const [one, other] = parts.map(({ main, middle, box: [left, top, right, bottom] }) =>
    pathOf(
      kmFrom(middle)
        .scale(EARTH_KM * scale)
        .translate([
          OVER_SIZE / 2 - ((left + right) / 2) * scale,
          OVER_SIZE / 2 - ((top + bottom) / 2) * scale,
        ]),
      main.flat(),
    ),
  );
  return { front: one, back: other };
}
