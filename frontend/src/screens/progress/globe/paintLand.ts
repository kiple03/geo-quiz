import type { FoundState } from '../../../data/progress';
import { REGION_BOXES, REGION_PICTURE } from '../regionPicture';
import { flagBox, flagPlaces, type FlagPlace } from './flagPlaces';
import type { GlobeLand, LandPart, LandShape } from './globeLand';

/**
 * The land's colours as flat pictures (ADR 0059): what the globe is wrapped in, and the regions'
 * small maps. Runs in a worker, or on the page where there is none.
 */

/** What everything looks like, as CSS colours. It crosses to the worker, so it is plain data. */
export interface LandLook {
  /** By id, for every country on the globe, whatever its state. */
  tints: Readonly<Record<string, string>>;
  states: Readonly<Record<string, FoundState>>;
  /** `Country.region`, by id. */
  regionOf: Readonly<Record<string, string>>;
  /** Discovered countries show their flags. */
  flags: boolean;
  /** Land that isn't on the globe's list. */
  quiet: string;
  /** A country not discovered, and the hatching of a spotted one. */
  ground: string;
  pencil: string;
  ink: string;
  sea: string;
  /** Over the flags at night. */
  shade: string;
}

type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Flags = ReadonlyMap<string, CanvasImageSource>;

export const stateIn = ({ states }: LandLook, id: string): FoundState =>
  states[id] ?? 'undiscovered';
const isAsked = ({ tints }: LandLook, id: string) => id in tints;

const paths = new WeakMap<LandPart, Path2D>();

/** The part in degrees, y down: canvases scale it. */
function pathOf(part: LandPart): Path2D {
  let path = paths.get(part);
  if (!path) {
    path = new Path2D();
    for (const ring of part.rings) {
      ring.forEach(([lon, lat], i) => (i ? path!.lineTo(lon, -lat) : path!.moveTo(lon, -lat)));
      path.closePath();
    }
    paths.set(part, path);
  }
  return path;
}

const placesOf = new WeakMap<LandShape, FlagPlace[]>();

function drawFlag(c: Pen, shape: LandShape, flag: CanvasImageSource, look: LandLook) {
  if (!placesOf.has(shape)) placesOf.set(shape, flagPlaces(shape));
  for (const place of placesOf.get(shape)!) {
    const { x, y, width, height } = flagBox(place);
    const outline = new Path2D();
    for (const part of place.parts) outline.addPath(pathOf(part));
    c.save();
    c.clip(outline);
    c.drawImage(flag, x, y, width, height);
    c.fillStyle = look.shade;
    c.fillRect(x, y, width, height);
    c.restore();
  }
}

const colorOf = (look: LandLook, id: string) => look.tints[id] ?? look.quiet;

/** A piece of the flat map that goes round the globe: `width` px for all 360°. */
export interface Sheet {
  width: number;
  /** The piece's first row, and how many it has. */
  top: number;
  rows: number;
}

/** Room for what is drawn beside a shape's own land, in degrees. */
const MARGIN = 1;

/** Draws with the canvas in degrees, and again a turn west for land that goes on past 180°. */
function inDegrees(c: Pen, { width, top, rows }: Sheet, draw: (parts: LandParts) => void) {
  const scale = width / 360;
  const north = 90 - top / scale;
  const south = north - rows / scale;
  for (const turn of [0, -360]) {
    c.setTransform(scale, 0, 0, scale, (180 + turn) * scale, 90 * scale - top);
    draw(({ parts }) =>
      parts.filter(
        (p) =>
          p.south < north + MARGIN &&
          p.north > south - MARGIN &&
          p.west + turn < 180 + MARGIN &&
          p.east + turn > -180 - MARGIN,
      ),
    );
  }
}
type LandParts = (shape: LandShape) => LandPart[];

/** Every country's colour or flag, a little past its coast, where nothing may show through. */
export function paintColors(c: Pen, land: GlobeLand, look: LandLook, flags: Flags, sheet: Sheet) {
  c.resetTransform();
  c.fillStyle = look.quiet;
  c.fillRect(0, 0, sheet.width, sheet.rows);
  const shapes = [...land.shapes.values()];
  inDegrees(c, sheet, (inView) => {
    c.lineWidth = 0.5;
    c.lineJoin = 'round';
    for (const shape of shapes) {
      c.strokeStyle = colorOf(look, shape.id);
      for (const part of inView(shape)) c.stroke(pathOf(part));
    }
    for (const shape of shapes) {
      const parts = inView(shape);
      c.fillStyle = colorOf(look, shape.id);
      for (const part of parts) c.fill(pathOf(part));
      const flag = look.flags ? flags.get(shape.id) : undefined;
      if (flag && parts.length > 0) drawFlag(c, shape, flag, look);
    }
  });
}

/** Which land is what: red undiscovered, green spotted, blue in its colour; black is sea. */
const STATE_CHANNELS = { undiscovered: '#f00', spotted: '#0f0', discovered: '#00f' } as const;

export function paintStates(c: Pen, land: GlobeLand, look: LandLook, sheet: Sheet) {
  c.resetTransform();
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(0, 0, sheet.width, sheet.rows);
  // Where two countries meet they add up to land, with no gap.
  c.globalCompositeOperation = 'lighter';
  inDegrees(c, sheet, (inView) => {
    for (const shape of land.shapes.values()) {
      const state = isAsked(look, shape.id) ? stateIn(look, shape.id) : 'discovered';
      c.fillStyle = STATE_CHANNELS[state];
      for (const part of inView(shape)) c.fill(pathOf(part));
    }
  });
}

/** Outlines on a region's map: how wide, px, and how strong. */
const OUTLINES = {
  around: [0.7, 0.3],
  undiscovered: [0.8, 0.55],
  spotted: [1.1, 0.8],
  discovered: [1.1, 0.8],
} as const;

/** Hatching over what is clipped, in the picture's own px. */
function hatch(c: Pen, color: string) {
  c.save();
  c.resetTransform();
  c.strokeStyle = color;
  c.globalAlpha = 0.8;
  c.lineWidth = 1.3;
  c.beginPath();
  const { width, height } = REGION_PICTURE;
  const rise = width * 0.78;
  for (let y = 0; y < height + rise; y += 6) {
    c.moveTo(0, y);
    c.lineTo(width, y - rise);
  }
  c.stroke();
  c.restore();
}

/**
 * A region's small map, in the globe's colours. Only its own countries show how far the player
 * is; the land around them is plain, or Russia would fill Asia's map with Europe's colour.
 */
export function paintRegion(c: Pen, land: GlobeLand, look: LandLook, flags: Flags, region: string) {
  const { width, height } = REGION_PICTURE;
  const [west, south, east, north] = REGION_BOXES[region];
  const across = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const scale = Math.min(width / ((east - west) * across), height / (north - south)) * 1.04;
  const [x, y] = [(west + east) / 2, -(south + north) / 2];
  c.resetTransform();
  c.fillStyle = look.sea;
  c.fillRect(0, 0, width, height);
  c.setTransform(
    scale * across,
    0,
    0,
    scale,
    width / 2 - x * scale * across,
    height / 2 - y * scale,
  );
  // As far as the picture goes: more than the box, as it keeps its shape.
  const [halfWide, halfHigh] = [width / 2 / scale / across, height / 2 / scale];
  const inView = ({ parts }: LandShape) =>
    parts.filter(
      (p) =>
        p.west < x + halfWide &&
        p.east > x - halfWide &&
        -p.north < y + halfHigh &&
        -p.south > y - halfHigh,
    );
  const shapes = [...land.shapes.values()].map((shape) => ({
    shape,
    parts: inView(shape),
    state: look.regionOf[shape.id] === region ? stateIn(look, shape.id) : ('around' as const),
  }));
  // The discovered last: their outlines are the strongest.
  for (const wanted of ['around', 'undiscovered', 'spotted', 'discovered'] as const) {
    const outlines = new Path2D();
    for (const { shape, parts, state } of shapes) {
      if (state !== wanted || parts.length === 0) continue;
      c.fillStyle =
        state === 'around'
          ? look.quiet
          : state === 'discovered'
            ? colorOf(look, shape.id)
            : look.ground;
      for (const part of parts) {
        c.fill(pathOf(part));
        outlines.addPath(pathOf(part));
      }
      const flag = look.flags && state === 'discovered' ? flags.get(shape.id) : undefined;
      if (flag) drawFlag(c, shape, flag, look);
    }
    if (wanted === 'spotted') {
      c.save();
      c.clip(outlines);
      hatch(c, look.pencil);
      c.restore();
    }
    c.strokeStyle = look.ink;
    const [line, opacity] = OUTLINES[wanted];
    c.lineWidth = line / scale;
    c.globalAlpha = opacity;
    c.stroke(outlines);
    c.globalAlpha = 1;
  }
}
