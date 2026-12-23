import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { useAccountApi } from '../../data/accountContext';
import { ApiError } from '../../data/api';
import { roundTotals, type SettingsBest } from '../../data/rounds';
import PlayerHead from './PlayerHead';

interface PlayerLineProps {
  username: string;
  /** The player's bests, for the totals; null while they load or if they can't be had. */
  bests: readonly SettingsBest[] | null;
}

/** Who the scores are of. */
function PlayerLine({ username, bests }: PlayerLineProps) {
  const since = useSince(username);
  return <PlayerHead username={username} since={since} totals={bests && roundTotals(bests)} />;
}

/** When the player registered; null until known, and if it can't be had. */
function useSince(username: string): number | null {
  const api = useAccountApi();
  const { sessionExpired } = useAuth();
  const [loaded, setLoaded] = useState<{ username: string; at: number } | null>(null);
  useEffect(() => {
    let current = true;
    api.getAccount().then(
      ({ createdAt }) => {
        if (current) setLoaded({ username, at: createdAt });
      },
      (error: unknown) => {
        if (current && error instanceof ApiError && error.status === 401) sessionExpired();
      },
    );
    return () => {
      current = false;
    };
  }, [api, username, sessionExpired]);
  return loaded?.username === username ? loaded.at : null;
}

export default PlayerLine;
