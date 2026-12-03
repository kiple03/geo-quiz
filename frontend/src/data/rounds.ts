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

/**
 * The saved-rounds endpoints (ADR 0012). An interface so tests can pass their own (like
 * `AuthApi`); the app uses `roundsApi`. Both calls need a login, and reject with an
 * `ApiError` (401 when logged out).
 */
export interface RoundsApi {
  /**
   * Saves a finished round under `roundId` (a UUID made once per round). Saving the same
   * id again is safe: the server keeps the first one and returns it.
   */
  save(roundId: string, result: RoundResult): Promise<SavedRound>;
  /** The player's last 50 rounds, newest saved first. */
  listMine(): Promise<SavedRound[]>;
}

export const roundsApi: RoundsApi = {
  async save(roundId, result) {
    const body = await apiFetch('/rounds', {
      method: 'POST',
      body: toSaveRequest(roundId, result),
    });
    return parseSavedRound(body);
  },
  async listMine() {
    const body = await apiFetch('/rounds/mine');
    if (typeof body === 'object' && body !== null && 'rounds' in body) {
      if (Array.isArray(body.rounds)) return body.rounds.map(parseSavedRound);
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

/** An ISO-8601 string as epoch milliseconds, or undefined if it isn't one. */
function epochMs(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}
