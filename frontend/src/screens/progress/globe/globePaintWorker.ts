import type { WorldTopology } from '../../../data/types';
import { REGION_PICTURE } from '../regionPicture';
import { lineKinds, segmentsOf, type Segments } from './arcs';
import { toneFlag } from './flagPlaces';
import { globeLand, type GlobeLand } from './globeLand';
import { paintRegion, stateIn, type LandLook } from './paintLand';
import { colorPieces, softLand, statePieces } from './textures';

/** Paints what the player's globe is wrapped in, away from the page (ADR 0059). */

export interface PaintJob {
  id: number;
  /** The world, with the first job. */
  world?: WorldTopology;
  look: LandLook;
  /** How wide the colours' picture is, px; left out if they are the same as the last ones. */
  colorsWidth?: number;
  /** Flags not sent before, by id. */
  flags: readonly (readonly [string, ImageBitmap])[];
  regions: readonly string[];
}

/** The globe's pictures; those left out are the same as before. */
export interface GlobePictures {
  id: number;
  colors?: ImageBitmap[];
  states: ImageBitmap[];
  soft?: Uint8Array<ArrayBuffer>;
  lines?: Float32Array;
  kinds: Float32Array;
  /** The regions' small maps, by `Region.name`. */
  regions: Record<string, ImageBitmap>;
  /** The toned flags of small countries that were new, for their dots. */
  dotFlags: Record<string, ImageBitmap>;
}

let land: GlobeLand | null = null;
let segments: Segments | null = null;
const flags = new Map<string, OffscreenCanvas>();

/** Large enough for a dot on a fine screen. */
const DOT_FLAG = { width: 96, height: 72 };

function toned(flag: ImageBitmap): OffscreenCanvas {
  const canvas = new OffscreenCanvas(flag.width, flag.height);
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  // Under a flag that isn't a rectangle.
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(flag, 0, 0);
  flag.close();
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  toneFlag(image.data);
  c.putImageData(image, 0, 0);
  return canvas;
}

function picture(
  { width, height }: { width: number; height: number },
  draw: (c: OffscreenCanvasRenderingContext2D) => void,
) {
  const canvas = new OffscreenCanvas(width, height);
  draw(canvas.getContext('2d')!);
  return canvas.transferToImageBitmap();
}

self.onmessage = ({ data }: MessageEvent<PaintJob>) => {
  const { id, world, look, colorsWidth, regions } = data;
  let lines: Float32Array | undefined;
  let soft: GlobePictures['soft'];
  if (world) {
    land = globeLand(world);
    segments = segmentsOf(land);
    lines = segments.ends;
    // Where there is land, whatever its state.
    soft = softLand(land, look);
  }
  if (!land || !segments) return;
  const dotFlags: GlobePictures['dotFlags'] = {};
  for (const [country, flag] of data.flags) {
    const canvas = toned(flag);
    flags.set(country, canvas);
    if (land.shapes.get(country)?.small) {
      dotFlags[country] = picture(DOT_FLAG, (c) => {
        c.imageSmoothingQuality = 'high';
        c.drawImage(canvas, 0, 0, DOT_FLAG.width, DOT_FLAG.height);
      });
    }
  }
  const from = land;
  const isFound = (country: string) =>
    !(country in look.tints) || stateIn(look, country) !== 'undiscovered';
  const done: GlobePictures = {
    id,
    colors: colorsWidth ? colorPieces(from, look, flags, colorsWidth) : undefined,
    states: statePieces(from, look),
    soft,
    lines,
    kinds: lineKinds(segments.arc, from.owners, isFound),
    regions: Object.fromEntries(
      regions.map((region) => [
        region,
        picture(REGION_PICTURE, (c) => paintRegion(c, from, look, flags, region)),
      ]),
    ),
    dotFlags,
  };
  const pictures = [
    ...(done.colors ?? []),
    ...done.states,
    ...Object.values(done.regions),
    ...Object.values(dotFlags),
  ];
  const arrays = [soft, lines, done.kinds].flatMap((a) => (a ? [a.buffer as ArrayBuffer] : []));
  self.postMessage(done, { transfer: [...pictures, ...arrays] });
};
