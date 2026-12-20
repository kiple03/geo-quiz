import { loadOnce } from '../ui/lazy';
import { fetchJson } from './load';
import type { DetailEntry, DetailIndex, DetailTopology } from './types';
import { parseDetail, parseDetailIndex } from './validate';

/**
 * The map's detail (ADR 0042): finer shapes, one file per country or piece, loaded when the
 * map is zoomed in. Each file is fetched once per visit; a failed one is tried again the
 * next time it is asked for.
 */
export interface DetailLoaders {
  index(): Promise<DetailIndex>;
  file(entry: DetailEntry): Promise<DetailTopology>;
}

const files = new Map<string, Promise<DetailTopology>>();

/** The real loaders: the static files next to the app. */
export const detailLoaders: DetailLoaders = {
  index: loadOnce(async () => parseDetailIndex(await fetchJson('detail/index.json'))),
  file(entry) {
    let promise = files.get(entry.file);
    if (!promise) {
      promise = fetchJson(`detail/${entry.file}`).then((data) => parseDetail(data, entry));
      promise.catch(() => files.delete(entry.file));
      files.set(entry.file, promise);
    }
    return promise;
  },
};
