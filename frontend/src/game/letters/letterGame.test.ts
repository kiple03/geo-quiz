import { lettersOf } from '../../data/letters';
import type { Country } from '../../data/types';
import {
  addCountry,
  letterNames,
  readCloseLetter,
  readLetter,
  type LetterGame,
} from './letterGame';

const country = (name: string, more: Partial<Country> = {}): Country => ({
  id: name.toUpperCase(),
  iso2: 'XX',
  name,
  officialName: '',
  capitals: [],
  capitalPositions: [],
  region: 'Europe',
  subregion: '',
  unMember: true,
  independent: true,
  isCountry: true,
  area: 1,
  latlng: [0, 0],
  ...more,
});
const countries = [
  country('Nigeria'),
  country('Niger'),
  country('Norway'),
  country('Vatican City', { officialName: 'Vatican City State' }),
  country('Vanuatu'),
  country('Åland', { isCountry: false }),
  country('Éire'),
];
const letters = lettersOf(countries);
const read = (letter: string, found: string[], text: string, final = false) => {
  const names = letterNames(
    countries,
    letters.find((l) => l.letter === letter)!,
  );
  const typed = readLetter({ letter, found }, names, text, final);
  return 'country' in typed ? `${typed.kind} ${typed.country.name}` : typed.kind;
};

describe('letters', () => {
  it('sorts the countries under their first letter, without accents or territories', () => {
    expect(letters.map(({ letter, countries: of }) => [letter, of.map((c) => c.name)])).toEqual([
      ['E', ['Éire']],
      ['N', ['Niger', 'Nigeria', 'Norway']],
      ['V', ['Vanuatu', 'Vatican City']],
    ]);
  });
});

describe('typing in a letter', () => {
  it('counts a whole name at once, though its official name goes on', () => {
    expect(read('V', [], 'vatican city')).toBe('found Vatican City');
  });

  it('waits while another country still to find begins with it', () => {
    expect(read('N', [], 'niger')).toBe('wait');
    expect(read('N', [], 'niger', true)).toBe('found Niger');
    expect(read('N', ['NIGERIA'], 'niger')).toBe('found Niger');
  });

  it('knows countries of other letters, territories and those found', () => {
    expect(read('N', [], 'Vanuatu')).toBe('elsewhere Vanuatu');
    expect(read('N', [], 'Åland')).toBe('territory Åland');
    expect(read('N', ['NORWAY'], 'norway')).toBe('already Norway');
    expect(read('N', [], 'norw')).toBe('none');
  });

  it('gives the spelling of a close name', () => {
    const names = letterNames(countries, letters[2]);
    expect(readCloseLetter({ letter: 'V', found: [] }, names, 'Vanuato')?.spelling).toBe('Vanuatu');
  });

  it('is full with the last one', () => {
    let game: LetterGame = { letter: 'V', found: [] };
    game = addCountry(game, 'VANUATU', 2);
    expect(addCountry(game, 'VANUATU', 2)).toBe(game);
    expect(game.end).toBeUndefined();
    game = addCountry(game, 'VATICAN CITY', 2);
    expect(game).toEqual({ letter: 'V', found: ['VANUATU', 'VATICAN CITY'], end: 'full' });
  });
});
