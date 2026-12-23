import { apiFetch, unreachable } from './api';

/** The maps on a player's globe (ADR 0057): one per kind of game, whatever the answer method. */
export const GLOBE_GAMES = ['countries', 'capitals', 'flags'] as const;
export type GlobeGame = (typeof GLOBE_GAMES)[number];

/** How far a player is with a country in one of them: right in two rounds, or right once. */
export type Found = 'discovered' | 'spotted';
export type FoundState = Found | 'undiscovered';

/** The countries of one map that are discovered or spotted, by id; the rest are not yet. */
export type GlobeMap = ReadonlyMap<string, Found>;
export type Progress = Readonly<Record<GlobeGame, GlobeMap>>;

/** What a saved round changed on its player's globe, as country ids in the order asked. */
export interface GlobeChanges {
  discovered: string[];
  spotted: string[];
  /** Missed: one step back. */
  faded: string[];
}

/**
 * The player's globe (ADR 0057), which the server works out from their saved rounds. An
 * interface so tests can pass their own; the app uses `progressApi`. Needs a login: a 401 when
 * logged out.
 */
export interface ProgressApi {
  mine(): Promise<Progress>;
}

export const progressApi: ProgressApi = {
  async mine() {
    return parseProgress(await apiFetch('/progress/mine'));
  },
};

/** A player's globes from the API: theirs, or another player's (ADR 0060). */
export function parseProgress(value: unknown): Progress {
  if (typeof value !== 'object' || value === null) throw unreachable(200);
  const games = value as Record<string, unknown>;
  return Object.fromEntries(
    GLOBE_GAMES.map((game) => [game, parseMap(games[game])]),
  ) as unknown as Progress;
}

const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((id) => typeof id === 'string');

function parseMap(value: unknown): GlobeMap {
  const { discovered, spotted } = (value ?? {}) as Record<string, unknown>;
  if (!isIds(discovered) || !isIds(spotted)) throw unreachable(200);
  return new Map<string, Found>([
    ...discovered.map((id) => [id, 'discovered'] as const),
    ...spotted.map((id) => [id, 'spotted'] as const),
  ]);
}

/** A saved round's changes; null if they aren't there (the round is saved all the same). */
export function parseGlobeChanges(value: unknown): GlobeChanges | null {
  const { discovered, spotted, faded } = (value ?? {}) as Record<string, unknown>;
  if (!isIds(discovered) || !isIds(spotted) || !isIds(faded)) return null;
  return { discovered, spotted, faded };
}
