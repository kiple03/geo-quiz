import type { AccountApi } from '../data/account';
import { ApiError } from '../data/api';
import type { AuthApi } from '../data/auth';
import type { LeaderboardsApi } from '../data/leaderboards';
import { createGameData, type DatasetLoaders } from '../data/load';
import type { ModeBest, RoundsApi, SavedRound } from '../data/rounds';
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
    deleteAccount: () => Promise.resolve(),
  };
}

/**
 * Account calls for tests (ADR 0017), for `renderApp(path, { account })`: Ann's account
 * with no address, and every change works. Override single calls to test errors.
 */
export function fakeAccountApi(): AccountApi {
  return {
    getAccount: () => Promise.resolve({ username: 'Ann', email: null, pendingEmail: null }),
    setEmail: () => Promise.resolve(),
    removeEmail: () => Promise.resolve(),
    changePassword: () => Promise.resolve(),
    requestPasswordReset: () => Promise.resolve(),
    resetPassword: () => Promise.resolve({ username: 'Ann' }),
    confirmEmail: () => Promise.resolve({ email: 'ann@example.org' }),
  };
}

/**
 * Saved-rounds calls for tests, for `renderApp(path, { rounds })`: saving works (once
 * per round id, like the server), `listMine` pages what was saved, newest first, and
 * `bests` picks each mode's best like the server.
 * Override single calls to test errors.
 */
export function fakeRoundsApi(): RoundsApi {
  const saved: SavedRound[] = [];
  return {
    save: (roundId, result) => {
      const known = saved.find((round) => round.id === roundId);
      if (known) return Promise.resolve(known);
      const round: SavedRound = {
        id: roundId,
        modeId: result.config.modeId,
        regions: [...result.config.regions],
        score: result.answers.filter((a) => a.answer === a.question.targetId).length,
        total: result.answers.length,
        startedAt: result.startedAt,
        finishedAt: result.finishedAt,
        savedAt: Date.now(),
      };
      saved.unshift(round);
      return Promise.resolve(round);
    },
    listMine: (before) => {
      const at = before === undefined ? -1 : saved.findIndex((r) => r.id === before);
      if (before !== undefined && at === -1) {
        // Like the server: a cursor that isn't one of the player's rounds is a 400.
        return Promise.reject(
          new ApiError('Some fields are invalid.', {
            status: 400,
            reachedApi: true,
            fieldErrors: { before: 'is not one of your rounds' },
          }),
        );
      }
      const start = at + 1;
      const rounds = saved.slice(start, start + FAKE_PAGE_SIZE);
      const more = saved.length > start + FAKE_PAGE_SIZE;
      return Promise.resolve({ rounds, next: more ? rounds[rounds.length - 1].id : null });
    },
    bests: () => {
      const bests = new Map<string, ModeBest>();
      // Oldest first, so a tie keeps the first round saved.
      for (const round of [...saved].reverse()) {
        const known = bests.get(round.modeId);
        bests.set(round.modeId, {
          modeId: round.modeId,
          played: (known?.played ?? 0) + 1,
          best: known && !isBetter(round, known.best) ? known.best : round,
        });
      }
      return Promise.resolve([...bests.values()]);
    },
  };
}

/** The server's page size. */
const FAKE_PAGE_SIZE = 20;

/** The server's order for bests: share right, then total, then time. */
function isBetter(a: SavedRound, b: SavedRound): boolean {
  const share = a.score * b.total - b.score * a.total;
  if (share !== 0) return share > 0;
  if (a.total !== b.total) return a.total > b.total;
  return a.finishedAt - a.startedAt < b.finishedAt - b.startedAt;
}

/**
 * Leaderboard calls for tests, for `renderApp(path, { leaderboards })`: every board is
 * empty. Override `board` to show entries or errors.
 */
export function fakeLeaderboardsApi(): LeaderboardsApi {
  return {
    board: (modeId, region) => Promise.resolve({ modeId, region, entries: [], you: null }),
  };
}
