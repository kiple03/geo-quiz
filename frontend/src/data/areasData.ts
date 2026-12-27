import { createContext, useContext, useEffect, useState } from 'react';
import { asCountry, parseAreas, parseSketches, type AreaCountry, type Areas } from './areas';
import type { AreaSketches } from './areas';
import type { GameDataState } from './gameDataContext';
import { createGameData, fetchJson, type GameData } from './load';

/** Loads the files of "States and counties" (ADR 0069); tests pass their own. */
export interface AreaLoaders {
  country: (country: AreaCountry) => Promise<Areas>;
  sketches: () => Promise<AreaSketches>;
}

export const areaLoaders: AreaLoaders = {
  country: async (country) => parseAreas(await fetchJson(`areas/${country}.json`)),
  sketches: async () => parseSketches(await fetchJson('areas/sketches.json')),
};

export const AreaLoadersContext = createContext<AreaLoaders>(areaLoaders);

/** A country's places in the shape the games take: as countries, on their own map. */
export const areaGameData = (areas: Areas): GameData => ({
  ...createGameData(areas.places.map(asCountry), { world: areas.maps[0] }),
  areas,
});

/** What each loader has loaded; one that failed isn't kept, so it is tried again. */
const cache = new WeakMap<AreaLoaders, Map<string, Promise<unknown>>>();

function loadCached<T>(loaders: AreaLoaders, key: string, load: () => Promise<T>): Promise<T> {
  let loaded = cache.get(loaders);
  if (!loaded) cache.set(loaders, (loaded = new Map()));
  const known = loaded.get(key) as Promise<T> | undefined;
  if (known) return known;
  const loading = load();
  loaded.set(key, loading);
  loading.catch(() => loaded.delete(key));
  return loading;
}

/** The data of a game on this country's places, loaded on first use. */
export function useAreaData(country: AreaCountry): GameDataState {
  const loaders = useContext(AreaLoadersContext);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ country: AreaCountry; state: GameDataState } | null>(null);
  useEffect(() => {
    let current = true;
    const settle = (state: GameDataState) => current && setLoaded({ country, state });
    loadCached(loaders, country, async () => areaGameData(await loaders.country(country))).then(
      (data) => settle({ status: 'ready', data }),
      (error: unknown) =>
        settle({
          status: 'error',
          error: error instanceof Error ? error : new Error(String(error)),
          retry: () => {
            setLoaded(null);
            setAttempt((n) => n + 1);
          },
        }),
    );
    return () => {
      current = false;
    };
  }, [loaders, country, attempt]);
  return loaded?.country === country ? loaded.state : { status: 'loading' };
}

/** The countries' sketches; null until they are there (a picture, so nothing waits for it). */
export function useSketches(): AreaSketches | null {
  const loaders = useContext(AreaLoadersContext);
  const [sketches, setSketches] = useState<AreaSketches | null>(null);
  useEffect(() => {
    let current = true;
    loadCached(loaders, 'sketches', loaders.sketches).then(
      (loaded) => current && setSketches(loaded),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [loaders]);
  return sketches;
}
