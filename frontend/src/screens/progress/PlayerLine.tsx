import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { useAccountApi } from '../../data/accountContext';
import { ApiError } from '../../data/api';
import { roundTotals, type SettingsBest } from '../../data/rounds';
import { Island } from '../../ui/Island';
import './PlayerLine.css';

const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

interface PlayerLineProps {
  username: string;
  /** The player's bests, for the totals; null while they load or if they can't be had. */
  bests: readonly SettingsBest[] | null;
}

/** Who the scores are of: island, name, since when, and the totals. */
function PlayerLine({ username, bests }: PlayerLineProps) {
  const since = useSince(username);
  const totals = bests && roundTotals(bests);
  return (
    <div className="player-line">
      <Island name={username} className="player-line-island" />
      <div className="player-line-who">
        <h2>{username}</h2>
        {/* Its line is kept while the date loads. */}
        <p className="note">
          {since === null ? '\u00a0' : `On the map since ${longDate.format(since)}`}
        </p>
      </div>
      {totals && (
        <dl className="scores-totals">
          <div>
            <dt>{totals.rounds === 1 ? 'round played' : 'rounds played'}</dt>
            <dd className="figure">{totals.rounds}</dd>
          </div>
          <div>
            <dt>{totals.perfect === 1 ? 'perfect round' : 'perfect rounds'}</dt>
            <dd className="figure">{totals.perfect}</dd>
          </div>
        </dl>
      )}
    </div>
  );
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
