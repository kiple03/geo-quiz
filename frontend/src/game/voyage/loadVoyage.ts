import { ApiError } from '../../data/api';
import type { Voyage, VoyageApi } from '../../data/voyage';
import { clearKeptVoyage, finishedVoyage, isStillKept, keepFinishedVoyage } from './keptVoyage';

/** The one on its way, shared by whoever asks meanwhile: a finished round is sent once. */
let loading: {
  api: VoyageApi;
  username: string | undefined;
  voyage: Promise<Voyage | null>;
} | null = null;

/**
 * The voyage as the player (undefined: not logged in) has it today; null when there is none. A
 * finished round kept in the browser is sent first: right after playing it, when that failed
 * before, and once a logged-out player has logged in.
 */
export function loadVoyage(api: VoyageApi, username: string | undefined): Promise<Voyage | null> {
  if (loading?.api === api && loading.username === username) return loading.voyage;
  const voyage = load(api, username).finally(() => {
    if (loading?.voyage === voyage) loading = null;
  });
  loading = { api, username, voyage };
  return voyage;
}

async function load(api: VoyageApi, username: string | undefined): Promise<Voyage | null> {
  const finished = finishedVoyage(username);
  if (finished) {
    try {
      const voyage = await api.finish(finished.round, finished.shownUntil !== undefined);
      // Saved meanwhile for a player who logged in: it must not come back for the next one.
      if (!isStillKept(finished)) return voyage;
      // The login may have ended meanwhile: then it wasn't saved for them.
      const saved = username !== undefined && !voyage.arrival?.board.some(({ guest }) => guest);
      if (saved) clearKeptVoyage(finished.owner);
      else keepFinishedVoyage({ ...finished, shownUntil: voyage.arrival?.nextAt });
      return voyage;
    } catch (error) {
      // Refused, e.g. its day is over: it will never be saved. Anything else is tried again.
      if (!(error instanceof ApiError && error.reachedApi && error.status === 400)) throw error;
      if (isStillKept(finished)) clearKeptVoyage(finished.owner);
    }
  }
  return api.voyage();
}
