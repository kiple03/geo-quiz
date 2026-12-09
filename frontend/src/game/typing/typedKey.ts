/**
 * The rule for typed answers (ADRs 0022, 0023): exact spelling, but case and extra
 * spaces don't count, and neither do differences the keyboard makes rather than the
 * player: a phone's curly apostrophe (N’Djamena) and the same accented letter written
 * as one character or two. Accents themselves count: "Bogota" is not "Bogotá".
 * Spelling help and other names come later (backlog item 9).
 */
export function typedKey(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’ʼ`´]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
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
