import type { LeaderboardEntry } from '../../data/leaderboards';

/** Whether an entry is the logged-in player's: usernames are unique ignoring case. */
export function isPlayer(username: string | null) {
  return (entry: LeaderboardEntry) =>
    username !== null && entry.username.toLowerCase() === username.toLowerCase();
}
