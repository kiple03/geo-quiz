import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigationType, type To } from 'react-router';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { useFillResultsApi } from '../data/fillResultsContext';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import { OTHER_MODES } from '../game/areas/areaGames';
import { FILL_ID, fillBoardLink } from '../game/fill/fillSettings';
import { homeTiles, isFillTile, type HomeTile } from '../game/modes/tiles';
import { defaultAnswerMethod, leaderboardLink } from '../game/settings';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import AreasCard from './leaderboard/AreasCard';
import { errorMessage, type BackFromBoard, type CardBoard } from './leaderboard/boardsLinks';
import { cardOf } from './leaderboard/fillBoardShape';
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
  const fillApi = useFillResultsApi();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = state.status === 'user' ? state.user.username : null;
  const waiting = state.status === 'loading';

  // Waits for the session, so a logged-in player's places aren't loaded twice. If only Fill the
  // map's board fails, its card says so.
  const load = useCallback(async () => {
    const [boards, fill] = await Promise.all([
      api.boards(),
      fillApi.board({ region: null, hard: false }).catch(() => null),
    ]);
    const byTile = new Map<string, CardBoard | null>();
    for (const tile of homeTiles) {
      if (isFillTile(tile)) {
        byTile.set(tile.id, fill && cardOf(fill, username));
        continue;
      }
      const { id } = tile.modes[0];
      const board = boards.find((b) => b.modeId === id && b.method === defaultAnswerMethod(id));
      byTile.set(tile.id, board ?? EMPTY);
    }
    return byTile;
  }, [api, fillApi, username]);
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
  /** By tile id; null for one that couldn't be loaded. All null while loading. */
  boards: ReadonlyMap<string, CardBoard | null> | null;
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

  return (
    <div ref={listRef}>
      <div className="board-cards" aria-busy={boards === null}>
        {boards === null && (
          <p className="visually-hidden" role="status">
            Loading the leaderboards…
          </p>
        )}
        {homeTiles.map((tile, i) => (
          <GameCard
            key={tile.id}
            game={tile}
            seed={i}
            board={boards === null ? undefined : (boards.get(tile.id) ?? null)}
            username={username}
            more="All regions"
            {...linksOf(tile)}
          />
        ))}
      </div>
      {/* A collection of its own, with no mountain in the landscape (ADR 0069). */}
      <section className="board-others" aria-labelledby="boards-other">
        <h2 id="boards-other" className="home-group-title">
          <span>{OTHER_MODES}</span>
        </h2>
        <div className="board-cards">
          <AreasCard username={username} waiting={waiting} />
        </div>
      </section>
    </div>
  );
}

/** Where a game's card leads, and its game: its first question, on the whole world. */
function linksOf(tile: HomeTile): { to: To; play: To } {
  if (isFillTile(tile)) {
    return { to: fillBoardLink({ region: null, hard: false }), play: `/games/${FILL_ID}` };
  }
  const { id } = tile.modes[0];
  return { to: leaderboardLink(id, defaultAnswerMethod(id), [])!, play: `/games/${id}` };
}

export default LeaderboardsScreen;
