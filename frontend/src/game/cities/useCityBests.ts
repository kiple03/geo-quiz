import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../data/api';
import type { CityBest } from '../../data/cityResults';
import { useCityResultsApi } from '../../data/cityResultsContext';

/**
 * The logged-in player's bests in Find the city, one per region and level, like `useFillBests`:
 * null while loading, when logged out and when they can't be had; `settled` is false only while
 * they are being read.
 */
export function useCityBests(): { bests: readonly CityBest[] | null; settled: boolean } {
  const { state, sessionExpired } = useAuth();
  const api = useCityResultsApi();
  const username = state.status === 'user' ? state.user.username : null;
  const [loaded, setLoaded] = useState<{
    for: string;
    bests: readonly CityBest[] | null;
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
