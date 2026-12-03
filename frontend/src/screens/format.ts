import { findGameMode } from '../game/modes/registry';

/** How "My scores" and the leaderboards show rounds. */

/** A mode's title; a mode this version doesn't know shows its id. */
export const gameTitle = (modeId: string) => findGameMode(modeId)?.title ?? modeId;

export const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/**
 * How long a round took: "42 s", "3 min 05 s", "2 h 10 min". With `tenths`, under a
 * minute shows tenths of a second ("23.4 s"), for boards where time decides the rank.
 */
export function formatDuration(ms: number, { tenths = false } = {}): string {
  const clamped = Math.max(0, ms);
  if (tenths) {
    const inTenths = Math.round(clamped / 100);
    if (inTenths < 600) return `${(inTenths / 10).toFixed(1)} s`;
  }
  const seconds = Math.round(clamped / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
