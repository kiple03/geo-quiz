import { useEffect, useRef, useState, type Ref } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import type { Leaderboard, LeaderboardEntry } from '../data/leaderboards';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { DEFAULT_QUESTION_COUNT } from '../game/engine/types';
import { findGameMode, gameModes } from '../game/modes/registry';
import { roundTitleParts } from '../game/roundTitle';
import {
  ANSWER_METHOD_LABELS,
  defaultAnswerMethod,
  roundConfigFromSearch,
  roundSearchFor,
} from '../game/settings';
import type { AnswerMethod } from '../game/engine/types';
import AnswerChoice from '../game/start/AnswerChoice';
import CountriesChoice from '../game/start/CountriesChoice';
import ChipPicker from '../ui/ChipPicker';
import { useNarrow } from '../ui/useNarrow';
import Highlighter from '../ui/Highlighter';
import { IslandMark } from '../ui/Island';
import BoardPeaks from './leaderboard/BoardPeaks';
import FilterSlip from './leaderboard/FilterSlip';
import { dateFormat, formatBehind, formatClock, isoDuration } from './format';
import './LeaderboardScreen.css';
import './scoresTable.css';
import { REGION_OPTIONS, regionChoice, regionsForChoice } from './regionChoice';
import { regionsText } from './scores/scoresLinks';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/** The answer to one request for a board. */
type Loaded =
  | { request: string; status: 'ready'; board: Leaderboard; username: string | null }
  | { request: string; status: 'error'; message: string };

const GAME_OPTIONS = gameModes.map(({ id, title }) => ({ value: id, label: title }));

/**
 * A leaderboard (ADR 0014): each player's best round in one game, on the whole world
 * or one region, countries only or with territories too (ADR 0027), chosen on the screen and kept in the URL
 * (`/leaderboard/map-click?region=europe`). Public; a logged-in player sees their own
 * row marked, and their place below the top when they aren't in it. On a phone the choices
 * fold up into a slip that names the board (ADR 0040). While another board loads, the last
 * one stays, dimmed, so the page keeps its height.
 */
function LeaderboardScreen() {
  const { modeId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { state } = useAuth();
  const api = useLeaderboardsApi();
  const mode = findGameMode(modeId);
  const { regions, answerMethod, territories } = roundConfigFromSearch(modeId, searchParams);
  // Undefined for several regions: no board stands for them.
  const region = regions.length > 1 ? undefined : (regions[0] ?? null);
  const username = state.status === 'user' ? state.user.username : null;
  // Bumped by "Try again": a new request, so the board loads again.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const narrow = useNarrow();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Which board the screen shows, for whom (the server adds the player's own entry). An
  // answer for another request (an earlier choice or player) is ignored. Waits for the
  // session, so a logged-in player's board isn't loaded twice.
  const request =
    mode && region !== undefined && state.status !== 'loading'
      ? JSON.stringify([mode.id, answerMethod, region, territories, username, attempt])
      : null;
  useEffect(() => {
    if (request === null || !mode || region === undefined) return;
    let current = true;
    api.board(mode.id, answerMethod, region, territories).then(
      (board) => {
        if (current) setLoaded({ request, status: 'ready', board, username });
      },
      (error: unknown) => {
        if (current) setLoaded({ request, status: 'error', message: errorMessage(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request, mode, answerMethod, region, territories, username]);

  const result = loaded?.request === request ? loaded : null;

  if (!mode) {
    return (
      <section className="leaderboard-screen">
        <PageTitle title={pageTitle('Leaderboard')} />
        <h1>Leaderboard</h1>
        <p>There is no game called “{modeId}”.</p>
        <p>
          <Link to="/leaderboard">See the leaderboards</Link>
        </p>
      </section>
    );
  }

  const search = roundSearchFor({ modeId: mode.id, answerMethod, regions, territories });
  // Another game keeps the answer method when it offers it: "Type the name" on capitals
  // goes to typing on flags, but "Pick the flag" can only be picked.
  const chooseGame = (id: string) => {
    const offered = findGameMode(id)?.answerMethods.includes(answerMethod);
    const method = offered ? answerMethod : defaultAnswerMethod(id);
    navigate(
      {
        pathname: `/leaderboard/${id}`,
        search: roundSearchFor({ modeId: id, answerMethod: method, regions, territories }),
      },
      { replace: true },
    );
  };
  const chooseMethod = (method: AnswerMethod) =>
    setSearchParams(
      roundSearchFor({
        modeId: mode.id,
        answerMethod: method,
        regions,
        territories,
      }),
      { replace: true },
    );
  const chooseRegion = (value: string) =>
    setSearchParams(
      roundSearchFor({
        modeId: mode.id,
        answerMethod,
        regions: regionsForChoice(value),
        territories,
      }),
      { replace: true },
    );
  const chooseTerritories = (on: boolean) =>
    setSearchParams(roundSearchFor({ modeId: mode.id, answerMethod, regions, territories: on }), {
      replace: true,
    });

  function retry() {
    // "Try again" is about to disappear: keep focus on the screen instead of the page.
    headingRef.current?.focus();
    setAttempt((n) => n + 1);
  }

  // The game, the method (for a game with several), the region and territories when
  // asked: "Name the capital, typing: Europe", "Pick the flag: Europe, with territories".
  const methodLabel =
    mode.answerMethods.length > 1 ? `, ${ANSWER_METHOD_LABELS[answerMethod].toLowerCase()}` : '';
  const boardTitle = `${mode.title}${methodLabel}: ${regionsText(regions, territories)}`;
  // The tab's title names the board like the game page's heading (ADR 0031), with the
  // territories setting, as each setting is its own board; several regions are on none,
  // so they are left out: "Leaderboard · Name the capital · Europe · with territories".
  const leaderboardTitle = pageTitle(
    'Leaderboard',
    ...roundTitleParts(mode, { answerMethod, regions: region === undefined ? [] : regions }),
    territories && 'with territories',
  );

  let content;
  if (region === undefined) {
    content = (
      <p>Rounds on several regions aren’t ranked. Choose the whole world or one region above.</p>
    );
  } else if (result === null) {
    // Not a board loaded for someone else: it may have their own row, marked "(you)".
    const last =
      loaded?.status === 'ready' && loaded.username === username && loaded.board.entries.length > 0
        ? loaded
        : null;
    content = (
      <div className="leaderboard-loading">
        <p>Loading the leaderboard…</p>
        {last && (
          <div className="leaderboard-last" inert aria-hidden="true">
            <BoardPeaks
              key={last.request}
              entries={last.board.entries}
              isYou={isPlayer(username)}
            />
            <BoardTable board={last.board} title="" isYou={isPlayer(username)} />
          </div>
        )}
      </div>
    );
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
        <Link to={{ pathname: `/games/${mode.id}`, search }}>Play {mode.title}</Link> and be the
        first.
      </p>
    );
  } else {
    const isYou = isPlayer(username);
    content = (
      <>
        {/* Its own key per board, so the peaks rise again when the board changes. */}
        <BoardPeaks key={result.request} entries={result.board.entries} isYou={isYou} />
        <BoardTable board={result.board} title={boardTitle} isYou={isYou} />
      </>
    );
  }

  const rules = (
    <p className="leaderboard-rules">
      Each player’s best round of {DEFAULT_QUESTION_COUNT} questions: the most right answers first,
      then the fastest. Rounds on several regions don’t count.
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
  );
  const choices = (
    <>
      <ChipPicker
        legend="Game"
        name="game"
        options={GAME_OPTIONS}
        checked={mode.id}
        onChoose={chooseGame}
      />
      <AnswerChoice mode={mode} answerMethod={answerMethod} onChoose={chooseMethod} />
      <ChipPicker
        legend="Region"
        name="region"
        options={REGION_OPTIONS}
        checked={regionChoice(regions)}
        onChoose={chooseRegion}
      />
      <CountriesChoice
        mode={mode}
        regions={regions}
        territories={territories}
        onChoose={chooseTerritories}
      />
    </>
  );

  return (
    <section className="leaderboard-screen">
      <PageTitle title={leaderboardTitle} />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboard
      </h1>
      {narrow ? (
        <FilterSlip
          title={mode.title}
          details={`${ANSWER_METHOD_LABELS[answerMethod]} · ${regionsText(regions, territories)}`}
        >
          {choices}
        </FilterSlip>
      ) : (
        <>
          {rules}
          {choices}
        </>
      )}
      <section className="leaderboard-board" aria-labelledby="leaderboard-board-heading">
        {/* On a phone the slip names the board already. */}
        <h2 id="leaderboard-board-heading" className={narrow ? 'visually-hidden' : undefined}>
          {boardTitle}
        </h2>
        {content}
      </section>
      {narrow && rules}
    </section>
  );
}

/** Whether an entry is the logged-in player's: usernames are unique ignoring case. */
function isPlayer(username: string | null) {
  return (entry: LeaderboardEntry) =>
    username !== null && entry.username.toLowerCase() === username.toLowerCase();
}

function BoardTable({
  board,
  title,
  isYou,
}: {
  board: Leaderboard;
  title: string;
  isYou: (entry: LeaderboardEntry) => boolean;
}) {
  const [youRow, setYouRow] = useState<HTMLTableRowElement | null>(null);
  // The best perfect round, which every other perfect round is measured against.
  const leader = board.entries[0];
  const best = leader && leader.score === leader.total ? leader : null;
  const row = (entry: LeaderboardEntry, you: boolean) => (
    <EntryRow
      key={entry.username}
      entry={entry}
      you={you}
      best={best}
      rowRef={you ? setYouRow : undefined}
    />
  );
  return (
    <div className="scores-table-wrap">
      {youRow && <Highlighter row={youRow} />}
      <table className="scores-table" aria-label={title}>
        <colgroup>
          <col className="scores-col-rank" />
          <col />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
          <col className="scores-col-date scores-wide" />
        </colgroup>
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
            <th scope="col" className="scores-wide">
              Date
            </th>
          </tr>
        </thead>
        <tbody>{board.entries.map((entry) => row(entry, isYou(entry)))}</tbody>
        {board.you && (
          // Below the top: the player's own place, after a gap.
          <tbody className="leaderboard-you">
            <tr className="leaderboard-gap" aria-hidden="true">
              <td colSpan={5}>⋯</td>
            </tr>
            {row(board.you, true)}
          </tbody>
        )}
      </table>
    </div>
  );
}

function EntryRow({
  entry,
  you,
  best,
  rowRef,
}: {
  entry: LeaderboardEntry;
  you: boolean;
  best: LeaderboardEntry | null;
  rowRef?: Ref<HTMLTableRowElement>;
}) {
  // Under each perfect round but the first: how far behind the best one it is.
  const behind =
    best && entry.rank > 1 && entry.score === entry.total
      ? formatBehind(entry.durationMs, best.durationMs)
      : null;
  return (
    <tr ref={rowRef} className={you ? 'leaderboard-row--you' : undefined}>
      <td className={`scores-number scores-rank${entry.rank <= 3 ? ' scores-rank--top' : ''}`}>
        {entry.rank}
      </td>
      <td className="scores-lead">
        <span className="scores-lead-line">
          {you && <IslandMark name={entry.username} className="leaderboard-island" />}
          {you ? (
            // A long name is cut with "…" before "(you)" is.
            <span className="scores-lead-text leaderboard-you-text">
              <span className="leaderboard-you-name">{entry.username}</span>
              <span className="leaderboard-you-label"> (you)</span>
            </span>
          ) : (
            <span className="scores-lead-text">{entry.username}</span>
          )}
        </span>
      </td>
      <td className="scores-number">
        <strong>{entry.score}</strong> / {entry.total}
      </td>
      <td className="scores-number scores-time">
        <time dateTime={isoDuration(entry.durationMs, { tenths: true })}>
          {formatClock(entry.durationMs, { tenths: true })}
        </time>
        {behind && <span className="scores-behind">{behind}</span>}
      </td>
      <td className="scores-wide">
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
