/**
 * The rule for typed answers (ADR 0039): the letters must be right, but not their case or
 * accents, nor spaces, hyphens, apostrophes and other punctuation ("Guinea Bissau",
 * "Cote d'Ivoire"). "&" is "and", "Saint" is "St", and a "the" in front is optional.
 * Which names count is `names.ts`. No help with misspellings: one letter is all that
 * separates Iran from Iraq. Shared with data/build.ts, so it imports nothing.
 */
export function typedKey(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      // Letters of their own that a keyboard may lack: Trøndelag, Møre og Romsdal.
      .replace(/ø/g, 'o')
      .replace(/æ/g, 'ae')
      .replace(/&/g, ' and ')
      .replace(/^\s*the\s+/, '')
      .replace(/\bsaint\b/g, 'st')
      // Apostrophes too, also those Unicode calls letters (Lm): NʼDjamena, Nukuʻalofa.
      .replace(/[^\p{L}\p{N}]|\p{Lm}/gu, '')
  );
}

/** The most characters a typed answer keeps, as the API stores (ADR 0022). */
export const TYPED_MAX_LENGTH = 100;

/**
 * `text` cut to at most `TYPED_MAX_LENGTH` UTF-16 units (as the server counts), never
 * in the middle of a character: half an emoji would be a lone surrogate.
 */
export function clipTyped(text: string): string {
  if (text.length <= TYPED_MAX_LENGTH) return text;
  let clipped = '';
  for (const char of text) {
    if (clipped.length + char.length > TYPED_MAX_LENGTH) break;
    clipped += char;
  }
  return clipped;
}

/**
 * The first of `ids` with a name equal to `text` by `typedKey`, or '' when none is:
 * what a typed answer is saved as (ADR 0022).
 */
export function matchName(
  text: string,
  ids: Iterable<string>,
  namesOf: (id: string) => readonly string[],
): string {
  const key = typedKey(text);
  if (key === '') return '';
  for (const id of ids) {
    if (namesOf(id).some((name) => typedKey(name) === key)) return id;
  }
  return '';
}
