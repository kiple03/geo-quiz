import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError } from '../../data/api';
import type { Progress } from '../../data/progress';
import { useProgressApi } from '../../data/progressContext';

export type MyProgress =
  | { status: 'none' | 'loading' }
  | { status: 'ready'; progress: Progress }
  | { status: 'error'; unreachable: boolean };

/**
 * The logged-in player's globe (ADR 0057): `none` when nobody is logged in. A 401 shows the
 * player as logged out. `retry` asks again.
 */
export function useMyProgress(): { mine: MyProgress; retry: () => void } {
  const { state, sessionExpired } = useAuth();
  const api = useProgressApi();
  const username = state.status === 'user' ? state.user.username : null;
  const [attempt, setAttempt] = useState(0);
  const request = username === null ? null : `${attempt} ${username}`;
  const [loaded, setLoaded] = useState<{ request: string; mine: MyProgress } | null>(null);

  useEffect(() => {
    if (request === null) return;
    let current = true;
    api.mine().then(
      (progress) => {
        if (current) setLoaded({ request, mine: { status: 'ready', progress } });
      },
      (error: unknown) => {
        if (!current) return;
        if (error instanceof ApiError && error.status === 401) sessionExpired();
        else {
          const unreachable = error instanceof ApiError && !error.reachedApi;
          setLoaded({ request, mine: { status: 'error', unreachable } });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [api, request, sessionExpired]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (request === null) return { mine: { status: 'none' }, retry };
  return { mine: loaded?.request === request ? loaded.mine : { status: 'loading' }, retry };
}
