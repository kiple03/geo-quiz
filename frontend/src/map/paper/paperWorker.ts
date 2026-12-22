import { drawPaper, type PaperRequest } from './drawPaper';
import type { LandPath } from './land';

/** Draws the paper map away from the page (ADR 0048), which stays free to move the map. */

export interface PaperJob extends PaperRequest {
  id: number;
  landId: number;
  /** The land, the first time it is drawn. */
  land?: readonly LandPath[];
  /** Land that isn't needed any more. */
  forget?: number;
}

export interface PaperDone {
  id: number;
  under: ImageBitmap;
  over: ImageBitmap;
}

const lands = new Map<number, readonly LandPath[]>();

self.onmessage = ({ data }: MessageEvent<PaperJob>) => {
  const { id, landId, land, forget, ...request } = data;
  if (land) lands.set(landId, land);
  if (forget !== undefined) lands.delete(forget);
  const { under, over } = drawPaper(request, lands.get(landId) ?? []);
  const done: PaperDone = {
    id,
    under: under.transferToImageBitmap(),
    over: over.transferToImageBitmap(),
  };
  self.postMessage(done, { transfer: [done.under, done.over] });
};
