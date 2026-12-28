import { apiFetch, unreachable } from './api';
import { CITY_LEVELS, type CityLevel, type LonLat } from './cities';

/** The player's best round of Find the city in a region, on a level (ADR 0078). */
export interface CityBest {
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  level: CityLevel;
  found: number;
  /** The guesses made, all cities together. */
  tries: number;
  /** How far off the last guess for each city was, added up. */
  km: number;
  savedAt: number;
}

/** A finished round to save. The server works out the score. */
export interface CityRoundToSave {
  region: string | null;
  level: CityLevel;
  cities: readonly { name: string; guesses: readonly LonLat[] }[];
}

/**
 * The endpoints of Find the city. An interface so tests can pass their own; the app uses
 * `cityResultsApi`. Errors are `ApiError`s.
 */
export interface CityResultsApi {
  bests(): Promise<CityBest[]>;
  /** Keeps the round if it is the player's best; the same again changes nothing. */
  save(round: CityRoundToSave): Promise<CityBest[]>;
  /** Counts a finished round for the statistics (ADR 0070): nothing about it. */
  countGame(): Promise<void>;
}

export const cityResultsApi: CityResultsApi = {
  bests: async () => parse(await apiFetch('/cities/mine')),
  save: async ({ region, level, cities }) =>
    parse(
      await apiFetch('/cities/mine', {
        method: 'POST',
        body: {
          region,
          level,
          cities: cities.map(({ name, guesses }) => ({
            name,
            guesses: guesses.map(([lon, lat]) => ({ lon, lat })),
          })),
        },
      }),
    ),
  async countGame() {
    await apiFetch('/cities/games', { method: 'POST' });
  },
};

/** The one to show of several: the most found, on the hardest level, in the fewest tries and km. */
export const topCityBest = (bests: readonly CityBest[]) =>
  bests.reduce<CityBest | undefined>((a, b) => {
    if (!a) return b;
    const harder = CITY_LEVELS.indexOf(b.level) - CITY_LEVELS.indexOf(a.level);
    return (b.found - a.found || harder || a.tries - b.tries || a.km - b.km) > 0 ? b : a;
  }, undefined);

/** The best with these settings, if the player has one. */
export const cityBestFor = (bests: readonly CityBest[], region: string | null, level: string) =>
  bests.find((best) => best.region === region && best.level === level);

function parse(value: unknown): CityBest[] {
  const bests = (value as { bests?: unknown } | null)?.bests;
  if (!Array.isArray(bests)) throw unreachable(200);
  return (bests as (Partial<Record<keyof CityBest, unknown>> | null)[]).map((entry) => {
    const { region, level, found, tries, km, savedAt } = entry ?? {};
    const known = CITY_LEVELS.find((l) => l === level);
    const saved = typeof savedAt === 'string' ? Date.parse(savedAt) : NaN;
    if (
      (region !== null && typeof region !== 'string') ||
      !known ||
      typeof found !== 'number' ||
      typeof tries !== 'number' ||
      typeof km !== 'number' ||
      Number.isNaN(saved)
    ) {
      throw unreachable(200);
    }
    return { region, level: known, found, tries, km, savedAt: saved };
  });
}
