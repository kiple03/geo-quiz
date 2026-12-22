import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import type { FillBoard, FillEntry } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import type { LeaderboardEntry } from '../../data/leaderboards';
import type { FillSettings } from '../../game/fill/fillGame';
import {
  FILL_ID,
  FILL_TITLE,
  fillSearchFor,
  fillSettingsFromSearch,
  fillTitleParts,
} from '../../game/fill/fillSettings';
import ChipPicker, { type ChipOption } from '../../ui/ChipPicker';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { useNarrow } from '../../ui/useNarrow';
import '../LeaderboardScreen.css';
import '../scoresTable.css';
import { REGION_OPTIONS, regionChoice, regionsForChoice } from '../regionChoice';
import { regionsText } from '../scores/scoresLinks';
import BoardPeaks from './BoardPeaks';
import BoardTable from './BoardTable';
import { boardBackState, errorMessage } from './boardsLinks';
import FilterSlip from './FilterSlip';
import { isPlayer } from './isPlayer';

type Loaded =
  | { request: string; status: 'ready'; board: FillBoard; username: string | null }
  | { request: string; status: 'error'; message: string };

/** A board entry in the rounds' shape: countries found as the score. */
const asEntry = ({ found, ...entry }: FillEntry): LeaderboardEntry => ({ ...entry, score: found });

const inBoardShape = (board: FillBoard) => ({
  entries: board.entries.map(asEntry),
  you: board.you && asEntry(board.you),
});

const MAP_OPTIONS: readonly ChipOption[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Hard' },
];

/**
 * Fill the map's boards (ADR 0054), `/leaderboard/fill-the-map?region=europe&map=hard`: each
 * player's best map of the whole world or a region, normal or hard, the most countries first,
 * then the fastest. The same table and hills as the other boards, with the map and the region
 * chosen like there: in the slip on a phone, and the last board stays, dimmed, while another
 * one loads (ADR 0040).
 */
function FillLeaderboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = fillSettingsFromSearch(searchParams);
  const { region, hard } = settings;
  const narrow = useNarrow();
  const location = useLocation();
  const { state } = useAuth();
  const api = useFillResultsApi();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = state.status === 'user' ? state.user.username : null;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const request =
    state.status === 'loading' ? null : JSON.stringify([region, hard, username, attempt]);

  useEffect(() => {
    if (request === null) return;
    let current = true;
    api.board({ region, hard }).then(
      (board) => {
        if (current) setLoaded({ request, status: 'ready', board, username });
      },
      (error: unknown) => {
        if (current)
          setLoaded({ request, status: 'error', message: errorMessage(error, 'leaderboard') });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request, region, hard, username]);

  const result = loaded?.request === request ? loaded : null;
  const map = hard ? 'hard' : 'normal';
  const regions = region === null ? [] : [region];
  const search = fillSearchFor(settings);
  const boardTitle = `${FILL_TITLE}, ${map}: ${regionsText(regions)}`;
  const isYou = isPlayer(username);

  let content;
  if (result === null) {
    // Not a board loaded for someone else: it may have their own row, marked "(you)".
    const last =
      loaded?.status === 'ready' && loaded.username === username && loaded.board.entries.length > 0
        ? { request: loaded.request, board: inBoardShape(loaded.board) }
        : null;
    content = (
      <div className="leaderboard-loading">
        <p>Loading the leaderboard…</p>
        {last && (
          <div className="leaderboard-last" inert aria-hidden="true">
            <BoardPeaks key={last.request} entries={last.board.entries} isYou={isYou} />
            <BoardTable board={last.board} title="" isYou={isYou} />
          </div>
        )}
      </div>
    );
  } else if (result.status === 'error') {
    content = (
      <div role="alert">
        <p>{result.message}</p>
        <button
          type="button"
          className="button"
          onClick={() => {
            headingRef.current?.focus();
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  } else if (result.board.entries.length === 0) {
    content = (
      <p>
        No maps ranked yet.{' '}
        <Link to={{ pathname: `/games/${FILL_ID}`, search }}>Play {FILL_TITLE}</Link> and be the
        first.
      </p>
    );
  } else {
    const board = inBoardShape(result.board);
    content = (
      <>
        <BoardPeaks key={result.request} entries={board.entries} isYou={isYou} />
        <BoardTable board={board} title={boardTitle} isYou={isYou} />
        {/* To the game's start page, not into a round (ADR 0052). */}
        <p className="board-play">
          <Link className="button" to={{ pathname: `/games/${FILL_ID}`, search }}>
            Play this game
          </Link>
        </p>
      </>
    );
  }

  const rules = (
    <p className="leaderboard-rules">
      Each player’s best map: the most countries first, then the fastest.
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
  const choose = (next: Partial<FillSettings>) =>
    setSearchParams(fillSearchFor({ ...settings, ...next }), { replace: true });
  const choices = (
    <>
      <ChipPicker
        legend="Map"
        name="map"
        options={MAP_OPTIONS}
        checked={map}
        onChoose={(value) => choose({ hard: value === 'hard' })}
      />
      <ChipPicker
        legend="Region"
        name="region"
        options={REGION_OPTIONS}
        checked={regionChoice(regions)}
        onChoose={(value) => choose({ region: regionsForChoice(value)[0] ?? null })}
      />
    </>
  );
  return (
    <section className="leaderboard-screen">
      <PageTitle title={pageTitle('Leaderboard', ...fillTitleParts(settings))} />
      {/* Back to the first page, with the focus on the line of its map (ADR 0046). */}
      <BackLine
        parent={{
          pathname: '/leaderboard',
          label: 'All leaderboards',
          state: boardBackState(FILL_ID, map),
        }}
      />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboard
      </h1>
      {narrow ? (
        <FilterSlip
          title={FILL_TITLE}
          details={`${hard ? 'Hard' : 'Normal'} · ${regionsText(regions)}`}
        >
          {choices}
        </FilterSlip>
      ) : (
        <>
          {rules}
          {choices}
        </>
      )}
      <section
        className="leaderboard-board leaderboard-board--fill"
        aria-labelledby="leaderboard-board-heading"
      >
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

export default FillLeaderboard;
