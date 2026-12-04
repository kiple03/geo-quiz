import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import type { Leaderboard, LeaderboardEntry } from '../data/leaderboards';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { DEFAULT_QUESTION_COUNT } from '../game/engine/types';
import { findGameMode, gameModes } from '../game/modes/registry';
import { regionsLabel } from '../game/regions';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import ChipPicker from './ChipPicker';
import { dateFormat, formatDuration } from './format';
import './LeaderboardScreen.css';
import './scoresTable.css';
import { REGION_OPTIONS, regionChoice, searchForRegionChoice } from './regionChoice';

/** The answer to one request for a board. */
type Loaded =
  | { request: string; status: 'ready'; board: Leaderboard }
  | { request: string; status: 'error'; message: string };

const GAME_OPTIONS = gameModes.map(({ id, title }) => ({ value: id, label: title }));

/**
 * A leaderboard (ADR 0014): each player's best round in one game, on the whole world
 * or one region, chosen on the screen and kept in the URL
 * (`/leaderboard/map-click?region=europe`). Public; a logged-in player sees their own
 * row marked, and their place below the top when they aren't in it.
 */
function LeaderboardScreen() {
  const { modeId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { state } = useAuth();
  const api = useLeaderboardsApi();
  const mode = findGameMode(modeId);
  const { regions } = roundConfigFromSearch(modeId, searchParams);
  // Undefined for several regions: no board stands for them.
  const region = regions.length > 1 ? undefined : (regions[0] ?? null);
  const username = state.status === 'user' ? state.user.username : null;
  // Bumped by "Try again": a new request, so the board loads again.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Which board the screen shows, for whom (the server adds the player's own entry). An
  // answer for another request (an earlier choice or player) is ignored. Waits for the
  // session, so a logged-in player's board isn't loaded twice.
  const request =
    mode && region !== undefined && state.status !== 'loading'
      ? JSON.stringify([mode.id, region, username, attempt])
      : null;
  useEffect(() => {
    if (request === null || !mode || region === undefined) return;
    let current = true;
    api.board(mode.id, region).then(
      (board) => {
        if (current) setLoaded({ request, status: 'ready', board });
      },
      (error: unknown) => {
        if (current) setLoaded({ request, status: 'error', message: errorMessage(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request, mode, region]);

  const result = loaded?.request === request ? loaded : null;

  if (!mode) {
    return (
      <section className="leaderboard-screen">
        <h1>Leaderboard</h1>
        <p>There is no game called “{modeId}”.</p>
        <p>
          <Link to="/leaderboard">See the leaderboards</Link>
        </p>
      </section>
    );
  }

  const search = roundSearchFor({ regions });
  const chooseGame = (id: string) =>
    navigate({ pathname: `/leaderboard/${id}`, search }, { replace: true });
  const chooseRegion = (value: string) =>
    setSearchParams(searchForRegionChoice(value), { replace: true });

  function retry() {
    // "Try again" is about to disappear: keep focus on the screen instead of the page.
    headingRef.current?.focus();
    setAttempt((n) => n + 1);
  }

  const boardTitle = `${mode.title}: ${regionsLabel(regions) ?? 'Whole world'}`;

  let content;
  if (region === undefined) {
    content = (
      <p>Rounds on several regions aren’t ranked. Choose the whole world or one region above.</p>
    );
  } else if (result === null) {
    content = <p>Loading the leaderboard…</p>;
  } else if (result.status === 'error') {
    content = (
      <div role="alert">
        <p>{result.message}</p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else if (result.board.entries.length === 0) {
    content = (
      <p>
        No ranked rounds yet.{' '}
        <Link to={{ pathname: `/play/${mode.id}`, search }}>Play {mode.title}</Link> and be the
        first.
      </p>
    );
  } else {
    content = <BoardTable board={result.board} title={boardTitle} username={username} />;
  }

  return (
    <section className="leaderboard-screen">
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboard
      </h1>
      <p className="leaderboard-rules">
        Each player’s best round of {DEFAULT_QUESTION_COUNT} questions: the most right answers
        first, then the fastest. Rounds on several regions don’t count.
        {state.status === 'anonymous' && (
          <>
            {' '}
            <Link to="/login" state={authLinkState(location)}>
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/register" state={authLinkState(location)}>
              register
            </Link>{' '}
            to get on the board.
          </>
        )}
      </p>
      <ChipPicker
        legend="Game"
        name="game"
        options={GAME_OPTIONS}
        checked={mode.id}
        onChoose={chooseGame}
      />
      <ChipPicker
        legend="Region"
        name="region"
        options={REGION_OPTIONS}
        checked={regionChoice(regions)}
        onChoose={chooseRegion}
        className="leaderboard-region-picker"
      />
      <section className="leaderboard-board" aria-labelledby="leaderboard-board-heading">
        <h2 id="leaderboard-board-heading">{boardTitle}</h2>
        {content}
      </section>
    </section>
  );
}

function BoardTable({
  board,
  title,
  username,
}: {
  board: Leaderboard;
  title: string;
  username: string | null;
}) {
  const isYou = (entry: LeaderboardEntry) =>
    username !== null && entry.username.toLowerCase() === username.toLowerCase();
  return (
    // Scrolls sideways on a narrow screen instead of squeezing the columns.
    <div className="scores-table-wrap">
      <table className="scores-table" aria-label={title}>
        <thead>
          <tr>
            <th scope="col" className="scores-number">
              Rank
            </th>
            <th scope="col">Player</th>
            <th scope="col" className="scores-number">
              Score
            </th>
            <th scope="col" className="scores-number">
              Time
            </th>
            <th scope="col">Date</th>
          </tr>
        </thead>
        <tbody>
          {board.entries.map((entry) => (
            <EntryRow key={entry.username} entry={entry} you={isYou(entry)} />
          ))}
        </tbody>
        {board.you && (
          // Below the top: the player's own place.
          <tbody className="leaderboard-you">
            <EntryRow entry={board.you} you />
          </tbody>
        )}
      </table>
    </div>
  );
}

function EntryRow({ entry, you }: { entry: LeaderboardEntry; you: boolean }) {
  return (
    <tr className={you ? 'leaderboard-row--you' : undefined}>
      <td className="scores-number">{entry.rank}</td>
      <td>
        {entry.username}
        {you && <span className="leaderboard-you-label"> (you)</span>}
      </td>
      <td className="scores-number">
        <strong>{entry.score}</strong> / {entry.total}
      </td>
      <td className="scores-number">{formatDuration(entry.durationMs, { tenths: true })}</td>
      <td>
        <time dateTime={new Date(entry.savedAt).toISOString()}>
          {dateFormat.format(entry.savedAt)}
        </time>
      </td>
    </tr>
  );
}

/** `/leaderboard`: the first game's board, keeping a chosen region. */
export function LeaderboardIndex() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: `/leaderboard/${gameModes[0].id}`, search }} replace />;
}

/** Why the board couldn't be shown. A rate limit (429, ADR 0015) says how long to wait. */
function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (!error.reachedApi)
      return 'Can’t reach the server right now, so the leaderboard can’t be shown.';
    if (error.status === 429) return error.message;
  }
  return 'Something went wrong loading the leaderboard.';
}

export default LeaderboardScreen;
