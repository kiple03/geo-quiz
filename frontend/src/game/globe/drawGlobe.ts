import type { Feature, Position } from 'geojson';
import { merge, mesh } from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import type { WorldTopology } from '../../data/types';
import {
  canvasOf,
  GRAIN_SIZE,
  PAPER_DAY,
  PAPER_NIGHT,
  paperTiles,
  tinted,
  type PaperColors,
} from '../../map/paper/drawPaper';
import { blurred } from '../../map/paper/soften';
import {
  RADIUS,
  SIZE,
  thinPolygon,
  traceGraticule,
  traceLines,
  traceLand,
  type Centre,
} from '../start/globeDrawing';

/**
 * The printed globe (ADR 0048): a globe drawn like the paper map, on canvases. Runs in a worker
 * (globeWorker.ts), so it may take its time.
 */

/** Finer than the plain globes (1°): the dark coast shows its corners. */
const STEP = 0.5;

/** The world as the globe draws it. */
export interface GlobeLand {
  /** All land as one shape: its outline is the coast. */
  land: Feature[];
  /** The borders between countries, each once: lines of points on the unit sphere. */
  borders: Float64Array[];
}

export function globeLand(world: WorldTopology): GlobeLand {
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const shapes = topology.objects.world.geometries.filter(
    (g): g is Polygon | MultiPolygon => g.type === 'Polygon' || g.type === 'MultiPolygon',
  );
  const coordinates = merge(topology, shapes).coordinates.flatMap((rings) => {
    const kept = thinPolygon(rings.map(withoutCut), STEP);
    return kept ? [kept] : [];
  });
  const lines = mesh(topology, topology.objects.world, (a, b) => a !== b).coordinates;
  return {
    land: [{ type: 'Feature', properties: null, geometry: { type: 'MultiPolygon', coordinates } }],
    borders: lines.map((line) => Float64Array.from(thinLine(line, STEP).flatMap(onSphere))),
  };
}

/** Antarctica without the way to the pole and back, where the flat map cuts it: a line here. */
export function withoutCut(ring: Position[]): Position[] {
  const kept = ring.filter(([, lat]) => lat > -89.9);
  return kept.length < 4 ? ring : kept;
}

/** A line with only points at least `step` degrees apart, and its ends. */
export function thinLine(line: Position[], step: number): Position[] {
  let last = line[0];
  return line.filter((point, i) => {
    const across = (point[0] - last[0]) * Math.cos((point[1] * Math.PI) / 180);
    if (i > 0 && i < line.length - 1 && Math.hypot(across, point[1] - last[1]) < step) return false;
    last = point;
    return true;
  });
}

export function onSphere([lon, lat]: Position): [number, number, number] {
  const [l, p] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
}

/** The globe's place in its picture: the globes' own coordinates in a square of `side` px. */
export interface GlobeBox {
  /** The picture's side, px on screen. */
  side: number;
  /** Room round the globe, in the globes' units. */
  pad: number;
  /** Canvas px per screen px. */
  density: number;
  /** How much larger than the whole globe, round its middle; 1 if left out. */
  zoom?: number;
  /** For a globe that moves: glows from a smaller picture, in half the time. */
  quick?: boolean;
}

/** What `drawGlobePicture` works with in a box: the globes' units on the picture. */
function placeOf({ side, pad, zoom = 1 }: GlobeBox) {
  /** Screen px per unit of the globes. */
  const px = (side / (SIZE + 2 * pad)) * zoom;
  return { px, corner: side / 2 - (SIZE / 2) * px };
}

/** Draws on the globe's picture, in the globes' units at `px` screen px each. */
export interface PaintOn {
  /** Over the plain land, under the borders and the coast. */
  land(c: OffscreenCanvasRenderingContext2D, px: number): void;
  /** Over everything but the paper. */
  marks(c: OffscreenCanvasRenderingContext2D, px: number): void;
}

/** The glows are worked out at this share of the screen's size. */
const SMALL = 1 / 2;
const SMALL_QUICK = 1 / 4;
/** How soft the glows are, in radii. */
const SEA_SOFT = 1 / 40;
const LAND_SOFT = 1 / 60;

/**
 * The sea's glow, from how much land there is near a pixel (0 to 1): nearly full along a coast,
 * and half at 1/32 of a radius from it. It must follow the land smoothly, without a threshold:
 * a small island covers more or less of a pixel as the globe turns, and its glow would go on
 * and off. So the smallest islands have a faint one.
 */
const seaGlowOf = (near: number) => 1 - Math.exp(-6.6 * near);

/** The globe facing `centre`: sea, grid, glows, land, borders and coast. */
export function drawGlobePicture(
  { land, borders }: GlobeLand,
  centre: Centre,
  box: GlobeBox,
  colors: PaperColors,
  paint?: PaintOn,
): OffscreenCanvas {
  const { side, density, zoom = 1, quick = false } = box;
  const shrunk = quick ? SMALL_QUICK : SMALL;
  const { px, corner } = placeOf(box);
  const canvas = canvasOf(side * density, side * density);
  const c = canvas.getContext('2d')!;
  const inUnits = (on: OffscreenCanvasRenderingContext2D, scale: number) =>
    on.setTransform(px * scale, 0, 0, px * scale, corner * scale, corner * scale);

  // Traced once, drawn three times. Nothing is clipped to it, which is slow: what runs over
  // the coast or the globe's edge is under their lines.
  const coast = new Path2D();
  traceLand(coast, land, centre);

  // A small picture of the land, for both glows.
  const small = canvasOf(side * shrunk, side * shrunk);
  const s = small.getContext('2d', { willReadFrequently: true })!;
  inUnits(s, shrunk);
  s.fill(coast);
  const { data } = s.getImageData(0, 0, small.width, small.height);
  const isLand = new Float32Array(data.length / 4);
  const isSea = new Float32Array(isLand.length);
  for (let i = 0; i < isLand.length; i++) {
    isLand[i] = data[i * 4 + 3] / 255;
    isSea[i] = 1 - isLand[i];
  }
  const radius = RADIUS * px * shrunk;
  // Closer up the glows hardly grow: wider ones would dull the colours of all the land.
  const soft = radius / zoom ** 0.85;
  const { width, height } = small;
  const inside = (i: number) =>
    Math.hypot((i % width) + 0.5 - width / 2, Math.floor(i / width) + 0.5 - height / 2) < radius;
  const seaSide = blurred(isLand, width, height, Math.max(0.5, soft * SEA_SOFT));
  const landSide = blurred(isSea, width, height, Math.max(0.5, soft * LAND_SOFT));
  const glow = (color: string, strength: (i: number) => number, most: number) => {
    c.save();
    c.resetTransform();
    c.globalAlpha = most;
    const picture = tinted(width, height, color, strength);
    c.drawImage(picture, 0, 0, canvas.width, canvas.height);
    c.restore();
  };

  inUnits(c, density);
  c.beginPath();
  c.arc(SIZE / 2, SIZE / 2, RADIUS, 0, 2 * Math.PI);
  c.fillStyle = colors.globe;
  c.fill();
  c.strokeStyle = colors.grid;
  c.lineWidth = 0.6 / px;
  c.globalAlpha = 0.28;
  c.beginPath();
  traceGraticule(c, centre);
  c.stroke();
  c.globalAlpha = 1;
  glow(colors.seaGlow, (i) => (inside(i) ? seaGlowOf(seaSide[i]) : 0), colors.night ? 0.45 : 0.6);

  c.fillStyle = colors.land;
  c.fill(coast);
  paint?.land(c, px);
  c.lineJoin = 'round';
  c.strokeStyle = colors.border;
  c.lineWidth = 0.5 / px;
  c.beginPath();
  traceLines(c, borders, centre);
  c.stroke();
  glow(colors.landGlow, (i) => landSide[i] * isLand[i], 0.6);
  c.strokeStyle = colors.coast;
  c.lineWidth = 1.1 / px;
  c.stroke(coast);
  paint?.marks(c, px);
  return canvas;
}

/** Over the globe and its marks, the same however it is turned: the paper, and shade at the edge. */
export function drawGlobeCover(box: GlobeBox, colors: PaperColors): OffscreenCanvas {
  const { side, density } = box;
  const { px } = placeOf(box);
  const canvas = canvasOf(side * density, side * density);
  const c = canvas.getContext('2d')!;
  c.scale(density, density);
  const middle = side / 2;
  const radius = RADIUS * px;
  c.beginPath();
  c.arc(middle, middle, radius, 0, 2 * Math.PI);
  c.clip();

  const { clouds, grain } = paperTiles(colors);
  const paper = colors.night ? PAPER_NIGHT : PAPER_DAY;
  c.globalAlpha = 0.6 * paper;
  c.drawImage(clouds, 0, 0, 2 * side, 2 * side);
  c.globalAlpha = 0.85 * paper;
  c.save();
  c.scale(0.5, 0.5);
  c.fillStyle = c.createPattern(grain, 'repeat')!;
  c.fillRect(0, 0, Math.max(GRAIN_SIZE, 2 * side), Math.max(GRAIN_SIZE, 2 * side));
  c.restore();

  // Light from the upper left.
  c.globalAlpha = 1;
  const shade = c.createRadialGradient(
    middle - 0.16 * radius,
    middle - 0.24 * radius,
    0,
    middle - 0.16 * radius,
    middle - 0.24 * radius,
    1.32 * radius,
  );
  shade.addColorStop(0, `rgb(255 248 228 / ${colors.night ? 0.05 : 0.28})`);
  shade.addColorStop(0.62, 'rgb(107 80 48 / 0)');
  shade.addColorStop(1, colors.night ? 'rgb(0 0 0 / 0.34)' : 'rgb(58 42 20 / 0.34)');
  c.fillStyle = shade;
  c.fillRect(0, 0, side, side);
  return canvas;
}
