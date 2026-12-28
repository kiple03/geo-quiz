import { longerThanPerfect, reachedOf, type Journey } from './journey';
import { countriesText } from './overlandGames';
import { countriesLeft, type Borders } from './routes';

export interface Feedback {
  /** Whether the player travelled by a perfect route: no detour, though names may have cost more. */
  good: boolean;
  verdict: string;
  /** What cost countries beside it; empty if nothing did. */
  rest: string;
}

/** "Egypt", "Egypt and Peru". */
const listOf = (names: readonly string[]) => names.join(' and ');

/** Up to two by name, more by their number. */
const some = (ids: readonly string[], nameOf: (id: string) => string) =>
  ids.length > 2 ? `${ids.length} countries` : listOf(ids.map(nameOf));

/**
 * What to tell the player at the end: how good their route was, and what cost countries beside it.
 * The countries named are always the line, the detours and the ones that didn't border, so nothing
 * is left unexplained.
 *
 * @param line the player's own way; undefined if they gave up
 * @param ways how many perfect routes there are
 */
export function feedbackOf(
  borders: Borders,
  journey: Journey,
  line: readonly string[] | undefined,
  ways: number,
  nameOf: (id: string) => string,
): Feedback {
  const reached = reachedOf(journey);
  const onRoute = journey.named.filter(({ ok }) => ok).map(({ id }) => id);
  const wrong = [...new Set(journey.named.filter(({ ok }) => !ok).map(({ id }) => id))];
  // Named again later, when it did border: only too early.
  const early = wrong.filter((id) => reached.has(id));
  const never = wrong.filter((id) => !reached.has(id));
  const detours = line ? onRoute.filter((id) => !line.includes(id)) : [];
  const parts = [
    ...(early.length > 0 ? [`you named ${some(early, nameOf)} too early`] : []),
    ...(never.length > 0 ? [`${some(never, nameOf)} didn’t border your route`] : []),
    ...(detours.length > 0
      ? [`${some(detours, nameOf)} ${detours.length === 1 ? 'was a detour' : 'were detours'}`]
      : []),
  ];
  const last = parts.at(-1);
  const sentence =
    parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${last}.` : last && `${last}.`;
  const alone = sentence?.replace(/^you/, 'You') ?? '';

  if (!line) {
    const left = countriesLeft(borders, journey);
    const onTrack = onRoute.length > 0 && onRoute.length + left === journey.perfect;
    return {
      good: false,
      verdict: `You had ${countriesText(left)} left.`,
      rest: [onTrack ? 'So far your route was perfect.' : '', alone].filter(Boolean).join(' '),
    };
  }
  const longer = longerThanPerfect(journey);
  if (longer > 0) {
    const verdict = `Your route was ${countriesText(longer)} longer than a perfect one.`;
    return { good: false, verdict, rest: alone };
  }
  if (sentence) return { good: true, verdict: 'Your route was perfect!', rest: `But ${sentence}` };
  return {
    good: true,
    verdict:
      ways === 1 ? 'You found the only perfect route.' : `You found one of ${ways} perfect routes.`,
    rest: '',
  };
}
