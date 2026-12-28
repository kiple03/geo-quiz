import type { DayCount, Statistics } from '../../data/statistics';
import { AREAS_ID, AREAS_TITLE } from '../../game/areas/areaGames';
import { FILL_ID, FILL_TITLE } from '../../game/fill/fillSettings';
import { gameTiles } from '../../game/modes/tiles';

/** The numbers of the statistics page (ADR 0071), worked out for a period. Pure. */

/** The periods to choose from, by their days; a year is whole weeks. */
export const PERIODS = [
  { days: 7, label: '7 days' },
  { days: 28, label: '4 weeks' },
  { days: 364, label: 'A year' },
] as const;

export type PeriodDays = (typeof PERIODS)[number]['days'];

const LOGGED_IN = 'logged-in:';
const LOGGED_OUT = 'logged-out:';
const VOYAGE = 'daily-voyage';

const isGame = (what: string) => what.startsWith(LOGGED_IN) || what.startsWith(LOGGED_OUT);

/** The four figures, each with a curve of its own. */
export const FIGURES = [
  { id: 'visits', label: 'Visits', counts: (what: string) => what === 'visit' },
  { id: 'games', label: 'Games finished', counts: isGame },
  { id: 'players', label: 'New players', counts: (what: string) => what === 'new-player' },
  {
    id: 'voyage',
    label: 'Voyage rounds',
    counts: (what: string) => isGame(what) && what.endsWith(`:${VOYAGE}`),
  },
] as const;

export type Figure = (typeof FIGURES)[number];

const inPeriod = ({ today }: Statistics, days: number) => {
  const first = today - days + 1;
  return ({ day }: DayCount) => day >= first && day <= today;
};

const sum = (counts: readonly DayCount[]) => counts.reduce((total, { count }) => total + count, 0);

/** How often it happened in the period. */
export const totalOf = (statistics: Statistics, figure: Figure, days: number) =>
  sum(
    statistics.counts.filter(inPeriod(statistics, days)).filter(({ what }) => figure.counts(what)),
  );

/** A curve's points: a day each, or a week each when there are too many days to tell apart. */
export interface Curve {
  weekly: boolean;
  /** Each point's first day and its count. */
  points: { day: number; count: number }[];
}

const MOST_DAYS = 60;

/**
 * The curve of a figure. It begins at the first day that is known, as nothing was counted before:
 * that is not 0. Weeks end today, and one that isn't whole is left out.
 */
export function curveOf(statistics: Statistics, figure: Figure, days: number): Curve {
  const { today, since, visitsSince, counts } = statistics;
  const known = figure.id === 'visits' ? visitsSince : since;
  if (known === null) return { weekly: false, points: [] };
  const first = Math.max(today - days + 1, known);
  const perDay = new Map<number, number>();
  for (const { day, what, count } of counts) {
    if (figure.counts(what)) perDay.set(day, (perDay.get(day) ?? 0) + count);
  }
  const length = today - first + 1;
  const step = length > MOST_DAYS ? 7 : 1;
  const points = Array.from({ length: Math.floor(length / step) }, (_, i) => {
    const day = first + (length % step) + i * step;
    let count = 0;
    for (let d = day; d < day + step; d++) count += perDay.get(d) ?? 0;
    return { day, count };
  });
  return { weekly: step > 1, points };
}

/** The height of each colour on the profile: a round number, four of them at most. */
export function bandHeight(highest: number): number {
  let ten = 1;
  for (;;) {
    for (const step of [ten, 2 * ten, 5 * ten]) if (highest <= 4 * step) return step;
    ten *= 10;
  }
}

/** The games as the home page has them, and the ids they are counted by. */
const GAMES: readonly { title: string; ids: readonly string[] }[] = [
  { title: 'Daily voyage', ids: [VOYAGE] },
  ...gameTiles.map(({ title, modes }) => ({ title, ids: modes.map(({ id }) => id) })),
  { title: FILL_TITLE, ids: [FILL_ID] },
  { title: AREAS_TITLE, ids: [AREAS_ID] },
];

export interface GameCount {
  title: string;
  loggedIn: number;
  loggedOut: number;
}

/** How often each game was finished in the period, the most played first. */
export function gamesOf(statistics: Statistics, days: number): GameCount[] {
  const counts = statistics.counts.filter(inPeriod(statistics, days));
  const finished = (prefix: string, ids: readonly string[]) =>
    sum(counts.filter(({ what }) => ids.some((id) => what === prefix + id)));
  return GAMES.map(({ title, ids }) => ({
    title,
    loggedIn: finished(LOGGED_IN, ids),
    loggedOut: finished(LOGGED_OUT, ids),
  })).sort((a, b) => b.loggedIn + b.loggedOut - (a.loggedIn + a.loggedOut));
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "1 Jan", for days since 1970. */
export const formatDay = (day: number) => dayFormat.format(day * 24 * 60 * 60 * 1000);

/** "2 988", with a space that never breaks. */
export const formatCount = (count: number) => String(count).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
