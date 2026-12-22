import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import type { FillBoard } from '../data/fillResults';
import { useFillResultsApi } from '../data/fillResultsContext';
import type { BoardSummary, LeaderboardEntry } from '../data/leaderboards';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { DEFAULT_QUESTION_COUNT } from '../game/engine/types';
import { FILL_ID, FILL_TITLE, fillBoardLink } from '../game/fill/fillSettings';
import { isFillTile, tileGroups } from '../game/modes/tiles';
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
  | { request: string; status: 'ready'; boards: BoardSummary[]; fill: FillBoards }
  | { request: string; status: 'error'; message: string };

/** Fill the map's world boards; null for one that couldn't be loaded. */
interface FillBoards {
  normal: FillBoard | null;
  hard: FillBoard | null;
}

/**
 * The leaderboards' first page (ADR 0046): the world board of every game and answer
 * method, grouped and ordered like the home page's games, each with who is 1st and the
 * player's own place, and opening the full board (where the regions are). Fill the map
 * has a line each for its normal and hard map (ADR 0054), from requests of their own: if only
 * one of those fails, its line says so.
 */
function LeaderboardsScreen() {
  const { state } = useAuth();
  const api = useLeaderboardsApi();
  const fillApi = useFillResultsApi();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = state.status === 'user' ? state.user.username : null;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  // Waits for the session, so a logged-in player's ranks aren't loaded twice.
  const request = state.status === 'loading' ? null : JSON.stringify([username, attempt]);
  useEffect(() => {
    if (request === null) return;
    let current = true;
    const fillBoard = (hard: boolean) => fillApi.board({ region: null, hard }).catch(() => null);
    Promise.all([api.boards(), fillBoard(false), fillBoard(true)]).then(
      ([boards, normal, hard]) => {
        if (current) setLoaded({ request, status: 'ready', boards, fill: { normal, hard } });
      },
      (error: unknown) => {
        if (current)
          setLoaded({ request, status: 'error', message: errorMessage(error, 'leaderboards') });
      },
    );
    return () => {
      current = false;
    };
  }, [api, fillApi, request]);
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
    content = <Boards boards={result.boards} fill={result.fill} username={username} />;
  }

  return (
    <section className="leaderboards-screen">
      <PageTitle title={pageTitle('Leaderboards')} />
      <BackLine />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboards
      </h1>
      <p className="scores-lede">
        Each player’s best on the whole world: a round of {DEFAULT_QUESTION_COUNT} questions, or one
        filled map. Open one to see everyone, and the regions.
      </p>
      {content}
    </section>
  );
}

function Boards({
  boards,
  fill,
  username,
}: {
  boards: BoardSummary[];
  fill: FillBoards;
  username: string | null;
}) {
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
        const lines: Line[] = tiles.flatMap((tile) =>
          isFillTile(tile)
            ? [fillLine('normal', fill.normal, username), fillLine('hard', fill.hard, username)]
            : tile.modes.flatMap((mode) =>
                mode.answerMethods.map((method) => {
                  const key = boardKey(mode.id, method);
                  return {
                    key,
                    to: leaderboardLink(mode.id, method, [])!,
                    title: mode.title,
                    sub: ANSWER_METHOD_LABELS[method].toLowerCase(),
                    board: byKey.get(key),
                  };
                }),
              ),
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
                  {lines.map((line) => (
                    <BoardLine key={line.key} line={line} username={username} />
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

/** A line on the first page: a board, and what is known of it. */
interface Line {
  key: string;
  to: string | { pathname: string; search: string };
  title: string;
  /** Under the title: how the game is answered, or which map. */
  sub: string;
  /** Undefined when nobody is on it; null when it couldn't be loaded. */
  board: Pick<BoardSummary, 'players' | 'first' | 'yourRank'> | null | undefined;
}

/** A line of Fill the map (ADR 0054): its board in the shape of the others, found as the score. */
function fillLine(map: keyof FillBoards, fill: FillBoard | null, username: string | null): Line {
  const line = {
    key: boardKey(FILL_ID, map),
    to: fillBoardLink({ region: null, hard: map === 'hard' }),
    title: FILL_TITLE,
    sub: `${map} map`,
  };
  if (fill === null) return { ...line, board: null };
  const asEntry = ({ found, ...entry }: FillBoard['entries'][number]): LeaderboardEntry => ({
    ...entry,
    score: found,
  });
  const top = fill.entries[0];
  const mine =
    fill.you ??
    fill.entries.find(
      (entry) => username !== null && entry.username.toLowerCase() === username.toLowerCase(),
    );
  return {
    ...line,
    board: top && {
      players: fill.players,
      first: asEntry(top),
      yourRank: mine?.rank ?? null,
    },
  };
}

/** One board's line: the game, who is 1st, and the player's own place. */
function BoardLine({ line, username }: { line: Line; username: string | null }) {
  const { board } = line;
  const first = board?.first;
  const firstIsYou =
    first !== undefined &&
    username !== null &&
    first.username.toLowerCase() === username.toLowerCase();
  const yourRank = board?.yourRank ?? null;
  const players = board?.players ?? 0;
  return (
    <tr className="leaderboards-line">
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link
            to={line.to}
            className="scores-lead-text scores-game-link leaderboards-link"
            data-board={line.key}
          >
            {line.title}
            <span className="visually-hidden">, {line.sub}</span>
          </Link>
        </span>
        <span className="scores-sub" aria-hidden="true">
          {line.sub}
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
        <td className="scores-none">{board === null ? 'can’t be shown' : 'nobody yet'}</td>
      )}
      {username !== null && (
        <td className="scores-number">
          {yourRank !== null ? (
            <>
              <span
                className={`leaderboards-rank figure${yourRank === 1 ? ' leaderboards-rank--first' : ''}`}
              >
                {ordinal(yourRank)}
              </span>
              <span className="scores-sub">of {players}</span>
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
