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
 * A round's time as a clock shows it, for the tables: "0:42", "3:05", "2:10:00"; with
 * `tenths`, "0:23.4" and "1:05.2" (to match the ranking, ADR 0014). Narrow, so the name
 * column keeps its room on phones.
 */
export function formatClock(ms: number, { tenths = false } = {}): string {
  const clamped = Math.max(0, ms);
  const steps = tenths ? Math.round(clamped / 100) : Math.round(clamped / 1000);
  const totalSeconds = tenths ? Math.floor(steps / 10) : steps;
  const fraction = tenths ? `.${steps % 10}` : '';
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}:${seconds}${fraction}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${seconds}${fraction}`;
}

/** The same time for `<time dateTime>`: an ISO 8601 duration ("PT23.4S"). */
export function isoDuration(ms: number, { tenths = false } = {}): string {
  const clamped = Math.max(0, ms);
  const seconds = tenths ? Math.round(clamped / 100) / 10 : Math.round(clamped / 1000);
  return `PT${seconds}S`;
}

/**
 * How far a round is behind a faster one, in the tenths the leaderboards show and rank
 * by (each time rounded first, so it matches the times shown): "+1.4 s", or "+1:11.6"
 * from a minute on, to stay as narrow as the times above it.
 */
export function formatBehind(ms: number, bestMs: number): string {
  const tenths = Math.round(ms / 100) - Math.round(bestMs / 100);
  if (tenths < 600) return `+${(tenths / 10).toFixed(1)} s`;
  return `+${formatClock(tenths * 100, { tenths: true })}`;
}

/** A round's score and time in a sentence: "8 of 10 in 0:41.2". */
export const formatScoreAndTime = (round: { score: number; total: number; durationMs: number }) =>
  `${round.score} of ${round.total} in ${formatClock(round.durationMs, { tenths: true })}`;

const ordinalRules = new Intl.PluralRules('en', { type: 'ordinal' });
const ORDINAL_SUFFIXES: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };

/** A place in words' order: "1st", "2nd", "3rd", "11th", "22nd". */
export const ordinal = (n: number) => `${n}${ORDINAL_SUFFIXES[ordinalRules.select(n)] ?? 'th'}`;

/**
 * Names in a sentence, the first few and how many more: "Guam, Niue and Jersey", or
 * "Åland Islands, Faroe Islands, Guernsey and 2 more".
 */
export function listSome(names: readonly string[], shown = 3): string {
  if (names.length <= shown + 1) {
    return names.length < 2
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  return `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`;
}
