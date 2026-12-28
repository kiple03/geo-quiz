import { reachedOf, scoreOf, type Journey } from './journey';
import { countriesText } from './overlandGames';
import { longerThanPerfect, onlyPerfectNamed, perfectSteps, type Borders } from './routes';

export interface Feedback {
  /** Whether the player travelled by a perfect route by themselves, though one named too early may have cost one more. */
  good: boolean;
  sentence: string;
}

/** Up to two by name, more by their number. */
const some = (ids: readonly string[], nameOf: (id: string) => string) =>
  ids.length > 2 ? `${ids.length} countries` : ids.map(nameOf).join(' and ');

/** More extra than this isn't "almost perfect". */
const ALMOST = 2;

/**
 * The one sentence for a journey that arrived: how good the route was, and what cost countries if
 * it wasn't the route. The rest is marked in the list of countries. A route is perfect only if
 * every country named is on a perfect one, and none was shown.
 */
export function feedbackOf(
  borders: Borders,
  journey: Journey,
  nameOf: (id: string) => string,
): Feedback {
  const longer = longerThanPerfect(journey);
  if (longer > 0) {
    const sentence = `Your route was ${countriesText(longer)} longer than a perfect one.`;
    return { good: false, sentence };
  }

  // As long as a perfect one, so nothing on it was a detour.
  const steps = perfectSteps(borders, journey.from, journey.to);
  const reached = reachedOf(journey);
  const perfect = new Set(steps.flat());
  const idsOf = (which: Journey['named']) => [...new Set(which.map(({ id }) => id))];
  const wrong = idsOf(journey.named.filter(({ ok }) => !ok));
  const early = wrong.filter((id) => isEarly(id, reached, perfect));
  const never = wrong.filter((id) => !isEarly(id, reached, perfect));
  const shown = idsOf(journey.named.filter((country) => country.shown));
  const parts = [
    ...(early.length > 0 ? [`you named ${some(early, nameOf)} too early`] : []),
    ...(never.length > 0 ? [`${some(never, nameOf)} didn’t border your route`] : []),
    ...(shown.length > 0
      ? [`${some(shown, nameOf)} ${shown.length === 1 ? 'was' : 'were'} shown to you`]
      : []),
  ];
  const last = parts.pop();
  if (!last) {
    const isOnly = steps.every((ids) => ids.length === 1);
    return { good: true, sentence: `You found ${isOnly ? 'the only' : 'a'} perfect route.` };
  }
  const cost = parts.length > 0 ? `${parts.join(', ')}, and ${last}.` : `${last}.`;
  if (shown.length === 0 && onlyPerfectNamed(borders, journey)) {
    return { good: true, sentence: `Your route was perfect, but ${cost}` };
  }
  const { extra } = scoreOf(journey);
  const sentence = extra <= ALMOST ? `Almost perfect, but ${cost}` : cost.replace(/^you/, 'You');
  return { good: false, sentence };
}

/** Whether a country that didn't border was only named too early: it is on the way, or could be. */
export const isEarly = (id: string, reached: ReadonlySet<string>, perfect: ReadonlySet<string>) =>
  reached.has(id) || perfect.has(id);
