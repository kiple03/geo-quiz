import { isAnswerMethod, type AnswerMethod } from '../game/engine/types';
import { apiFetch, unreachable } from './api';

/** A player's place on a board: their best round on it (ADR 0014). */
export interface LeaderboardEntry {
  /** Shared by players with the same score and time. */
  rank: number;
  username: string;
  score: number;
  total: number;
  /** How long the round took (client clock), in milliseconds. */
  durationMs: number;
  /** Server clock, epoch milliseconds. */
  savedAt: number;
}

/**
 * A board: one mode and answer method, on the whole world or one region (ADR 0022), with
 * or without territories (ADR 0027).
 */
export interface Leaderboard {
  modeId: string;
  method: AnswerMethod;
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  territories: boolean;
  /** The top of the board (20 at most), best first. */
  entries: LeaderboardEntry[];
  /** The logged-in player's own entry when they are on the board but not in `entries`. */
  you: LeaderboardEntry | null;
}

/**
 * The leaderboard endpoint (ADR 0014, 0022, 0027). An interface so tests can pass their own (like
 * `RoundsApi`); the app uses `leaderboardsApi`. Public: no login needed. Rejects with an
 * `ApiError` (400 for an unknown mode or region).
 */
export interface LeaderboardsApi {
  /**
   * The board for `modeId` answered by `method`, on `region` (null: the whole world), with
   * or without territories.
   */
  board(
    modeId: string,
    method: AnswerMethod,
    region: string | null,
    territories: boolean,
  ): Promise<Leaderboard>;
  /**
   * The rank a round that isn't saved would have on that board (ADR 0040); null if it was
   * too fast to be ranked.
   */
  wouldRank(
    modeId: string,
    method: AnswerMethod,
    region: string | null,
    territories: boolean,
    round: { score: number; durationMs: number },
  ): Promise<number | null>;
}

export const leaderboardsApi: LeaderboardsApi = {
  async board(modeId, method, region, territories) {
    const params = boardParams(method, region, territories);
    return parseLeaderboard(
      await apiFetch(`/leaderboards/${encodeURIComponent(modeId)}?${params.toString()}`),
    );
  },
  async wouldRank(modeId, method, region, territories, { score, durationMs }) {
    const params = boardParams(method, region, territories);
    params.set('score', String(score));
    params.set('durationMs', String(Math.round(durationMs)));
    const body = await apiFetch(
      `/leaderboards/${encodeURIComponent(modeId)}/place?${params.toString()}`,
    );
    if (typeof body === 'object' && body !== null && 'rank' in body) {
      if (body.rank === null || typeof body.rank === 'number') return body.rank;
    }
    throw unreachable(200);
  },
};

function boardParams(method: AnswerMethod, region: string | null, territories: boolean) {
  const params = new URLSearchParams({ method, territories: String(territories) });
  if (region !== null) params.set('region', region);
  return params;
}

/** A board from the API. Anything in another shape didn't come from the API. */
function parseLeaderboard(value: unknown): Leaderboard {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { modeId, method, region, territories, entries, you } = value as Record<string, unknown>;
  if (
    typeof modeId !== 'string' ||
    !isAnswerMethod(method) ||
    (region !== null && typeof region !== 'string') ||
    typeof territories !== 'boolean' ||
    !Array.isArray(entries)
  ) {
    throw unreachable(200);
  }
  return {
    modeId,
    method,
    region,
    territories,
    entries: entries.map(parseEntry),
    you: you === null || you === undefined ? null : parseEntry(you),
  };
}

function parseEntry(value: unknown): LeaderboardEntry {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { rank, username, score, total, durationMs, savedAt } = value as Record<string, unknown>;
  const saved = typeof savedAt === 'string' ? Date.parse(savedAt) : NaN;
  if (
    typeof rank !== 'number' ||
    typeof username !== 'string' ||
    typeof score !== 'number' ||
    typeof total !== 'number' ||
    typeof durationMs !== 'number' ||
    Number.isNaN(saved)
  ) {
    throw unreachable(200);
  }
  return { rank, username, score, total, durationMs, savedAt: saved };
}
