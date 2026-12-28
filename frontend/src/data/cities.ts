/**
 * The cities of "Find the city" (ADR 0078), from `public/data/cities.json`. Shared with
 * `data/cities.ts` (so imports need `.ts` extensions).
 */

/** How hard a city is, from the easiest. */
export const CITY_LEVELS = ['easy', 'hard', 'extreme'] as const;
export type CityLevel = (typeof CITY_LEVELS)[number];

/** Longitude, latitude. */
export type LonLat = [number, number];

export interface City {
  /** Also its id: no two have the same. */
  name: string;
  /** A `Country.id`. */
  country: string;
  level: CityLevel;
  /** Its middle. */
  at: LonLat;
  /** How large it is, km: inside a circle this wide you are in the city. */
  radius: number;
}

/** Checks the file and returns its cities; throws with what is wrong. */
export function parseCities(data: unknown): readonly City[] {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('The cities are invalid: expected a list');
  }
  const names = new Set<string>();
  for (const city of data as Partial<City>[]) {
    const { name, country, level, at, radius } = city;
    const valid =
      typeof name === 'string' &&
      !names.has(name) &&
      typeof country === 'string' &&
      CITY_LEVELS.some((l) => l === level) &&
      Array.isArray(at) &&
      at.length === 2 &&
      at.every(Number.isFinite) &&
      typeof radius === 'number' &&
      radius > 0;
    if (!valid) throw new Error(`The cities are invalid: ${JSON.stringify(city)}`);
    names.add(name);
  }
  return data as City[];
}
