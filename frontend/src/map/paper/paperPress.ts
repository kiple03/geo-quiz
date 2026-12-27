import { goesRound, toMapPoint, type MapGeometry } from '../geometry';
import type { PaperColors } from './drawPaper';
import type { LandPath } from './land';
import type { PaperDone, PaperJob } from './paperWorker';
import type { SheetArea } from './sheet';

/** The page's side of `paperWorker`: one worker for all maps, made for the first drawing. */

/** A worker that couldn't be loaded, or a drawing that failed: no more of them on this page. */
let failed = false;

/** Whether the browser can: not jsdom. Without it a map has just its own shapes. */
export const canDrawPaper = () =>
  !failed && typeof Worker === 'function' && typeof OffscreenCanvas === 'function';

const GRID_DEGREES = 15;
const steps = (from: number, to: number) =>
  Array.from({ length: (to - from) / GRID_DEGREES + 1 }, (_, i) => from + i * GRID_DEGREES);
const WORLD_GRID = {
  x: steps(-180, 165).map((lon) => toMapPoint([lon, 0])[0]),
  y: steps(-75, 75).map((lat) => toMapPoint([0, lat])[1]),
};

let worker: Worker | null = null;
let jobs = 0;
const waiting = new Map<number, (done: PaperDone | null) => void>();

/** The lands the worker has, the last used last; it keeps only a few. */
const known: { land: readonly LandPath[]; id: number }[] = [];
const MOST_LANDS = 3;

function start(): Worker {
  const started = new Worker(new URL('./paperWorker.ts', import.meta.url), { type: 'module' });
  started.onmessage = ({ data }: MessageEvent<PaperDone>) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  // The map does without. This can come before anyone waits (warmPaper), so it is kept.
  started.onerror = () => {
    failed = true;
    started.terminate();
    for (const answer of waiting.values()) answer(null);
    waiting.clear();
  };
  return started;
}

/** Has the worker ready before the first map is, which then shows sooner. */
export function warmPaper() {
  if (canDrawPaper()) worker ??= start();
}

/** Draws a piece of the paper map; null if that failed. */
export function printPaper(
  area: SheetArea,
  land: readonly LandPath[],
  colors: PaperColors,
  phone: boolean,
  map: Pick<MapGeometry, 'around' | 'grid'>,
): Promise<PaperDone | null> {
  if (failed) return Promise.resolve(null);
  worker ??= start();
  const id = ++jobs;
  const at = known.findIndex((one) => one.land === land);
  const kept = at < 0 ? { land, id } : known.splice(at, 1)[0];
  known.push(kept);
  const job: PaperJob = {
    id,
    landId: kept.id,
    land: at < 0 ? land : undefined,
    forget: known.length > MOST_LANDS ? known.shift()!.id : undefined,
    area,
    colors,
    phone,
    around: map.around,
    grid: map.grid ?? (goesRound(map) ? WORLD_GRID : { x: [], y: [] }),
  };
  worker.postMessage(job);
  return new Promise((resolve) => waiting.set(id, resolve));
}
