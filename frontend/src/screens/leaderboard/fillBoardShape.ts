import type { FillBoard, FillEntry } from '../../data/fillResults';
import type { Leaderboard, LeaderboardEntry } from '../../data/leaderboards';

const asEntry = ({ found, ...entry }: FillEntry): LeaderboardEntry => ({ ...entry, score: found });

/** A board of Fill the map in the rounds' shape: countries found as the score. */
export const inBoardShape = (board: FillBoard): Pick<Leaderboard, 'entries' | 'you'> => ({
  entries: board.entries.map(asEntry),
  you: board.you && asEntry(board.you),
});
