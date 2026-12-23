import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Navigate, useParams } from 'react-router';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { isUsername } from '../auth/rules';
import { ApiError } from '../data/api';
import { useGameData } from '../data/gameDataContext';
import type { PlayerPage } from '../data/players';
import { usePlayersApi } from '../data/playersContext';
import type { GlobeGame } from '../data/progress';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import NotFound from './NotFound';
import BestPlaces from './players/BestPlaces';
import { placeLines } from './players/placeLines';
import './PlayerScreen.css';
import PlayerGlobe from './progress/PlayerGlobe';
import PlayerHead from './progress/PlayerHead';

/**
 * A player's page (ADR 0060), `/players/Ida`, open to anyone: their island, name and totals,
 * their best places on the leaderboards, and their globe, with how many countries they have
 * discovered that the logged-in player hasn't. The player's own name leads to Discoveries. No
 * such player and a hidden one look the same.
 */
function PlayerScreen() {
  const { username = '' } = useParams();
  const { state } = useAuth();
  const viewer = state.status === 'user' ? state.user.username : null;
  if (viewer?.toLowerCase() === username.toLowerCase()) return <Navigate to="/me" replace />;
  if (!isUsername(username)) return <NoPlayer username={username} />;
  // Its own for each player, and for each viewer: the page tells them how far ahead it is.
  return (
    <Player
      key={JSON.stringify([username, viewer])}
      username={username}
      // Not before it is known who is looking.
      wait={state.status === 'loading'}
    />
  );
}

const NoPlayer = ({ username }: { username: string }) => (
  <NotFound>
    There is no player called <span className="not-found-path">{username}</span>.
  </NotFound>
);

type Loaded =
  | { status: 'loading' | 'missing' }
  | { status: 'ready'; player: PlayerPage }
  | { status: 'error'; message: string };

function usePlayer(username: string, wait: boolean): { result: Loaded; retry: () => void } {
  const api = usePlayersApi();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; result: Loaded } | null>(null);
  useEffect(() => {
    if (wait) return;
    let current = true;
    api.player(username).then(
      (player) => {
        if (current) setLoaded({ attempt, result: { status: 'ready', player } });
      },
      (error: unknown) => {
        if (!current) return;
        const missing = error instanceof ApiError && error.reachedApi && error.status === 404;
        setLoaded({
          attempt,
          result: missing
            ? { status: 'missing' }
            : { status: 'error', message: errorMessage(error) },
        });
      },
    );
    return () => {
      current = false;
    };
  }, [api, username, wait, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { result: loaded?.attempt === attempt ? loaded.result : { status: 'loading' }, retry };
}

/** A rate limit (429, ADR 0015) says how long to wait. */
function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (!error.reachedApi) return 'Can’t reach the server right now, so this page can’t be shown.';
    if (error.status === 429) return error.message;
  }
  return 'Something went wrong loading this page.';
}

function Player({ username, wait }: { username: string; wait: boolean }) {
  const { result, retry } = usePlayer(username, wait);
  const headingRef = useRef<HTMLHeadingElement>(null);
  if (result.status === 'missing') return <NoPlayer username={username} />;
  const player = result.status === 'ready' ? result.player : null;
  const name = player?.username ?? username;
  return (
    <section className="my-page">
      <PageTitle title={pageTitle(name)} />
      <BackLine parent={{ pathname: '/leaderboard', label: 'Back to the leaderboards' }} />
      <PlayerHead
        username={name}
        since={player?.since ?? null}
        totals={player && { rounds: player.rounds, perfect: player.perfectRounds }}
        heading="h1"
        headingRef={headingRef}
      />
      {result.status === 'loading' && <p className="my-page-loading">Loading…</p>}
      {result.status === 'error' && (
        <LoadError message={result.message} retry={retry} headingRef={headingRef} />
      )}
      {player && (
        <>
          <BestPlaces lines={placeLines(player)} />
          <TheirGlobe player={player} headingRef={headingRef} />
        </>
      )}
    </section>
  );
}

function LoadError({
  message,
  retry,
  headingRef,
}: {
  message: string;
  retry: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <div role="alert">
      <p>{message}</p>
      <button
        type="button"
        className="button"
        onClick={() => {
          // The button is about to go.
          headingRef.current?.focus();
          retry();
        }}
      >
        Try again
      </button>
    </div>
  );
}

function TheirGlobe({
  player,
  headingRef,
}: {
  player: PlayerPage;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const data = useGameData(['world']);
  if (data.status === 'error') {
    return (
      <LoadError
        message="Something went wrong loading the globe."
        retry={data.retry}
        headingRef={headingRef}
      />
    );
  }
  if (data.status !== 'ready') return <p className="my-page-loading">Loading the globe…</p>;
  const { ahead, username } = player;
  // Left out where they are nowhere ahead; empty, but as high, where only not on this globe.
  const line =
    ahead && Object.values(ahead).some((count) => count > 0)
      ? (game: GlobeGame) => <AheadLine username={username} game={game} count={ahead[game]} />
      : undefined;
  return <PlayerGlobe data={data.data} progress={player.globe} line={line} />;
}

const THINGS: Readonly<Record<GlobeGame, readonly [one: string, many: string]>> = {
  countries: ['country', 'countries'],
  capitals: ['capital', 'capitals'],
  flags: ['flag', 'flags'],
};

function AheadLine({
  username,
  game,
  count,
}: {
  username: string;
  game: GlobeGame;
  count: number;
}) {
  return (
    <p className="player-ahead note">
      {count > 0 && (
        <>
          {username} has discovered <b className="figure">{count}</b>{' '}
          {THINGS[game][count === 1 ? 0 : 1]} you haven’t.
        </>
      )}
    </p>
  );
}

export default PlayerScreen;
