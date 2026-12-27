import { apiFetch, unreachable } from './api';
import { parseRanks, type RegionRank } from './leaderboards';

/**
 * A saved game of Fill the map (ADR 0047), with times as epoch milliseconds like the rest of
 * the frontend. `id` is the id the client chose.
 */
export interface SavedFill {
  id: string;
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  hard: boolean;
  found: number;
  total: number;
  /** Playing time, time away left out. */
  durationMs: number;
  startedAt: number;
  finishedAt: number;
  /** Server clock: the order of `listMine()`. */
  savedAt: number;
}

/** A game to save: the countries found, in order, each with when (ms of playing time). */
export interface FillToSave {
  region: string | null;
  hard: boolean;
  /** Countries in the area; not sent, the server works it out. */
  total: number;
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  found: readonly { id: string; atMs: number }[];
}

/** The player's place on a board. */
export interface FillPlace {
  /** Shared by players with as many countries in the same tenths of a second. */
  rank: number;
  players: number;
}

/** The player's best game for one region and hard setting. */
export interface FillBest {
  region: string | null;
  hard: boolean;
  played: number;
  /** Games that filled the whole map. */
  full: number;
  best: SavedFill;
}

export interface FillPage {
  results: SavedFill[];
  next: string | null;
}

/** Which board (ADR 0054): a region, or null for the whole world, on the normal or hard map. */
export interface FillBoardSettings {
  region: string | null;
  hard: boolean;
}

export interface FillEntry {
  rank: number;
  username: string;
  found: number;
  total: number;
  durationMs: number;
  savedAt: number;
}

/** A board: each player's best game with its settings. */
export interface FillBoard {
  /** The top 20, best first. */
  entries: FillEntry[];
  /** The logged-in player's entry when they are on the board but not in `entries`. */
  you: FillEntry | null;
  players: number;
}

/**
 * Fill the map's endpoints (ADR 0047). An interface so tests can pass their own; the app uses
 * `fillResultsApi`. All but `board` and `wouldRank` need a login; errors are `ApiError`s.
 */
export interface FillResultsApi {
  /** Saves a finished game under `id`; again with the same id saves nothing new. */
  save(id: string, game: FillToSave): Promise<{ result: SavedFill; place: FillPlace | null }>;
  /** A page of the player's games, newest saved first. */
  listMine(options?: { before?: string }): Promise<FillPage>;
  /** The player's best per region and hard setting. */
  bests(): Promise<FillBest[]>;
  board(settings: FillBoardSettings): Promise<FillBoard>;
  /** The player's rank on the world's and each region's board they are on (ADR 0063). */
  ranks(hard: boolean): Promise<RegionRank[]>;
  /** The rank a game that isn't saved would have on its board; null if too fast. */
  wouldRank(
    settings: FillBoardSettings,
    game: { found: number; durationMs: number },
  ): Promise<number | null>;
}

export const fillResultsApi: FillResultsApi = {
  async save(id, game) {
    const body = await apiFetch('/fill-results', {
      method: 'POST',
      body: {
        id,
        region: game.region,
        hard: game.hard,
        startedAt: new Date(game.startedAt).toISOString(),
        finishedAt: new Date(game.finishedAt).toISOString(),
        durationMs: Math.round(game.durationMs),
        found: game.found.map(({ id: country, atMs }) => ({
          id: country,
          atMs: Math.round(atMs),
        })),
      },
    });
    const { result, place } = record(body);
    return { result: parseSaved(result), place: place === null ? null : parseFillPlace(place) };
  },
  async listMine({ before } = {}) {
    const query = before === undefined ? '' : `?before=${encodeURIComponent(before)}`;
    const { results, next } = record(await apiFetch(`/fill-results/mine${query}`));
    if (!Array.isArray(results) || (next !== null && typeof next !== 'string')) {
      throw unreachable(200);
    }
    return { results: results.map(parseSaved), next };
  },
  async bests() {
    const { bests } = record(await apiFetch('/fill-results/mine/bests'));
    if (!Array.isArray(bests)) throw unreachable(200);
    return bests.map(parseBest);
  },
  async board(settings) {
    const params = boardParams(settings);
    const query = params.size > 0 ? `?${params}` : '';
    return parseFillBoard(await apiFetch(`/leaderboards/fill-the-map${query}`));
  },
  async ranks(hard) {
    return parseRanks(await apiFetch(`/leaderboards/fill-the-map/mine${hard ? '?hard=true' : ''}`));
  },
  async wouldRank(settings, { found, durationMs }) {
    const params = boardParams(settings);
    params.set('found', String(found));
    params.set('durationMs', String(Math.round(durationMs)));
    return parseWouldRank(await apiFetch(`/leaderboards/fill-the-map/place?${params}`));
  },
};

/** Which board, for the API: neither for the whole world, normal. */
function boardParams({ region, hard }: FillBoardSettings) {
  const params = new URLSearchParams();
  if (region !== null) params.set('region', region);
  if (hard) params.set('hard', 'true');
  return params;
}

/** The best of `bests` for these settings, if the player has one. */
export function fillBestFor(
  bests: readonly FillBest[],
  region: string | null,
  hard: boolean,
): FillBest | undefined {
  return bests.find((best) => best.region === region && best.hard === hard);
}

/**
 * Better by the server's rule for bests: fewer countries missed (a region can change size,
 * ADR 0050), then fewer tenths of a second.
 */
export function isBetterFill(
  a: { found: number; total: number; durationMs: number },
  b: { found: number; total: number; durationMs: number },
): boolean {
  const missed = a.total - a.found - (b.total - b.found);
  if (missed !== 0) return missed < 0;
  return Math.round(a.durationMs / 100) < Math.round(b.durationMs / 100);
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  return value as Record<string, unknown>;
}

const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : NaN);

function parseSaved(value: unknown): SavedFill {
  const v = record(value);
  const saved: SavedFill = {
    id: v.id as string,
    region: v.region as string | null,
    hard: v.hard as boolean,
    found: v.found as number,
    total: v.total as number,
    durationMs: v.durationMs as number,
    startedAt: time(v.startedAt),
    finishedAt: time(v.finishedAt),
    savedAt: time(v.savedAt),
  };
  if (
    typeof saved.id !== 'string' ||
    (saved.region !== null && typeof saved.region !== 'string') ||
    typeof saved.hard !== 'boolean' ||
    typeof saved.found !== 'number' ||
    typeof saved.total !== 'number' ||
    typeof saved.durationMs !== 'number' ||
    [saved.startedAt, saved.finishedAt, saved.savedAt].some(Number.isNaN)
  ) {
    throw unreachable(200);
  }
  return saved;
}

export function parseFillPlace(value: unknown): FillPlace {
  const { rank, players } = record(value);
  if (typeof rank !== 'number' || typeof players !== 'number') throw unreachable(200);
  return { rank, players };
}

/** A board of maps, of the world or of counties and states (`areaResults.ts`). */
export function parseFillBoard(value: unknown): FillBoard {
  const { entries, you, players } = record(value);
  if (!Array.isArray(entries) || typeof players !== 'number') throw unreachable(200);
  return {
    entries: entries.map(parseEntry),
    you: you === null || you === undefined ? null : parseEntry(you),
    players,
  };
}

export function parseWouldRank(value: unknown): number | null {
  const { rank } = record(value);
  if (rank === null || typeof rank === 'number') return rank;
  throw unreachable(200);
}

function parseBest(value: unknown): FillBest {
  const { region, hard, played, full, best } = record(value);
  if (
    (region !== null && typeof region !== 'string') ||
    typeof hard !== 'boolean' ||
    typeof played !== 'number' ||
    typeof full !== 'number'
  ) {
    throw unreachable(200);
  }
  return { region, hard, played, full, best: parseSaved(best) };
}

function parseEntry(value: unknown): FillEntry {
  const { rank, username, found, total, durationMs, savedAt } = record(value);
  const saved = time(savedAt);
  if (
    typeof rank !== 'number' ||
    typeof username !== 'string' ||
    typeof found !== 'number' ||
    typeof total !== 'number' ||
    typeof durationMs !== 'number' ||
    Number.isNaN(saved)
  ) {
    throw unreachable(200);
  }
  return { rank, username, found, total, durationMs, savedAt: saved };
}
