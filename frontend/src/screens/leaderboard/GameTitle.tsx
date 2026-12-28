import type { BoardGame } from './boardsLinks';
import './GameTitle.css';

/**
 * A game's name on its leaderboards; with `ranked`, the one of its games they are of is the title,
 * and the game's own name is small over it (ADR 0075).
 */
export default function GameTitle({ game, ranked }: { game: BoardGame; ranked?: string }) {
  if (ranked === undefined) return game.title;
  return (
    <>
      <span className="game-title-over">{game.title}</span> {ranked}
    </>
  );
}
