import { ApiError } from '../data/api';

/** Why a game couldn't be saved, and what the player can do about it. */
export interface SaveFailure {
  message: string;
  canRetry: boolean;
  loggedOut: boolean;
}

/** @param what what is saved, e.g. "map" */
export function saveFailure(error: unknown, what: string): SaveFailure {
  const failed = (message: string, canRetry: boolean, loggedOut = false) => ({
    message,
    canRetry,
    loggedOut,
  });
  if (error instanceof ApiError) {
    if (!error.reachedApi) return failed('Couldn’t save: can’t reach the server.', true);
    if (error.status === 401)
      return failed('Couldn’t save: you’re no longer logged in.', false, true);
    if (error.status === 400)
      return failed(`Couldn’t save: the server didn’t accept this ${what}.`, false);
    // Too many requests (ADR 0015): the server says how long to wait.
    if (error.status === 429) return failed(`Couldn’t save right now. ${error.message}`, true);
  }
  return failed('Couldn’t save: something went wrong on the server.', true);
}
