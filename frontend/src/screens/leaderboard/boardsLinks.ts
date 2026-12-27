import type { To } from 'react-router';
import type { AreaCountry } from '../../data/areas';
import type { LeaderboardEntry } from '../../data/leaderboards';
import { AREAS_ID, AREAS_TITLE, areaSearchFor } from '../../game/areas/areaGames';
import type { Tint } from '../../game/modes/tiles';
import { ApiError } from '../../data/api';

/** Router state from a game's boards back to the first page: its card gets the focus back. */
export interface BackFromBoard {
  /** The game's tile (`HomeTile.id`), as on the card's `data-board`. */
  board: string;
}

/**
 * Why a board (or the first page) couldn't be shown. A rate limit (429, ADR 0015) says how
 * long to wait.
 */
export function errorMessage(error: unknown, what: 'leaderboard' | 'leaderboards'): string {
  if (error instanceof ApiError) {
    if (!error.reachedApi)
      return `Can’t reach the server right now, so the ${what} can’t be shown.`;
    if (error.status === 429) return error.message;
  }
  return `Something went wrong loading the ${what}.`;
}

/** A game with boards: its id for its picture, and the look of its cards. */
export interface BoardGame {
  id: string;
  title: string;
  tint: Tint | 'sky';
}

/** "States and counties", which is on no home page tile of `tiles.ts` (ADR 0069). */
export const AREAS_BOARD: BoardGame = { id: 'areas', title: AREAS_TITLE, tint: 'sky' };

/** The one leaderboard of "States and counties", on a country. */
export const areaBoardLink = (country: AreaCountry): To => ({
  pathname: `/leaderboard/${AREAS_ID}`,
  search: areaSearchFor({ country, game: 'fill' }),
});

/** How many of a board a card shows. */
export const TOP = 3;

/** What a card shows of its board. */
export interface CardBoard {
  top: LeaderboardEntry[];
  you: LeaderboardEntry | null;
}
