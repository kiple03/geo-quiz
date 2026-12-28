import countriesRaw from '../../../public/data/countries.json?raw';
import { JOURNEY_LENGTHS, type JourneyLength } from '../../data/overlandResults';
import { parseCountries } from '../../data/validate';
import { feedbackOf } from './feedback';
import { endJourney, reachedOf, scoreOf, type Journey } from './journey';
import {
  BETWEEN,
  bordersOf,
  countriesLeft,
  countryToShow,
  fitsBorders,
  legsTaken,
  lineOf,
  nameCountry,
  newJourney,
  shortestRoute,
  perfectSteps,
  routeBy,
  showCountry,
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

/** A journey between two countries, with these named, "ESP FRA"; "+" is one shown. */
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
  return ids.reduce(
    (before, id) => (id === '+' ? showCountry(borders, before) : nameCountry(borders, before, id)),
    start,
  );
}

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
      const made = route
        .slice(1, -1)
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
  it('counts from the start only, and keeps a wrong one off the route', () => {
    // Austria borders Germany, the destination.
    const made = journey('PRT', 'DEU', 'AUT EGY ESP');
    expect(made.named).toEqual([
      { id: 'AUT', ok: false },
      { id: 'EGY', ok: false },
      { id: 'ESP', ok: true },
    ]);
    expect([...reachedOf(made)].sort()).toEqual(['DEU', 'ESP', 'PRT']);
    expect(lineOf(borders, made)).toBeUndefined();
    expect(legsTaken(borders, made)).toEqual([['PRT', 'ESP']]);
  });

  it('draws the way the player went, not a shorter one through the same countries', () => {
    // France borders Germany, but they went by Belgium.
    const made = journey('ESP', 'POL', 'FRA BEL DEU');
    expect(lineOf(borders, made)).toEqual(['ESP', 'FRA', 'DEU', 'POL']);
    expect(legsTaken(borders, made)).toEqual([
      ['ESP', 'FRA'],
      ['FRA', 'BEL'],
      ['BEL', 'DEU'],
      ['DEU', 'POL'],
    ]);
  });

  it('can name one again that borders the route by now', () => {
    const early = journey('PRT', 'POL', 'FRA ESP FRA');
    expect(early.named.map(({ ok }) => ok)).toEqual([false, true, true]);
  });

  it('scores every country more than the perfect route has', () => {
    const made = endJourney(journey('PRT', 'DEU', 'EGY ESP FRA'), 'arrived', 0);
    expect(scoreOf(made)).toEqual({ extra: 1, durationMs: 1000 });
  });
});

describe('a journey left earlier', () => {
  it('fits only if each country named counts as it did', () => {
    const made = journey('PRT', 'DEU', 'EGY ESP');
    expect(fitsBorders(borders, made)).toBe(true);
    // As it was when the route could be built from both ends.
    const old = { ...made, named: [{ id: 'FRA', ok: true }] };
    expect(fitsBorders(borders, old)).toBe(false);
  });
});

describe('the perfect routes', () => {
  it('have at each step the countries of every one of them', () => {
    expect(perfectSteps(borders, 'PRT', 'DEU')).toEqual([['ESP'], ['FRA']]);
    // The two countries with the most perfect routes: 140.
    const steps = perfectSteps(borders, 'KGZ', 'TZA');
    const route = shortestRoute(borders, 'KGZ', 'TZA')!;
    expect(steps).toHaveLength(route.length - 2);
    for (const [i, ids] of steps.entries()) {
      expect(ids).toContain(route[i + 1]);
      // Each can be chosen, and the route by it is perfect too.
      for (const id of ids) {
        const other = routeBy(borders, route, id);
        expect(other[i + 1]).toBe(id);
        expect(other).toHaveLength(route.length);
        other.slice(1).forEach((next, n) => expect(borders.get(other[n])).toContain(next));
      }
    }
  });

  it('change no more than they must when another country is chosen', () => {
    const route = 'ESP FRA CHE AUT HUN ROU BGR GRC'.split(' ');
    expect(routeBy(borders, route, 'MKD')).toEqual('ESP FRA CHE AUT HUN SRB MKD GRC'.split(' '));
  });
});

describe('a country shown', () => {
  it('is the next on a shortest way on, a perfect one if it can be', () => {
    expect(countryToShow(borders, journey('PRT', 'DEU'))).toBe('ESP');
    expect(countryToShow(borders, journey('PRT', 'DEU', 'ESP'))).toBe('FRA');
    // From Andorra too the way on is by France.
    expect(countryToShow(borders, journey('PRT', 'DEU', 'ESP AND'))).toBe('FRA');
    const made = showCountry(borders, journey('ESP', 'GRC', 'FRA ITA'));
    expect(perfectSteps(borders, 'ESP', 'GRC')[2]).toContain(made.named.at(-1)!.id);
  });

  it('leads to the end when asked again and again, each for two', () => {
    const random = seeded(5);
    for (let n = 0; n < 100; n++) {
      let made = newJourney(countries, 'medium', 0, random);
      for (let i = made.perfect; i > 0; i--) {
        expect(countriesLeft(borders, made)).toBe(i);
        expect(lineOf(borders, made)).toBeUndefined();
        made = showCountry(borders, made);
      }
      expect(lineOf(borders, made)).toHaveLength(made.perfect + 2);
      expect(scoreOf(made).extra).toBe(made.perfect);
      expect(fitsBorders(borders, made)).toBe(true);
    }
  });
});

describe('the feedback', () => {
  // "+" shows the next country.
  it.each([
    ['PRT', 'DEU', 'ESP FRA', 'You found the only perfect route.'],
    ['ESP', 'GRC', 'FRA CHE AUT HUN ROU BGR', 'You found a perfect route.'],
    ['PRT', 'DEU', 'ESP EGY FRA', 'Almost perfect, but Egypt didn’t border your route.'],
    ['PRT', 'DEU', 'ESP AND FRA', 'Your route was 1 country longer than a perfect one.'],
    ['PRT', 'DEU', 'ESP EGY PER JPN FRA', '3 countries didn’t border your route.'],
    ['PRT', 'POL', 'FRA ESP FRA DEU', 'Your route was perfect, but you named France too early.'],
    // It borders the destination, but the way there isn't made yet.
    ['PRT', 'DEU', 'FRA ESP FRA', 'Your route was perfect, but you named France too early.'],
    // On another perfect route, so it was only too early.
    [
      'ESP',
      'GRC',
      'SVN FRA CHE AUT HUN ROU BGR',
      'Your route was perfect, but you named Slovenia too early.',
    ],
    ['ESP', 'POL', 'FRA ITA AUT CZE', 'Your route was 2 countries longer than a perfect one.'],
    ['PRT', 'DEU', 'ESP +', 'Almost perfect, but France was shown to you.'],
    ['PRT', 'DEU', '+ +', 'Almost perfect, but Spain and France were shown to you.'],
    [
      'PRT',
      'DEU',
      'EGY ESP +',
      'Almost perfect, but Egypt didn’t border your route, and France was shown to you.',
    ],
    ['PRT', 'POL', '+ + +', '3 countries were shown to you.'],
  ])('of %s to %s by "%s"', (from, to, named, expected) => {
    const made = journey(from, to, named);
    expect(lineOf(borders, made)).toBeDefined();
    expect(feedbackOf(borders, made, nameOf).sentence).toBe(expected);
  });

  it('says a route is perfect just when nothing cost a country, on any journey', () => {
    const random = seeded(11);
    const all = [...borders.keys()];
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
    let arrived = 0;
    for (let n = 0; n < 300; n++) {
      let made = newJourney(countries, 'short', 0, random);
      for (let i = 0; i < 60 && !lineOf(borders, made); i++) {
        const reached = reachedOf(made);
        const near = [...reached].flatMap((id) => [...borders.get(id)!]);
        const id = random() < 0.2 ? pick(all) : pick(near);
        if (random() < 0.1) made = showCountry(borders, made);
        else if (!reached.has(id)) made = nameCountry(borders, made, id);
      }
      const line = lineOf(borders, made);
      if (!line) {
        expect(countriesLeft(borders, made)).toBeGreaterThan(0);
        continue;
      }
      arrived++;
      // Every extra one is marked in the list: wrong, a detour or shown.
      const wrong = made.named.filter(({ ok }) => !ok).length;
      const detours = made.named.filter(({ id, ok }) => ok && !line.includes(id)).length;
      expect(wrong + detours + line.length - 2).toBe(made.named.length);
      const { good, sentence } = feedbackOf(borders, made, nameOf);
      expect(good && !sentence.includes('but')).toBe(scoreOf(made).extra === 0);
    }
    expect(arrived).toBeGreaterThan(50);
  });
});
