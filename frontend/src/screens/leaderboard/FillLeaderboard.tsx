import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import type { FillBoard, FillEntry } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import type { LeaderboardEntry } from '../../data/leaderboards';
import { FILL_ID, FILL_TITLE } from '../../game/fill/fillSettings';
import { defaultAnswerMethod, roundSearchFor } from '../../game/settings';
import ChipPicker from '../../ui/ChipPicker';
import PageTitle from '../../ui/PageTitle';
import { useNarrow } from '../../ui/useNarrow';
import { pageTitle } from '../../ui/titles';
import '../LeaderboardScreen.css';
import '../scoresTable.css';
import BoardPeaks from './BoardPeaks';
import BoardTable from './BoardTable';
import FilterSlip from './FilterSlip';
import { GAME_OPTIONS } from './gameOptions';
import { isPlayer } from './isPlayer';

type Loaded =
  | { request: string; status: 'ready'; board: FillBoard; username: string | null }
  | { request: string; status: 'error'; message: string };

/** A board entry in the rounds' shape: countries found as the score. */
const asEntry = ({ found, ...entry }: FillEntry): LeaderboardEntry => ({ ...entry, score: found });

/**
 * Fill the map's one board (ADRs 0044, 0047), `/leaderboard/fill-the-map`: each player's best
 * map of the whole world in normal mode, the most countries first, then the fastest. The same
 * table and hills as the other boards; the only choice is the game.
 */
function FillLeaderboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { state } = useAuth();
  const api = useFillResultsApi();
  const narrow = useNarrow();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = state.status === 'user' ? state.user.username : null;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const request = state.status === 'loading' ? null : JSON.stringify([username, attempt]);

  useEffect(() => {
    if (request === null) return;
    let current = true;
    api.board().then(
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
  }, [api, request, username]);

  const result = loaded?.request === request ? loaded : null;
  const chooseGame = (id: string) => {
    if (id === FILL_ID) return;
    navigate(
      {
        pathname: `/leaderboard/${id}`,
        search: roundSearchFor({ modeId: id, answerMethod: defaultAnswerMethod(id), regions: [] }),
      },
      { replace: true },
    );
  };
  const boardTitle = `${FILL_TITLE}: Whole world`;
  const isYou = isPlayer(username);

  let content;
  if (result === null) {
    content = <p>Loading the leaderboard…</p>;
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
        No maps ranked yet. <Link to={`/games/${FILL_ID}`}>Play {FILL_TITLE}</Link> and be the
        first.
      </p>
    );
  } else {
    const board = {
      entries: result.board.entries.map(asEntry),
      you: result.board.you && asEntry(result.board.you),
    };
    content = (
      <>
        <BoardPeaks key={result.request} entries={board.entries} isYou={isYou} />
        <BoardTable board={board} title={boardTitle} isYou={isYou} />
      </>
    );
  }

  const rules = (
    <p className="leaderboard-rules">
      Each player’s best map of the whole world in normal mode: the most countries first, then the
      fastest. Regions and hard mode keep only your own best.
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
    <ChipPicker
      legend="Game"
      name="game"
      options={GAME_OPTIONS}
      checked={FILL_ID}
      onChoose={chooseGame}
    />
  );

  return (
    <section className="leaderboard-screen">
      <PageTitle title={pageTitle('Leaderboard', FILL_TITLE)} />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboard
      </h1>
      {narrow ? (
        <FilterSlip title={FILL_TITLE} details="Whole world · Normal">
          {choices}
        </FilterSlip>
      ) : (
        <>
          {rules}
          {choices}
        </>
      )}
      <section className="leaderboard-board" aria-labelledby="leaderboard-board-heading">
        <h2 id="leaderboard-board-heading" className={narrow ? 'visually-hidden' : undefined}>
          {boardTitle}
        </h2>
        {content}
      </section>
      {narrow && rules}
    </section>
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (!error.reachedApi)
      return 'Can’t reach the server right now, so the leaderboard can’t be shown.';
    if (error.status === 429) return error.message;
  }
  return 'Something went wrong loading the leaderboard.';
}

export default FillLeaderboard;
