import type { Position } from 'geojson';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import type { WorldTopology } from '../../../data/types';
import { onSphere } from '../globeView';

/** The world's lines, each drawn once however many shapes share it. */
export interface Arcs {
  /** In degrees. */
  arcs: Position[][];
  /** The ids of the shapes at each line: one at a coast, two at a border. */
  owners: string[][];
}

interface Shape {
  id: string;
  polygons: number[][][];
}

export function arcsOf(world: WorldTopology): Arcs & { geometries: Shape[] } {
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const { scale, translate } = topology.transform ?? { scale: [1, 1], translate: [0, 0] };
  const arcs = topology.arcs.map((arc) => {
    let [x, y] = [0, 0];
    return arc.map(([dx, dy]): Position => {
      // Only a quantized topology's points are steps from the one before.
      [x, y] = topology.transform ? [x + dx, y + dy] : [dx, dy];
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
  const owners: string[][] = arcs.map(() => []);
  const geometries = topology.objects.world.geometries
    .filter((g): g is Polygon | MultiPolygon => g.type === 'Polygon' || g.type === 'MultiPolygon')
    .map((g) => ({ id: String(g.id), polygons: g.type === 'Polygon' ? [g.arcs] : g.arcs }));
  for (const { id, polygons } of geometries) {
    for (const index of polygons.flat(2)) {
      const own = owners[arcAt(index)];
      if (!own.includes(id)) own.push(id);
    }
  }
  return { arcs, owners, geometries };
}

/** A line used backwards is `~index`. */
const arcAt = (index: number) => (index < 0 ? ~index : index);

/** A shape's polygons as rings of places. */
export function linesOf({ polygons }: Shape, arcs: Position[][]): Position[][][] {
  return polygons.map((rings) =>
    rings.map((ring) =>
      ring.flatMap((index, i) => {
        const arc = arcs[arcAt(index)];
        const line = index < 0 ? [...arc].reverse() : arc;
        // Where two lines meet they have the same point.
        return i === 0 ? line : line.slice(1);
      }),
    ),
  );
}

/** What a line on the globe is; the numbers go to its shader. */
export const LINE = { grid: 0, coast: 1, border: 2, faintBorder: 3 } as const;

/** The lines as the globe draws them: pieces from place to place on the sphere. */
export interface Segments {
  /** Six numbers a piece: from, to. */
  ends: Float32Array;
  /** The line (an index in `arcs`) each piece is of; -1 for the grid. */
  arc: Int32Array;
}

/** Points closer than this are left out, in degrees along the ground. */
const FINEST = 0.045;
const GRID_DEGREES = 15;

export function segmentsOf({ arcs, owners }: Arcs): Segments {
  const ends: number[] = [];
  const arcOf: number[] = [];
  const add = (line: Position[], arc: number, leaveOut?: (a: Position, b: Position) => boolean) => {
    for (let i = 1; i < line.length; i++) {
      if (leaveOut?.(line[i - 1], line[i])) continue;
      ends.push(...onSphere(line[i - 1]), ...onSphere(line[i]));
      arcOf.push(arc);
    }
  };
  arcs.forEach((arc, i) => {
    if (owners[i].length > 0) add(thinned(arc), i, isCut);
  });
  for (let lon = -180; lon < 180; lon += GRID_DEGREES) {
    add(
      Array.from({ length: 151 }, (_, i) => [lon, i - 75]),
      -1,
    );
  }
  for (let lat = -75; lat <= 75; lat += GRID_DEGREES) {
    add(
      Array.from({ length: 361 }, (_, i) => [i - 180, lat]),
      -1,
    );
  }
  return { ends: Float32Array.from(ends), arc: Int32Array.from(arcOf) };
}

function thinned(line: Position[]): Position[] {
  let last = line[0];
  return line.filter((point, i) => {
    const across = (point[0] - last[0]) * Math.cos((point[1] * Math.PI) / 180);
    const kept =
      i === 0 || i === line.length - 1 || Math.hypot(across, point[1] - last[1]) > FINEST;
    if (kept) last = point;
    return kept;
  });
}

/** The sides of the flat map, where Antarctica is cut: no coast (ADR 0043). */
const isCut = (a: Position, b: Position) =>
  a[1] < -89 ||
  b[1] < -89 ||
  (a[1] < -60 && Math.abs(a[0] - b[0]) < 0.01 && (a[0] > 191 || a[0] < -168));

/** What each piece is: a border between two undiscovered countries is thinner. */
export function lineKinds(
  arc: Int32Array,
  owners: readonly string[][],
  isFound: (id: string) => boolean,
): Float32Array {
  const kinds = owners.map((ids) => {
    if (ids.length < 2) return LINE.coast;
    return ids.some(isFound) ? LINE.border : LINE.faintBorder;
  });
  return Float32Array.from(arc, (i) => (i < 0 ? LINE.grid : kinds[i]));
}
