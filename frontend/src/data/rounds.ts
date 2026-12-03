import type { RoundResult } from '../game/engine/types';
import { apiFetch, unreachable } from './api';

/**
 * A saved round as the API summarizes it (ADR 0012), with times as epoch milliseconds
 * like the rest of the frontend. `id` is the round id the client chose; `score` was
 * computed by the server.
 */
export interface SavedRound {
  id: string;
  modeId: string;
  regions: string[];
  score: number;
  total: number;
  /** Client clock. */
  startedAt: number;
  finishedAt: number;
  /** Server clock: the trusted time, and the order of `listMine()`. */
  savedAt: number;
}

/** A page of a player's rounds, newest saved first. */
export interface RoundsPage {
  rounds: SavedRound[];
  /** Pass to `listMine(next)` for the next page; null on the last page. */
  next: string | null;
}

/** A player's best round in one mode, and how many rounds they saved in it. */
export interface ModeBest {
  modeId: string;
  played: number;
  /**
   * Highest share right, then most questions, then shortest time, then first saved
   * (the server decides).
   */
  best: SavedRound;
}

/**
 * The saved-rounds endpoints (ADR 0012). An interface so tests can pass their own (like
 * `AuthApi`); the app uses `roundsApi`. Every call needs a login, and rejects with an
 * `ApiError` (401 when logged out).
 */
export interface RoundsApi {
  /**
   * Saves a finished round under `roundId` (a UUID made once per round). Saving the same
   * id again is safe: the server keeps the first one and returns it.
   */
  save(roundId: string, result: RoundResult): Promise<SavedRound>;
  /**
   * A page of the player's rounds (20 at most), newest saved first: the first page, or
   * the one after `before` (the previous page's `next`).
   */
  listMine(before?: string): Promise<RoundsPage>;
  /** The player's best round for each mode they played, in no particular order. */
  bests(): Promise<ModeBest[]>;
}

export const roundsApi: RoundsApi = {
  async save(roundId, result) {
    const body = await apiFetch('/rounds', {
      method: 'POST',
      body: toSaveRequest(roundId, result),
    });
    return parseSavedRound(body);
  },
  async listMine(before) {
    const query = before === undefined ? '' : `?before=${encodeURIComponent(before)}`;
    const body = await apiFetch(`/rounds/mine${query}`);
    if (typeof body === 'object' && body !== null && 'rounds' in body && 'next' in body) {
      const { rounds, next } = body;
      if (Array.isArray(rounds) && (next === null || typeof next === 'string')) {
        return { rounds: rounds.map(parseSavedRound), next };
      }
    }
    throw unreachable(200);
  },
  async bests() {
    const body = await apiFetch('/rounds/mine/bests');
    if (typeof body === 'object' && body !== null && 'bests' in body) {
      if (Array.isArray(body.bests)) return body.bests.map(parseModeBest);
    }
    throw unreachable(200);
  },
};

/**
 * The `POST /api/rounds` body for a result: ISO times, and no score or right/wrong,
 * which the server works out itself.
 */
export function toSaveRequest(roundId: string, result: RoundResult) {
  return {
    id: roundId,
    modeId: result.config.modeId,
    regions: [...result.config.regions],
    startedAt: iso(result.startedAt),
    finishedAt: iso(result.finishedAt),
    answers: result.answers.map(({ question, answer, answeredAt }) => ({
      targetId: question.targetId,
      answer,
      answeredAt: iso(answeredAt),
    })),
  };
}

const iso = (epochMs: number) => new Date(epochMs).toISOString();

/** A round summary from the API. Anything in another shape didn't come from the API. */
function parseSavedRound(value: unknown): SavedRound {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { id, modeId, regions, score, total, startedAt, finishedAt, savedAt } = value as Record<
    string,
    unknown
  >;
  const times = [startedAt, finishedAt, savedAt].map(epochMs);
  if (
    typeof id !== 'string' ||
    typeof modeId !== 'string' ||
    !Array.isArray(regions) ||
    !regions.every((region) => typeof region === 'string') ||
    typeof score !== 'number' ||
    typeof total !== 'number' ||
    times.some((time) => time === undefined)
  ) {
    throw unreachable(200);
  }
  const [started, finished, saved] = times as number[];
  return {
    id,
    modeId,
    regions: regions as string[],
    score,
    total,
    startedAt: started,
    finishedAt: finished,
    savedAt: saved,
  };
}

function parseModeBest(value: unknown): ModeBest {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { modeId, played, best } = value as Record<string, unknown>;
  if (typeof modeId !== 'string' || typeof played !== 'number') throw unreachable(200);
  return { modeId, played, best: parseSavedRound(best) };
}

/** An ISO-8601 string as epoch milliseconds, or undefined if it isn't one. */
function epochMs(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}
