import type { AuthApi } from '../data/auth';
import { createGameData, type DatasetLoaders } from '../data/load';
import type { Country } from '../data/types';
import { parseWorld } from '../data/validate';

/**
 * Small, made-up test data: two countries (Alphaland in Europe, Betaland in Africa) and
 * one neutral-land shape.
 */

const baseCountry = {
  officialName: '',
  capitals: [],
  subregion: '',
  unMember: true,
  independent: true,
  area: 100_000,
} satisfies Partial<Country>;

export const fixtureCountries: Country[] = [
  {
    ...baseCountry,
    id: 'AAA',
    iso2: 'AA',
    name: 'Alphaland',
    region: 'Europe',
    capitals: ['Alpha City'],
    latlng: [5, 5],
  },
  {
    ...baseCountry,
    id: 'BBB',
    iso2: 'BB',
    name: 'Betaland',
    region: 'Africa',
    capitals: [],
    latlng: [5, 25],
  },
];

/** Three 10°×10° squares (clockwise, as d3-geo expects): AAA, BBB, and neutral NEU. */
const square = (lon: number): number[][] => [
  [lon, 0],
  [lon, 10],
  [lon + 10, 10],
  [lon + 10, 0],
  [lon, 0],
];

export const fixtureWorldJson = {
  type: 'Topology',
  arcs: [square(0), square(20), square(40)],
  objects: {
    world: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'Polygon', id: 'AAA', arcs: [[0]] },
        { type: 'Polygon', id: 'BBB', arcs: [[1]] },
        { type: 'Polygon', id: 'NEU', arcs: [[2]] },
      ],
    },
  },
};

export const fixtureWorld = parseWorld(fixtureWorldJson);

/** The fixture data with every dataset loaded. */
export const fixtureGameData = createGameData(fixtureCountries, { world: fixtureWorld });

/** Loaders that resolve with the fixture data, for `<GameDataProvider loaders>`. */
export const fixtureLoaders: DatasetLoaders = {
  countries: () => Promise.resolve(fixtureCountries),
  world: () => Promise.resolve(fixtureWorld),
};

/**
 * Account calls for tests, for `<AuthProvider api>`: nobody is logged in, and logging
 * in or registering works for any name. Override single calls to test errors.
 */
export function fakeAuthApi(): AuthApi {
  return {
    getSession: () => Promise.resolve(null),
    register: ({ username }) => Promise.resolve({ username }),
    login: ({ username }) => Promise.resolve({ username }),
    logout: () => Promise.resolve(),
  };
}
