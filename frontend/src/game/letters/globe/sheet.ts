import { arcsOf } from '../../../screens/progress/globe/arcs';
import {
  globeLand,
  type GlobeLand,
  type LandPart,
} from '../../../screens/progress/globe/globeLand';
import type { WorldTopology } from '../../../data/types';

/**
 * The flat paper map the printed globe is wrapped in (ADR 0077): the whole world, 360° wide and 180°
 * high, without borders, and on it the countries found. Runs in a worker.
 */

type Pen = OffscreenCanvasRenderingContext2D;

/** As CSS colours. It crosses to the worker, so it is plain data. */
export interface SheetColors {
  sea: string;
  land: string;
  coast: string;
  lettering: string;
  seaGlow: string;
  landGlow: string;
  red: string;
}

/** An ocean's name, drawn on the page, as a worker doesn't have its letters. */
export interface NameLabel {
  image: ImageBitmap;
  /** Its middle. */
  at: readonly [lon: number, lat: number];
}

/** A country on the globe. */
export interface Mark {
  id: string;
  /** Where its dot is, if it is small. */
  at: readonly [lon: number, lat: number];
  /** Its letter's colour; left out for one not found, after giving up: it is hatched in red. */
  ink?: string;
}

/** A part of the map, px. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The width the lines are measured for, px; a narrower map has thinner ones. */
const FULL_WIDTH = 4096;
/** The names' width on that map. */
export const LABEL_SIZE = { width: 900, height: 64 } as const;
const DOT = 17;
/** Room round a country for its outline and its dot, px of the full width. */
const MARGIN = 26;

const pathOf = (parts: readonly LandPart[]) => {
  const path = new Path2D();
  for (const { rings } of parts) {
    for (const ring of rings) {
      ring.forEach(([lon, lat], i) => (i ? path.lineTo(lon, -lat) : path.moveTo(lon, -lat)));
      path.closePath();
    }
  }
  return path;
};

/** The coasts alone, without the sides of the flat map where Antarctica is cut (ADR 0043). */
function coastOf({ arcs, owners }: ReturnType<typeof arcsOf>): Path2D {
  const path = new Path2D();
  arcs.forEach((arc, i) => {
    if (owners[i].length !== 1) return;
    let drawing = false;
    arc.forEach(([lon, lat], k) => {
      const before = arc[k - 1];
      const cut =
        lat < -89 ||
        (before !== undefined &&
          (before[1] < -89 ||
            (lat < -60 && Math.abs(lon - before[0]) < 0.01 && (lon > 191 || lon < -168))));
      if (cut || !drawing) path.moveTo(lon, -lat);
      else path.lineTo(lon, -lat);
      drawing = true;
    });
  });
  return path;
}

export class Sheet {
  readonly width: number;
  readonly height: number;
  private readonly land: GlobeLand;
  private readonly all: Path2D;
  private readonly coast: Path2D;
  /** The map with nobody found on it. */
  private blank: OffscreenCanvas | null = null;
  private readonly printed: OffscreenCanvas;
  private colors: SheetColors | null = null;
  private marks: readonly Mark[] = [];

  constructor(world: WorldTopology, width: number) {
    this.width = width;
    this.height = width / 2;
    this.land = globeLand(world);
    this.all = pathOf([...this.land.shapes.values()].flatMap(({ parts }) => parts));
    this.coast = coastOf(arcsOf(world));
    this.printed = new OffscreenCanvas(width, width / 2);
  }

  /** A px of the full width, in px here. */
  private get unit() {
    return this.width / FULL_WIDTH;
  }

  /** Draws in degrees, and again a turn west for land that goes on past 180°. */
  private inDegrees(c: Pen, draw: (degree: number) => void) {
    const scale = this.width / 360;
    for (const turn of [0, -360]) {
      c.save();
      c.setTransform(scale, 0, 0, scale, (180 + turn) * scale, 90 * scale);
      // What a px of the full width is in degrees.
      draw(this.unit / scale);
      c.restore();
    }
  }

  /** The whole map anew: another theme, or the first time. */
  print(colors: SheetColors, labels: readonly NameLabel[], marks: readonly Mark[]): ImageBitmap {
    this.colors = colors;
    this.blank = this.drawBlank(colors, labels);
    this.marks = marks;
    const c = this.printed.getContext('2d')!;
    c.drawImage(this.blank, 0, 0);
    this.drawMarks(c, marks);
    return this.piece({ x: 0, y: 0, width: this.width, height: this.height });
  }

  /** The parts that change with other countries on it. */
  update(marks: readonly Mark[]): { box: Box; image: ImageBitmap }[] {
    const key = ({ id, ink }: Mark) => `${id} ${ink}`;
    const [before, now] = [new Set(this.marks.map(key)), new Set(marks.map(key))];
    const changed = [
      ...this.marks.filter((mark) => !now.has(key(mark))),
      ...marks.filter((mark) => !before.has(key(mark))),
    ];
    this.marks = marks;
    if (!this.blank || changed.length === 0) return [];
    const c = this.printed.getContext('2d')!;
    const boxes = changed.flatMap((mark) => this.boxesOf(mark));
    c.save();
    c.beginPath();
    for (const { x, y, width, height } of boxes) c.rect(x, y, width, height);
    c.clip();
    c.drawImage(this.blank, 0, 0);
    this.drawMarks(c, marks);
    c.restore();
    return boxes.map((box) => ({ box, image: this.piece(box) }));
  }

  private piece({ x, y, width, height }: Box): ImageBitmap {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d')!.drawImage(this.printed, x, y, width, height, 0, 0, width, height);
    return canvas.transferToImageBitmap();
  }

  /** Where a country is on the map: in two parts, if it goes on past its side. */
  private boxesOf({ id, at: [lon, lat] }: Mark): Box[] {
    const parts = this.land.shapes.get(id)?.parts ?? [];
    const scale = this.width / 360;
    const room = MARGIN * this.unit;
    const wide = room / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const left = (Math.min(lon, ...parts.map((p) => p.west)) + 180) * scale - wide;
    const right = (Math.max(lon, ...parts.map((p) => p.east)) + 180) * scale + wide;
    const top = Math.max(
      0,
      Math.floor((90 - Math.max(lat, ...parts.map((p) => p.north))) * scale - room),
    );
    const bottom = Math.min(
      this.height,
      Math.ceil((90 - Math.min(lat, ...parts.map((p) => p.south))) * scale + room),
    );
    return [0, -this.width, this.width].flatMap((turn) => {
      const from = Math.max(0, Math.floor(left + turn));
      const to = Math.min(this.width, Math.ceil(right + turn));
      return to > from ? [{ x: from, y: top, width: to - from, height: bottom - top }] : [];
    });
  }

  private drawBlank(colors: SheetColors, labels: readonly NameLabel[]): OffscreenCanvas {
    const canvas = this.blank ?? new OffscreenCanvas(this.width, this.height);
    const c = canvas.getContext('2d')!;
    const { width, height, unit } = this;
    c.globalAlpha = 1;
    c.fillStyle = colors.sea;
    c.fillRect(0, 0, width, height);
    // The grid.
    c.strokeStyle = colors.lettering;
    c.globalAlpha = 0.3;
    c.lineWidth = 2.2 * unit;
    c.beginPath();
    for (let lon = 0; lon < 360; lon += 15) {
      c.moveTo((lon / 360) * width, height / 12);
      c.lineTo((lon / 360) * width, (height * 11) / 12);
    }
    for (let lat = 15; lat < 180; lat += 15) {
      c.moveTo(0, (lat / 180) * height);
      c.lineTo(width, (lat / 180) * height);
    }
    c.stroke();
    // The glow in the sea along the coast, the land, and its own glow.
    this.inDegrees(c, (px) => {
      c.lineJoin = 'round';
      c.strokeStyle = colors.seaGlow;
      c.globalAlpha = 0.085;
      for (let line = 66; line > 4; line -= 5) {
        c.lineWidth = line * px;
        c.stroke(this.coast);
      }
      c.globalAlpha = 1;
      c.fillStyle = colors.land;
      c.fill(this.all);
      // Over the seams between countries.
      c.strokeStyle = colors.land;
      c.lineWidth = 1.5 * px;
      c.stroke(this.all);
      c.clip(this.all);
      c.strokeStyle = colors.landGlow;
      c.globalAlpha = 0.07;
      for (let line = 52; line > 4; line -= 6) {
        c.lineWidth = line * px;
        c.stroke(this.coast);
      }
    });
    c.globalAlpha = 1;
    for (const { image, at } of labels) {
      const [lon, lat] = at;
      const across = (LABEL_SIZE.width * unit) / Math.cos((lat * Math.PI) / 180);
      const high = LABEL_SIZE.height * unit;
      const x = ((lon + 180) / 360) * width - across / 2;
      const y = ((90 - lat) / 180) * height - high / 2;
      for (const turn of [0, width, -width]) c.drawImage(image, x + turn, y, across, high);
    }
    this.drawCoast(c);
    return canvas;
  }

  private drawCoast(c: Pen) {
    this.inDegrees(c, (px) => {
      c.lineJoin = 'round';
      c.strokeStyle = this.colors!.coast;
      c.lineWidth = 4.2 * px;
      c.stroke(this.coast);
    });
  }

  private drawMarks(c: Pen, marks: readonly Mark[]) {
    const colors = this.colors!;
    const drawn = marks.map((mark) => {
      const shape = this.land.shapes.get(mark.id);
      return { ...mark, path: shape && pathOf(shape.parts), small: shape?.small ?? true };
    });
    this.inDegrees(c, (px) => {
      c.lineJoin = 'round';
      for (const { path, ink } of drawn) {
        if (!path) continue;
        if (!ink) {
          c.save();
          c.clip(path);
          c.strokeStyle = colors.red;
          c.lineWidth = 5 * px;
          c.beginPath();
          for (let x = -540; x < 540; x += 15 * px) {
            c.moveTo(x, 90);
            c.lineTo(x + 180, -90);
          }
          c.stroke();
          c.restore();
        } else {
          c.fillStyle = ink;
          c.globalAlpha = 0.86;
          c.fill(path);
          c.globalAlpha = 1;
        }
        c.strokeStyle = colors.coast;
        c.lineWidth = 2.6 * px;
        c.stroke(path);
      }
      for (const { small, ink, at } of drawn) {
        if (!small) continue;
        const [lon, lat] = at;
        const across = 1 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        c.beginPath();
        c.ellipse(lon, -lat, DOT * px * across, DOT * px, 0, 0, 2 * Math.PI);
        c.fillStyle = ink ?? colors.land;
        c.fill();
        c.strokeStyle = ink ? colors.land : colors.red;
        c.lineWidth = 6 * px;
        c.stroke();
      }
    });
    this.drawCoast(c);
  }
}
