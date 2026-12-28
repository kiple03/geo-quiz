import type { WorldTopology } from '../../../data/types';
import { Sheet, type Box, type Mark, type NameLabel, type SheetColors } from './sheet';

/** Prints the globe's paper map away from the page (ADR 0077). */

export interface SheetJob {
  /** The world and the map's width, with the first job. */
  first?: { world: WorldTopology; width: number };
  /** With a first job, or for another theme: the whole map is printed. */
  whole?: { colors: SheetColors; labels: readonly NameLabel[] };
  marks: readonly Mark[];
}

export interface SheetPieces {
  width: number;
  pieces: { box: Box; image: ImageBitmap }[];
}

let sheet: Sheet | null = null;

self.onmessage = ({ data }: MessageEvent<SheetJob>) => {
  const { first, whole, marks } = data;
  if (first) sheet = new Sheet(first.world, first.width);
  if (!sheet) return;
  const { width, height } = sheet;
  const pieces = whole
    ? [
        {
          box: { x: 0, y: 0, width, height },
          image: sheet.print(whole.colors, whole.labels, marks),
        },
      ]
    : sheet.update(marks);
  for (const { image } of whole?.labels ?? []) image.close();
  self.postMessage({ width, pieces } satisfies SheetPieces, {
    transfer: pieces.map(({ image }) => image),
  });
};
