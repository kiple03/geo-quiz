import type { LandPath } from './land';
import type { SheetArea } from './sheet';
import { blurred, clouds, distances, seaGlow } from './soften';

/** The paper map's colours, from the tokens in index.css, as the canvas takes them. */
export interface PaperColors {
  /** The sea on a globe (the flat maps' is their background). */
  globe: string;
  /** A globe's land and borders. */
  land: string;
  border: string;
  coast: string;
  seaGlow: string;
  landGlow: string;
  grid: string;
  stain: string;
  night: boolean;
}

/** How strong the look is (ADR 0048). */
const GLOW = 0.267;
export const PAPER_DAY = 0.5;
/** At night the grain is light on dark, and shows more. */
export const PAPER_NIGHT = 0.31;

/** The glow is worked out this much smaller than the screen. */
const SMALL = 1 / 4;
/** A map this many px per unit or less is a whole world on a laptop. */
const WORLD_PX = 1.15;

/** What to draw. It crosses to a worker (paperWorker.ts), so it is plain data. */
export interface PaperRequest {
  area: SheetArea;
  colors: PaperColors;
  /** Narrower glows on a small screen. */
  phone: boolean;
  /**
   * Once round the world, in map units (`MAP_WIDTH`; geometry.ts would come with d3); Infinity
   * for a map with edges.
   */
  around: number;
  /** The grid's lines, in map units: straight ones by their place, or all as path data. */
  grid: { x: readonly number[]; y: readonly number[] } | string;
}

export const canvasOf = (width: number, height: number) =>
  new OffscreenCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));

/** A picture of one colour, with `alphaAt` (0 to 1) of it at each pixel. */
export function tinted(
  width: number,
  height: number,
  color: string,
  alphaAt: (i: number) => number,
) {
  const canvas = canvasOf(width, height);
  const c = canvas.getContext('2d')!;
  const image = c.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < canvas.width * canvas.height; i++) {
    image.data[i * 4 + 3] = 255 * Math.max(0, Math.min(1, alphaAt(i)));
  }
  c.putImageData(image, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

const CLOUD_SIZE = 300;
export const GRAIN_SIZE = 320;
/** The clouds' tile on screen, px, when it isn't as wide as the world. */
const CLOUD_PX = 900;

interface Tiles {
  color: string;
  clouds: OffscreenCanvas;
  grain: OffscreenCanvas;
}
let tiles: Tiles | null = null;

/** The paper's stains and grain, made once per theme. */
export function paperTiles({ stain, night }: PaperColors): Tiles {
  if (tiles?.color === stain) return tiles;
  const noise = clouds(CLOUD_SIZE);
  const strength = (night ? 300 : 420) / 255;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  tiles = {
    color: stain,
    clouds: tinted(CLOUD_SIZE, CLOUD_SIZE, stain, (i) => (noise[i] - 0.46) * strength),
    grain: tinted(GRAIN_SIZE, GRAIN_SIZE, stain, () => (random() ** 3 * 75) / 255),
  };
  return tiles;
}

const paths = new WeakMap<LandPath, Record<'fill' | 'coast' | 'clip', Path2D | undefined>>();
function pathsOf(land: LandPath) {
  let made = paths.get(land);
  if (!made) {
    const fill = new Path2D(land.d);
    made = {
      fill,
      coast: land.coast === undefined ? fill : new Path2D(land.coast),
      clip: land.clip === undefined ? undefined : new Path2D(land.clip),
    };
    paths.set(land, made);
  }
  return made;
}

/**
 * Draws the two layers of the paper map for one piece of the map: `under` the land the grid,
 * the sea's glow and the coast (the land covers its inner half), and `over` it the land's own
 * glow and the paper.
 */
export function drawPaper(
  { area, colors, phone, around: worldWidth, grid }: PaperRequest,
  land: readonly LandPath[],
) {
  const { left, top, width, height, k, density } = area;
  const under = canvasOf(width * density, height * density);
  const over = canvasOf(width * density, height * density);
  const u = under.getContext('2d')!;
  const o = over.getContext('2d')!;
  const zoom = Math.max(1, k / WORLD_PX);
  const glowWidth = Math.min(30, 13 * Math.sqrt(zoom)) * (phone ? 0.7 : 1);

  // The glow of land just outside reaches in.
  const pad = 1.5 * glowWidth;
  const right = left + width / k;
  const bottom = top + height / k;
  const goesRound = Number.isFinite(worldWidth);
  const worlds: number[] = goesRound ? [] : [0];
  for (
    let world = Math.floor((left - pad / k) / worldWidth);
    goesRound && world <= Math.floor((right + pad / k) / worldWidth);
    world++
  )
    worlds.push(world);

  /** Runs `draw` for the land in view, on each copy of the map, in map units. */
  const eachLand = (
    c: OffscreenCanvasRenderingContext2D,
    scale: number,
    offset: number,
    draw: (fill: Path2D, coast: Path2D) => void,
  ) => {
    for (const world of worlds) {
      const from = world && world * worldWidth;
      const fills = new Path2D();
      const coasts = new Path2D();
      c.setTransform(
        k * scale,
        0,
        0,
        k * scale,
        ((from - left) * k + offset) * scale,
        (offset - top * k) * scale,
      );
      for (const piece of land) {
        if (piece.bounds) {
          const [[x0, y0], [x1, y1]] = piece.bounds;
          const room = pad / k;
          if (from + x1 < left - room || from + x0 > right + room) continue;
          if (y1 < top - room || y0 > bottom + room) continue;
        }
        const { fill, coast, clip } = pathsOf(piece);
        if (clip) {
          c.save();
          c.clip(clip, 'evenodd');
          draw(fill!, coast!);
          c.restore();
        } else {
          // Together, so no seam shows between neighbours.
          fills.addPath(fill!);
          coasts.addPath(coast!);
        }
      }
      draw(fills, coasts);
    }
  };

  // A small picture of the land, for both glows.
  const small = canvasOf((width + 2 * pad) * SMALL, (height + 2 * pad) * SMALL);
  const s = small.getContext('2d', { willReadFrequently: true })!;
  const alphas = () => {
    const { data } = s.getImageData(0, 0, small.width, small.height);
    return Float32Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3] / 255);
  };
  eachLand(s, SMALL, pad, (fill) => s.fill(fill));
  const sea = alphas().map((alpha) => 1 - alpha);
  // Half a pixel wider, so that islets smaller than a pixel count.
  s.lineWidth = 1 / (SMALL * k);
  eachLand(s, SMALL, pad, (fill) => s.stroke(fill));
  const fromLand = distances(
    alphas().map((alpha) => (alpha > 0.3 ? 1 : 0)),
    small.width,
    small.height,
  );
  const seaSide = tinted(small.width, small.height, colors.seaGlow, (i) =>
    seaGlow((fromLand[i] + 0.5) / (SMALL * glowWidth)),
  );
  const nearSea = blurred(sea, small.width, small.height, 0.315 * glowWidth * SMALL);
  const landSide = tinted(small.width, small.height, colors.landGlow, (i) => nearSea[i]);
  const drawGlow = (c: OffscreenCanvasRenderingContext2D, glow: OffscreenCanvas) => {
    c.imageSmoothingQuality = 'high';
    c.drawImage(glow, -pad, -pad, small.width / SMALL, small.height / SMALL);
  };
  const inPx = (c: OffscreenCanvasRenderingContext2D) =>
    c.setTransform(density, 0, 0, density, 0, 0);

  // Under the land.
  inPx(u);
  u.strokeStyle = colors.grid;
  u.globalAlpha = 0.25;
  u.lineWidth = 0.8;
  u.beginPath();
  if (typeof grid === 'string') {
    u.setTransform(k * density, 0, 0, k * density, -left * k * density, -top * k * density);
    u.lineWidth /= k;
    u.stroke(new Path2D(grid));
    inPx(u);
  } else {
    for (const y of grid.y) {
      u.moveTo(0, (y - top) * k);
      u.lineTo(width, (y - top) * k);
    }
    for (const world of worlds) {
      for (const x of grid.x) {
        const at = (world * worldWidth + x - left) * k;
        if (at < -1 || at > width + 1) continue;
        u.moveTo(at, 0);
        u.lineTo(at, height);
      }
    }
    u.stroke();
  }
  u.globalAlpha = 0.62 * GLOW;
  drawGlow(u, seaSide);

  u.globalAlpha = 1;
  u.strokeStyle = colors.coast;
  u.lineJoin = 'round';
  u.lineWidth = (k < 0.6 ? 1.2 : 1.8) / k;
  eachLand(u, density, 0, (_, coast) => u.stroke(coast));

  // Over it: the glow, only where there is land.
  eachLand(o, density, 0, (fill) => o.fill(fill));
  inPx(o);
  o.globalCompositeOperation = 'source-in';
  o.globalAlpha = 0.9 * GLOW;
  drawGlow(o, landSide);
  o.globalCompositeOperation = 'source-over';

  // The paper lies over all of it, and is fixed to the map: stains as large as the world, and
  // zoomed in smaller ones as well.
  const paper = colors.night ? PAPER_NIGHT : PAPER_DAY;
  const { clouds: stains, grain } = paperTiles(colors);
  const around = worldWidth * k;
  o.globalAlpha = 0.42 * paper;
  for (const world of goesRound ? worlds : []) {
    for (let y = (-top - 1250) * k; y < height; y += around) {
      const x = (world * worldWidth - left) * k;
      if (y + around > 0) o.drawImage(stains, x, y, around, around);
    }
  }
  /** Where the first tile that repeats every `px` begins, at or before the edge. */
  const start = (edge: number, px: number) => -(((edge * k) % px) + px) % px;
  if (zoom > 2 || !goesRound) {
    if (goesRound) o.globalAlpha *= 0.7;
    for (let x = start(left, CLOUD_PX); x < width; x += CLOUD_PX)
      for (let y = start(top, CLOUD_PX); y < height; y += CLOUD_PX)
        o.drawImage(stains, x, y, CLOUD_PX, CLOUD_PX);
  }
  o.globalAlpha = 0.85 * paper;
  const tile = GRAIN_SIZE / 2;
  o.translate(start(left, tile), start(top, tile));
  o.scale(0.5, 0.5);
  o.fillStyle = o.createPattern(grain, 'repeat')!;
  o.fillRect(0, 0, 2 * (width + tile), 2 * (height + tile));
  return { under, over };
}
