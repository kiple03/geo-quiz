import type { AccountApi } from '../data/account';
import { ApiError } from '../data/api';
import type { AreaResultsApi, SavedArea } from '../data/areaResults';
import { parseAreas } from '../data/areas';
import type { AreaLoaders } from '../data/areasData';
import type { City, LonLat } from '../data/cities';
import type { CityBest, CityResultsApi } from '../data/cityResults';
import type { AuthApi } from '../data/auth';
import {
  isBetterFill,
  type FillBest,
  type FillResultsApi,
  type SavedFill,
} from '../data/fillResults';
import type { LeaderboardsApi } from '../data/leaderboards';
import type { LetterResult, LetterResultsApi } from '../data/letterResults';
import type { LetterArt } from '../data/letters';
import { createGameData, type DatasetLoaders } from '../data/load';
import { TILE_OUTLINES, type Outlines } from '../data/outlines';
import {
  isBetterJourney,
  journeyBestFor,
  type JourneyBest,
  type OverlandResultsApi,
} from '../data/overlandResults';
import type { PlayersApi } from '../data/players';
import type { ProgressApi } from '../data/progress';
import type { BoardPlace, RoundsApi, SavedRound, SettingsBest } from '../data/rounds';
import type { StatisticsApi } from '../data/statistics';
import type { Country } from '../data/types';
import { parseWorld } from '../data/validate';

/**
 * Small, made-up test data: two countries (Alphaland in Europe, Betaland in Africa) and
 * one neutral-land shape.
 */

const baseCountry = {
  officialName: '',
  capitals: [],
  capitalPositions: [],
  subregion: '',
  unMember: true,
  independent: true,
  isCountry: true,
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
    capitalPositions: [[5, 5]],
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

/** Every country a square. */
export const fixtureOutlines: Outlines = new Map(
  [...fixtureCountries.map(({ id }) => id), ...TILE_OUTLINES].map((id) => [
    id,
    { width: 1000, height: 1000, d: 'M0 0h1000v1000h-1000z' },
  ]),
);

/** The land of each letter's globe: a square. */
export const fixtureLetterArt: LetterArt = new Map(
  ['A', 'B', 'K', 'Z'].map((letter) => [letter, 'M0 0h1000v1000h-1000z']),
);

/** Ten cities of each level in Alphaland, a degree apart. */
export const fixtureCities: City[] = (['easy', 'hard', 'extreme'] as const).flatMap((level, row) =>
  Array.from({ length: 10 }, (_, i) => ({
    name: `${level[0].toUpperCase()}ville ${i + 1}`,
    country: 'AAA',
    level,
    at: [0.5 + i * 0.9, 2 + row * 2] satisfies LonLat as LonLat,
    radius: 10,
  })),
);

/** The fixture data with every dataset loaded. */
export const fixtureGameData = createGameData(fixtureCountries, {
  world: fixtureWorld,
  outlines: fixtureOutlines,
});

/** Loaders that resolve with the fixture data, for `<GameDataProvider loaders>`. */
export const fixtureLoaders: DatasetLoaders = {
  countries: () => Promise.resolve(fixtureCountries),
  world: () => Promise.resolve(fixtureWorld),
  outlines: () => Promise.resolve(fixtureOutlines),
  tileOutlines: () => Promise.resolve(fixtureOutlines),
  letterArt: () => Promise.resolve(fixtureLetterArt),
  tileLetters: () => Promise.resolve(fixtureLetterArt),
  cities: () => Promise.resolve(fixtureCities),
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
    getAccount: () =>
      Promise.resolve({
        username: 'Ann',
        email: null,
        pendingEmail: null,
        createdAt: Date.parse('2026-10-12T09:00:00Z'),
        roundsSaved: 0,
      }),
    setEmail: () => Promise.resolve(),
    removeEmail: () => Promise.resolve(),
    changePassword: () => Promise.resolve(),
    requestPasswordReset: () => Promise.resolve(),
    resetPassword: () => Promise.resolve({ username: 'Ann' }),
    confirmEmail: () => Promise.resolve({ email: 'ann@example.org' }),
  };
}

/**
 * Saved-rounds calls for tests, for `renderApp(path, { rounds })`, behaving like the
 * server (ADR 0022) for one player alone: saving works (once per round id), and tells a
 * place on the round's board as if no one else were on it; `listMine` pages what was
 * saved, newest first, optionally one game's; `bests` picks the best per mode, method,
 * regions and territories setting. Override single calls to test errors.
 */
export function fakeRoundsApi(): RoundsApi {
  const saved: SavedRound[] = [];
  const placeOf = (round: SavedRound): BoardPlace | null => {
    if (!isOnABoard(round)) return null;
    const board = saved.filter(
      (other) =>
        isOnABoard(other) &&
        other.modeId === round.modeId &&
        other.method === round.method &&
        other.regions.join() === round.regions.join() &&
        other.territories === round.territories,
    );
    const best = board.reduce((a, b) => (isBetter(b, a) ? b : a));
    return { region: round.regions[0] ?? null, rank: 1, players: 1, thisRound: best === round };
  };
  return {
    save: (roundId, result) => {
      let round = saved.find((known) => known.id === roundId);
      if (!round) {
        round = {
          id: roundId,
          modeId: result.config.modeId,
          method: result.config.answerMethod,
          regions: [...result.config.regions].sort(),
          territories: result.config.territories,
          score: result.answers.filter((a) => a.answer === a.question.targetId).length,
          total: result.answers.length,
          startedAt: result.startedAt,
          finishedAt: result.finishedAt,
          durationMs: result.durationMs,
          savedAt: Date.now(),
        };
        saved.unshift(round);
      }
      return Promise.resolve({ round, place: placeOf(round), globe: null });
    },
    listMine: ({ before, modeId } = {}) => {
      const list = saved.filter((round) => modeId === undefined || round.modeId === modeId);
      const at = before === undefined ? -1 : list.findIndex((r) => r.id === before);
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
      const rounds = list.slice(start, start + FAKE_PAGE_SIZE);
      const more = list.length > start + FAKE_PAGE_SIZE;
      return Promise.resolve({ rounds, next: more ? rounds[rounds.length - 1].id : null });
    },
    bests: () => {
      const bests = new Map<string, SettingsBest>();
      // Oldest first, so a tie keeps the first round saved.
      for (const round of [...saved].reverse()) {
        const key = [round.modeId, round.method, round.territories, ...round.regions].join('|');
        const known = bests.get(key);
        bests.set(key, {
          modeId: round.modeId,
          method: round.method,
          regions: round.regions,
          territories: round.territories,
          played: (known?.played ?? 0) + 1,
          perfect: (known?.perfect ?? 0) + (round.score === round.total ? 1 : 0),
          best: known && !isBetter(round, known.best) ? known.best : round,
        });
      }
      return Promise.resolve([...bests.values()]);
    },
  };
}

/**
 * The player's globe for tests (ADR 0057), for `renderApp(path, { progress })`: nothing found
 * yet.
 */
export function fakeProgressApi(): ProgressApi {
  return {
    mine: () => Promise.resolve({ countries: new Map(), capitals: new Map(), flags: new Map() }),
  };
}

/** Players' pages for tests, for `renderApp(path, { players })`: there is no player. */
export function fakePlayersApi(): PlayersApi {
  return {
    player: () =>
      Promise.reject(new ApiError('There is no such player.', { status: 404, reachedApi: true })),
  };
}

/** The statistics for tests (ADR 0071): as for every player but the admin, there are none. */
export function fakeStatisticsApi(): StatisticsApi {
  return {
    read: () => Promise.reject(new ApiError('Not found.', { status: 404, reachedApi: true })),
  };
}

/** The server's page size. */
const FAKE_PAGE_SIZE = 20;

/** The server's rule for a round on a board: one region at most, 10 questions, 5 s. */
function isOnABoard(round: SavedRound): boolean {
  return round.regions.length <= 1 && round.total === 10 && round.durationMs >= 5000;
}

/** The server's order for bests: share right, then total, then time in tenths. */
function isBetter(a: SavedRound, b: SavedRound): boolean {
  const share = a.score * b.total - b.score * a.total;
  if (share !== 0) return share > 0;
  if (a.total !== b.total) return a.total > b.total;
  const tenths = (round: SavedRound) => Math.round(round.durationMs / 100);
  return tenths(a) < tenths(b);
}

/**
 * Leaderboard calls for tests, for `renderApp(path, { leaderboards })`: every board is
 * empty. Override `boards` or `board` to show entries or errors.
 */
export function fakeLeaderboardsApi(): LeaderboardsApi {
  return {
    boards: () => Promise.resolve([]),
    board: (modeId, method, region) =>
      Promise.resolve({ modeId, method, region, entries: [], you: null }),
    ranks: () => Promise.resolve([]),
    wouldRank: () => Promise.resolve(1),
  };
}

/**
 * Fill the map's calls for tests, for `renderApp(path, { fill })`: saving works and is kept,
 * bests follow what was saved, every board is empty and every game would be 1st.
 */
export function fakeFillResultsApi(): FillResultsApi {
  const saved: SavedFill[] = [];
  const bests = (): FillBest[] => {
    const groups = new Map<string, SavedFill[]>();
    for (const game of saved) {
      const key = `${game.region}|${game.hard}`;
      groups.set(key, [...(groups.get(key) ?? []), game]);
    }
    return [...groups.values()].map((games) => ({
      region: games[0].region,
      hard: games[0].hard,
      played: games.length,
      full: games.filter((game) => game.found === game.total).length,
      best: games.reduce((a, b) => (isBetterFill(b, a) ? b : a)),
    }));
  };
  return {
    save: (id, game) => {
      let result = saved.find((known) => known.id === id);
      if (!result) {
        result = {
          id,
          region: game.region,
          hard: game.hard,
          found: game.found.length,
          total: game.total,
          durationMs: game.durationMs,
          startedAt: game.startedAt,
          finishedAt: game.finishedAt,
          savedAt: Date.now(),
        };
        saved.unshift(result);
      }
      return Promise.resolve({ result, place: { rank: 1, players: 1 } });
    },
    listMine: () => Promise.resolve({ results: [...saved], next: null }),
    bests: () => Promise.resolve(bests()),
    board: () => Promise.resolve({ entries: [], you: null, players: 0 }),
    ranks: () => Promise.resolve([]),
    wouldRank: () => Promise.resolve(1),
  };
}

/** The real counties and states, read when a test opens them. */
export const fixtureAreaLoaders: AreaLoaders = {
  country: async (country) => {
    const file =
      country === 'no'
        ? await import('../../public/data/areas/no.json?raw')
        : await import('../../public/data/areas/us.json?raw');
    return parseAreas(JSON.parse(file.default));
  },
  // A picture, which no test needs.
  sketches: () => new Promise(() => undefined),
};

/**
 * The calls of "States and counties" for tests, for `renderApp(path, { areaResults })`: saving
 * works and is kept, bests follow, every board is empty and every round would be 1st.
 */
export function fakeAreaResultsApi(): AreaResultsApi {
  const saved: SavedArea[] = [];
  const keep = (result: SavedArea) => {
    const known = saved.find(({ id }) => id === result.id);
    if (!known) saved.unshift(result);
    return known ?? result;
  };
  return {
    saveFind: (id, country, round) =>
      Promise.resolve({
        result: keep({
          id,
          country,
          game: 'find',
          score: round.score,
          total: round.total,
          durationMs: round.durationMs,
          startedAt: round.startedAt,
          finishedAt: round.finishedAt,
          savedAt: Date.now(),
        }),
        place: { rank: 1, players: 1, thisRound: true },
      }),
    saveFill: (id, country, game) =>
      Promise.resolve(
        keep({
          id,
          country,
          game: 'fill',
          score: game.found.length,
          total: game.total,
          durationMs: game.durationMs,
          startedAt: game.startedAt,
          finishedAt: game.finishedAt,
          savedAt: Date.now(),
        }),
      ),
    listMine: () => Promise.resolve({ results: [...saved], next: null }),
    bests: () => {
      const groups = new Map<string, SavedArea[]>();
      for (const game of saved) {
        const key = `${game.country}|${game.game}`;
        groups.set(key, [...(groups.get(key) ?? []), game]);
      }
      return Promise.resolve(
        [...groups.values()].map((games) => ({
          country: games[0].country,
          game: games[0].game,
          played: games.length,
          full: games.filter(({ score, total }) => score === total).length,
          best: games.reduce((a, b) =>
            b.score > a.score || (b.score === a.score && b.durationMs < a.durationMs) ? b : a,
          ),
        })),
      );
    },
    board: () => Promise.resolve({ entries: [], you: null, players: 0 }),
    wouldRank: () => Promise.resolve(1),
    countMap: () => Promise.resolve(),
  };
}

/** Find the city's calls: every round saved is found whole at the first try, 100 km off, and kept. */
export function fakeCityResultsApi(): CityResultsApi {
  let bests: CityBest[] = [];
  return {
    bests: () => Promise.resolve(bests),
    save: ({ region, level, cities }) => {
      if (!bests.some((best) => best.region === region && best.level === level)) {
        const best = {
          region,
          level,
          found: cities.length,
          tries: 10,
          km: 100,
          savedAt: Date.now(),
        };
        bests = [...bests, best];
      }
      return Promise.resolve(bests);
    },
    countGame: () => Promise.resolve(),
  };
}

/** Overland's calls: every journey saved counts as a perfect one, and the best is kept. */
export function fakeOverlandResultsApi(): OverlandResultsApi {
  let bests: JourneyBest[] = [];
  return {
    bests: () => Promise.resolve(bests),
    save: ({ length, durationMs }) => {
      const best = { length, extra: 0, durationMs, savedAt: Date.now() };
      const before = journeyBestFor(bests, length);
      if (!before || isBetterJourney(best, before)) {
        bests = [...bests.filter((b) => b !== before), best];
      }
      return Promise.resolve(bests);
    },
    countGame: () => Promise.resolve(),
  };
}

/** The letters kept for as long as the test runs; one is collected when `total` are found. */
export function fakeLetterResultsApi(
  kept: readonly LetterResult[] = [],
  total: (letter: string) => number = () => 1,
): LetterResultsApi {
  const byLetter = new Map(kept.map((result) => [result.letter, result]));
  const all = () => Promise.resolve([...byLetter.values()]);
  return {
    mine: all,
    add: (found) => {
      for (const [letter, count] of Object.entries(found)) {
        const before = byLetter.get(letter);
        byLetter.set(letter, {
          letter,
          found: Math.max(count, before?.found ?? 0),
          collected: before?.collected === true || count >= total(letter),
        });
      }
      return all();
    },
    countGame: () => Promise.resolve(),
  };
}
