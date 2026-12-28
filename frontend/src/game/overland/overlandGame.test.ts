import countriesRaw from '../../../public/data/countries.json?raw';
import { JOURNEY_LENGTHS, type JourneyLength } from '../../data/overlandResults';
import { parseCountries } from '../../data/validate';
import { feedbackOf } from './feedback';
import { endJourney, reachedOf, scoreOf, type Journey } from './journey';
import {
  BETWEEN,
  bordersOf,
  countriesLeft,
  countShortest,
  fitsBorders,
  legsSoFar,
  lineOf,
  nameCountry,
  newJourney,
  shortestRoute,
  shortestRoutes,
  stepsFrom,
} from './routes';

const countries = parseCountries(JSON.parse(countriesRaw));
const borders = bordersOf(countries);
const nameOf = (id: string) => countries.find((country) => country.id === id)!.name;

/** Numbers that look random and are the same in every run. */
function seeded(seed: number) {
  let at = seed;
  return () => {
    at = (at * 16807) % 2147483647;
    return at / 2147483647;
  };
}

/** A journey between two countries, with these named: "ESP FRA". */
function journey(from: string, to: string, named = ''): Journey {
  const start: Journey = {
    length: 'medium',
    from,
    to,
    perfect: stepsFrom(borders, from).get(to)! - 1,
    named: [],
    clock: { kind: 'stopped', ms: 1000 },
  };
  const ids = named.split(' ').filter(Boolean);
  return ids.reduce((before, id) => nameCountry(borders, before, id), start);
}

const feedback = (from: string, to: string, named: string) => {
  const made = journey(from, to, named);
  const ways = countShortest(borders, from, to);
  const { verdict, rest } = feedbackOf(borders, made, lineOf(borders, made), ways, nameOf);
  return `${verdict} ${rest}`.trim();
};

describe('the borders of Overland', () => {
  it('go both ways, between countries only', () => {
    for (const [id, others] of borders) {
      for (const other of others) expect(borders.get(other)).toContain(id);
    }
    expect(borders.has('GUF')).toBe(false);
    expect(borders.get('FRA')).toContain('ESP');
  });

  it('leave out Spain and Morocco, which meet only at Ceuta and Melilla', () => {
    expect(borders.get('ESP')).not.toContain('MAR');
    expect(borders.get('MAR')).not.toContain('ESP');
  });
});

describe('a new journey', () => {
  it.each(JOURNEY_LENGTHS)('is %s, and its perfect route can be made', (length: JourneyLength) => {
    const [least, most] = BETWEEN[length];
    const random = seeded(7);
    for (let i = 0; i < 150; i++) {
      const start = newJourney(countries, length, 0, random);
      const { from, to, perfect } = start;
      expect(perfect).toBeGreaterThanOrEqual(least);
      expect(perfect).toBeLessThanOrEqual(most);
      expect(fitsBorders(borders, start)).toBe(true);
      const route = shortestRoute(borders, from, to)!;
      expect(route).toHaveLength(perfect + 2);
      // From the end as well as from the start.
      const made = route
        .slice(1, -1)
        .reverse()
        .reduce((before, id) => nameCountry(borders, before, id), start);
      expect(made.named.every(({ ok }) => ok)).toBe(true);
      expect(lineOf(borders, made)).toEqual(route);
    }
  });

  it('never ends in a tiny country or in Oceania', () => {
    const random = seeded(3);
    const ends = Array.from({ length: 300 }, () => {
      const { from, to } = newJourney(countries, 'medium', 0, random);
      return [from, to];
    }).flat();
    for (const id of new Set(ends)) {
      const { area, region } = countries.find((country) => country.id === id)!;
      expect(area).toBeGreaterThanOrEqual(2000);
      expect(region).not.toBe('Oceania');
    }
  });
});

describe('naming a country', () => {
  it('counts from both ends, and keeps a wrong one off the route', () => {
    const made = journey('PRT', 'DEU', 'AUT EGY ESP');
    expect(made.named).toEqual([
      { id: 'AUT', ok: true },
      { id: 'EGY', ok: false },
      { id: 'ESP', ok: true },
    ]);
    expect([...reachedOf(made)].sort()).toEqual(['AUT', 'DEU', 'ESP', 'PRT']);
    expect(lineOf(borders, made)).toBeUndefined();
    expect(legsSoFar(borders, made)).toEqual([
      ['PRT', 'ESP'],
      ['DEU', 'AUT'],
    ]);
  });

  it('can name one again that borders the route by now', () => {
    const made = journey('PRT', 'DEU', 'FRA'); // borders Germany
    expect(made.named[0].ok).toBe(true);
    const early = journey('PRT', 'POL', 'FRA ESP FRA');
    expect(early.named.map(({ ok }) => ok)).toEqual([false, true, true]);
  });

  it('scores every country more than the perfect route has', () => {
    const made = endJourney(journey('PRT', 'DEU', 'EGY ESP FRA'), 'arrived', 0);
    expect(scoreOf(made)).toEqual({ extra: 1, durationMs: 1000 });
  });
});

describe('the perfect routes', () => {
  it('are all different, as short as can be, and start with the one given', () => {
    // The two countries with the most of them.
    const first = shortestRoute(borders, 'KGZ', 'TZA')!;
    const routes = shortestRoutes(borders, 'KGZ', 'TZA', first);
    expect(routes[0]).toEqual(first);
    expect(routes).toHaveLength(countShortest(borders, 'KGZ', 'TZA'));
    expect(new Set(routes.map((route) => route.join())).size).toBe(routes.length);
    for (const route of routes) {
      expect(route).toHaveLength(first.length);
      route.slice(1).forEach((id, i) => expect(borders.get(route[i])).toContain(id));
    }
  });
});

describe('the feedback', () => {
  it.each([
    ['PRT', 'DEU', 'ESP FRA', 'You found the only perfect route.'],
    ['PRT', 'DEU', 'ESP EGY FRA', 'Your route was perfect! But Egypt didn’t border your route.'],
    [
      'PRT',
      'DEU',
      'ESP AND FRA',
      'Your route was 1 country longer than a perfect one. Andorra was a detour.',
    ],
    [
      'PRT',
      'DEU',
      'ESP EGY PER JPN FRA',
      'Your route was perfect! But 3 countries didn’t border your route.',
    ],
    ['PRT', 'POL', 'FRA ESP FRA DEU', 'Your route was perfect! But you named France too early.'],
    ['ESP', 'GRC', 'FRA CHE AUT HUN ROU BGR', /^You found one of \d+ perfect routes\.$/],
    ['PRT', 'DEU', 'ESP', 'You had 1 country left. So far your route was perfect.'],
    ['PRT', 'DEU', '', 'You had 2 countries left.'],
    ['PRT', 'DEU', 'EGY', 'You had 2 countries left. Egypt didn’t border your route.'],
    [
      'ESP',
      'DEU',
      'EGY BEL FRA',
      'Your route was 1 country longer than a perfect one. Egypt didn’t border your route, and Belgium was a detour.',
    ],
    ['ESP', 'POL', 'FRA ITA AUT CZE', 'Your route was 2 countries longer than a perfect one.'],
  ])('of %s to %s by "%s"', (from, to, named, expected) => {
    const text = feedback(from, to, named);
    if (typeof expected === 'string') expect(text).toBe(expected);
    else expect(text).toMatch(expected);
  });

  it('explains every country more than the perfect route, on any journey', () => {
    const random = seeded(11);
    const all = [...borders.keys()];
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
    for (let n = 0; n < 300; n++) {
      let made = newJourney(countries, 'medium', 0, random);
      for (let i = 0; i < 60 && !lineOf(borders, made); i++) {
        const reached = reachedOf(made);
        const near = [...reached].flatMap((id) => [...borders.get(id)!]);
        const id = random() < 0.2 ? pick(all) : pick(near);
        if (!reached.has(id)) made = nameCountry(borders, made, id);
      }
      const line = lineOf(borders, made);
      if (!line) {
        expect(countriesLeft(borders, made)).toBeGreaterThan(0);
        continue;
      }
      const wrong = made.named.filter(({ ok }) => !ok).length;
      const detours = made.named.filter(({ id, ok }) => ok && !line.includes(id)).length;
      expect(wrong + detours + line.length - 2).toBe(made.named.length);
      const { good, rest } = feedbackOf(borders, made, line, 1, nameOf);
      expect(good && rest === '').toBe(made.named.length === made.perfect);
    }
  });
});
