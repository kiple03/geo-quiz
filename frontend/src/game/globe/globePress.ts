import type { WorldTopology } from '../../data/types';
import { canDrawPaper } from '../../map/paper/paperPress';
import type { GlobeDone, GlobeJob } from './globeWorker';

/**
 * The page's side of `globeWorker`: one worker for all globes, with the last world it was sent.
 * Not the paper map's worker: that may be drawing the flat map while the globe turns.
 */
let worker: Worker | null = null;
/** The worker couldn't be loaded, or a drawing failed: plain globes from then on. */
let failed = false;
let sent: WorldTopology | null = null;
let jobs = 0;
const waiting = new Map<number, (done: GlobeDone | null) => void>();

/** Whether globes can be printed here. */
export const canPrintGlobe = () => !failed && canDrawPaper();

function start(): Worker {
  const started = new Worker(new URL('./globeWorker.ts', import.meta.url), { type: 'module' });
  started.onmessage = ({ data }: MessageEvent<GlobeDone>) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  started.onerror = () => {
    failed = true;
    started.terminate();
    for (const answer of waiting.values()) answer(null);
    waiting.clear();
  };
  return started;
}

/** Draws the globe; null if that failed. */
export function printGlobe(
  world: WorldTopology,
  job: Omit<GlobeJob, 'id' | 'world'>,
): Promise<GlobeDone | null> {
  if (failed) return Promise.resolve(null);
  worker ??= start();
  const id = ++jobs;
  const message: GlobeJob = { ...job, id, world: sent === world ? undefined : world };
  sent = world;
  worker.postMessage(message);
  return new Promise((resolve) => waiting.set(id, resolve));
}
