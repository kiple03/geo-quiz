import { geoDistance } from 'd3-geo';
import { useSyncExternalStore } from 'react';
import { CITY_LEVELS, type City, type CityLevel, type LonLat } from '../../data/cities';
import { EARTH_RADIUS_KM } from '../../map/geometry';
import { shuffle, type Rng } from '../engine/random';
import type { CityChoice } from './cityGames';
import type { CityRules } from './cityRound';

/** The rules of each level (ADR 0078), the player's own, and which cities a round asks. */

/** How far a city's edge may be. Keep the server's `CityLevel` in step. */
const LEVEL_KM: Readonly<Record<CityLevel, number>> = { easy: 300, hard: 200, extreme: 100 };

const levelRules = (level: CityLevel): CityRules => ({
  cities: level,
  km: LEVEL_KM[level],
  tries: 3,
  tells: 'direction',
  hint: true,
});
const RULES: Readonly<Record<CityLevel, CityRules>> = {
  easy: levelRules('easy'),
  hard: levelRules('hard'),
  extreme: levelRules('extreme'),
};

/** The marker's sizes in Custom, km. */
export const CUSTOM_KM = { min: 25, max: 1000, step: 25 } as const;
export const CUSTOM_TRIES = [1, 2, 3, 4, 5, 6] as const;

const KEY = 'geo-quiz.cityRules';
let custom: CityRules | undefined;
const listeners = new Set<() => void>();

/** Only what can be chosen: the storage may hold anything. */
function readCustom(): CityRules {
  let kept: Partial<Record<keyof CityRules, unknown>> = {};
  try {
    kept = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as typeof kept | null) ?? {};
  } catch {
    // None kept, or no storage.
  }
  const { cities, km, tries, tells, hint } = kept;
  const { min, max, step } = CUSTOM_KM;
  return {
    cities: CITY_LEVELS.find((level) => level === cities) ?? RULES.easy.cities,
    km: typeof km === 'number' && km >= min && km <= max && km % step === 0 ? km : RULES.easy.km,
    tries: CUSTOM_TRIES.find((n) => n === tries) ?? RULES.easy.tries,
    tells: tells === 'km' ? 'km' : 'direction',
    hint: hint !== false,
  };
}

const customRules = () => (custom ??= readCustom());

/** Changes the player's own rules, kept in the browser. */
export function setCustomRules(part: Partial<CityRules>) {
  custom = { ...customRules(), ...part };
  try {
    localStorage.setItem(KEY, JSON.stringify(custom));
  } catch {
    // No storage: they last as long as the page.
  }
  listeners.forEach((listener) => listener());
}

export const rulesOf = (choice: CityChoice): CityRules =>
  choice === 'custom' ? customRules() : RULES[choice];

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useCityRules = (choice: CityChoice): CityRules =>
  useSyncExternalStore(subscribe, () => rulesOf(choice));

export const kmBetween = (a: LonLat, b: LonLat) => geoDistance(a, b) * EARTH_RADIUS_KM;

/** How far a place is from the city's edge; 0 inside it. */
export const kmToCity = (from: LonLat, { at, radius }: Pick<City, 'at' | 'radius'>) =>
  Math.max(0, kmBetween(from, at) - radius);

export const CITIES_IN_ROUND = 10;
/** So many of a round's cities are from the level below. */
const FROM_BELOW = 3;
/** The most of one region in a round of the whole world, and of one country. */
const PER_REGION = 3;
const PER_COUNTRY = 2;

/** Asked since the page was loaded: they come again last. */
const asked = new Set<string>();

/** A round's cities, spread over the regions and countries as far as there are enough. */
export function pickCities(
  cities: readonly City[],
  regionOf: (city: City) => string | undefined,
  region: string | null,
  level: CityLevel,
  rng: Rng = Math.random,
): string[] {
  const picked: City[] = [];
  const has = (same: (city: City) => boolean) => picked.filter(same).length;
  const take = (from: CityLevel, until: number, spread: boolean) => {
    const pool = shuffle(
      cities.filter((c) => c.level === from && (region === null || regionOf(c) === region)),
      rng,
    ).sort((a, b) => Number(asked.has(a.name)) - Number(asked.has(b.name)));
    for (const city of pool) {
      if (picked.length >= until) return;
      if (picked.includes(city)) continue;
      const crowded =
        (region === null && has((c) => regionOf(c) === regionOf(city)) >= PER_REGION) ||
        has((c) => c.country === city.country) >= PER_COUNTRY;
      if (!spread || !crowded) picked.push(city);
    }
  };
  const below = CITY_LEVELS[CITY_LEVELS.indexOf(level) - 1];
  if (below) take(below, FROM_BELOW, true);
  take(level, CITIES_IN_ROUND, true);
  take(level, CITIES_IN_ROUND, false);
  for (const { name } of picked) asked.add(name);
  return shuffle(picked, rng).map(({ name }) => name);
}
