/**
 * One letter of A to Z (ADR 0077): the player types every country that begins with it. Pure, no
 * React. What a typed text means is Fill the map's (`fill/fillGame.ts`), with the letter's countries
 * as the area.
 */
import type { Letter } from '../../data/letters';
import type { Country } from '../../data/types';
import {
  nameIndex,
  readClose,
  readTyped,
  type FillGame,
  type NameIndex,
  type Typed,
} from '../fill/fillGame';
import { typedKey } from '../typing/typedKey';

export interface LetterGame {
  letter: string;
  /** Ids, in the order they were found. */
  found: readonly string[];
  /** How it ended; undefined while playing. */
  end?: 'full' | 'gave-up';
}

export interface LetterNames extends NameIndex {
  /** The letter's own names, as the game shows them, by typed key. */
  shown: ReadonlyMap<string, string>;
}

const indexes = new WeakMap<readonly Country[], NameIndex>();

/** Every name that counts, with this letter's countries as the ones to find. */
export function letterNames(countries: readonly Country[], letter: Letter): LetterNames {
  let every = indexes.get(countries);
  if (!every) indexes.set(countries, (every = nameIndex(countries, null)));
  const area = new Set(letter.countries.map(({ id }) => id));
  return {
    ...every,
    area,
    areaNames: every.areaNames.filter(({ id }) => area.has(id)),
    shown: new Map(letter.countries.map(({ id, name }) => [typedKey(name), id])),
  };
}

/** As Fill the map reads it: only `found` matters, as there is no clock. */
const asFill = ({ found }: LetterGame, { area }: LetterNames): FillGame => ({
  region: null,
  hard: false,
  total: area.size,
  found: found.map((id) => ({ id, atMs: 0 })),
  clock: { kind: 'idle' },
});

/**
 * What `text` means now. The name the game shows counts at once, though the country's official
 * name goes on ("Vatican City State"), unless another country still to find begins with it (Niger).
 */
export function readLetter(
  game: LetterGame,
  names: LetterNames,
  text: string,
  final: boolean,
): Typed {
  const key = typedKey(text);
  const id = names.shown.get(key);
  const whole =
    id !== undefined &&
    !names.areaNames.some(
      (name) => name.id !== id && name.key.startsWith(key) && !game.found.includes(name.id),
    );
  return readTyped(asFill(game, names), names, text, final || whole);
}

export const readCloseLetter = (game: LetterGame, names: LetterNames, text: string) =>
  readClose(asFill(game, names), names, text);

/** Adds a country; the letter is full with its last one. */
export function addCountry(game: LetterGame, id: string, total: number): LetterGame {
  if (game.end || game.found.includes(id)) return game;
  const found = [...game.found, id];
  return { ...game, found, end: found.length >= total ? 'full' : undefined };
}
