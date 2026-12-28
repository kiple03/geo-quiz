import { useCallback, useEffect, useState } from 'react';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { ApiError } from '../data/api';
import type { Statistics } from '../data/statistics';
import { useStatisticsApi } from '../data/statisticsContext';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import NotFound from './NotFound';
import HeightProfile from './statistics/HeightProfile';
import {
  curveOf,
  FIGURES,
  formatCount,
  gamesOf,
  PERIODS,
  totalOf,
  type Figure,
  type PeriodDays,
} from './statistics/periods';
import './StatisticsScreen.css';

type Loaded =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; statistics: Statistics }
  | { status: 'error'; message: string };

/**
 * How much the site is used (ADR 0071), `/statistics`, for its admin alone. The server
 * checks who that is; for anyone else this is a page that doesn't exist.
 */
function StatisticsScreen() {
  const { state } = useAuth();
  if (state.status === 'loading') return <p>Loading…</p>;
  if (state.status === 'anonymous' || (state.status === 'user' && !state.user.admin)) {
    return <NotFound />;
  }
  return <Loader />;
}

function useStatistics(): { result: Loaded; retry: () => void } {
  const api = useStatisticsApi();
  const { sessionExpired } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; result: Loaded } | null>(null);
  useEffect(() => {
    let current = true;
    const done = (result: Loaded) => {
      if (current) setLoaded({ attempt, result });
    };
    api.read().then(
      (statistics) => done({ status: 'ready', statistics }),
      (error: unknown) => {
        if (current && error instanceof ApiError && error.reachedApi && error.status === 401) {
          sessionExpired();
          return;
        }
        done(failed(error));
      },
    );
    return () => {
      current = false;
    };
  }, [api, attempt, sessionExpired]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { result: loaded?.attempt === attempt ? loaded.result : { status: 'loading' }, retry };
}

function failed(error: unknown): Loaded {
  if (error instanceof ApiError) {
    if (!error.reachedApi) {
      return { status: 'error', message: 'Can’t reach the server right now.' };
    }
    if (error.status === 404) return { status: 'missing' };
    if (error.status === 429) return { status: 'error', message: error.message };
  }
  return { status: 'error', message: 'Something went wrong loading this page.' };
}

function Loader() {
  const { result, retry } = useStatistics();
  if (result.status === 'missing') return <NotFound />;
  if (result.status === 'loading') return <p>Loading…</p>;
  if (result.status === 'ready') return <Numbers statistics={result.statistics} />;
  return (
    <div role="alert">
      <p>{result.message}</p>
      <button type="button" className="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

function Numbers({ statistics }: { statistics: Statistics }) {
  const [days, setDays] = useState<PeriodDays>(28);
  const [figure, setFigure] = useState<Figure>(FIGURES[0]);
  const { players, activePlayers } = statistics;
  return (
    <section className="statistics">
      <PageTitle title={pageTitle('Statistics')} />
      <BackLine />
      <div className="statistics-top">
        <h1>Statistics</h1>
        <fieldset className="statistics-periods">
          <legend className="visually-hidden">Period</legend>
          {PERIODS.map((period) => (
            <label key={period.days}>
              <input
                type="radio"
                name="statistics-period"
                checked={period.days === days}
                onChange={() => setDays(period.days)}
              />
              <span>{period.label}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <fieldset className="statistics-figures">
        <legend className="visually-hidden">Curve</legend>
        {FIGURES.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name="statistics-figure"
              checked={option === figure}
              onChange={() => setFigure(option)}
            />
            <span>
              <b className="figure">{formatCount(totalOf(statistics, option, days))}</b>{' '}
              {option.label}
            </span>
          </label>
        ))}
      </fieldset>
      <HeightProfile curve={curveOf(statistics, figure, days)} label={figure.label} />
      <p className="statistics-players note">
        {formatCount(players)} registered {players === 1 ? 'player' : 'players'},{' '}
        {formatCount(activePlayers)} of them played in the last 7 days
      </p>
      <Games statistics={statistics} days={days} />
    </section>
  );
}

/** How often each game was finished, by players logged in and logged out. */
function Games({ statistics, days }: { statistics: Statistics; days: number }) {
  const games = gamesOf(statistics, days);
  const most = Math.max(1, games[0].loggedIn + games[0].loggedOut);
  const width = (count: number) => ({ width: `${(count / most) * 100}%` });
  return (
    <>
      <h2>Games</h2>
      <p className="statistics-key" aria-hidden="true">
        <span className="statistics-in">Logged in</span>
        <span className="statistics-out">Logged out</span>
      </p>
      <ul className="statistics-games">
        {games.map(({ title, loggedIn, loggedOut }) => (
          <li key={title}>
            <span>{title}</span>
            <span className="statistics-bar" aria-hidden="true">
              {loggedIn > 0 && <span className="statistics-in" style={width(loggedIn)} />}
              {loggedOut > 0 && <span className="statistics-out" style={width(loggedOut)} />}
            </span>
            <b>{formatCount(loggedIn + loggedOut)}</b>
            <span className="visually-hidden">
              {' '}
              ({formatCount(loggedIn)} logged in, {formatCount(loggedOut)} logged out)
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default StatisticsScreen;
