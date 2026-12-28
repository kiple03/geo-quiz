/** A to Z's ids and addresses (ADR 0077). In no file that loads a screen: `games.ts` reads it. */
export const LETTERS_ID = 'a-to-z';
export const LETTERS_TITLE = 'A to Z';

/** The collection: every letter. */
export const COLLECTION_PATH = `/games/${LETTERS_ID}`;

export const letterSearch = (letter: string) => `?letter=${letter}`;
/** Where a letter is played. */
export const letterLink = (letter: string) => ({
  pathname: `/play/${LETTERS_ID}`,
  search: letterSearch(letter),
});
