import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import type { FillBoard, FillEntry } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import type { LeaderboardEntry } from '../../data/leaderboards';
import { FILL_ID, FILL_TITLE } from '../../game/fill/fillSettings';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import '../LeaderboardScreen.css';
import '../scoresTable.css';
import BoardPeaks from './BoardPeaks';
import BoardTable from './BoardTable';
import { boardBackState, errorMessage } from './boardsLinks';
import { isPlayer } from './isPlayer';

type Loaded =
  | { request: string; status: 'ready'; board: FillBoard; username: string | null }
  | { request: string; status: 'error'; message: string };

/** A board entry in the rounds' shape: countries found as the score. */
const asEntry = ({ found, ...entry }: FillEntry): LeaderboardEntry => ({ ...entry, score: found });

/**
 * Fill the map's one board (ADRs 0044, 0047), `/leaderboard/fill-the-map`: each player's best
 * map of the whole world in normal mode, the most countries first, then the fastest. The same
 * table and hills as the other boards, with no choices: it is reached from the first page
 * (ADR 0046).
 */
function FillLeaderboard() {
  const location = useLocation();
  const { state } = useAuth();
  const api = useFillResultsApi();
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
        if (current)
          setLoaded({ request, status: 'error', message: errorMessage(error, 'leaderboard') });
      },
    );
    return () => {
      current = false;
    };
  }, [api, request, username]);

  const result = loaded?.request === request ? loaded : null;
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
        {/* To the game's start page, not into a round (ADR 0052). */}
        <p className="board-play">
          <Link className="button" to={`/games/${FILL_ID}`}>
            Play this game
          </Link>
        </p>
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
  return (
    <section className="leaderboard-screen">
      <PageTitle title={pageTitle('Leaderboard', FILL_TITLE)} />
      {/* Back to the first page, with the focus on this board's line (ADR 0046). */}
      <BackLine
        parent={{
          pathname: '/leaderboard',
          label: 'All leaderboards',
          state: boardBackState(FILL_ID),
        }}
      />
      <h1 ref={headingRef} tabIndex={-1}>
        Leaderboard
      </h1>
      {rules}
      <section className="leaderboard-board" aria-labelledby="leaderboard-board-heading">
        <h2 id="leaderboard-board-heading">{boardTitle}</h2>
        {content}
      </section>
    </section>
  );
}

export default FillLeaderboard;
