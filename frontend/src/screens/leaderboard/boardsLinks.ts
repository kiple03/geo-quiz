import { ApiError } from '../../data/api';
import type { AnswerMethod } from '../../game/engine/types';

/** Router state from a board back to the first page: its line gets the focus back. */
export interface BackFromBoard {
  board: string;
}

/**
 * A board's key on the first page, as on its line's `data-board`: by answer method, or for
 * Fill the map by its map (ADR 0054).
 */
export const boardKey = (modeId: string, kind: AnswerMethod | 'normal' | 'hard') =>
  `${modeId}:${kind}`;

export const boardBackState = (...line: Parameters<typeof boardKey>): BackFromBoard => ({
  board: boardKey(...line),
});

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
