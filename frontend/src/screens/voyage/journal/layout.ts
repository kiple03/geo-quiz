import type { Voyage, VoyageDay } from '../../../data/voyage';

/**
 * The journal's pages (issue #109). It opens upwards: a spread is an upper and a lower page.
 * The first has the voyage's months, then comes one for every week: four days above, three
 * below. A month begins on a new spread, so its last one has the days left over. Places are in percent of a page, whose shape is `PAGE_WIDTH` × `PAGE_HEIGHT`.
 */
export const PAGE_WIDTH = 600;
export const PAGE_HEIGHT = 500;
const WEEK = 7;
const DAY_MS = 86_400_000;

export type Half = 'top' | 'low';

/** A spread: the months, or one of the voyage's `weeksOf`. */
export type Spread = 'months' | number;

interface Slot {
  half: Half;
  /** The middle of the day's stamp and of the place that waits for it, and how it was put down. */
  stamp: { x: number; y: number; turn: number };
  /** The middle of a storm (a missed day). */
  storm: { x: number; y: number; turn: number };
}

/** Where a week's days lie: freely, but the same every week. */
export const SLOTS: readonly Slot[] = [
  { half: 'top', stamp: { x: 24.5, y: 23.4, turn: -5 }, storm: { x: 25, y: 26, turn: -2 } },
  { half: 'top', stamp: { x: 68, y: 28.8, turn: 5 }, storm: { x: 70, y: 26, turn: 3 } },
  { half: 'top', stamp: { x: 25, y: 71, turn: 3 }, storm: { x: 24, y: 69.5, turn: -2 } },
  { half: 'top', stamp: { x: 73.5, y: 74.2, turn: 4 }, storm: { x: 73, y: 71, turn: 2 } },
  { half: 'low', stamp: { x: 28, y: 35, turn: -4 }, storm: { x: 26, y: 30.5, turn: -3 } },
  { half: 'low', stamp: { x: 60, y: 73.5, turn: 6 }, storm: { x: 61, y: 69.5, turn: 3 } },
  { half: 'low', stamp: { x: 75, y: 27, turn: -5 }, storm: { x: 75, y: 27, turn: 2 } },
];

/** The days on a spread, counted from the voyage's first: from, and up to but not with. */
export interface Week {
  from: number;
  to: number;
  month: string;
}

/** The voyage's spreads: seven days each, counted anew from the first of every month. */
export const weeksOf = (voyage: Pick<Voyage, 'start' | 'length'>): Week[] =>
  monthsOf(voyage).flatMap(({ name, from, to }) =>
    Array.from({ length: Math.ceil((to - from) / WEEK) }, (_, i) => ({
      from: from + i * WEEK,
      to: Math.min(to, from + (i + 1) * WEEK),
      month: name,
    })),
  );

export const weekOf = (weeks: readonly Week[], index: number) =>
  Math.max(
    0,
    weeks.findIndex(({ to }) => index < to),
  );

/** The days of a week that lie on one of its pages. */
export const daysOn = ({ from, to }: Week, half: Half, count: number): number[] =>
  SLOTS.flatMap((slot, i) =>
    slot.half === half && from + i < Math.min(to, count) ? [from + i] : [],
  );

const date = (start: string, index: number) => new Date(Date.parse(start) + index * DAY_MS);

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
const dayAndMonth = format({ day: 'numeric', month: 'short' });
const wholeDate = format({ day: 'numeric', month: 'short', year: 'numeric' });
const monthName = format({ month: 'long' });

/** "3 Jan" */
export const dayLabel = (start: string, index: number) => dayAndMonth.format(date(start, index));

/** "1–7 Jan 2027" */
export const weekLabel = (start: string, { from, to }: Week) =>
  wholeDate.formatRange(date(start, from), date(start, to - 1)).replace(/\s*–\s*/, '–');

export interface VoyageMonth {
  name: string;
  /** Its days, counted from the voyage's first: from, and up to but not with. */
  from: number;
  to: number;
}

/** The voyage's months, in order. */
export function monthsOf({ start, length }: Pick<Voyage, 'start' | 'length'>): VoyageMonth[] {
  const months: VoyageMonth[] = [];
  for (let index = 0; index < length; index++) {
    const name = monthName.format(date(start, index));
    const last = months.at(-1);
    if (last?.name === name) last.to = index + 1;
    else months.push({ name, from: index, to: index + 1 });
  }
  return months;
}

/**
 * The stamps of a month's days that lie in its heap: the first, the middle and the last of the
 * player's own. A month without one has its stamps in grey (`missed`).
 */
export function heapOf(days: readonly VoyageDay[], { from, to }: VoyageMonth) {
  const behind = days.slice(from, to);
  const own = behind.filter((day) => !day.missed);
  const missed = behind.length > 0 && own.length === 0;
  const all = missed ? behind : own;
  const places = new Set([0, Math.floor(all.length / 2), all.length - 1]);
  return { missed, heap: [...places].flatMap((n) => all[n] ?? []) };
}

/** The days whose stamps lie on a spread. */
export function stampedOn(
  { voyage, days }: { voyage: Pick<Voyage, 'start' | 'length'>; days: readonly VoyageDay[] },
  spread: Spread,
): VoyageDay[] {
  if (spread === 'months') return monthsOf(voyage).flatMap((month) => heapOf(days, month).heap);
  const { from, to } = weeksOf(voyage)[spread];
  return days.slice(from, to);
}
