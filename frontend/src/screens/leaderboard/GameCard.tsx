import type { CSSProperties, ReactNode } from 'react';
import { Link, type To } from 'react-router';
import type { RankedGame } from '../../game/games';
import RoughBorder from '../../ui/RoughBorder';
import BoardList, { JoinRow } from './BoardList';
import { TOP, type CardBoard } from './boardsLinks';
import { isPlayer } from './isPlayer';
import GameTitle from './GameTitle';
import GamePicture from './scenes/GamePicture';

const EMPTY: CardBoard = { top: [], you: null };

interface GameCardProps {
  game: RankedGame;
  seed: number;
  /** Which of its games the board ranks, if it has several: the title, under the game's own. */
  ranked?: string;
  /** Undefined while loading; null when it couldn't be loaded. */
  board: CardBoard | null | undefined;
  username: string | null;
  /** The whole board, which the card opens. */
  to: To;
  /** The words of its link: "All regions". */
  more: string;
  /** The game's start screen. */
  play: To;
  /** A choice between the card's boards, over the list. */
  children?: ReactNode;
}

/** A game's card: its picture, the top three, the player's place, and the way to its boards. */
function GameCard({
  game,
  seed,
  ranked,
  board,
  username,
  to,
  more,
  play,
  children,
}: GameCardProps) {
  const headingId = `board-card-${game.id}`;
  const isYou = isPlayer(username);
  const { top, you } = board ?? EMPTY;
  const onIt = you !== null || top.some(isYou);
  return (
    <article
      className={`home-tile board-card tint-${game.tint}`}
      style={{ '--rich': `var(--rich-${game.tint})` } as CSSProperties}
      aria-labelledby={headingId}
    >
      <RoughBorder seed={seed} />
      <h3 id={headingId} className="home-tile-name">
        <GameTitle game={game} ranked={ranked} />
      </h3>
      <GamePicture game={game.id} />
      <div className="board-card-list">
        {children}
        {board === null ? (
          <p className="board-card-note">Can’t be shown right now.</p>
        ) : (
          board && (
            <BoardList
              entries={top}
              you={you}
              isYou={isYou}
              title={`${ranked ?? game.title}: top ${TOP}`}
            >
              {!onIt && (username !== null || top.length === 0) && (
                <JoinRow username={username} to={play} label={`Play ${ranked ?? game.title}`} />
              )}
            </BoardList>
          )
        )}
      </div>
      <p className="board-card-more">
        <Link to={to} data-board={game.id} aria-label={`${game.title}, ${more.toLowerCase()}`}>
          {more} <span aria-hidden="true">→</span>
        </Link>
      </p>
    </article>
  );
}

export default GameCard;
