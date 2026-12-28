import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigationType, type To } from 'react-router';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { useOwnResultsApis } from '../data/ownResultsApis';
import {
  gameGroups,
  games,
  isOwnGame,
  ownGames,
  roundsGames,
  worldGames,
  type Game,
  type GameId,
  type RoundsGame,
} from '../game/games';
import { defaultAnswerMethod, leaderboardLink, rankedTitle } from '../game/settings';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { gameParts } from './gameParts';
import { errorMessage, type BackFromBoard, type CardBoard } from './leaderboard/boardsLinks';
import GameCard from './leaderboard/GameCard';
import Hemispheres from './leaderboard/Hemispheres';
import { isPlayer } from './leaderboard/isPlayer';
import MountainRange from './leaderboard/MountainRange';
import { useLoad } from './leaderboard/useLoad';
import './LeaderboardsScreen.css';
import './MainMenu.css';

const EMPTY: CardBoard = { top: [], you: null };

/**
 * The leaderboards' first page (ADR 0063): the whole world. A landscape with a mountain per
 * game and who is 1st on it, then a card per game in the home page's look and order, with the
 * top three and the player's own place on the board of its first question and answer method
 * (Fill the map: the normal map). A card opens the game's boards, where the regions are.
 */
function LeaderboardsScreen() {
  const { state } = useAuth();
  const api = useLeaderboardsApi();
  const ownApis = useOwnResultsApis();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = state.status === 'user' ? state.user.username : null;
  const waiting = state.status === 'loading';

  // Waits for the session, so a logged-in player's places aren't loaded twice. If only the
  // board of a game of its own fails, its card says so.
  const load = useCallback(async () => {
    const [boards, own] = await Promise.all([
      api.boards(),
      Promise.all(
        ownGames.map(async ({ id }) => {
          const { board } = gameParts[id];
          if ('Card' in board) return [];
          return [[id, await board.load(ownApis, username).catch(() => null)] as const];
        }),
      ),
    ]);
    const byGame = new Map<GameId, CardBoard | null>(own.flat());
    for (const game of roundsGames) {
      const { id } = game.modes[0];
      const board = boards.find((b) => b.modeId === id && b.method === defaultAnswerMethod(id));
      byGame.set(game.id, board ?? EMPTY);
    }
    return byGame;
  }, [api, ownApis, username]);
  const { result, retry } = useLoad(waiting ? null : load);

  const isYou = isPlayer(username);
  const boards = result?.status === 'ready' ? result.value : null;
  const leaders = new Map(
    [...(boards ?? [])].flatMap(([id, board]) => {
      const first = board?.top.at(0);
      return first ? [[id, { username: first.username, you: isYou(first) }] as const] : [];
    }),
  );

  return (
    <section className="leaderboards-screen">
      <PageTitle title={pageTitle('Leaderboards')} />
      <BackLine />
      <div className="leaderboards-top">
        <div className="leaderboards-title">
          <h1 ref={headingRef} tabIndex={-1}>
            Leaderboards
          </h1>
          <h2 className="home-group-title">
            <span>Whole world</span>
          </h2>
        </div>
        <Hemispheres />
      </div>
      {result?.status === 'error' ? (
        <div role="alert">
          <p>{errorMessage(result.error, 'leaderboards')}</p>
          <button
            type="button"
            className="button"
            onClick={() => {
              headingRef.current?.focus();
              retry();
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <MountainRange leaders={leaders} />
          <Cards boards={boards} username={username} waiting={waiting} />
        </>
      )}
    </section>
  );
}

function Cards({
  boards,
  username,
  waiting,
}: {
  /** By game id; null for one that couldn't be loaded. All null while loading. */
  boards: ReadonlyMap<GameId, CardBoard | null> | null;
  username: string | null;
  /** Whether the session isn't known yet. */
  waiting: boolean;
}) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const listRef = useRef<HTMLDivElement>(null);
  const backFrom = (location.state as Partial<BackFromBoard> | null)?.board;

  // "← All leaderboards" on a board: focus its game's card, where the player left. Back and a
  // reload put the page where it was (app/pageScroll), so the focus mustn't move it.
  useEffect(() => {
    if (backFrom === undefined) return;
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-board]') ?? [];
    const card = [...links].find((link) => link.dataset.board === backFrom);
    if (navigationType === 'POP') card?.focus({ preventScroll: true });
    else focusInPlace(card ?? null);
  }, [backFrom, navigationType]);

  const cardFor = (game: Game) => {
    const board = isOwnGame(game) ? gameParts[game.id].board : roundsLinks(game);
    if ('Card' in board) return <board.Card key={game.id} username={username} waiting={waiting} />;
    return (
      <GameCard
        key={game.id}
        game={game}
        seed={games.indexOf(game)}
        ranked={isOwnGame(game) ? undefined : rankedTitle(game)}
        board={boards === null ? undefined : (boards.get(game.id) ?? null)}
        username={username}
        more="All regions"
        to={board.to}
        play={board.play}
      />
    );
  };

  return (
    <div ref={listRef}>
      <div className="board-cards" aria-busy={boards === null}>
        {boards === null && (
          <p className="visually-hidden" role="status">
            Loading the leaderboards…
          </p>
        )}
        {worldGames.map(cardFor)}
      </div>
      {/* Collections of their own, with no mountain in the landscape (ADR 0069). */}
      {gameGroups
        .map(({ group, games: grouped }) => ({ group, apart: grouped.filter((g) => g.apart) }))
        .filter(({ apart }) => apart.length > 0)
        .map(({ group, apart }) => (
          <section key={group.id} className="board-others" aria-labelledby={`boards-${group.id}`}>
            <h2 id={`boards-${group.id}`} className="home-group-title">
              <span>{group.label}</span>
            </h2>
            <div className="board-cards">{apart.map(cardFor)}</div>
          </section>
        ))}
    </div>
  );
}

/** Where the card of a game of rounds leads: its first question, on the whole world. */
function roundsLinks({ modes: [{ id }] }: RoundsGame): { to: To; play: To } {
  return { to: leaderboardLink(id, defaultAnswerMethod(id), [])!, play: `/games/${id}` };
}

export default LeaderboardsScreen;
