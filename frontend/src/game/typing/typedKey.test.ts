import { createGameData } from '../../data/load';
import type { Country } from '../../data/types';
import { fixtureCountries } from '../../test/fixtures';
import { matchTypedCapital } from '../modes/capital/capitals';
import { matchTypedCountry } from './matchCountry';
import { clipTyped, matchName, TYPED_MAX_LENGTH, typedKey } from './typedKey';

describe('typedKey (ADR 0039)', () => {
  it('ignores case and extra spaces', () => {
    expect(typedKey('  saint   JOHN’S ')).toBe(typedKey("Saint John's"));
    expect(typedKey('Costa\tRica')).toBe('costarica');
  });

  it('takes letters a keyboard may lack: ø and æ', () => {
    expect(typedKey('More og Romsdal')).toBe(typedKey('Møre og Romsdal'));
    expect(typedKey('Ærø')).toBe('aero');
  });

  it('ignores what the keyboard changes: curly apostrophes, an accent typed as two', () => {
    expect(typedKey('N’Djamena')).toBe(typedKey("N'Djamena"));
    expect(typedKey('Nuku‘alofa')).toBe(typedKey("Nuku'alofa"));
    // The modifier letters that look like one: the apostrophe and the Pacific okina.
    expect(typedKey('N\u02bcDjamena')).toBe(typedKey("N'Djamena"));
    expect(typedKey('Nuku\u02bbalofa')).toBe(typedKey("Nuku'alofa"));
    // "é" as one character and as "e" plus a combining accent.
    expect(typedKey(`Yaound${String.fromCodePoint(0xe9)}`)).toBe(
      typedKey(`Yaounde${String.fromCodePoint(0x301)}`),
    );
  });

  it('ignores accents, spaces, hyphens and other punctuation', () => {
    expect(typedKey('Bogota')).toBe(typedKey('Bogotá'));
    expect(typedKey('Guinea Bissau')).toBe(typedKey('Guinea-Bissau'));
    expect(typedKey('Washington DC')).toBe(typedKey('Washington D.C.'));
    // The s with a cedilla many keyboards type, and the one with a comma in the data.
    expect(typedKey('Chi\u015finau')).toBe(typedKey('Chi\u0219in\u0103u'));
  });

  it('reads "&" as "and", "Saint" as "St" and drops a "the" in front', () => {
    expect(typedKey('Trinidad & Tobago')).toBe(typedKey('Trinidad and Tobago'));
    expect(typedKey('St. Lucia')).toBe(typedKey('Saint Lucia'));
    expect(typedKey('The Gambia')).toBe(typedKey('Gambia'));
    // Only whole words.
    expect(typedKey('Thessaly')).toBe('thessaly');
  });

  it('keeps every letter: misspellings are other names', () => {
    expect(typedKey('Iran')).not.toBe(typedKey('Iraq'));
    expect(typedKey('Kingston')).not.toBe(typedKey('Kingstown'));
  });
});

describe('matchName', () => {
  const names: Record<string, string[]> = { A: ['Kingston'], B: ['Kingston', 'Other'] };
  const namesOf = (id: string) => names[id] ?? [];

  it('gives the first id with the name', () => {
    expect(matchName('kingston', ['B', 'A'], namesOf)).toBe('B');
    expect(matchName('other', ['A', 'B'], namesOf)).toBe('B');
  });

  it("gives '' for no match and for empty text", () => {
    expect(matchName('Kingstown', ['A', 'B'], namesOf)).toBe('');
    expect(matchName('   ', ['A', 'B'], namesOf)).toBe('');
  });
});

describe('typed answers per mode', () => {
  const base = fixtureCountries[0];
  const countries: Country[] = [
    { ...base, id: 'JAM', name: 'Jamaica', capitals: ['Kingston'] },
    { ...base, id: 'NFK', name: 'Norfolk Island', capitals: ['Kingston'] },
    {
      ...base,
      id: 'ZAF',
      name: 'South Africa',
      capitals: ['Pretoria', 'Bloemfontein', 'Cape Town'],
    },
    { ...base, id: 'CIV', name: 'Ivory Coast', capitals: ['Yamoussoukro'] },
  ];
  const data = createGameData(countries, {});

  it('counts any capital of the asked country, also one it shares', () => {
    const ask = (targetId: string, text: string) => matchTypedCapital(text, { targetId }, data);
    expect(ask('ZAF', 'cape town')).toBe('ZAF');
    expect(ask('ZAF', 'Bloemfontein')).toBe('ZAF');
    // Kingston is the capital of both: right for either.
    expect(ask('NFK', 'Kingston')).toBe('NFK');
    expect(ask('JAM', 'Kingston')).toBe('JAM');
  });

  it("gives another country's capital as that country, and anything else as ''", () => {
    const ask = (text: string) => matchTypedCapital(text, { targetId: 'CIV' }, data);
    expect(ask('Kingston')).toBe('JAM');
    expect(ask('Pretoria')).toBe('ZAF');
    expect(ask('Abidjan')).toBe('');
    // A country's name is not its capital.
    expect(ask('Ivory Coast')).toBe('');
  });

  it('matches country names, and only names the data has', () => {
    const ask = (text: string) => matchTypedCountry(text, { targetId: 'CIV' }, data);
    expect(ask(' ivory  coast ')).toBe('CIV');
    expect(ask('South Africa')).toBe('ZAF');
    expect(ask('Côte d’Ivoire')).toBe('');
    expect(ask('Yamoussoukro')).toBe('');
  });
});

describe('clipTyped', () => {
  it('keeps text up to the limit and cuts longer text there', () => {
    expect(clipTyped('Oslo')).toBe('Oslo');
    expect(clipTyped('a'.repeat(TYPED_MAX_LENGTH + 5))).toBe('a'.repeat(TYPED_MAX_LENGTH));
  });

  it('never cuts a character in half', () => {
    const emoji = String.fromCodePoint(0x1f30d); // two UTF-16 units
    const clipped = clipTyped('a'.repeat(TYPED_MAX_LENGTH - 1) + emoji);
    expect(clipped).toBe('a'.repeat(TYPED_MAX_LENGTH - 1));
  });
});
