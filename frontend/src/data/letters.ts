/**
 * The letters of the A to Z game (ADR 0077), and the drawings of their small globes from
 * `public/data/a-to-z/`. Shared with `data/letters.ts` (so imports need `.ts` extensions).
 */
import type { Country } from './types.ts';

/** The longer side of a letter's globe, in the drawings' units. */
export const LETTER_SIZE = 1000;

/** The letters on the game's home tile. */
export const TILE_LETTERS = ['A', 'K', 'Z'] as const;

/** The land of each letter's globe, as path data. */
export type LetterArt = ReadonlyMap<string, string>;

export interface Letter {
  letter: string;
  /** Its place among the letters, from 0. */
  index: number;
  /** Its countries, by name. */
  countries: readonly Country[];
}

/** A country is under the first letter of the name the game shows. Keep `LetterData` in step. */
export const letterOf = ({ name }: Pick<Country, 'name'>): string =>
  name.normalize('NFD')[0].toUpperCase();

const worked = new WeakMap<readonly Country[], readonly Letter[]>();

/** The letters any country (`isCountry`) begins with, from A. */
export function lettersOf(countries: readonly Country[]): readonly Letter[] {
  const known = worked.get(countries);
  if (known) return known;
  const byLetter = new Map<string, Country[]>();
  for (const country of countries) {
    if (!country.isCountry) continue;
    const letter = letterOf(country);
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), country]);
  }
  const letters = [...byLetter.keys()].sort().map((letter, index) => ({
    letter,
    index,
    countries: byLetter.get(letter)!.sort((a, b) => a.name.localeCompare(b.name, 'en')),
  }));
  worked.set(countries, letters);
  return letters;
}

/** Checks a file of drawings and returns them; throws with what is wrong. */
export function parseLetterArt(data: unknown): LetterArt {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('The letters are invalid: expected an object');
  }
  const entries = Object.entries(data as Record<string, unknown>);
  for (const [letter, d] of entries) {
    if (!/^[A-Z]$/.test(letter) || typeof d !== 'string' || !d.startsWith('M')) {
      throw new Error(`The letters are invalid: ${letter}`);
    }
  }
  return new Map(entries as [string, string][]);
}
