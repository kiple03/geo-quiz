import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../data/api';
import type { AreaBest } from '../../data/areaResults';
import { useAreaResultsApi } from '../../data/areaResultsContext';

/**
 * The logged-in player's bests in "States and counties", like `usePlayerBestsState`: null while
 * loading, when logged out and when they can't be had. A 401 shows the player as logged out.
 */
export function useAreaBests(): { bests: readonly AreaBest[] | null; settled: boolean } {
  const { state, sessionExpired } = useAuth();
  const api = useAreaResultsApi();
  const username = state.status === 'user' ? state.user.username : null;
  const [loaded, setLoaded] = useState<{
    for: string;
    bests: readonly AreaBest[] | null;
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
  if (loaded?.for !== username) return { bests: null, settled: false };
  return { bests: loaded.bests, settled: true };
}
