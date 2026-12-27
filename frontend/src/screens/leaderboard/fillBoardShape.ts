import type { FillBoard, FillEntry } from '../../data/fillResults';
import { TOP, type CardBoard } from './boardsLinks';
import { isPlayer } from './isPlayer';
import type { Leaderboard, LeaderboardEntry } from '../../data/leaderboards';

const asEntry = ({ found, ...entry }: FillEntry): LeaderboardEntry => ({ ...entry, score: found });

/** A board of Fill the map in the rounds' shape: countries found as the score. */
export const inBoardShape = (board: FillBoard): Pick<Leaderboard, 'entries' | 'you'> => ({
  entries: board.entries.map(asEntry),
  you: board.you && asEntry(board.you),
});

/** A card's part of a whole board: the top three, and the player's own entry if it is below. */
export function cardOf(board: FillBoard, username: string | null): CardBoard {
  const { entries, you } = inBoardShape(board);
  return {
    top: entries.slice(0, TOP),
    you: entries.slice(TOP).find(isPlayer(username)) ?? you,
  };
}
