import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { WorldTopology } from '../../data/types';
import type { AtlasFacts } from '../../data/voyage';

/** The atlas page's map: a small piece of the world, flat, true to shape at its middle. */
const PER_DEGREE = 60;
/** Drawn this much further than the frame, as the box may show more of one side (degrees). */
const MARGIN = 4.5;
/** Points closer than this are left out (viewBox units). */
const MIN_STEP = 0.8;

export interface AtlasFrame {
  width: number;
  height: number;
  place: (position: Position) => [number, number];
  /** The rings that come near the frame, as one path. */
  path: (rings: Position[][]) => string;
}

const round = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

export function atlasFrame([west, south, east, north]: AtlasFacts['frame']): AtlasFrame {
  const narrow = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const place = ([lon, lat]: Position): [number, number] => [
    round((lon - west) * narrow * PER_DEGREE),
    round((north - lat) * PER_DEGREE),
  ];
  const [width, height] = place([east, south]);
  const [w, s, e, n] = [west - MARGIN, south - MARGIN, east + MARGIN, north + MARGIN];
  const near = (ring: Position[]) =>
    ring.some(([lon]) => lon > w) &&
    ring.some(([lon]) => lon < e) &&
    ring.some(([, lat]) => lat > s) &&
    ring.some(([, lat]) => lat < n);
  const path = (rings: Position[][]) =>
    rings
      .filter(near)
      .map((ring) => {
        const points: [number, number][] = [];
        for (const [lon, lat] of ring) {
          const point = place([clamp(lon, w, e), clamp(lat, s, n)]);
          const last = points.at(-1);
          if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > MIN_STEP) {
            points.push(point);
          }
        }
        return points.length < 3 ? '' : `M${points.map((p) => p.join(' ')).join('L')}Z`;
      })
      .join('');
  return { width, height, place, path };
}

/** The outer ring of every piece of land. */
export const outerRings = ({ geometry }: Feature<Polygon | MultiPolygon>): Position[][] =>
  geometry.type === 'Polygon' ? [geometry.coordinates[0]] : geometry.coordinates.map(([r]) => r);

/** The map's own shapes: a country's rings, and everyone else's. */
export function worldRings(world: WorldTopology, countryId: string) {
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const own: Position[][] = [];
  const others: Position[][] = [];
  for (const shape of feature(topology, topology.objects.world).features) {
    const rings = outerRings(shape as Feature<Polygon | MultiPolygon>);
    (shape.id === countryId ? own : others).push(...rings);
  }
  return { own, others };
}
