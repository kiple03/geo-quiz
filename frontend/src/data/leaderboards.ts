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
 * A board: one mode and answer method, on the whole world or one region (ADR 0022). Rounds
 * with territories are on no board (ADR 0046).
 */
export interface Leaderboard {
  modeId: string;
  method: AnswerMethod;
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  /** The top of the board (20 at most), best first. */
  entries: LeaderboardEntry[];
  /** The logged-in player's own entry when they are on the board but not in `entries`. */
  you: LeaderboardEntry | null;
}

/** A world board on the first page (ADR 0063). */
export interface BoardSummary {
  modeId: string;
  method: AnswerMethod;
  /** How many players are on it. */
  players: number;
  /** The best three (or fewer), best first. */
  top: LeaderboardEntry[];
  /** The logged-in player's own entry when they are on the board but not in `top`. */
  you: LeaderboardEntry | null;
}

/** The logged-in player's rank on one of a game's boards (ADR 0063). */
export interface RegionRank {
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  rank: number;
}

/**
 * The leaderboard endpoint (ADR 0014, 0022, 0046). An interface so tests can pass their own (like
 * `RoundsApi`); the app uses `leaderboardsApi`. Public, but `ranks` needs a login. Rejects with an
 * `ApiError` (400 for an unknown mode or region).
 */
export interface LeaderboardsApi {
  /** Each world board somebody is on (ADR 0046), in no particular order. */
  boards(): Promise<BoardSummary[]>;
  /** The board for `modeId` answered by `method`, on `region` (null: the whole world). */
  board(modeId: string, method: AnswerMethod, region: string | null): Promise<Leaderboard>;
  /** The player's rank on the world's and each region's board they are on, however far down. */
  ranks(modeId: string, method: AnswerMethod): Promise<RegionRank[]>;
  /**
   * The rank a round that isn't saved would have on that board (ADR 0040); null if it was
   * too fast to be ranked.
   */
  wouldRank(
    modeId: string,
    method: AnswerMethod,
    region: string | null,
    round: { score: number; durationMs: number },
  ): Promise<number | null>;
}

export const leaderboardsApi: LeaderboardsApi = {
  async boards() {
    const body = await apiFetch('/leaderboards');
    if (typeof body !== 'object' || body === null || !('boards' in body)) throw unreachable(200);
    if (!Array.isArray(body.boards)) throw unreachable(200);
    return body.boards.map(parseSummary);
  },
  async board(modeId, method, region) {
    const params = boardParams(method, region);
    return parseLeaderboard(
      await apiFetch(`/leaderboards/${encodeURIComponent(modeId)}?${params.toString()}`),
    );
  },
  async ranks(modeId, method) {
    return parseRanks(
      await apiFetch(`/leaderboards/${encodeURIComponent(modeId)}/mine?method=${method}`),
    );
  },
  async wouldRank(modeId, method, region, { score, durationMs }) {
    const params = boardParams(method, region);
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

function boardParams(method: AnswerMethod, region: string | null) {
  const params = new URLSearchParams({ method });
  if (region !== null) params.set('region', region);
  return params;
}

/** A board from the API. Anything in another shape didn't come from the API. */
function parseLeaderboard(value: unknown): Leaderboard {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { modeId, method, region, entries, you } = value as Record<string, unknown>;
  if (
    typeof modeId !== 'string' ||
    !isAnswerMethod(method) ||
    (region !== null && typeof region !== 'string') ||
    !Array.isArray(entries)
  ) {
    throw unreachable(200);
  }
  return {
    modeId,
    method,
    region,
    entries: entries.map(parseEntry),
    you: you === null || you === undefined ? null : parseEntry(you),
  };
}

function parseSummary(value: unknown): BoardSummary {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { modeId, method, players, top, you } = value as Record<string, unknown>;
  if (
    typeof modeId !== 'string' ||
    !isAnswerMethod(method) ||
    typeof players !== 'number' ||
    !Array.isArray(top)
  ) {
    throw unreachable(200);
  }
  return {
    modeId,
    method,
    players,
    top: top.map(parseEntry),
    you: you === null || you === undefined ? null : parseEntry(you),
  };
}

/** The player's ranks from the API: the rounds' boards and Fill the map's answer alike. */
export function parseRanks(value: unknown): RegionRank[] {
  if (typeof value !== 'object' || value === null || !('ranks' in value)) throw unreachable(200);
  if (!Array.isArray(value.ranks)) throw unreachable(200);
  return value.ranks.map((item: unknown) => {
    if (typeof item !== 'object' || item === null) throw unreachable(200);
    const { region, rank } = item as Record<string, unknown>;
    if ((region !== null && typeof region !== 'string') || typeof rank !== 'number') {
      throw unreachable(200);
    }
    return { region, rank };
  });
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
