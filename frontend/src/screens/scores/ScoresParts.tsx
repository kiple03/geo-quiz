import type { ReactNode, Ref, RefObject } from 'react';
import { Link, useLocation } from 'react-router';
import { authLinkState } from '../../auth/returnTo';
import type { SavedRound } from '../../data/rounds';
import { dateTimeFormat, formatClock, gameTitle, isoDuration } from '../format';
import { BY_METHOD, regionsText } from './scoresLinks';
import type { useMyScores } from './useMyScores';

type Scores = ReturnType<typeof useMyScores>;

/**
 * What a My scores page shows until the player's scores are there: loading, logged out,
 * unreachable, or an error with "Try again" (which moves focus to `heading`, since the
 * button is about to go). Null once they are ready.
 */
export function ScoresNotReady({
  scores,
  heading,
}: {
  scores: Scores;
  heading: RefObject<HTMLHeadingElement | null>;
}): ReactNode {
  const location = useLocation();
  const { authStatus, result } = scores;
  if (authStatus === 'loading') return <p>Loading…</p>;
  if (authStatus === 'unavailable') {
    return <p>Can’t reach the server right now, so your scores can’t be shown.</p>;
  }
  if (authStatus === 'anonymous') {
    return (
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
  }
  if (result === null) return <p>Loading your scores…</p>;
  if (result.status === 'error') {
    return (
      <div role="alert">
        <p>
          {result.unreachable
            ? 'Can’t reach the server right now, so your scores can’t be shown.'
            : 'Something went wrong loading your scores.'}
        </p>
        <button
          type="button"
          className="button"
          onClick={() => {
            heading.current?.focus();
            scores.retry();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  return null;
}

/**
 * Rounds, newest first: when, then the game (with its method and regions under it) or,
 * on a game's own page, the region (with the method under it), then score and time.
 * Rows are focusable for "Show more", which moves focus to the first new one.
 */
export function RoundsTable({
  rounds,
  labelledBy,
  showGame,
  rowsRef,
}: {
  rounds: readonly SavedRound[];
  labelledBy: string;
  showGame: boolean;
  rowsRef?: Ref<HTMLTableSectionElement>;
}) {
  return (
    <div className="scores-table-wrap">
      <table className="scores-table" aria-labelledby={labelledBy}>
        <colgroup>
          <col className="scores-col-when scores-wide" />
          <col />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="scores-wide">
              Played
            </th>
            <th scope="col">{showGame ? 'Game' : 'Region'}</th>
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
            <tr key={round.id} tabIndex={-1}>
              <td className="scores-wide">
                {/* The server's time: the one the list is ordered by. */}
                <time dateTime={new Date(round.savedAt).toISOString()}>
                  {dateTimeFormat.format(round.savedAt)}
                </time>
              </td>
              <td className="scores-lead">
                <span className="scores-lead-line">
                  <span className="scores-lead-text">
                    {showGame
                      ? gameTitle(round.modeId)
                      : regionsText(round.regions, round.territories)}
                  </span>
                </span>
                <span className="scores-sub">
                  {showGame
                    ? `${BY_METHOD[round.method]}, ${regionsText(round.regions, round.territories)}`
                    : BY_METHOD[round.method]}
                </span>
              </td>
              <td className="scores-number">
                <Score round={round} />
              </td>
              <td className="scores-number scores-time">
                <Duration ms={round.durationMs} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Show more" under a list of rounds, and why it failed if it did. */
export function MoreRounds({ scores }: { scores: Scores }) {
  const { more, canShowMore, showMore } = scores;
  const loading = more?.status === 'loading';
  return (
    <>
      {more?.status === 'error' && (
        <p role="alert" className="scores-more-error">
          {more.unreachable
            ? 'Can’t reach the server right now, so no more rounds can be shown.'
            : 'Something went wrong loading more rounds.'}
        </p>
      )}
      {canShowMore && (
        // aria-disabled rather than disabled while loading, so it keeps focus.
        <button
          type="button"
          className="button scores-more"
          aria-disabled={loading}
          onClick={showMore}
        >
          {loading ? 'Loading…' : 'Show 5 more'}
        </button>
      )}
    </>
  );
}

/** How long a round took, as a clock shows it. */
export function Duration({ ms }: { ms: number }) {
  return <time dateTime={isoDuration(ms)}>{formatClock(ms)}</time>;
}

export function Score({ round }: { round: { score: number; total: number } }) {
  return (
    <>
      <strong>{round.score}</strong> / {round.total}
    </>
  );
}
