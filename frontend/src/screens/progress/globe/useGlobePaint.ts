import { useCallback, useEffect, useRef, useState } from 'react';
import type { GlobeMap, GlobeGame } from '../../../data/progress';
import { hasFlagImage } from '../../../data/flags';
import type { Country, WorldTopology } from '../../../data/types';
import { REGIONS } from '../../../game/regions';
import { useNight } from '../../../map/paper/paperColors';
import type { GlobePictures, PaintJob } from './globePaintWorker';
import { globeLand } from './globeLand';
import { landLook, readGlobeColors, type GlobeColors } from './landLook';
import { loadFlags } from './loadFlags';
import { paintRegion, type LandLook } from './paintLand';
import { canDrawGlobe, colorsWidth, giveUpDrawing } from './renderer';
import { REGION_PICTURE } from '../regionPicture';

/** What a globe shows: how it looks, and the pictures for it (none where it is drawn plainly). */
export interface GlobePaint {
  colors: GlobeColors;
  look: LandLook;
  pictures: GlobePictures | null;
  dotFlags: ReadonlyMap<string, ImageBitmap>;
}

interface PaintOptions {
  world: WorldTopology;
  countries: readonly Country[];
  map: GlobeMap;
  game: GlobeGame;
}

/**
 * Has the globe's pictures painted by a worker (ADR 0059), again for another game or theme; until
 * they are there the last ones stay. `paint` is null until the first are. `repaint` asks for all
 * of them again, and `usePlain` for none: the globe is then drawn without WebGL.
 */
export function useGlobePaint({ world, countries, map, game }: PaintOptions) {
  const night = useNight();
  const [plain, setPlain] = useState(() => !canDrawGlobe());
  const [attempt, setAttempt] = useState(0);
  const [paint, setPaint] = useState<GlobePaint | null>(null);
  const [regions, setRegions] = useState<Record<string, CanvasImageSource>>({});
  const worker = useRef<{ paint: (job: Omit<PaintJob, 'id'>) => Promise<GlobePictures> } | null>(
    null,
  );
  const sent = useRef({ world: false, flags: new Set<string>(), colors: '' });
  /** What only the first pictures have, until it is shown. */
  const firstParts = useRef<Pick<GlobePictures, 'lines' | 'soft'> | null>(null);
  const dotFlags = useRef(new Map<string, ImageBitmap>());

  const usePlain = useCallback(() => {
    giveUpDrawing();
    setPlain(true);
  }, []);
  const repaint = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (plain) return;
    const started = new Worker(new URL('./globePaintWorker.ts', import.meta.url), {
      type: 'module',
    });
    const waiting = new Map<number, (done: GlobePictures) => void>();
    let jobs = 0;
    started.onmessage = ({ data }: MessageEvent<GlobePictures>) => {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    };
    started.onerror = usePlain;
    sent.current = { world: false, flags: new Set(), colors: '' };
    worker.current = {
      paint: (job) => {
        const id = ++jobs;
        started.postMessage({ ...job, id } satisfies PaintJob, {
          transfer: job.flags.map(([, flag]) => flag),
        });
        return new Promise((resolve) => waiting.set(id, resolve));
      },
    };
    return () => {
      started.terminate();
      worker.current = null;
    };
  }, [plain, world, attempt, usePlain]);

  useEffect(() => {
    let wanted = true;
    const colors = readGlobeColors(document.body, night);
    const look = landLook(colors, countries, map, game);
    const names = REGIONS.map((region) => region.name);
    const painter = worker.current;
    if (plain || !painter) {
      // Without flags: nothing here can wait for them.
      const plainLook = { ...look, flags: false };
      setPaint({ colors, look: plainLook, pictures: null, dotFlags: new Map() });
      setRegions(plainRegions(world, plainLook, names));
      return;
    }
    const run = async () => {
      const found = look.flags ? [...map].filter(([, s]) => s === 'discovered') : [];
      const flagIds = found.map(([id]) => id).filter(hasFlagImage);
      const flags = await loadFlags(
        flagIds.filter((id) => !sent.current.flags.has(id)),
        () => wanted,
      );
      if (!wanted) {
        for (const [, flag] of flags) flag.close();
        return;
      }
      for (const [id] of flags) sent.current.flags.add(id);
      // Of the last pictures shown: ones that came too late were never used.
      const key = `${night} ${flagIds.join()}`;
      const first = !sent.current.world;
      sent.current.world = true;
      const pictures = await painter.paint({
        world: first ? world : undefined,
        look,
        colorsWidth: sent.current.colors === key ? undefined : colorsWidth(),
        flags,
        regions: names,
      });
      for (const [id, flag] of Object.entries(pictures.dotFlags)) dotFlags.current.set(id, flag);
      if (pictures.lines) firstParts.current = { lines: pictures.lines, soft: pictures.soft };
      if (!wanted) {
        // They are large: a few of them left behind can cost a phone its tab.
        const unused = [pictures.colors ?? [], pictures.states, Object.values(pictures.regions)];
        for (const picture of unused.flat()) picture.close();
        return;
      }
      sent.current.colors = key;
      // From the first pictures, even if those came too late to be shown.
      setPaint({
        colors,
        look,
        pictures: { ...pictures, ...firstParts.current },
        dotFlags: dotFlags.current,
      });
      firstParts.current = null;
      setRegions(pictures.regions);
    };
    void run();
    return () => {
      wanted = false;
    };
  }, [plain, attempt, world, countries, map, game, night]);

  return { paint, regions, plain, usePlain, repaint, attempt };
}

function plainRegions(world: WorldTopology, look: LandLook, names: readonly string[]) {
  const land = globeLand(world);
  return Object.fromEntries(
    names.flatMap((name) => {
      const canvas = document.createElement('canvas');
      Object.assign(canvas, REGION_PICTURE);
      const c = canvas.getContext('2d');
      if (!c) return [];
      paintRegion(c, land, look, new Map(), name);
      return [[name, canvas] as const];
    }),
  );
}
