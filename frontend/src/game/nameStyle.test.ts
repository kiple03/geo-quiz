import countriesRaw from '../../public/data/countries.json?raw';
import { parseCountries } from '../data/validate';
import { nameStyle } from './nameStyle';

/** The longest name checked on one line in a browser, at 1280×650 and larger (ADR 0041). */
const LONGEST_CHECKED = 'Saint Helena, Ascension and Tristan da Cunha';

describe('nameStyle', () => {
  it('gives the CSS the length of the name, which sets its size on a wide screen', () => {
    expect(nameStyle(LONGEST_CHECKED)).toEqual({ '--name-letters': 44 });
    expect(nameStyle('Norway')).toEqual({ '--name-letters': 6 });
    expect(nameStyle('Norway', { flag: true })).toEqual({ '--name-letters': 8 });
  });

  it('is never asked for a longer name or capital than the one checked in a browser', () => {
    const countries = parseCountries(JSON.parse(countriesRaw));
    const names = countries.flatMap((country) => [country.name, ...country.capitals]);
    const longest = Math.max(...names.map((name) => name.length));
    expect(longest).toBeLessThanOrEqual(LONGEST_CHECKED.length);
  });
});
