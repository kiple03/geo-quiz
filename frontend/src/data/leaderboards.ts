import { isAnswerMethod, type AnswerMethod } from '../game/engine/types';
import { apiFetch, unreachable } from './api';
import { parseFillEntry, type FillEntry } from './fillResults';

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

/** A board on the first page (ADR 0056): its top three, and the player's own rank. */
export interface BoardSummary {
  modeId: string;
  method: AnswerMethod;
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  /** How many players are on it. */
  players: number;
  /** The first three, best first; at least one. */
  top: LeaderboardEntry[];
  /** Null when logged out or not on it. */
  yourRank: number | null;
}

/** One of Fill the map's boards on the first page. */
export interface FillBoardSummary {
  region: string | null;
  hard: boolean;
  players: number;
  top: FillEntry[];
  yourRank: number | null;
}

/** The first page (ADR 0056): each board somebody is on, in no particular order. */
export interface Boards {
  boards: BoardSummary[];
  fillBoards: FillBoardSummary[];
  /**
   * The region the logged-in player last played; null for the whole world, when logged out,
   * or before their first game.
   */
  lastRegion: string | null;
}

/**
 * The leaderboard endpoint (ADR 0014, 0022, 0056). An interface so tests can pass their own (like
 * `RoundsApi`); the app uses `leaderboardsApi`. Public: no login needed. Rejects with an
 * `ApiError` (400 for an unknown mode or region).
 */
export interface LeaderboardsApi {
  /** The first page: every board somebody is on (ADR 0056). */
  boards(): Promise<Boards>;
  /** The board for `modeId` answered by `method`, on `region` (null: the whole world). */
  board(modeId: string, method: AnswerMethod, region: string | null): Promise<Leaderboard>;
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
    if (typeof body !== 'object' || body === null) throw unreachable(200);
    const { boards, fillBoards, lastRegion } = body as Record<string, unknown>;
    if (!Array.isArray(boards) || !Array.isArray(fillBoards) || !isRegion(lastRegion)) {
      throw unreachable(200);
    }
    return {
      boards: boards.map(parseSummary),
      fillBoards: fillBoards.map(parseFillSummary),
      lastRegion,
    };
  },
  async board(modeId, method, region) {
    const params = boardParams(method, region);
    return parseLeaderboard(
      await apiFetch(`/leaderboards/${encodeURIComponent(modeId)}?${params.toString()}`),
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

const isRegion = (value: unknown): value is string | null =>
  value === null || typeof value === 'string';

function parseSummary(value: unknown): BoardSummary {
  const { modeId, method, ...board } = (value ?? {}) as Record<string, unknown>;
  if (typeof modeId !== 'string' || !isAnswerMethod(method)) throw unreachable(200);
  return { modeId, method, ...parseSummaryBoard(board, parseEntry) };
}

function parseFillSummary(value: unknown): FillBoardSummary {
  const { hard, ...board } = (value ?? {}) as Record<string, unknown>;
  if (typeof hard !== 'boolean') throw unreachable(200);
  return { hard, ...parseSummaryBoard(board, parseFillEntry) };
}

/** What the two kinds of boards on the first page share. */
function parseSummaryBoard<Entry>(
  { region, players, top, yourRank }: Record<string, unknown>,
  parse: (entry: unknown) => Entry,
) {
  if (
    !isRegion(region) ||
    typeof players !== 'number' ||
    !Array.isArray(top) ||
    (yourRank !== null && typeof yourRank !== 'number')
  ) {
    throw unreachable(200);
  }
  return { region, players, top: top.map(parse), yourRank };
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
