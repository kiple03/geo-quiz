import { apiFetch, unreachable } from './api';

/** How often something happened on a day. */
export interface DayCount {
  /** Days since 1970, so days can be counted with; `dayOf` in `screens/statistics/periods.ts`. */
  day: number;
  /** "visit", "new-player", or "logged-in:" or "logged-out:" and the game's id. */
  what: string;
  count: number;
}

/** How much the site is used (ADR 0071), in days in Oslo. */
export interface Statistics {
  today: number;
  /** The first day anything is known of; null without any. */
  since: number | null;
  /** The first day visits were counted, null before that: what was before is unknown, not 0. */
  visitsSince: number | null;
  players: number;
  /** How many of them finished a game in the last 7 days. */
  activePlayers: number;
  /** A year back; what never happened on a day is left out. */
  counts: DayCount[];
}

/**
 * The admin's statistics (ADR 0071). An interface so tests can pass their own; the app uses
 * `statisticsApi`. Rejects with an `ApiError`: a 404 for every other player, as for an address
 * that doesn't exist, and a 401 logged out.
 */
export interface StatisticsApi {
  read(): Promise<Statistics>;
}

export const statisticsApi: StatisticsApi = {
  read: async () => parseStatistics(await apiFetch('/statistics')),
};

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(value: unknown): number {
  const ms = typeof value === 'string' ? Date.parse(`${value}T00:00Z`) : NaN;
  if (Number.isNaN(ms)) throw unreachable(200);
  return ms / DAY_MS;
}

function parseStatistics(value: unknown): Statistics {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { today, since, visitsSince, players, activePlayers, counts } = value as Record<
    string,
    unknown
  >;
  if (typeof players !== 'number' || typeof activePlayers !== 'number' || !Array.isArray(counts)) {
    throw unreachable(200);
  }
  return {
    today: parseDay(today),
    since: since === null ? null : parseDay(since),
    visitsSince: visitsSince === null ? null : parseDay(visitsSince),
    players,
    activePlayers,
    counts: counts.map((entry: Record<string, unknown>) => {
      const { day, what, count } = entry;
      if (typeof what !== 'string' || typeof count !== 'number') throw unreachable(200);
      return { day: parseDay(day), what, count };
    }),
  };
}
