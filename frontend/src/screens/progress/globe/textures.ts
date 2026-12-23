import { blurred } from '../../../map/paper/soften';
import type { GlobeLand } from './globeLand';
import { paintColors, paintStates, type Flags, type LandLook } from './paintLand';

/** The globe's wrapping, painted piece by piece: a canvas of all of it is too large for phones. */

/** Rows in a piece. */
export const PIECE_ROWS = 512;
/** The states' picture: the coasts are drawn as lines over it, so it can be coarser. */
export const STATES_WIDTH = 4096;
/** The picture of how near the coast is, for the glows on both its sides. */
export const SOFT = { width: 1024, height: 512 } as const;
const SOFTNESS = 3.4;
/** Columns repeated at its sides, so the glow goes on across 180°. */
const WRAP = 12;

const canvasOf = (width: number, height: number) => new OffscreenCanvas(width, height);

function pieces(width: number, paint: (c: OffscreenCanvasRenderingContext2D, top: number) => void) {
  return Array.from({ length: width / 2 / PIECE_ROWS }, (_, i) => {
    const canvas = canvasOf(width, PIECE_ROWS);
    paint(canvas.getContext('2d')!, i * PIECE_ROWS);
    return canvas.transferToImageBitmap();
  });
}

export const colorPieces = (land: GlobeLand, look: LandLook, flags: Flags, width: number) =>
  pieces(width, (c, top) => paintColors(c, land, look, flags, { width, top, rows: PIECE_ROWS }));

export const statePieces = (land: GlobeLand, look: LandLook) =>
  pieces(STATES_WIDTH, (c, top) =>
    paintStates(c, land, look, { width: STATES_WIDTH, top, rows: PIECE_ROWS }),
  );

/** How much land there is round each place, 0 to 255. */
export function softLand(land: GlobeLand, look: LandLook): Uint8Array<ArrayBuffer> {
  const { width, height } = SOFT;
  const c = canvasOf(width, height).getContext('2d', { willReadFrequently: true })!;
  paintStates(c, land, look, { width, top: 0, rows: height });
  const { data } = c.getImageData(0, 0, width, height);
  const wide = width + 2 * WRAP;
  const isLand = new Float32Array(wide * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < wide; x++) {
      const from = (y * width + ((x - WRAP + width) % width)) * 4;
      isLand[y * wide + x] = Math.min(255, data[from] + data[from + 1] + data[from + 2]);
    }
  }
  const soft = blurred(isLand, wide, height, SOFTNESS);
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.round(soft[Math.floor(i / width) * wide + (i % width) + WRAP]);
  }
  return out;
}
