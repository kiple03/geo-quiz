import type { AreaGame } from '../game/areas/areaGames';
import { apiFetch, unreachable } from './api';
import { AREA_COUNTRIES, type AreaCountry } from './areas';
import type { FillBoard, FillToSave } from './fillResults';
import { parseFillBoard, parseWouldRank } from './fillResults';
import type { RoundResult } from '../game/engine/types';

/** A saved game of "States and counties" (ADR 0069), times as epoch milliseconds. */
export interface SavedArea {
  id: string;
  country: AreaCountry;
  game: AreaGame;
  /** Right answers, or places found. */
  score: number;
  total: number;
  durationMs: number;
  startedAt: number;
  finishedAt: number;
  savedAt: number;
}

/** The player's best game for one country and game. */
export interface AreaBest {
  country: AreaCountry;
  game: AreaGame;
  played: number;
  /** Games with everything right, or the whole map. */
  full: number;
  best: SavedArea;
}

/** The player's place on a country's leaderboard after a round of finding (ADR 0075). */
export interface AreaPlace {
  rank: number;
  players: number;
  /** Whether the round just saved is the player's entry (else an earlier one is). */
  thisRound: boolean;
}

export interface AreaPage {
  results: SavedArea[];
  next: string | null;
}

/**
 * The endpoints of "States and counties". An interface so tests can pass their own; the app uses
 * `areaResultsApi`. All but `board` and `wouldRank` need a login; errors are `ApiError`s.
 */
export interface AreaResultsApi {
  /** Saves a round of finding; again with the same id saves nothing new. */
  saveFind(
    id: string,
    country: AreaCountry,
    round: RoundResult,
  ): Promise<{ result: SavedArea; place: AreaPlace | null }>;
  /** Saves a map, as `saveFind`. On no board. */
  saveFill(id: string, country: AreaCountry, game: FillToSave): Promise<SavedArea>;
  /** A page of the player's games, newest saved first. */
  listMine(options?: { before?: string }): Promise<AreaPage>;
  bests(): Promise<AreaBest[]>;
  /** The one leaderboard: finding, a list per country, with `found` the right answers. */
  board(country: AreaCountry): Promise<FillBoard>;
  /** The rank a round of finding that isn't saved would have; null if too fast. */
  wouldRank(
    country: AreaCountry,
    round: { score: number; durationMs: number },
  ): Promise<number | null>;
  /** Counts a map finished logged out (ADR 0070): nothing about it is sent but the country. */
  countMap(country: AreaCountry): Promise<void>;
}

const iso = (ms: number) => new Date(ms).toISOString();

export const areaResultsApi: AreaResultsApi = {
  async saveFind(id, country, round) {
    const body = await apiFetch('/area-results/find', {
      method: 'POST',
      body: {
        id,
        country,
        startedAt: iso(round.startedAt),
        finishedAt: iso(round.finishedAt),
        answers: round.answers.map(({ question, answer, askedAt, answeredAt }) => ({
          targetId: question.targetId,
          answer,
          askedAt: iso(askedAt),
          answeredAt: iso(answeredAt),
        })),
      },
    });
    const { result, place } = record(body);
    return { result: parseSaved(result), place: place === null ? null : parsePlace(place) };
  },
  async saveFill(id, country, game) {
    const body = await apiFetch('/area-results/fill', {
      method: 'POST',
      body: {
        id,
        country,
        startedAt: iso(game.startedAt),
        finishedAt: iso(game.finishedAt),
        durationMs: Math.round(game.durationMs),
        found: game.found.map((place) => ({ id: place.id, atMs: Math.round(place.atMs) })),
      },
    });
    return parseSaved(record(body).result);
  },
  async listMine({ before } = {}) {
    const query = before === undefined ? '' : `?before=${encodeURIComponent(before)}`;
    const { results, next } = record(await apiFetch(`/area-results/mine${query}`));
    if (!Array.isArray(results) || (next !== null && typeof next !== 'string')) {
      throw unreachable(200);
    }
    return { results: results.map(parseSaved), next };
  },
  async bests() {
    const { bests } = record(await apiFetch('/area-results/mine/bests'));
    if (!Array.isArray(bests)) throw unreachable(200);
    return bests.map(parseBest);
  },
  async board(country) {
    return parseFillBoard(await apiFetch(`/leaderboards/states-and-counties?country=${country}`));
  },
  async wouldRank(country, { score, durationMs }) {
    const params = new URLSearchParams({
      country,
      game: 'find',
      score: String(score),
      durationMs: String(Math.round(durationMs)),
    });
    return parseWouldRank(await apiFetch(`/leaderboards/states-and-counties/place?${params}`));
  },
  async countMap(country) {
    await apiFetch(`/leaderboards/states-and-counties/place?country=${country}&game=fill`);
  },
};

export const areaBestFor = (bests: readonly AreaBest[], country: AreaCountry, game: AreaGame) =>
  bests.find((best) => best.country === country && best.game === game);

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  return value as Record<string, unknown>;
}

const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : NaN);
const isCountry = (value: unknown): value is AreaCountry =>
  AREA_COUNTRIES.includes(value as AreaCountry);
const isGame = (value: unknown): value is AreaGame => value === 'find' || value === 'fill';

function parseSaved(value: unknown): SavedArea {
  const { id, country, game, score, total, durationMs, ...times } = record(value);
  const [startedAt, finishedAt, savedAt] = [times.startedAt, times.finishedAt, times.savedAt].map(
    time,
  );
  if (
    typeof id !== 'string' ||
    !isCountry(country) ||
    !isGame(game) ||
    typeof score !== 'number' ||
    typeof total !== 'number' ||
    typeof durationMs !== 'number' ||
    [startedAt, finishedAt, savedAt].some(Number.isNaN)
  ) {
    throw unreachable(200);
  }
  return { id, country, game, score, total, durationMs, startedAt, finishedAt, savedAt };
}

function parsePlace(value: unknown): AreaPlace {
  const { rank, players, thisRound } = record(value);
  if (typeof rank !== 'number' || typeof players !== 'number' || typeof thisRound !== 'boolean') {
    throw unreachable(200);
  }
  return { rank, players, thisRound };
}

function parseBest(value: unknown): AreaBest {
  const { country, game, played, full, best } = record(value);
  if (
    !isCountry(country) ||
    !isGame(game) ||
    typeof played !== 'number' ||
    typeof full !== 'number'
  ) {
    throw unreachable(200);
  }
  return { country, game, played, full, best: parseSaved(best) };
}
