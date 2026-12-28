import { useMemo } from 'react';
import type { GameData } from '../../data/load';
import { regionsFrame } from '../regions';

/** The round's region on the map: what it starts on, and its countries; the world has neither. */
export function useRegionOnMap(data: GameData, region: string | null) {
  return useMemo(
    () => ({
      frame: regionsFrame(region ? [region] : []),
      inPlay: region
        ? new Set(data.countries.filter((c) => c.region === region).map((c) => c.id))
        : undefined,
    }),
    [data.countries, region],
  );
}
