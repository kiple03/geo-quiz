import type { Voyage, VoyageDay } from '../../../data/voyage';

/**
 * The journal's pages (issue #109). It opens upwards: a spread is an upper and a lower page.
 * The first has the voyage's months, then comes one for every week: four days above, three
 * below. Places are in percent of a page, whose shape is `PAGE_WIDTH` × `PAGE_HEIGHT`.
 */
export const PAGE_WIDTH = 600;
export const PAGE_HEIGHT = 500;
const WEEK = 7;
const DAY_MS = 86_400_000;

export type Half = 'top' | 'low';

/** A spread: the months, or a week of the voyage counted from 0. */
export type Spread = 'months' | number;

interface Slot {
  half: Half;
  /** The middle of the day's stamp, and how it was put down. */
  stamp: { x: number; y: number; turn: number };
  /** The middle of a storm (a missed day), or of the ring for the day to come. */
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

/**
 * The red line that leads to a day from the one before, by its place in the week. It is
 * drawn only between the stamps; where two lie close together there is none.
 */
const LINES: Partial<Record<number, Partial<Record<Half, string>>>> = {
  0: { top: 'M-4 262C8 250 14 240 24 226' },
  4: { top: 'M428 488L420 504', low: 'M420 -4C408 30 372 46 318 74' },
  6: { low: 'M517 372C566 372 600 318 590 268C586 246 578 230 566 214' },
};

/** The same past a day in between that a day off was used for, by that day's place in the week. */
const PAST: Partial<Record<number, Partial<Record<Half, string>>>> = {
  0: { top: 'M-4 246C80 222 230 246 322 196' },
  1: { top: 'M104 204C82 230 82 262 102 288' },
  2: { top: 'M470 222C496 246 498 268 480 296' },
  3: { top: 'M130 432C124 460 130 482 134 504', low: 'M134 -4C138 24 142 60 150 92' },
  4: {
    top: 'M448 452C452 474 448 490 440 504',
    low: 'M440 -4C400 60 306 80 304 180C302 240 318 262 330 288',
  },
  5: { low: 'M262 160C290 184 322 176 350 152' },
  6: { top: 'M-4 262C8 250 14 240 24 226' },
};

export const weekOf = (index: number) => Math.floor(index / WEEK);
export const slotOf = (index: number) => SLOTS[index % WEEK];

/**
 * The line to a day, or to the day to come, on one of the pages: only when the day before was
 * travelled too, or saved by a day off.
 */
export function lineTo(days: readonly VoyageDay[], index: number, half: Half): string | undefined {
  if (days[index]?.missed) return undefined;
  if (days[index - 1]?.dayOff) {
    return days[index - 2]?.missed === false ? PAST[(index - 1) % WEEK]?.[half] : undefined;
  }
  if (days[index - 1]?.missed) return undefined;
  return LINES[index % WEEK]?.[half];
}

/** The days of a week that lie on one of its pages. */
export function daysOn(week: number, half: Half, count: number): number[] {
  return SLOTS.map((_, slot) => week * WEEK + slot).filter(
    (index) => index < count && slotOf(index).half === half,
  );
}

const date = (start: string, index: number) => new Date(Date.parse(start) + index * DAY_MS);

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
const dayAndMonth = format({ day: 'numeric', month: 'short' });
const wholeDate = format({ day: 'numeric', month: 'short', year: 'numeric' });
const monthName = format({ month: 'long' });

/** "3 Jan" */
export const dayLabel = (start: string, index: number) => dayAndMonth.format(date(start, index));

/** "1–7 Jan 2027" */
export const weekLabel = (start: string, week: number) =>
  wholeDate
    .formatRange(date(start, week * WEEK), date(start, week * WEEK + WEEK - 1))
    .replace(/\s*–\s*/, '–');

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

/** The month a week's spread belongs to: the one it begins in. */
export const monthOfWeek = (months: readonly VoyageMonth[], week: number) =>
  months.find(({ from, to }) => week * WEEK >= from && week * WEEK < to) ?? months[0];

/** The first spread with a day of the month on it. */
export const firstWeek = (month: VoyageMonth) => weekOf(month.from);
