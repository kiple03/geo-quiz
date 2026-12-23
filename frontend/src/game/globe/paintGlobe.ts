import { geoArea } from 'd3-geo';
import type { Feature, Position } from 'geojson';
import { feature, merge, mesh } from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import type { WorldTopology } from '../../data/types';
import { canvasOf } from '../../map/paper/drawPaper';
import { RADIUS, SIZE, traceLand, type Centre } from '../start/globeDrawing';
import { dotLook, onGlobe, type GlobeDot } from './dots';
import {
  onSphere,
  thinLine,
  withoutCut,
  type GlobeBox,
  type GlobeLand,
  type PaintOn,
} from './drawGlobe';

/**
 * Countries in colours on a printed globe (ADR 0057): a player's own globe. Runs in the globe's
 * worker, like `drawGlobe.ts`.
 */

/** One colour, and the countries that have it. */
export interface GlobeFill {
  color: string;
  /** Hatching over it, in this colour. */
  hatch?: string;
  ids: readonly string[];
}

/** How a globe is coloured. It crosses to the worker, so it is plain data. */
export interface GlobePaint {
  fills: readonly GlobeFill[];
  /** Small countries, as dots in the colour of `fills[fill]`. */
  dots: readonly (GlobeDot & { fill: number })[];
  /** Outlined: the country the player picked. */
  picked?: string;
  /** The outlines' colour. */
  line: string;
  /** Where the hatching is, screen px, so it goes along with the globe. */
  hatchAt: readonly [number, number];
  /** Every bend of the coasts, for a globe close up and at rest. */
  close?: boolean;
}

export interface PaintedLand extends GlobeLand {
  shapes: ReadonlyMap<string, Feature>;
}

/** How far apart a line's points are at least, and the smallest island drawn, in degrees. */
const DETAIL = {
  whole: { step: 0.5, smallest: 0.3 },
  close: { step: 0, smallest: 0 },
} as const;

/** A ring keeps about this many points along its size, however small. */
const POINTS_ACROSS = 8;

/**
 * The world for a coloured globe. Its lines are thinned before the shapes are put together, so
 * two neighbours keep the same border and no land shows between their colours.
 */
export function paintedLand(world: WorldTopology, detail: keyof typeof DETAIL): PaintedLand {
  const { step, smallest } = DETAIL[detail];
  const topology = thinTopology(world as unknown as Topology<{ world: GeometryCollection }>, step);
  const geometries = topology.objects.world.geometries.filter(
    (g): g is Polygon | MultiPolygon => g.type === 'Polygon' || g.type === 'MultiPolygon',
  );
  const shape = (id: string | number | undefined, polygons: Position[][][]): Feature => ({
    type: 'Feature',
    id,
    properties: null,
    geometry: {
      type: 'MultiPolygon',
      coordinates: polygons.flatMap((rings) => usable(rings, smallest)),
    },
  });
  const shapes = feature(topology, topology.objects.world).features.map((f) =>
    shape(
      f.id,
      f.geometry?.type === 'Polygon'
        ? [f.geometry.coordinates]
        : f.geometry?.type === 'MultiPolygon'
          ? f.geometry.coordinates
          : [],
    ),
  );
  const lines = mesh(topology, topology.objects.world, (a, b) => a !== b).coordinates;
  return {
    land: [shape(undefined, merge(topology, geometries).coordinates)],
    borders: lines.map((line) => Float64Array.from(line.flatMap(onSphere))),
    shapes: new Map(shapes.map((f) => [String(f.id), f])),
  };
}

/** The polygon as the globe can draw it; nothing for one too small to see. */
function usable(rings: Position[][], smallest: number): Position[][][] {
  const kept = rings.map(withoutCut).filter((ring) => ring.length >= 4 && sizeOf(ring) >= smallest);
  // Without its outline there is nothing to draw, whatever holes it has.
  if (kept.length === 0 || sizeOf(rings[0]) < smallest) return [];
  // Thinning can turn a ring round, and then it means the rest of the world.
  const turned = geoArea({ type: 'Polygon', coordinates: kept }) > 2 * Math.PI;
  return [turned ? kept.map((ring) => [...ring].reverse()) : kept];
}

/** A line's larger side in degrees along the ground. */
function sizeOf(line: Position[]): number {
  let [west, east, south, north] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [lon, lat] of line) {
    [west, east] = [Math.min(west, lon), Math.max(east, lon)];
    [south, north] = [Math.min(south, lat), Math.max(north, lat)];
  }
  const across = Math.cos((((south + north) / 2) * Math.PI) / 180);
  return Math.max((east - west) * across, north - south);
}

/** The topology with its lines thinned, their ends kept: shapes still meet. */
export function thinTopology<T extends Topology>(topology: T, step: number): T {
  const { scale, translate } = topology.transform ?? { scale: [1, 1], translate: [0, 0] };
  const arcs = topology.arcs.map((arc) => {
    let [x, y] = [0, 0];
    const line = arc.map(([dx, dy]): Position => {
      // Only a quantized topology's points are steps from the one before.
      [x, y] = topology.transform ? [x + dx, y + dy] : [dx, dy];
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
    return step > 0 ? thinLine(line, Math.min(step, sizeOf(line) / POINTS_ACROSS)) : line;
  });
  return { ...topology, arcs, transform: undefined };
}

/** Draws the colours, hatching, dots and the picked country's outline. */
export function paintOn(
  { shapes }: PaintedLand,
  centre: Centre,
  box: GlobeBox,
  paint: GlobePaint,
): PaintOn {
  const { fills, dots, picked, line, hatchAt } = paint;
  const { density, zoom = 1 } = box;
  const trace = (c: OffscreenCanvasRenderingContext2D, ids: readonly string[]) => {
    c.beginPath();
    traceLand(
      c,
      ids.flatMap((id) => shapes.get(id) ?? []),
      centre,
    );
  };
  const hatch = (c: OffscreenCanvasRenderingContext2D, color: string, px: number) => {
    const pattern = hatching(c, color, density);
    // From canvas px to the units drawn in.
    const unit = 1 / px;
    pattern.setTransform(
      new DOMMatrix()
        .translate(hatchAt[0] * unit, hatchAt[1] * unit)
        .rotate(HATCH_TURN)
        .scale(unit / density),
    );
    c.fillStyle = pattern;
    c.fill();
  };
  return {
    land(c, px) {
      for (const fill of fills) {
        trace(c, fill.ids);
        c.fillStyle = fill.color;
        c.fill();
        if (fill.hatch) hatch(c, fill.hatch, px);
      }
    },
    marks(c, px) {
      if (picked) {
        trace(c, [picked]);
        c.strokeStyle = line;
        c.lineWidth = 2.6 / px;
        c.stroke();
      }
      const pxPerRadian = RADIUS * px;
      for (const dot of dots) {
        const place = onGlobe(dot.at, centre);
        const { radius, opacity } = dotLook(dot, place.depth, pxPerRadian, zoom);
        if (opacity === 0) continue;
        const fill = fills[dot.fill];
        c.globalAlpha = opacity;
        c.beginPath();
        c.arc(
          SIZE / 2 + RADIUS * place.x,
          SIZE / 2 + RADIUS * place.y,
          radius / px,
          0,
          2 * Math.PI,
        );
        c.fillStyle = fill.color;
        c.fill();
        if (fill.hatch) hatch(c, fill.hatch, px);
        c.strokeStyle = line;
        c.lineWidth = (dot.id === picked ? 2.6 : 1) / px;
        c.stroke();
        c.globalAlpha = 1;
      }
    },
  };
}

const HATCH_TILE = 14;
const HATCH_TURN = -38;
/** Four pencil strokes on a tile of 14 px, not quite straight; they meet at its sides. */
const HATCH_STROKES = [
  [1.3, 0.6],
  [4.7, 5.3],
  [8.4, 7.9],
  [11.8, 12.2],
] as const;

let tile: { key: string; canvas: OffscreenCanvas } | null = null;

function hatching(c: OffscreenCanvasRenderingContext2D, color: string, density: number) {
  const key = `${color} ${density}`;
  if (tile?.key !== key) {
    const canvas = canvasOf(HATCH_TILE * density, HATCH_TILE * density);
    const t = canvas.getContext('2d')!;
    t.scale(canvas.width / HATCH_TILE, canvas.height / HATCH_TILE);
    t.strokeStyle = color;
    t.globalAlpha = 0.8;
    t.lineWidth = 0.95;
    t.beginPath();
    for (const [side, middle] of HATCH_STROKES) {
      t.moveTo(-1, side);
      t.quadraticCurveTo(HATCH_TILE / 2, 2 * middle - side, HATCH_TILE + 1, side);
    }
    t.stroke();
    tile = { key, canvas };
  }
  return c.createPattern(tile.canvas, 'repeat')!;
}
