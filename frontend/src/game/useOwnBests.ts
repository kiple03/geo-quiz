import { useEffect, useState } from 'react';
import { useAuth } from '../auth/authContext';
import { ApiError } from '../data/api';

/** The player's bests in a game of its own, and whether asking for them is over. */
export interface OwnBestsState<Best> {
  bests: readonly Best[] | null;
  settled: boolean;
}

/**
 * The logged-in player's bests in a game with results of its own, like `usePlayerBestsState` for
 * the rounds: null while loading, when logged out and when they can't be had (the pages then
 * leave the best out); `settled` is false only while they are being read. A 401 shows the player
 * as logged out.
 */
export function useOwnBests<Best>(api: { bests(): Promise<readonly Best[]> }): OwnBestsState<Best> {
  const { state, sessionExpired } = useAuth();
  const username = state.status === 'user' ? state.user.username : null;
  const [loaded, setLoaded] = useState<{
    for: string;
    bests: readonly Best[] | null;
  } | null>(null);

  useEffect(() => {
    if (username === null) return;
    let current = true;
    api.bests().then(
      (bests) => {
        if (current) setLoaded({ for: username, bests });
      },
      (error: unknown) => {
        if (!current) return;
        setLoaded({ for: username, bests: null });
        if (error instanceof ApiError && error.status === 401) sessionExpired();
      },
    );
    return () => {
      current = false;
    };
  }, [api, username, sessionExpired]);

  if (state.status === 'loading') return { bests: null, settled: false };
  if (username === null) return { bests: null, settled: true };
  if (loaded === null || loaded.for !== username) return { bests: null, settled: false };
  return { bests: loaded.bests, settled: true };
}
