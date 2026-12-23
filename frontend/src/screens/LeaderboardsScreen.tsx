import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { useAtlasSearch } from '../app/atlasSearch';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import type { Boards, FillBoardSummary, LeaderboardEntry } from '../data/leaderboards';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { FILL_ID, FILL_TITLE, fillBoardLink } from '../game/fill/fillSettings';
import { isFillTile, tileGroups } from '../game/modes/tiles';
import RegionPicker from '../game/RegionPicker';
import { ANSWER_METHOD_LABELS, leaderboardLink, roundConfigFromSearch } from '../game/settings';
import { focusInPlace } from '../ui/focusInPlace';
import { IslandMark } from '../ui/Island';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { formatClock, isoDuration, ordinal } from './format';
import {
  boardKey,
  boardsChoice,
  boardsSearchFor,
  errorMessage,
  type BackFromBoard,
} from './leaderboard/boardsLinks';
import { isPlayer } from './leaderboard/isPlayer';
import { regionChoice, regionsForChoice, WORLD } from './regionChoice';
import { regionsText } from './scores/scoresLinks';
import './LeaderboardScreen.css';
import './LeaderboardsScreen.css';
import './ScoresScreen.css';
import './scoresTable.css';

type Loaded =
  | { request: string; status: 'ready'; boards: Boards }
  | { request: string; status: 'error'; message: string };

/**
 * The leaderboards' first page (ADR 0056): a region is picked, and every game and answer
 * method has a line with that region's top three and the player's own place, opening the full
 * board. A flag on a region counts the boards the player is 1st on there. It opens on the
 * region in the URL, else the one the player last played.
 */
function LeaderboardsScreen() {
  const { state } = useAuth();
  const api = useLeaderboardsApi();
  const [searchParams, setSearchParams] = useSearchParams();
  const atlas = useAtlasSearch();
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

  const inUrl = boardsChoice(searchParams);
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
    const { lastRegion } = result.boards;
    // The server knows what a logged-in player played last. For others it is the region this
    // tab last had, on the home page or in a game.
    const last =
      username !== null
        ? lastRegion === null
          ? []
          : [lastRegion]
        : roundConfigFromSearch('', new URLSearchParams(atlas)).regions;
    content = (
      <RegionBoards
        boards={result.boards}
        choice={inUrl ?? regionChoice(last) ?? WORLD}
        onChoose={(choice) => setSearchParams(boardsSearchFor(choice), { replace: true })}
        username={username}
      />
    );
  }

  return (
    <section className="leaderboards-screen">
      <PageTitle
        title={pageTitle('Leaderboards', ...(inUrl ? [regionsText(regionsForChoice(inUrl))] : []))}
      />
      <BackLine />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboards
      </h1>
      <p className="scores-lede">
        Pick a region, then open a game to see its whole leaderboard.
        {username !== null && ' A flag counts your 1st places.'}
      </p>
      {content}
    </section>
  );
}

function RegionBoards({
  boards,
  choice,
  onChoose,
  username,
}: {
  boards: Boards;
  choice: string;
  onChoose: (choice: string) => void;
  username: string | null;
}) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const listRef = useRef<HTMLDivElement>(null);
  const backFrom = (location.state as Partial<BackFromBoard> | null)?.board;

  // "← Europe: all games" on a board: focus its line, where the player left. Back and a
  // reload put the page where it was (app/pageScroll), so the focus mustn't move it.
  useEffect(() => {
    if (backFrom === undefined) return;
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-board]') ?? [];
    const line = [...links].find((link) => link.dataset.board === backFrom);
    if (navigationType === 'POP') line?.focus({ preventScroll: true });
    else focusInPlace(line ?? null);
  }, [backFrom, navigationType]);

  const regions = regionsForChoice(choice);
  const loggedIn = username !== null;
  return (
    <div ref={listRef}>
      <RegionPicker
        legend="Region"
        className="leaderboards-regions"
        regions={regions}
        onChoose={(chosen) => onChoose(regionChoice(chosen) ?? WORLD)}
        badge={(value) => {
          const n = firstPlaces(boards, regionsForChoice(value)[0] ?? null);
          return (
            n > 0 && (
              <span className="leaderboards-flag">
                <Flag />
                <span aria-hidden="true">{n}</span>
                <span className="visually-hidden">
                  1st on {n} {n === 1 ? 'board' : 'boards'}
                </span>
              </span>
            )
          );
        }}
      />
      <h2 id="leaderboards-region" className="leaderboards-region">
        {regionsText(regions)}
      </h2>
      <div className="scores-table-wrap">
        <table className="scores-table leaderboards-table" aria-labelledby="leaderboards-region">
          <colgroup>
            <col />
            <col className="leaderboards-col-place" />
            <col className="leaderboards-col-place scores-wide" />
            <col className="leaderboards-col-place scores-wide" />
            {loggedIn && <col className="leaderboards-col-you" />}
            <col className="leaderboards-col-open" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Game</th>
              <th scope="col">1st</th>
              <th scope="col" className="scores-wide">
                2nd
              </th>
              <th scope="col" className="scores-wide">
                3rd
              </th>
              {loggedIn && (
                <th scope="col" className="scores-number">
                  You
                </th>
              )}
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {linesOf(boards, regions).map((line) => (
              <BoardLine key={line.key} line={line} username={username} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** How many of a region's boards the player is 1st on. */
const firstPlaces = ({ boards, fillBoards }: Boards, region: string | null) =>
  [...boards, ...fillBoards].filter((board) => board.region === region && board.yourRank === 1)
    .length;

/** A line on the first page: a board, and what is known of it. */
interface Line {
  key: string;
  to: { pathname: string; search: string };
  title: string;
  /** Under the title: how the game is answered, or which map. */
  sub: string;
  /** Undefined when nobody is on it. */
  board: { players: number; top: LeaderboardEntry[]; yourRank: number | null } | undefined;
}

/** Every board of a region (none: the whole world), in the order of the home page's games. */
function linesOf({ boards, fillBoards }: Boards, regions: string[]): Line[] {
  const region = regions[0] ?? null;
  const tiles = tileGroups().flatMap((group) => group.tiles);
  return tiles.flatMap((tile): Line[] =>
    isFillTile(tile)
      ? [false, true].map((hard) => {
          const map = hard ? 'hard' : 'normal';
          return {
            key: boardKey(FILL_ID, map),
            to: fillBoardLink({ region, hard }),
            title: FILL_TITLE,
            sub: `${map} map`,
            board: inRoundsShape(fillBoards.find((b) => b.region === region && b.hard === hard)),
          };
        })
      : tile.modes.flatMap((mode) =>
          mode.answerMethods.map((method) => ({
            key: boardKey(mode.id, method),
            to: leaderboardLink(mode.id, method, regions)!,
            title: mode.title,
            sub: ANSWER_METHOD_LABELS[method].toLowerCase(),
            board: boards.find(
              (b) => b.modeId === mode.id && b.method === method && b.region === region,
            ),
          })),
        ),
  );
}

/** A board of Fill the map in the shape of the others: countries found as the score. */
const inRoundsShape = (board: FillBoardSummary | undefined): Line['board'] =>
  board && { ...board, top: board.top.map(({ found, ...entry }) => ({ ...entry, score: found })) };

/** One board's line: the game, its top three, and the player's own place. */
function BoardLine({ line, username }: { line: Line; username: string | null }) {
  const { board } = line;
  const yourRank = board?.yourRank ?? null;
  return (
    <tr className="leaderboards-line">
      <td className="leaderboards-game">
        <Link to={line.to} className="leaderboards-link" data-board={line.key}>
          {line.title}
          <span className="visually-hidden">, {line.sub}</span>
        </Link>
        <span className="scores-sub" aria-hidden="true">
          {line.sub}
        </span>
      </td>
      {[0, 1, 2].map((place) => {
        const entry = board?.top[place];
        return (
          <td key={place} className={place > 0 ? 'scores-wide' : undefined}>
            {entry ? (
              <PlayerInPlace entry={entry} place={place + 1} you={isPlayer(username)(entry)} />
            ) : (
              place === 0 && <span className="scores-none">nobody yet</span>
            )}
          </td>
        );
      })}
      {username !== null && (
        <td className="scores-number">
          {yourRank !== null ? (
            <>
              <span
                className={`leaderboards-rank figure${yourRank === 1 ? ' leaderboards-rank--first' : ''}`}
              >
                {ordinal(yourRank)}
              </span>
              <span className="scores-sub">of {board?.players}</span>
            </>
          ) : (
            <span className="scores-none" aria-label="not on it">
              –
            </span>
          )}
        </td>
      )}
      <td className="leaderboards-open" aria-hidden="true">
        <svg viewBox="0 0 8 14">
          <path d="M1 1l6 6-6 6" />
        </svg>
      </td>
    </tr>
  );
}

/** A player in the top three, with their score when it isn't full, and their time. */
function PlayerInPlace({
  entry,
  place,
  you,
}: {
  entry: LeaderboardEntry;
  place: number;
  you: boolean;
}) {
  return (
    <>
      <span className={`leaderboards-name${you ? ' leaderboards-name--you' : ''}`}>
        <IslandMark name={entry.username} className="leaderboard-island" />
        <span className="scores-lead-text">{entry.username}</span>
      </span>
      <span className="leaderboards-result figure">
        {/* Tied with the one before: not the place the column says. */}
        {entry.rank !== place && <>{ordinal(entry.rank)} · </>}
        {entry.score < entry.total && (
          <>
            {entry.score}/{entry.total} ·{' '}
          </>
        )}
        <time dateTime={isoDuration(entry.durationMs, { tenths: true })}>
          {formatClock(entry.durationMs, { tenths: true })}
        </time>
      </span>
    </>
  );
}

/** A flag on a hilltop: a 1st place. */
const Flag = () => (
  <svg viewBox="0 0 14 16" aria-hidden="true">
    <path d="M2 16V1" />
    <path className="leaderboards-flag-cloth" d="M2 1l11 4-11 4z" />
  </svg>
);

export default LeaderboardsScreen;
