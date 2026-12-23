import { isAnswerMethod, type AnswerMethod } from '../game/engine/types';
import { apiFetch, unreachable } from './api';
import { GLOBE_GAMES, parseProgress, type GlobeGame, type Progress } from './progress';

/** A player's place on a game's leaderboard. */
export interface PlayerPlace {
  modeId: string;
  method: AnswerMethod;
  /** A `Country.region` value; null for the whole world. */
  region: string | null;
  rank: number;
  /** How many players are on the board. */
  players: number;
}

/** A player's place on a board of Fill the map (ADR 0054). */
export interface PlayerFillPlace {
  region: string | null;
  hard: boolean;
  rank: number;
  players: number;
}

/** What anyone may see of a player (ADR 0060). */
export interface PlayerPage {
  /** As they registered it. */
  username: string;
  /** The day they registered: its first moment here, epoch milliseconds. */
  since: number;
  rounds: number;
  perfectRounds: number;
  globe: Progress;
  /** The leaderboards that show them, in no particular order. */
  places: PlayerPlace[];
  fillPlaces: PlayerFillPlace[];
  /** How many countries they have discovered on each globe that the logged-in player hasn't. */
  ahead: Readonly<Record<GlobeGame, number>> | null;
}

/**
 * Players' pages (ADR 0060). An interface so tests can pass their own; the app uses
 * `playersApi`. Public: no login needed. Rejects with an `ApiError`: a 404 when there is no
 * such player, or one who is hidden.
 */
export interface PlayersApi {
  player(username: string): Promise<PlayerPage>;
}

export const playersApi: PlayersApi = {
  async player(username) {
    return parsePlayer(await apiFetch(`/players/${encodeURIComponent(username)}`));
  },
};

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  return value as Record<string, unknown>;
}

function parsePlayer(value: unknown): PlayerPage {
  const { username, since, rounds, perfectRounds, globe, places, fillPlaces, ahead } =
    record(value);
  // A date without a time: read as midnight here, so it is the same day everywhere.
  const day = typeof since === 'string' ? Date.parse(`${since}T00:00`) : NaN;
  if (
    typeof username !== 'string' ||
    Number.isNaN(day) ||
    typeof rounds !== 'number' ||
    typeof perfectRounds !== 'number' ||
    !Array.isArray(places) ||
    !Array.isArray(fillPlaces)
  ) {
    throw unreachable(200);
  }
  return {
    username,
    since: day,
    rounds,
    perfectRounds,
    globe: parseProgress(globe),
    places: places.map(parsePlace),
    fillPlaces: fillPlaces.map(parseFillPlace),
    ahead: ahead === null || ahead === undefined ? null : parseAhead(ahead),
  };
}

function parseRank(value: Record<string, unknown>) {
  const { region, rank, players } = value;
  if (
    (region !== null && typeof region !== 'string') ||
    typeof rank !== 'number' ||
    typeof players !== 'number'
  ) {
    throw unreachable(200);
  }
  return { region, rank, players };
}

function parsePlace(value: unknown): PlayerPlace {
  const place = record(value);
  const { modeId, method } = place;
  if (typeof modeId !== 'string' || !isAnswerMethod(method)) throw unreachable(200);
  return { modeId, method, ...parseRank(place) };
}

function parseFillPlace(value: unknown): PlayerFillPlace {
  const place = record(value);
  if (typeof place.hard !== 'boolean') throw unreachable(200);
  return { hard: place.hard, ...parseRank(place) };
}

function parseAhead(value: unknown): Record<GlobeGame, number> {
  const counts = record(value);
  if (!GLOBE_GAMES.every((game) => typeof counts[game] === 'number')) throw unreachable(200);
  return counts as Record<GlobeGame, number>;
}
