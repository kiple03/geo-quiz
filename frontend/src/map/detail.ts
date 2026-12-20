import type {
  Feature,
  LineString,
  MultiLineString,
  MultiPolygon,
  Polygon,
  Position,
} from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { detailLoaders, type DetailLoaders } from '../data/detail';
import type { DegreeBox, DetailEntry, DetailTopology, WorldTopology } from '../data/types';
import { pathFor, toLonLat, toMapPoint, type MapBounds } from './geometry';

/**
 * When the map's detail comes (ADR 0042), in screen px per map unit: the same detail on a
 * phone's map as on a laptop's. The map's own shapes look right up to about 6, about 8× the
 * whole world on a laptop's map (0.78 px per unit at 1×). A region's own view is below 5
 * (Europe on a laptop: 4.1), so a round never loads detail before the player zooms in. It
 * goes again below 5.5, so a small zoom back and forth doesn't swap the shapes each time.
 */
export const DETAIL_LOAD_PX = 5;
export const DETAIL_SHOW_PX = 6;
export const DETAIL_DROP_PX = 5.5;

/** How much of the map around the view is loaded too, in screens on each side. */
export const DETAIL_MARGIN = 0.5;

/** A detail file as drawn: its fill, and for a piece its coast lines, in viewBox units. */
export interface DetailShape {
  entry: DetailEntry;
  fill: string;
  coast: string | null;
}

/** What the map draws for a country that has its detail. */
export interface CountryDetail {
  /** The country's fill, or its loaded pieces' fills. */
  fill: string;
  /** For a cut country: the coast and borders of its loaded pieces. */
  coast: string | null;
  /**
   * For a cut country: where its pieces are, as a clip path (evenodd) that leaves out those
   * cells, for its own shape to fill the rest. Null for a whole country.
   */
  clip: string | null;
}

/** Whether two boxes in degrees overlap (edges touching count). */
const meets = (a: DegreeBox, b: DegreeBox) =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** The files whose land meets any of the boxes. */
export function entriesIn(entries: readonly DetailEntry[], boxes: readonly DegreeBox[]) {
  return entries.filter((entry) => entry.boxes.some((box) => boxes.some((b) => meets(box, b))));
}

/** Points sampled across a view, for `degreeBoxes`. */
const SAMPLES = 8;

/**
 * The part of the globe a view of the map shows, as a box in degrees. Sampled on a grid
 * (meridians curve), with a degree to spare; points off the map's edge don't count (they
 * would wrap round to the other side). The flat map never shows both sides of 180° at once.
 * Empty when the view shows none of the globe.
 */
export function degreeBoxes(world: WorldTopology, [[x0, y0], [x1, y1]]: MapBounds): DegreeBox[] {
  const points: [number, number][] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    for (let j = 0; j <= SAMPLES; j++) {
      const xy: [number, number] = [x0 + ((x1 - x0) * i) / SAMPLES, y0 + ((y1 - y0) * j) / SAMPLES];
      const p = toLonLat(world, xy);
      const back = p && toMapPoint(world, p);
      if (back && Math.hypot(back[0] - xy[0], back[1] - xy[1]) < 0.5) points.push(p);
    }
  }
  // A view smaller than the grid's spacing may have no point on the globe at all, though it
  // shows some: its middle then stands for it.
  if (points.length === 0) {
    const middle = toLonLat(world, [(x0 + x1) / 2, (y0 + y1) / 2]);
    const back = middle && toMapPoint(world, middle);
    if (!back || Math.hypot(back[0] - (x0 + x1) / 2, back[1] - (y0 + y1) / 2) >= 0.5) return [];
    points.push(middle);
  }
  const lons = points.map(([lon]) => lon);
  const lats = points.map(([, lat]) => lat);
  return [
    [
      Math.max(-180, Math.min(...lons) - 1),
      Math.max(-90, Math.min(...lats) - 1),
      Math.min(180, Math.max(...lons) + 1),
      Math.min(90, Math.max(...lats) + 1),
    ],
  ];
}

/** A detail file as GeoJSON in degrees: its land, and a piece's coast lines. */
function featuresOf(topology: DetailTopology) {
  const topo = topology as unknown as Topology<{
    land: GeometryCollection;
    coast?: GeometryCollection;
  }>;
  const land = feature(topo, topo.objects.land).features[0] as Feature<Polygon | MultiPolygon>;
  const coast = topo.objects.coast
    ? (feature(topo, topo.objects.coast).features as Feature<LineString | MultiLineString>[])
    : [];
  return { land, coast };
}

const projected = new WeakMap<DetailTopology, DetailShape>();

/** A detail file in the map's projection (cached per file). */
export function projectDetail(
  world: WorldTopology,
  entry: DetailEntry,
  topology: DetailTopology,
): DetailShape {
  const cached = projected.get(topology);
  if (cached) return cached;
  const { land, coast } = featuresOf(topology);
  const shape: DetailShape = {
    entry,
    fill: pathFor(world, land),
    coast: coast.length > 0 ? coast.map((f) => pathFor(world, f)).join('') : null,
  };
  projected.set(topology, shape);
  return shape;
}

/** Degrees between the points along a cell's edge, so a curved meridian follows the map. */
const EDGE_STEP = 1;

/** A cell in degrees as a closed SVG path in viewBox units. */
function cellPath(world: WorldTopology, [w, s, e, n]: DegreeBox): string {
  const along = (a: number, b: number) => {
    const count = Math.max(1, Math.ceil(Math.abs(b - a) / EDGE_STEP));
    return Array.from({ length: count }, (_, i) => a + ((b - a) * i) / count);
  };
  const ring: [number, number][] = [
    ...along(w, e).map((lon): [number, number] => [lon, n]),
    ...along(n, s).map((lat): [number, number] => [e, lat]),
    ...along(e, w).map((lon): [number, number] => [lon, s]),
    ...along(s, n).map((lat): [number, number] => [w, lat]),
  ];
  const points = ring.flatMap((p) => {
    const xy = toMapPoint(world, p);
    return xy ? [xy] : [];
  });
  return points.length < 3
    ? ''
    : `M${points.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join('L')}Z`;
}

/** Far enough around the map to cover all of it, for the outside of a clip path. */
const OUTSIDE = 'M-1e4,-1e4H1e4V1e4H-1e4Z';

/** What the map draws for each country with detail, from the files to show. */
export function countryDetails(
  world: WorldTopology,
  shapes: readonly DetailShape[],
): Map<string, CountryDetail> {
  const byId = new Map<string, DetailShape[]>();
  for (const shape of shapes)
    byId.set(shape.entry.id, [...(byId.get(shape.entry.id) ?? []), shape]);
  const details = new Map<string, CountryDetail>();
  for (const [id, parts] of byId) {
    const whole = parts.find((p) => !p.entry.cell);
    if (whole) {
      details.set(id, { fill: whole.fill, coast: null, clip: null });
      continue;
    }
    details.set(id, {
      fill: parts.map((p) => p.fill).join(''),
      coast: parts.map((p) => p.coast ?? '').join(''),
      clip: OUTSIDE + parts.map((p) => cellPath(world, p.entry.cell!)).join(''),
    });
  }
  return details;
}

/** A country's (or neutral land's) detail as GeoJSON in degrees, all of it (ADR 0042). */
export interface DetailFeature {
  id: string;
  /** All its land. A cut country's pieces overlap a little at their cells' edges. */
  land: Feature<MultiPolygon>;
  /**
   * Its outline: every ring of a whole country; for a cut one, its pieces' coast and border
   * lines, without the cuts.
   */
  outline: Feature<MultiLineString>;
}

const polygonsOf = (geometry: Polygon | MultiPolygon): Position[][][] =>
  geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;

/**
 * Loads a country's detail, all of it: for the "N km off" of a map answer, and for games
 * that draw one country (#107's globe, #119's outlines). Null when it has none; rejects when
 * a file can't be loaded.
 */
export async function countryDetail(
  id: string,
  loaders: DetailLoaders = detailLoaders,
): Promise<DetailFeature | null> {
  const entries = (await loaders.index()).files.filter((entry) => entry.id === id);
  if (entries.length === 0) return null;
  const files = await Promise.all(entries.map((entry) => loaders.file(entry)));
  const polygons: Position[][][] = [];
  const lines: Position[][] = [];
  files.forEach((topology, i) => {
    const { land, coast } = featuresOf(topology);
    polygons.push(...polygonsOf(land.geometry));
    if (entries[i].cell) {
      for (const { geometry } of coast) {
        if (geometry.type === 'LineString') lines.push(geometry.coordinates);
        else lines.push(...geometry.coordinates);
      }
    } else lines.push(...polygonsOf(land.geometry).flat());
  });
  return {
    id,
    land: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiPolygon', coordinates: polygons },
    },
    outline: {
      type: 'Feature',
      properties: {},
      geometry: { type: 'MultiLineString', coordinates: lines },
    },
  };
}

/** One path filling a shape: its detail, or the map's own path (clipped for a cut country). */
export interface ShapeFill {
  d: string;
  /** For a cut country's own path: a clip path's url, which leaves out its loaded pieces. */
  clip?: string;
  /** A cut country's loaded pieces: filled, with no outline (its `coast` is drawn over them). */
  piece?: true;
}

/**
 * What fills a shape whose own path is `d`: its detail when the map shows it (ADR 0042). A
 * cut country with some pieces shown is its own path outside their cells, plus their fills;
 * `clip` is the url of a clip path made from its `CountryDetail.clip`.
 */
export function shapeFills(d: string, finer: CountryDetail | undefined, clip: string): ShapeFill[] {
  if (!finer) return [{ d }];
  if (!finer.clip) return [{ d: finer.fill }];
  return [
    { d, clip },
    { d: finer.fill, piece: true },
  ];
}
