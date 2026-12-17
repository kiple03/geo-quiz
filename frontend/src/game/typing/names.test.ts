import countriesRaw from '../../../public/data/countries.json?raw';
import { createGameData } from '../../data/load';
import type { Country } from '../../data/types';
import { parseCountries } from '../../data/validate';
import { fixtureCountries } from '../../test/fixtures';
import { matchTypedCapital, matchTypedCapitalCountry } from '../modes/capital/capitals';
import { matchTypedCountry } from './matchCountry';
import { nameProblems, typedCapitalIndex, typedOtherCity } from './names';

// The real data: which names count is decided there (ADR 0039).
const data = createGameData(parseCountries(JSON.parse(countriesRaw)));
const country = (id: string) => data.countriesById.get(id)!;
const named = (text: string) => matchTypedCountry(text, { targetId: 'NOR' }, data);

describe('names in the data (ADR 0039)', () => {
  it('has no name for two countries and none that counts already', () => {
    expect(nameProblems(data.countries)).toEqual([]);
  });

  it.each([
    ['Turkey', 'TUR'],
    ['turkiye', 'TUR'],
    ['Czech Republic', 'CZE'],
    ['UK', 'GBR'],
    ['USA', 'USA'],
    ['The United States of America', 'USA'],
    ['Holland', 'NLD'],
    ["Cote d'Ivoire", 'CIV'],
    ['Ivory Coast', 'CIV'],
    ['St Lucia', 'LCA'],
    ['St. Kitts & Nevis', 'KNA'],
    ['Guinea Bissau', 'GNB'],
    ['the gambia', 'GMB'],
    ['Viet Nam', 'VNM'],
    // Names within names stay apart.
    ['Congo', 'COG'],
    ['Republic of the Congo', 'COG'],
    ['Democratic Republic of the Congo', 'COD'],
    ['Guinea', 'GIN'],
    ['Niger', 'NER'],
    ['Dominica', 'DMA'],
  ])('%s is %s', (text, id) => {
    expect(named(text)).toBe(id);
  });

  it.each(['Korea', 'Virgin Islands', 'England', 'Ceylon', 'Irak', 'Nigerria', '!'])(
    '%s names no country',
    (text) => {
      expect(named(text)).toBe('');
    },
  );

  const capital = (text: string, targetId: string) => matchTypedCapital(text, { targetId }, data);

  it.each([
    ['La Paz', 'BOL'],
    ['Sucre', 'BOL'],
    ['Mbabane', 'SWZ'],
    ['Lobamba', 'SWZ'],
    ['Kotte', 'LKA'],
    ['Colombo', 'LKA'],
    ['Malabo', 'GNQ'],
    ['Abidjan', 'CIV'],
    ['Tel Aviv', 'ISR'],
    ['Jerusalem', 'PSE'],
    ['Kiev', 'UKR'],
    ['Washington', 'USA'],
    ['Washington DC', 'USA'],
    ['Bogota', 'COL'],
    ['St Johns', 'ATG'],
  ])('%s is a right answer for %s', (text, id) => {
    expect(capital(text, id)).toBe(id);
  });

  it('gives a city asked for elsewhere as the country it is the capital of', () => {
    // Jerusalem also counts for Palestine, Victoria for Hong Kong.
    expect(capital('Jerusalem', 'NOR')).toBe('ISR');
    expect(capital('Victoria', 'KEN')).toBe('SYC');
    expect(capital('Abidjan', 'NOR')).toBe('CIV');
    // Not the Cayman Islands' George Town, which comes first by name.
    expect(capital('Georgetown', 'SUR')).toBe('GUY');
    expect(capital('George Town', 'CYM')).toBe('CYM');
    expect(capital('Kingston', 'CUB')).toBe('JAM');
    expect(capital('The Hague', 'NLD')).toBe('');
    expect(capital('Nur-Sultan', 'KAZ')).toBe('');
  });

  it('counts Palestine too when Jerusalem is asked', () => {
    expect(matchTypedCapitalCountry('Palestine', { targetId: 'ISR' }, data)).toBe('ISR');
    expect(matchTypedCapitalCountry('Jordan', { targetId: 'ISR' }, data)).toBe('JOR');
  });

  it('asks Bolivia, Eswatini and Sri Lanka by their first capital', () => {
    expect(['BOL', 'SWZ', 'LKA'].map((id) => country(id).capitals[0])).toEqual([
      'Sucre',
      'Mbabane',
      'Colombo',
    ]);
  });

  it('tells which capital was typed, and which city only counts as one', () => {
    expect(typedCapitalIndex(country('BOL'), 'la paz')).toBe(1);
    expect(typedCapitalIndex(country('UKR'), 'Kiev')).toBe(0);
    expect(typedCapitalIndex(country('CIV'), 'Abidjan')).toBe(-1);
    expect(typedCapitalIndex(country('BOL'), ' ')).toBe(-1);
    expect(typedOtherCity(country('CIV'), 'abidjan')).toBe('Abidjan');
    expect(typedOtherCity(country('BOL'), 'La Paz')).toBeUndefined();
  });
});

describe('nameProblems', () => {
  const base = fixtureCountries[0];
  const one: Country = { ...base, id: 'ONE', name: 'Oneland', officialName: 'Oneland' };
  const two: Country = { ...base, id: 'TWO', name: 'Twoland', officialName: 'Twoland' };

  it('finds a name that means two countries', () => {
    expect(nameProblems([one, { ...two, otherNames: ['ONE-land'] }])).toEqual([
      '"oneland" names both ONE and TWO.',
    ]);
  });

  it('finds names that count already, and other names of no capital', () => {
    expect(nameProblems([{ ...one, otherNames: ['The Oneland'] }])[0]).toMatch(/counts already/);
    expect(nameProblems([{ ...one, otherCities: ['alpha-city'] }])[0]).toMatch(/counts already/);
    expect(nameProblems([{ ...one, capitalNames: { Beta: ['B'] } }])[0]).toMatch(/not its capital/);
  });
});
