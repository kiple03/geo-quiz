import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import { useAuth } from '../auth/authContext';
import type { BoardSummary } from '../data/leaderboards';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { DEFAULT_QUESTION_COUNT, type AnswerMethod } from '../game/engine/types';
import { tileGroups } from '../game/modes/tiles';
import { ANSWER_METHOD_LABELS, leaderboardLink } from '../game/settings';
import { focusInPlace } from '../ui/focusInPlace';
import { IslandMark } from '../ui/Island';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { formatClock, isoDuration, ordinal } from './format';
import { boardKey, errorMessage, type BackFromBoard } from './leaderboard/boardsLinks';
import './LeaderboardsScreen.css';
import './ScoresScreen.css';
import './scoresTable.css';

type Loaded =
  | { request: string; status: 'ready'; boards: BoardSummary[] }
  | { request: string; status: 'error'; message: string };

/**
 * The leaderboards' first page (ADR 0046): the world board of every game and answer
 * method, grouped and ordered like the home page's games, each with who is 1st and the
 * player's own place, and opening the full board (where the regions are).
 */
function LeaderboardsScreen() {
  const { state } = useAuth();
  const api = useLeaderboardsApi();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = state.status === 'user' ? state.user.username : null;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  // Waits for the session, so a logged-in player's ranks aren't loaded twice.
  const request = state.status === 'loading' ? null : JSON.stringify([username, attempt]);
  useEffect(() => {
    if (request === null) return;
    let current = true;
    api.boards().then(
      (boards) => {
        if (current) setLoaded({ request, status: 'ready', boards });
      },
      (error: unknown) => {
        if (current)
          setLoaded({ request, status: 'error', message: errorMessage(error, 'leaderboards') });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request]);
  const result = loaded?.request === request ? loaded : null;

  function retry() {
    headingRef.current?.focus();
    setAttempt((n) => n + 1);
  }

  let content;
  if (result === null) {
    content = <p>Loading the leaderboards…</p>;
  } else if (result.status === 'error') {
    content = (
      <div role="alert">
        <p>{result.message}</p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else {
    content = <Boards boards={result.boards} username={username} />;
  }

  return (
    <section className="leaderboards-screen">
      <PageTitle title={pageTitle('Leaderboards')} />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboards
      </h1>
      <p className="scores-lede">
        Each player’s best round of {DEFAULT_QUESTION_COUNT} questions on the whole world. Open one
        to see everyone, and the regions.
      </p>
      {content}
    </section>
  );
}

function Boards({ boards, username }: { boards: BoardSummary[]; username: string | null }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const listRef = useRef<HTMLDivElement>(null);
  const backFrom = (location.state as Partial<BackFromBoard> | null)?.board;

  // "← All leaderboards" on a board: focus its line, where the player left. Back and a
  // reload put the page where it was (app/pageScroll), so the focus mustn't move it.
  useEffect(() => {
    if (backFrom === undefined) return;
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-board]') ?? [];
    const line = [...links].find((link) => link.dataset.board === backFrom);
    if (navigationType === 'POP') line?.focus({ preventScroll: true });
    else focusInPlace(line ?? null);
  }, [backFrom, navigationType]);

  const byKey = new Map(boards.map((board) => [boardKey(board.modeId, board.method), board]));
  const loggedIn = username !== null;
  return (
    <div ref={listRef}>
      {tileGroups().map(({ group, tiles }) => {
        const headingId = `leaderboards-group-${group.id}`;
        const lines = tiles.flatMap((tile) =>
          tile.modes.flatMap((mode) => mode.answerMethods.map((method) => ({ mode, method }))),
        );
        return (
          <section key={group.id} aria-labelledby={headingId}>
            <h2 id={headingId} className="scores-group">
              {group.label}
            </h2>
            <div className="scores-table-wrap">
              <table className="scores-table leaderboards-table" aria-labelledby={headingId}>
                <colgroup>
                  <col />
                  <col className="leaderboards-col-first" />
                  {loggedIn && <col className="leaderboards-col-you" />}
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Game</th>
                    <th scope="col">In 1st</th>
                    {loggedIn && (
                      <th scope="col" className="scores-number">
                        You
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {lines.map(({ mode, method }) => (
                    <BoardLine
                      key={boardKey(mode.id, method)}
                      modeId={mode.id}
                      title={mode.title}
                      method={method}
                      board={byKey.get(boardKey(mode.id, method))}
                      username={username}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** One board's line: the game, who is 1st, and the player's own place. */
function BoardLine({
  modeId,
  title,
  method,
  board,
  username,
}: {
  modeId: string;
  title: string;
  method: AnswerMethod;
  board: BoardSummary | undefined;
  username: string | null;
}) {
  const first = board?.first;
  const firstIsYou =
    first !== undefined &&
    username !== null &&
    first.username.toLowerCase() === username.toLowerCase();
  const yourRank = board?.yourRank ?? null;
  return (
    <tr className="leaderboards-line">
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link
            to={leaderboardLink(modeId, method, [])!}
            className="scores-lead-text scores-game-link leaderboards-link"
            data-board={boardKey(modeId, method)}
          >
            {title}
            <span className="visually-hidden">, {ANSWER_METHOD_LABELS[method].toLowerCase()}</span>
          </Link>
        </span>
        <span className="scores-sub" aria-hidden="true">
          {ANSWER_METHOD_LABELS[method].toLowerCase()}
        </span>
      </td>
      {first ? (
        <td className="leaderboards-first">
          <span className="leaderboards-name">
            {firstIsYou && <IslandMark name={first.username} className="leaderboard-island" />}
            <span className="scores-lead-text">{first.username}</span>
          </span>
          <span className="leaderboards-result figure">
            {first.score < first.total && (
              <>
                {first.score}/{first.total} ·{' '}
              </>
            )}
            <time dateTime={isoDuration(first.durationMs, { tenths: true })}>
              {formatClock(first.durationMs, { tenths: true })}
            </time>
          </span>
        </td>
      ) : (
        <td className="scores-none">nobody yet</td>
      )}
      {username !== null && (
        <td className="scores-number">
          {yourRank !== null && board ? (
            <>
              <span
                className={`leaderboards-rank figure${yourRank === 1 ? ' leaderboards-rank--first' : ''}`}
              >
                {ordinal(yourRank)}
              </span>
              <span className="scores-sub">of {board.players}</span>
            </>
          ) : (
            <span className="scores-none" aria-label="not on it">
              –
            </span>
          )}
        </td>
      )}
    </tr>
  );
}

export default LeaderboardsScreen;
