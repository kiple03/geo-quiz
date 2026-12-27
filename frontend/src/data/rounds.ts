import {
  isAnswerMethod,
  type AnswerMethod,
  type AnswerRecord,
  type RoundResult,
} from '../game/engine/types';
import { apiFetch, unreachable } from './api';
import { parseGlobeChanges, type GlobeChanges } from './progress';

/**
 * A saved round as the API summarizes it (ADR 0012, 0022), with times as epoch
 * milliseconds like the rest of the frontend. `id` is the round id the client chose;
 * `score` was computed by the server.
 */
export interface SavedRound {
  id: string;
  modeId: string;
  method: AnswerMethod;
  /** `Country.region` values, sorted; empty for the whole world. */
  regions: string[];
  /** Whether the round also asked about territories (ADR 0027). */
  territories: boolean;
  score: number;
  total: number;
  /** Client clock. */
  startedAt: number;
  finishedAt: number;
  /**
   * The round's time (ADR 0026), worked out by the server from the answers: how long the
   * questions were asked, without the time answers showed.
   */
  durationMs: number;
  /** Server clock: the trusted time, and the order of `listMine()`. */
  savedAt: number;
}

/** A page of a player's rounds, newest saved first. */
export interface RoundsPage {
  rounds: SavedRound[];
  /** Pass to `listMine(next)` for the next page; null on the last page. */
  next: string | null;
}

/**
 * Where the player stands on the board a round they just saved could be on (ADR 0022):
 * "That puts you 4th on the Europe leaderboard".
 */
export interface BoardPlace {
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  /** Shared by players with the same score and time, as on the board. */
  rank: number;
  /** How many players are on the board, the player included. */
  players: number;
  /** Whether the round just saved is the player's entry (else an earlier one is). */
  thisRound: boolean;
}

/**
 * A saved round, its player's place on its board (null: the round is on none), and what it
 * changed on their globe (ADR 0057; null if the server didn't say).
 */
export interface SaveResult {
  round: SavedRound;
  place: BoardPlace | null;
  globe: GlobeChanges | null;
}

/**
 * A player's best round for one set of settings: a mode, an answer method, regions (ADR
 * 0022) and the territories setting (ADR 0027). Best as the boards rank: the highest score, then the shortest time in
 * tenths of a second, then the first saved (the server decides).
 */
export interface SettingsBest {
  modeId: string;
  method: AnswerMethod;
  /** Sorted; empty for the whole world. */
  regions: string[];
  territories: boolean;
  /** How many rounds the player saved with these settings. */
  played: number;
  /** How many of them were all right. */
  perfect: number;
  best: SavedRound;
}

/** A player's best round in one mode, whatever the settings, and their rounds in it. */
export interface ModeBest {
  modeId: string;
  played: number;
  /** Highest share right, then most questions, then shortest time, then first saved. */
  best: SavedRound;
}

/** A player's totals over all their saved rounds. */
export interface RoundTotals {
  rounds: number;
  /** Rounds with every answer right. */
  perfect: number;
}

/**
 * The saved-rounds endpoints (ADR 0012, 0013, 0022). An interface so tests can pass their
 * own (like `AuthApi`); the app uses `roundsApi`. Every call needs a login, and rejects
 * with an `ApiError` (401 when logged out).
 */
export interface RoundsApi {
  /**
   * Saves a finished round under `roundId` (a UUID made once per round), and tells the
   * player's place on its board. Saving the same id again is safe: the server keeps the
   * first one and returns it, with the place as it is now.
   */
  save(roundId: string, result: RoundResult): Promise<SaveResult>;
  /**
   * A page of the player's rounds (20 at most), newest saved first: the first page, or
   * the one after `before` (the previous page's `next`). With `modeId`, only that game's
   * rounds.
   */
  listMine(options?: { before?: string; modeId?: string }): Promise<RoundsPage>;
  /**
   * The player's best round for each mode, answer method, regions and territories
   * setting they played, ordered by mode id, method, regions and setting. `bestsPerMode` and `roundTotals` sum it up.
   */
  bests(): Promise<SettingsBest[]>;
}

export const roundsApi: RoundsApi = {
  async save(roundId, result) {
    const body = await apiFetch('/rounds', {
      method: 'POST',
      body: toSaveRequest(roundId, result),
    });
    if (typeof body !== 'object' || body === null || !('place' in body)) throw unreachable(200);
    return {
      round: parseSavedRound(body),
      place: body.place === null ? null : parsePlace(body.place),
      globe: 'globe' in body ? parseGlobeChanges(body.globe) : null,
    };
  },
  async listMine({ before, modeId } = {}) {
    const params = new URLSearchParams();
    if (modeId !== undefined) params.set('mode', modeId);
    if (before !== undefined) params.set('before', before);
    const query = params.toString() === '' ? '' : `?${params.toString()}`;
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
      if (Array.isArray(body.bests)) return body.bests.map(parseSettingsBest);
    }
    throw unreachable(200);
  },
};

/**
 * Each mode's best round over all its settings, with the number of rounds in it (ADR
 * 0013's rule: highest share right, then most questions, then shortest time, then first
 * saved), in no particular order.
 */
export function bestsPerMode(bests: readonly SettingsBest[]): ModeBest[] {
  const perMode = new Map<string, ModeBest>();
  for (const { modeId, played, best } of bests) {
    const known = perMode.get(modeId);
    perMode.set(modeId, {
      modeId,
      played: (known?.played ?? 0) + played,
      best: known && !isBetterOverall(best, known.best) ? known.best : best,
    });
  }
  return [...perMode.values()];
}

function isBetterOverall(a: SavedRound, b: SavedRound): boolean {
  const share = a.score * b.total - b.score * a.total;
  if (share !== 0) return share > 0;
  if (a.total !== b.total) return a.total > b.total;
  const time = a.durationMs - b.durationMs;
  if (time !== 0) return time < 0;
  return a.savedAt < b.savedAt;
}

/**
 * The best round among the bests `include` keeps (e.g. a home tile's: its modes, any
 * method, one region), by the rule of `bestsPerMode`; undefined if it keeps none.
 */
export function bestAmong(
  bests: readonly SettingsBest[],
  include: (best: SettingsBest) => boolean,
): SavedRound | undefined {
  let found: SavedRound | undefined;
  for (const entry of bests) {
    if (include(entry) && (!found || isBetterOverall(entry.best, found))) found = entry.best;
  }
  return found;
}

/** Rounds played and perfect rounds, from a player's bests. */
export function roundTotals(bests: readonly SettingsBest[]): RoundTotals {
  return {
    rounds: bests.reduce((sum, best) => sum + best.played, 0),
    perfect: bests.reduce((sum, best) => sum + best.perfect, 0),
  };
}

/**
 * The best for exactly these settings (a start screen's, or a finished round's for "New
 * best"), if the player has played them. `regions` in any order.
 */
export function bestFor(
  bests: readonly SettingsBest[],
  settings: {
    modeId: string;
    answerMethod: AnswerMethod;
    regions: readonly string[];
    territories: boolean;
  },
): SettingsBest | undefined {
  const regions = [...settings.regions].sort().join('\n');
  return bests.find(
    (best) =>
      best.modeId === settings.modeId &&
      best.method === settings.answerMethod &&
      best.regions.join('\n') === regions &&
      best.territories === settings.territories,
  );
}

/**
 * The `POST /api/rounds` body for a result: ISO times, and no score or right/wrong,
 * which the server works out itself. A typed answer that named no country ('') is sent
 * as null, with the text (ADR 0022).
 */
export function toSaveRequest(roundId: string, result: RoundResult) {
  const typing = result.config.answerMethod === 'type';
  return {
    id: roundId,
    modeId: result.config.modeId,
    method: result.config.answerMethod,
    regions: [...result.config.regions],
    territories: result.config.territories,
    startedAt: iso(result.startedAt),
    finishedAt: iso(result.finishedAt),
    answers: result.answers.map((answer) => toSaveAnswer(answer, typing)),
  };
}

/** One answer as the API takes it, also in the Daily voyage (ADR 0068). */
export const toSaveAnswer = (
  { question, answer, typed, askedAt, answeredAt }: AnswerRecord,
  typing: boolean,
) => ({
  targetId: question.targetId,
  answer: typing && answer === '' ? null : answer,
  ...(typing ? { typed: typed ?? '' } : {}),
  askedAt: iso(askedAt),
  answeredAt: iso(answeredAt),
});

const iso = (epochMs: number) => new Date(epochMs).toISOString();

/** A round summary from the API. Anything in another shape didn't come from the API. */
function parseSavedRound(value: unknown): SavedRound {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const {
    id,
    modeId,
    method,
    regions,
    territories,
    score,
    total,
    startedAt,
    finishedAt,
    durationMs,
    savedAt,
  } = value as Record<string, unknown>;
  const times = [startedAt, finishedAt, savedAt].map(epochMs);
  if (
    typeof id !== 'string' ||
    typeof modeId !== 'string' ||
    !isAnswerMethod(method) ||
    !Array.isArray(regions) ||
    !regions.every((region) => typeof region === 'string') ||
    typeof territories !== 'boolean' ||
    typeof score !== 'number' ||
    typeof total !== 'number' ||
    typeof durationMs !== 'number' ||
    times.some((time) => time === undefined)
  ) {
    throw unreachable(200);
  }
  const [started, finished, saved] = times as number[];
  return {
    id,
    modeId,
    method,
    regions: regions as string[],
    territories,
    score,
    total,
    startedAt: started,
    finishedAt: finished,
    durationMs,
    savedAt: saved,
  };
}

function parseSettingsBest(value: unknown): SettingsBest {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { played, perfect, best } = value as Record<string, unknown>;
  if (typeof played !== 'number' || typeof perfect !== 'number') throw unreachable(200);
  // The settings are the best round's own.
  const round = parseSavedRound(best);
  return {
    modeId: round.modeId,
    method: round.method,
    regions: round.regions,
    territories: round.territories,
    played,
    perfect,
    best: round,
  };
}

function parsePlace(value: unknown): BoardPlace {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const { region, rank, players, thisRound } = value as Record<string, unknown>;
  if (
    (region !== null && typeof region !== 'string') ||
    typeof rank !== 'number' ||
    typeof players !== 'number' ||
    typeof thisRound !== 'boolean'
  ) {
    throw unreachable(200);
  }
  return { region, rank, players, thisRound };
}

/** An ISO-8601 string as epoch milliseconds, or undefined if it isn't one. */
function epochMs(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}
