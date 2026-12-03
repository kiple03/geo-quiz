import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import type { SavedRound } from '../data/rounds';
import { useRoundsApi } from '../data/roundsContext';
import { findGameMode } from '../game/modes/registry';
import { regionsLabel } from '../game/regions';
import './ScoresScreen.css';

/** The answer to one request for a player's rounds. */
type Loaded =
  | { request: string; status: 'ready'; rounds: SavedRound[] }
  | { request: string; status: 'error'; unreachable: boolean };

/**
 * "My scores": the logged-in player's last saved rounds, newest first (ADR 0012).
 * Logged out, it offers to log in and comes back here afterwards.
 */
function ScoresScreen() {
  const { state, sessionExpired } = useAuth();
  const location = useLocation();
  const api = useRoundsApi();
  const username = state.status === 'user' ? state.user.username : null;
  // Bumped by "Try again": a new request, so the list loads again.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Which request the screen shows. An answer for another one (an earlier attempt, or
  // a player who logged out since) is ignored, so nothing stale is ever shown.
  const request = username === null ? null : `${username}#${attempt}`;
  useEffect(() => {
    if (request === null) return;
    let current = true;
    api.listMine().then(
      (rounds) => current && setLoaded({ request, status: 'ready', rounds }),
      (error: unknown) => {
        if (!current) return;
        // The session ended on the server: show the player as logged out (and the
        // login prompt here) instead of an error that trying again can't fix.
        if (error instanceof ApiError && error.status === 401) {
          sessionExpired();
          return;
        }
        setLoaded({
          request,
          status: 'error',
          unreachable: error instanceof ApiError && !error.reachedApi,
        });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request, sessionExpired]);

  function retry() {
    // "Try again" is about to disappear: keep focus on the screen instead of the page.
    headingRef.current?.focus();
    setAttempt((n) => n + 1);
  }

  const result = loaded?.request === request ? loaded : null;
  let content;
  if (state.status === 'loading') {
    content = <p>Loading…</p>;
  } else if (state.status === 'unavailable') {
    content = <p>Can’t reach the server right now, so your scores can’t be shown.</p>;
  } else if (state.status === 'anonymous') {
    content = (
      <p>
        <Link to="/login" state={authLinkState(location)}>
          Log in
        </Link>{' '}
        or{' '}
        <Link to="/register" state={authLinkState(location)}>
          register
        </Link>{' '}
        to see your saved scores.
      </p>
    );
  } else if (result === null) {
    content = <p>Loading your scores…</p>;
  } else if (result.status === 'error') {
    content = (
      <div role="alert">
        <p>
          {result.unreachable
            ? 'Can’t reach the server right now, so your scores can’t be shown.'
            : 'Something went wrong loading your scores.'}
        </p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else if (result.rounds.length === 0) {
    content = (
      <p>
        No saved rounds yet. Play one from the <Link to="/">menu</Link>, and it’s saved here when
        you finish.
      </p>
    );
  } else {
    content = <RoundsTable rounds={result.rounds} />;
  }

  return (
    <section className="scores-screen">
      <h1 id="scores-heading" ref={headingRef} tabIndex={-1}>
        My scores
      </h1>
      {content}
    </section>
  );
}

function RoundsTable({ rounds }: { rounds: readonly SavedRound[] }) {
  return (
    // Scrolls sideways on a narrow screen instead of squeezing the columns.
    <div className="scores-table-wrap">
      <table className="scores-table" aria-labelledby="scores-heading">
        <thead>
          <tr>
            <th scope="col">Game</th>
            <th scope="col">Regions</th>
            <th scope="col" className="scores-number">
              Score
            </th>
            <th scope="col">Played</th>
            <th scope="col" className="scores-number">
              Time
            </th>
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round.id}>
              <td>{findGameMode(round.modeId)?.title ?? round.modeId}</td>
              <td>{regionsLabel(round.regions) ?? 'Whole world'}</td>
              <td className="scores-number">
                <strong>{round.score}</strong> / {round.total}
              </td>
              <td>
                {/* The server's time: the one the list is ordered by. */}
                <time dateTime={new Date(round.savedAt).toISOString()}>
                  {dateFormat.format(round.savedAt)}
                </time>
              </td>
              <td className="scores-number">
                {formatDuration(round.finishedAt - round.startedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** How long a round took: "42 s", "3 min 05 s", "2 h 10 min". */
function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

export default ScoresScreen;
