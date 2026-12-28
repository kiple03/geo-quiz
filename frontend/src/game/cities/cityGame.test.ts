import { describe, expect, it } from 'vitest';
import { CITY_LEVELS, type City } from '../../data/cities';
import { seededRng } from '../engine/random';
import { CITY_CHOICES, citySearchFor, citySettingsFrom } from './cityGames';
import {
  answerAt,
  isAnswered,
  isBetterScore,
  isFound,
  isOver,
  newCityRound,
  nextCity,
  scoreOf,
  segmentsOf,
  withGuess,
  withHint,
} from './cityRound';
import { CITIES_IN_ROUND, kmBetween, kmToCity, pickCities, rulesOf } from './cityRules';

const settings = { region: null, choice: 'easy' } as const;
const guess = (km: number) => ({ at: [0, 0] as [number, number], km });

describe('the settings in the URL', () => {
  it('come back as they were', () => {
    for (const region of [null, 'Europe', 'Americas']) {
      for (const choice of CITY_CHOICES) {
        const search = new URLSearchParams(citySearchFor({ region, choice }));
        expect(citySettingsFrom(search)).toEqual({ region, choice });
      }
    }
    expect(citySearchFor(settings)).toBe('');
  });

  it('ignores what it does not know', () => {
    expect(citySettingsFrom(new URLSearchParams('region=moon&level=silly'))).toEqual(settings);
  });
});

describe('a round', () => {
  const start = newCityRound(settings, rulesOf('easy'), ['A', 'B']);

  it('finds a city within the level’s distance, and shows it after the last miss', () => {
    const missed = withGuess(start, guess(301));
    expect(isAnswered(missed, answerAt(missed, 0))).toBe(false);
    const found = withGuess(missed, guess(300));
    expect(isFound(found, answerAt(found, 0))).toBe(true);

    let lost = start;
    for (let i = 0; i < 3; i++) lost = withGuess(lost, guess(999));
    expect(isAnswered(lost, answerAt(lost, 0))).toBe(true);
    expect(segmentsOf(lost)).toEqual(['wrong', 'upcoming']);
    // No fourth try.
    expect(withGuess(lost, guess(1))).toBe(lost);
  });

  it('only goes on from an answered city', () => {
    expect(nextCity(withGuess(start, guess(999)))).toMatchObject({ index: 0 });
    const next = nextCity(withGuess(start, guess(10)));
    expect(next.index).toBe(1);
    expect(isOver(next)).toBe(false);
    expect(isOver(nextCity(withGuess(next, guess(10))))).toBe(true);
  });

  it('counts every try, and how far off the last guess was', () => {
    let round = withGuess(withHint(withGuess(start, guess(500.4))), guess(100.3));
    round = withGuess(nextCity(round), guess(0));
    expect(scoreOf(round)).toEqual({ found: 2, tries: 3, km: 100 });
    expect(answerAt(round, 0).hinted).toBe(true);
  });

  it('is better with more found, then with fewer tries, then with fewer km', () => {
    const score = { found: 8, tries: 15, km: 100 };
    expect(isBetterScore({ found: 9, tries: 30, km: 9000 }, score)).toBe(true);
    expect(isBetterScore({ ...score, tries: 14, km: 9000 }, score)).toBe(true);
    expect(isBetterScore({ ...score, tries: 16, km: 0 }, score)).toBe(false);
    expect(isBetterScore({ ...score, km: 99 }, score)).toBe(true);
    expect(isBetterScore(score, score)).toBe(false);
  });
});

it('measures over the globe, also across the date line', () => {
  expect(kmBetween([179, 0], [-179, 0])).toBeCloseTo(222.4, 0);
});

it('measures to the edge of a city, and nothing inside it', () => {
  const city = { at: [0, 0] as [number, number], radius: 30 };
  expect(kmToCity([1, 0], city)).toBeCloseTo(81.2, 0);
  expect(kmToCity([0.2, 0], city)).toBe(0);
});

describe('the cities of a round', () => {
  const REGIONS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
  const cities: City[] = CITY_LEVELS.flatMap((level) =>
    REGIONS.flatMap((region) =>
      Array.from({ length: 12 }, (_, i): City => ({
        name: `${region} ${level} ${i}`,
        country: `${region} ${i % 6}`,
        level,
        at: [0, 0],
        radius: 5,
      })),
    ),
  );
  const regionOf = ({ country }: City) => country.split(' ')[0];
  const pick = (region: string | null, level: City['level'], seed: number) =>
    pickCities(cities, regionOf, region, level, seededRng(seed)).map((name) =>
      cities.find((city) => city.name === name)!,
    );
  const most = (keys: readonly string[]) =>
    Math.max(...keys.map((key) => keys.filter((other) => other === key).length));

  it('are ten, spread over the regions and countries, three of them easier', () => {
    for (let seed = 0; seed < 20; seed++) {
      const round = pick(null, 'hard', seed);
      expect(new Set(round).size).toBe(CITIES_IN_ROUND);
      expect(most(round.map(regionOf))).toBeLessThanOrEqual(3);
      expect(most(round.map((city) => city.country))).toBeLessThanOrEqual(2);
      expect(round.filter((city) => city.level === 'easy')).toHaveLength(3);
      expect(round.filter((city) => city.level === 'extreme')).toHaveLength(0);
    }
  });

  it('are of the region chosen', () => {
    expect(new Set(pick('Oceania', 'extreme', 1).map(regionOf))).toEqual(new Set(['Oceania']));
  });

  it('are ten also where few countries have cities', () => {
    const crowded = cities.map((city) => ({ ...city, country: `${regionOf(city)} 0` }));
    expect(pickCities(crowded, regionOf, 'Asia', 'easy', seededRng(1))).toHaveLength(10);
  });
});
