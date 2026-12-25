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
