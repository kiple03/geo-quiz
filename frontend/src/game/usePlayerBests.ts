import { useEffect, useState } from 'react';
import { useAuth } from '../auth/authContext';
import { ApiError } from '../data/api';
import type { SettingsBest } from '../data/rounds';
import { useRoundsApi } from '../data/roundsContext';

/**
 * The logged-in player's bests, one per mode, method and regions (ADR 0022), for the
 * home tiles and the start screens. Null while loading, when logged out, and when they
 * can't be loaded: these pages only leave the best out then, with no error, since
 * playing never needs the API. A 401 means the session ended on the server: the player
 * is shown as logged out.
 */
export function usePlayerBests(): readonly SettingsBest[] | null {
  const { state, sessionExpired } = useAuth();
  const api = useRoundsApi();
  const username = state.status === 'user' ? state.user.username : null;
  const [loaded, setLoaded] = useState<{ for: string; bests: readonly SettingsBest[] } | null>(
    null,
  );

  useEffect(() => {
    if (username === null) return;
    let current = true;
    api.bests().then(
      (bests) => {
        if (current) setLoaded({ for: username, bests });
      },
      (error: unknown) => {
        if (current && error instanceof ApiError && error.status === 401) sessionExpired();
      },
    );
    return () => {
      current = false;
    };
  }, [api, username, sessionExpired]);

  // Only the current player's: never the bests of someone who logged out since.
  return loaded !== null && loaded.for === username ? loaded.bests : null;
}
