import type { Position } from 'geojson';
import { arcsOf, linesOf, type Arcs } from './arcs';
import type { WorldTopology } from '../../../data/types';
import type { Centre } from '../../../game/start/globeDrawing';
import { isSmallCountry } from '../../../map/smallCountries';

const RAD = Math.PI / 180;
/** Km² of a square degree at the equator. */
const DEGREE_KM2 = (6371 * RAD) ** 2;

/** One piece of land, in degrees. Longitudes go on past 180° (ADR 0043). */
export interface LandPart {
  /** Its outline, then its holes. */
  rings: Position[][];
  west: number;
  east: number;
  south: number;
  north: number;
  /** Its middle. */
  at: Centre;
  /** In square degrees as they are at the equator. */
  area: number;
}

/** A country's land, or a neutral shape's, for the player's globe. */
export interface LandShape {
  id: string;
  parts: LandPart[];
  /** Its largest part. */
  main: LandPart;
  /** How wide that is, in radians. */
  breadth: number;
  /** Small enough to need a dot (ADR 0037). */
  small: boolean;
}

export interface GlobeLand extends Arcs {
  shapes: ReadonlyMap<string, LandShape>;
}

const worked = new WeakMap<WorldTopology, GlobeLand>();

/** The world's land as flat shapes in degrees, worked out once. */
export function globeLand(world: WorldTopology): GlobeLand {
  const known = worked.get(world);
  if (known) return known;
  const { arcs, owners, geometries } = arcsOf(world);
  const shapes = new Map<string, LandShape>();
  for (const geometry of geometries) {
    const parts = linesOf(geometry, arcs).map(partOf);
    if (parts.length === 0) continue;
    const main = parts.reduce((a, b) => (b.area > a.area ? b : a));
    shapes.set(geometry.id, {
      id: geometry.id,
      parts,
      main,
      breadth: Math.sqrt(main.area) * RAD,
      small: isSmallCountry({ mainKm2: main.area * DEGREE_KM2 }),
    });
  }
  const land = { arcs, owners, shapes };
  worked.set(world, land);
  return land;
}

function partOf(rings: Position[][]): LandPart {
  const [outline] = rings;
  let [west, east, south, north] = [Infinity, -Infinity, Infinity, -Infinity];
  let [twice, x, y] = [0, 0, 0];
  outline.forEach(([lon, lat], i) => {
    [west, east] = [Math.min(west, lon), Math.max(east, lon)];
    [south, north] = [Math.min(south, lat), Math.max(north, lat)];
    const next = outline[(i + 1) % outline.length];
    const cross = lon * next[1] - next[0] * lat;
    twice += cross;
    x += (lon + next[0]) * cross;
    y += (lat + next[1]) * cross;
  });
  const middle: Centre = [(west + east) / 2, (south + north) / 2];
  return {
    rings,
    west,
    east,
    south,
    north,
    at: twice ? [x / (3 * twice), y / (3 * twice)] : middle,
    area: Math.abs(twice / 2) * Math.cos(middle[1] * RAD),
  };
}

function isIn(ring: Position[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}

/** The shape at a place, by id; undefined for the sea. Cheap enough for every mouse move. */
export function shapeAt({ shapes }: GlobeLand, [lon, lat]: Centre): string | undefined {
  for (const { id, parts } of shapes.values()) {
    for (const { rings, west, east, south, north } of parts) {
      if (lat < south || lat > north) continue;
      for (const x of [lon, lon + 360]) {
        if (x < west || x > east || !isIn(rings[0], x, lat)) continue;
        if (!rings.slice(1).some((hole) => isIn(hole, x, lat))) return id;
      }
    }
  }
  return undefined;
}
