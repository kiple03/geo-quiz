import { useEffect, useState, type Ref } from 'react';
import { NavLink } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { useAccountApi } from '../../data/accountContext';
import { ApiError } from '../../data/api';
import { roundTotals, type SettingsBest } from '../../data/rounds';
import { Island } from '../../ui/Island';
import './MyPageHead.css';

const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

interface MyPageHeadProps {
  username: string;
  /** The player's bests, for the totals; null while they load or if they can't be had. */
  bests: readonly SettingsBest[] | null;
  headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * The top of the player's page (ADR 0057), the same on both of its tabs: island, name, since
 * when, totals, and the tabs, which are pages of their own (`/me` and `/scores`). Going from
 * one to the other replaces the history entry, so Back leaves the page.
 */
function MyPageHead({ username, bests, headingRef }: MyPageHeadProps) {
  const since = useSince(username);
  const totals = bests && roundTotals(bests);
  return (
    <>
      <header className="my-page-head">
        <Island name={username} className="my-page-island" />
        <div className="my-page-who">
          <h1 ref={headingRef} tabIndex={-1}>
            {username}
          </h1>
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
      </header>
      <nav className="my-page-tabs" aria-label="Your discoveries">
        <NavLink to="/me" replace>
          Globe
        </NavLink>
        <NavLink to="/scores" replace end>
          Scores
        </NavLink>
      </nav>
    </>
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

export default MyPageHead;
