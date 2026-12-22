import type { WorldTopology } from '../../data/types';
import type { PaperColors } from '../../map/paper/drawPaper';
import type { Centre } from '../start/globeDrawing';
import {
  drawGlobeCover,
  drawGlobePicture,
  globeLand,
  type GlobeBox,
  type GlobeLand,
} from './drawGlobe';

/** Draws the printed globe away from the page (ADR 0048), picture by picture as it turns. */

export interface GlobeJob {
  id: number;
  /** The world, with the first job. */
  world?: WorldTopology;
  centre: Centre;
  box: GlobeBox;
  colors: PaperColors;
  /** Also the paper and shade over it: for a new size or theme. */
  cover: boolean;
}

export interface GlobeDone {
  id: number;
  globe: ImageBitmap;
  cover?: ImageBitmap;
}

let land: GlobeLand | null = null;

self.onmessage = ({ data }: MessageEvent<GlobeJob>) => {
  if (data.world) land = globeLand(data.world);
  if (!land) return;
  const { id, centre, box, colors } = data;
  const done: GlobeDone = {
    id,
    globe: drawGlobePicture(land, centre, box, colors).transferToImageBitmap(),
    cover: data.cover ? drawGlobeCover(box, colors).transferToImageBitmap() : undefined,
  };
  self.postMessage(done, { transfer: [done.globe, ...(done.cover ? [done.cover] : [])] });
};
