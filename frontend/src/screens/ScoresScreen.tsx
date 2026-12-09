import { useEffect, useRef, useState, type Ref } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import { bestsPerMode, type ModeBest, type SavedRound } from '../data/rounds';
import { useRoundsApi } from '../data/roundsContext';
import { gameModes } from '../game/modes/registry';
import { regionsLabel } from '../game/regions';
import { dateTimeFormat, formatClock, gameTitle, isoDuration } from './format';
import './ScoresScreen.css';
import './scoresTable.css';

/** The answer to one request for a player's rounds and bests. */
type Loaded =
  | {
      request: string;
      status: 'ready';
      rounds: SavedRound[];
      next: string | null;
      /** Null when the bests couldn't be loaded: the rounds are shown anyway. */
      bests: ModeBest[] | null;
    }
  | { request: string; status: 'error'; unreachable: boolean };

/** "Show more" while it loads the next page, or after that failed. */
type More =
  | { request: string; status: 'loading' }
  | { request: string; status: 'error'; unreachable: boolean };

/**
 * "My scores": the logged-in player's best round per mode, and their saved rounds,
 * newest first, a page at a time (ADR 0012). Logged out, it offers to log in and comes
 * back here afterwards.
 */
function ScoresScreen() {
  const { state, sessionExpired } = useAuth();
  const location = useLocation();
  const api = useRoundsApi();
  const username = state.status === 'user' ? state.user.username : null;
  // Bumped by "Try again": a new request, so the list loads again.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [more, setMore] = useState<More | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const roundRowsRef = useRef<HTMLTableSectionElement>(null);
  // The row to focus once "Show more" has added it: the first new one.
  const focusRow = useRef<number | null>(null);
  // Goes up whenever a load of the list ends (logging out, "Try again", leaving the
  // screen), so a "Show more" answer from before is ignored: a late 401 would otherwise
  // log out a player who has logged in again since.
  const loadEpoch = useRef(0);

  // Which request the screen shows. An answer for another one (an earlier attempt, or
  // a player who logged out since) is ignored, so nothing stale is ever shown.
  const request = username === null ? null : `${username}#${attempt}`;
  useEffect(() => {
    if (request === null) return;
    let current = true;
    void Promise.allSettled([api.listMine(), api.bests()]).then(([page, bests]) => {
      if (!current) return;
      // The session ended on the server: show the player as logged out (and the login
      // prompt here) instead of an error that trying again can't fix.
      if ([page, bests].some((r) => r.status === 'rejected' && isLoggedOut(r.reason))) {
        sessionExpired();
        return;
      }
      if (page.status === 'rejected') {
        setLoaded({ request, status: 'error', unreachable: isUnreachable(page.reason) });
        return;
      }
      setLoaded({
        request,
        status: 'ready',
        ...page.value,
        bests: bests.status === 'fulfilled' ? bestsPerMode(bests.value) : null,
      });
    });
    return () => {
      current = false;
      loadEpoch.current += 1;
    };
  }, [api, request, sessionExpired]);

  const result = loaded?.request === request ? loaded : null;
  const moreState = more?.request === request ? more : null;

  useEffect(() => {
    if (focusRow.current === null) return;
    // "Show more" may be gone (the last page): keep the player's place on the new rows.
    roundRowsRef.current?.rows[focusRow.current]?.focus();
    focusRow.current = null;
  }, [result]);

  function showMore() {
    if (result?.status !== 'ready' || result.next === null) return;
    if (moreState?.status === 'loading') return;
    const { request: forRequest, next: before } = result;
    const firstNew = result.rounds.length;
    const epoch = loadEpoch.current;
    setMore({ request: forRequest, status: 'loading' });
    api.listMine({ before }).then(
      (page) => {
        if (loadEpoch.current !== epoch) return;
        focusRow.current = firstNew;
        // Only onto the page it continues: never twice, never another player's list.
        setLoaded((prev) =>
          prev?.request === forRequest && prev.status === 'ready' && prev.next === before
            ? { ...prev, rounds: [...prev.rounds, ...page.rounds], next: page.next }
            : prev,
        );
        setMore(null);
      },
      (error: unknown) => {
        if (loadEpoch.current !== epoch) return;
        if (isLoggedOut(error)) {
          sessionExpired();
          return;
        }
        setMore({ request: forRequest, status: 'error', unreachable: isUnreachable(error) });
      },
    );
  }

  function retry() {
    // "Try again" is about to disappear: keep focus on the screen instead of the page.
    headingRef.current?.focus();
    setAttempt((n) => n + 1);
  }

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
    const loadingMore = moreState?.status === 'loading';
    content = (
      <>
        {(result.bests === null || result.bests.length > 0) && (
          <section className="scores-section" aria-labelledby="scores-bests-heading">
            <h2 id="scores-bests-heading">Best rounds</h2>
            {result.bests === null ? (
              <p>Your best rounds can’t be shown right now.</p>
            ) : (
              <BestsTable bests={result.bests} />
            )}
          </section>
        )}
        <section className="scores-section" aria-labelledby="scores-rounds-heading">
          <h2 id="scores-rounds-heading">All rounds</h2>
          <RoundsTable rounds={result.rounds} rowsRef={roundRowsRef} />
          {moreState?.status === 'error' && (
            <p role="alert" className="scores-more-error">
              {moreState.unreachable
                ? 'Can’t reach the server right now, so no more rounds can be shown.'
                : 'Something went wrong loading more rounds.'}
            </p>
          )}
          {result.next !== null && (
            // aria-disabled rather than disabled while loading, so it keeps focus.
            <button
              type="button"
              className="button scores-more"
              aria-disabled={loadingMore}
              onClick={showMore}
            >
              {loadingMore ? 'Loading…' : 'Show more'}
            </button>
          )}
        </section>
      </>
    );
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

/** Each mode's best round, in menu order (modes this version doesn't know last). */
function BestsTable({ bests }: { bests: readonly ModeBest[] }) {
  const sorted = [...bests].sort(
    (a, b) => modeOrder(a.modeId) - modeOrder(b.modeId) || a.modeId.localeCompare(b.modeId),
  );
  return (
    <div className="scores-table-wrap">
      <table className="scores-table" aria-labelledby="scores-bests-heading">
        <colgroup>
          <col className="scores-col-game" />
          <col className="scores-wide" />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
          <col className="scores-col-count scores-wide" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Game</th>
            <th scope="col" className="scores-wide">
              Regions
            </th>
            <th scope="col" className="scores-number">
              Best
            </th>
            <th scope="col" className="scores-number">
              Time
            </th>
            <th scope="col" className="scores-number scores-wide">
              Rounds
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ modeId, played, best }) => (
            <tr key={modeId}>
              <GameCell modeId={modeId} round={best} />
              <RegionsCell round={best} />
              <td className="scores-number">
                <Score round={best} />
              </td>
              <td className="scores-number scores-time">
                <Duration ms={best.finishedAt - best.startedAt} />
              </td>
              <td className="scores-number scores-wide">{played}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoundsTable({
  rounds,
  rowsRef,
}: {
  rounds: readonly SavedRound[];
  rowsRef: Ref<HTMLTableSectionElement>;
}) {
  return (
    <div className="scores-table-wrap">
      <table className="scores-table" aria-labelledby="scores-rounds-heading">
        <colgroup>
          <col className="scores-col-when scores-wide" />
          <col className="scores-col-game" />
          <col className="scores-wide" />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="scores-wide">
              Played
            </th>
            <th scope="col">Game</th>
            <th scope="col" className="scores-wide">
              Regions
            </th>
            <th scope="col" className="scores-number">
              Score
            </th>
            <th scope="col" className="scores-number">
              Time
            </th>
          </tr>
        </thead>
        <tbody ref={rowsRef}>
          {rounds.map((round) => (
            // Focusable for "Show more", which moves focus to the first new row.
            <tr key={round.id} tabIndex={-1}>
              <td className="scores-wide">
                {/* The server's time: the one the list is ordered by. */}
                <time dateTime={new Date(round.savedAt).toISOString()}>
                  {dateTimeFormat.format(round.savedAt)}
                </time>
              </td>
              <GameCell modeId={round.modeId} round={round} />
              <RegionsCell round={round} />
              <td className="scores-number">
                <Score round={round} />
              </td>
              <td className="scores-number scores-time">
                <Duration ms={round.finishedAt - round.startedAt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The game's name. On phones the regions column is hidden: they go on a second line
 * here, and the leader starts here instead.
 */
function GameCell({ modeId, round }: { modeId: string; round: SavedRound }) {
  return (
    <td className="scores-lead scores-lead--narrow">
      <span className="scores-lead-line">
        <span className="scores-lead-text">{gameTitle(modeId)}</span>
      </span>
      <span className="scores-sub scores-narrow">{regionsText(round)}</span>
    </td>
  );
}

/** The regions, with the leader to the figures (on wider screens). */
function RegionsCell({ round }: { round: SavedRound }) {
  return (
    <td className="scores-lead scores-wide">
      <span className="scores-lead-line">
        <span className="scores-lead-text">{regionsText(round)}</span>
      </span>
    </td>
  );
}

/** How long a round took, as a clock shows it. */
function Duration({ ms }: { ms: number }) {
  return <time dateTime={isoDuration(ms)}>{formatClock(ms)}</time>;
}

function Score({ round }: { round: SavedRound }) {
  return (
    <>
      <strong>{round.score}</strong> / {round.total}
    </>
  );
}

const modeOrder = (modeId: string) => {
  const index = gameModes.findIndex((mode) => mode.id === modeId);
  return index === -1 ? gameModes.length : index;
};

const regionsText = (round: SavedRound) => regionsLabel(round.regions) ?? 'Whole world';

const isLoggedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

const isUnreachable = (error: unknown) => error instanceof ApiError && !error.reachedApi;

export default ScoresScreen;
