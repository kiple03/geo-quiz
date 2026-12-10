import type { SavedRound, SettingsBest } from '../../data/rounds';
import type { RoundResult } from '../engine/types';

/**
 * A finished round that beats the player's best for exactly its settings (ADR 0018,
 * Results), by the leaderboards' rule (ADR 0014): a higher score, or the same score in
 * fewer tenths of a second (as shown). `previous` is the best it beat.
 */
export type NewBest =
  | { kind: 'score'; previous: SavedRound }
  | { kind: 'time'; previous: SavedRound; tenthsFaster: number };

const tenths = (ms: number) => Math.round(ms / 100);

/**
 * Whether `result` is a new best over `previous`, the best read when the round started.
 * None for a first round with these settings (nothing to beat), or when `previous` is
 * already this round (its save got there first).
 */
export function newBest(
  roundId: string,
  result: RoundResult,
  previous: SettingsBest | undefined,
): NewBest | null {
  if (!previous || previous.best.id === roundId) return null;
  const old = previous.best;
  const share = result.score * old.total - old.score * result.total;
  if (share > 0) return { kind: 'score', previous: old };
  if (share < 0 || result.total !== old.total) return null;
  const faster =
    tenths(old.finishedAt - old.startedAt) - tenths(result.finishedAt - result.startedAt);
  return faster > 0 ? { kind: 'time', previous: old, tenthsFaster: faster } : null;
}
