import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation, type To } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import type { Leaderboard, RegionRank } from '../../data/leaderboards';
import type { RankedGame } from '../../game/games';
import Ink from '../../ui/Ink';
import PageTitle from '../../ui/PageTitle';
import RoughBorder from '../../ui/RoughBorder';
import { useNarrow } from '../../ui/useNarrow';
import '../MainMenu.css';
import { REGION_OPTIONS, WORLD, regionChoice, regionsForChoice } from '../regionChoice';
import BoardList from './BoardList';
import BoardPeaks from './BoardPeaks';
import { errorMessage, type BackFromBoard } from './boardsLinks';
import DrawnChoice, { type DrawnChoiceProps } from './DrawnChoice';
import './GameBoards.css';
import GameTitle from './GameTitle';
import HillScene from './HillScene';
import { isPlayer } from './isPlayer';
import RegionScale from './RegionScale';
import GamePicture from './scenes/GamePicture';
import { useLoad } from './useLoad';

/** Below this the game's picture has no room beside the hills, so it is beside the title. */
const NO_SCENERY = '(max-width: 62rem)';

/** A loaded board, and what the page needs to know to show it. */
export interface ShownBoard {
  /** Another for every board: the hills rise again. */
  key: string;
  /** Who it was loaded for: it may have their own row. */
  username: string | null;
  board: Pick<Leaderboard, 'entries' | 'you'>;
}

interface GameBoardsProps {
  game: RankedGame;
  /** Which of its games the board ranks, if it has several, as on its card. */
  ranked?: string;
  /** The tab's title. */
  title: string;
  /** Names the board shown, for screen readers: "Name the capital, typing: Europe". */
  boardTitle: string;
  /** The kinds of the game, e.g. its question and how it is answered. */
  choices: readonly DrawnChoiceProps[];
  /**
   * The board's region, null for the world; undefined for several, which are on none. Left out
   * for a game without regions (ADR 0069).
   */
  regions?: { region: string | null | undefined; onChoose: (regions: string[]) => void };
  /** Loads the board; null while the session isn't known, or for several regions. */
  loadBoard: (() => Promise<ShownBoard>) | null;
  /** Loads the player's rank on each region's board; null for nobody. */
  loadRanks?: (() => Promise<RegionRank[]>) | null;
  /** The game's start screen with the same settings. */
  play: To;
  /** What its link says to play; the region by default. */
  playLabel?: string;
}

/**
 * A game's leaderboards (ADR 0063), in the look of its card on the first page: the regions along
 * a scale bar with the player's place on each, and the board of the chosen one: the kinds of the
 * game, the top three as hills in the game's own country, then everyone. While another board
 * loads the last one stays, dimmed (ADR 0040). Shared by the rounds' games and Fill the map.
 */
function GameBoards({
  game,
  ranked,
  title,
  boardTitle,
  choices,
  regions,
  loadBoard,
  loadRanks = null,
  play,
  playLabel,
}: GameBoardsProps) {
  const region = regions ? regions.region : null;
  const location = useLocation();
  const { state, sessionExpired } = useAuth();
  const username = state.status === 'user' ? state.user.username : null;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const phone = useNarrow();
  const scenery = !useNarrow(NO_SCENERY);
  const { result, last, retry } = useLoad(loadBoard);
  // Without them the page is whole: a failure only leaves the places out.
  const ranks = useLoad(loadRanks).result;
  // Only this call needs a login: it is what finds out that the session ended on the server.
  const loggedOut =
    ranks?.status === 'error' && ranks.error instanceof ApiError && ranks.error.status === 401;
  useEffect(() => {
    if (loggedOut) sessionExpired();
  }, [loggedOut, sessionExpired]);
  const places = new Map(
    ranks?.status === 'ready'
      ? ranks.value.map((r) => [regionChoice(r.region === null ? [] : [r.region]), r.rank] as const)
      : [],
  ) as ReadonlyMap<string, number>;

  const ready = result?.status === 'ready' ? result.value : null;
  // Not a board loaded for someone else: it may have their own row.
  const before =
    result === null && last?.status === 'ready' && last.value.username === username
      ? last.value
      : null;
  const shown = region === undefined ? null : (ready ?? before);
  const isYou = isPlayer(username);
  const dimmed = ready === null && shown !== null;
  const dim = (children: ReactNode) =>
    dimmed ? (
      <div className="leaderboard-last" inert aria-hidden="true">
        {children}
      </div>
    ) : (
      children
    );

  let note: ReactNode = null;
  if (region === undefined) {
    note = <p>Rounds on several regions aren’t ranked. Choose the whole world or one region.</p>;
  } else if (result === null) {
    note = (
      <p className={dimmed ? 'visually-hidden' : undefined} role="status">
        Loading the leaderboard…
      </p>
    );
  } else if (result.status === 'error') {
    note = (
      <div role="alert">
        <p>{errorMessage(result.error, 'leaderboard')}</p>
        <button
          type="button"
          className="button"
          onClick={() => {
            // The button is about to disappear: keep focus on the screen instead of the page.
            headingRef.current?.focus();
            retry();
          }}
        >
          Try again
        </button>
      </div>
    );
  } else if (result.value.board.entries.length === 0) {
    note = <p>Nobody is here yet.</p>;
  }

  const hills = shown && <BoardPeaks key={shown.key} entries={shown.board.entries} isYou={isYou} />;
  const regionName = REGION_OPTIONS.find(
    ({ value }) => value === regionChoice(region ? [region] : []),
  )?.label;
  const playButton = region !== undefined && (
    <Link to={play} className="boards-play ink-holder ink-holder--box">
      <Ink kind="box" seed={13} />
      Play {playLabel ?? (region === null ? 'the whole world' : regionName)}{' '}
      <span aria-hidden="true">→</span>
    </Link>
  );

  return (
    <section
      className={`leaderboard-screen tint-${game.tint}`}
      style={{ '--rich': `var(--rich-${game.tint})` } as CSSProperties}
    >
      <PageTitle title={title} />
      {/* Back to the first page, with the focus on this game's card. */}
      <BackLine
        parent={{
          pathname: '/leaderboard',
          label: 'All leaderboards',
          state: { board: game.id } satisfies BackFromBoard,
        }}
      />
      <div className="boards-top">
        <h1 ref={headingRef} tabIndex={-1}>
          <GameTitle game={game} ranked={ranked} />
        </h1>
        {!scenery && <GamePicture game={game.id} plain />}
        {!phone && playButton}
      </div>
      {regions && (
        <RegionScale
          checked={region === undefined ? null : region === null ? WORLD : regionChoice([region])}
          places={places}
          onChoose={(value) => regions.onChoose(regionsForChoice(value))}
        />
      )}
      <section
        className={`home-tile boards-sheet tint-${game.tint}`}
        aria-labelledby="leaderboard-board-heading"
      >
        <RoughBorder seed={7} />
        <h2 id="leaderboard-board-heading" className="visually-hidden">
          {boardTitle}
        </h2>
        <div className="boards-choices">
          {choices.map((choice) => (
            <DrawnChoice key={choice.name} {...choice} />
          ))}
        </div>
        {scenery ? (
          <HillScene game={game.id}>{hills && dim(hills)}</HillScene>
        ) : (
          hills && dim(hills)
        )}
        <div className="boards-list">
          {note && <div className="boards-note">{note}</div>}
          {shown &&
            shown.board.entries.length > 0 &&
            dim(
              <BoardList
                entries={shown.board.entries}
                you={shown.board.you}
                isYou={isYou}
                title={dimmed ? '' : boardTitle}
                detailed
              />,
            )}
          {phone && playButton}
        </div>
      </section>
      {state.status === 'anonymous' && (
        <p className="boards-login">
          <Link to="/login" state={authLinkState(location)}>
            Log in
          </Link>{' '}
          or{' '}
          <Link to="/register" state={authLinkState(location)}>
            register
          </Link>{' '}
          to get on the board.
        </p>
      )}
    </section>
  );
}

export default GameBoards;
