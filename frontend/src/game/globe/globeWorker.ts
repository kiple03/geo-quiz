import type { WorldTopology } from '../../data/types';
import type { PaperColors } from '../../map/paper/drawPaper';
import type { Centre } from '../start/globeDrawing';
import { paintedLand, paintOn, type GlobePaint, type PaintedLand } from './paintGlobe';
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
  /** Countries in colours (ADR 0057), instead of plain land. */
  paint?: GlobePaint;
}

export interface GlobeDone {
  id: number;
  globe: ImageBitmap;
  cover?: ImageBitmap;
}

/** The world as each kind of globe draws it, worked out when it is first asked for. */
let world: WorldTopology | null = null;
let land: GlobeLand | null = null;
let painted: Partial<Record<'whole' | 'close', PaintedLand>> = {};

self.onmessage = ({ data }: MessageEvent<GlobeJob>) => {
  if (data.world) {
    world = data.world;
    land = null;
    painted = {};
  }
  if (!world) return;
  const { id, centre, box, colors, paint } = data;
  const done: GlobeDone = {
    id,
    globe: draw(world, { centre, box, colors, paint }).transferToImageBitmap(),
    cover: data.cover ? drawGlobeCover(box, colors).transferToImageBitmap() : undefined,
  };
  self.postMessage(done, { transfer: [done.globe, ...(done.cover ? [done.cover] : [])] });
};

function draw(
  from: WorldTopology,
  { centre, box, colors, paint }: Pick<GlobeJob, 'centre' | 'box' | 'colors' | 'paint'>,
) {
  if (!paint) {
    land ??= globeLand(from);
    return drawGlobePicture(land, centre, box, colors);
  }
  const detail = paint.close ? 'close' : 'whole';
  const map = (painted[detail] ??= paintedLand(from, detail));
  return drawGlobePicture(map, centre, box, colors, paintOn(map, centre, box, paint));
}
