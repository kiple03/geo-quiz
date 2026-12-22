/**
 * How close a typed name is to a real one, for names that are hard to spell (issue #138). Works
 * on `typedKey`s. Only Fill the map uses it: in the other typing games the letters must be
 * right (ADR 0039).
 */

/** Names sounding shorter than this must be right: one letter separates Iran from Iraq. */
const MIN_LENGTH = 5;
/** Names sounding at least this long may be two letters off, shorter ones one. */
const LONG = 8;

/**
 * A key by its sound: letters that are easily mixed up become one, an h is left out, doubled
 * letters count once. "Kirgistan" and "Kyrgyzstan" are the same, and so are "Philipines" and
 * "Philippines".
 */
export function soundKey(key: string): string {
  return key
    .replace(/ph/g, 'f')
    .replace(/h/g, '')
    .replace(/[cq]/g, 'k')
    .replace(/y/g, 'i')
    .replace(/z/g, 's')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1');
}

/** How many letters a name that sounds like this may be off. */
export function allowedTypos(sound: string): number {
  if (sound.length < MIN_LENGTH) return 0;
  return sound.length < LONG ? 1 : 2;
}

/** The fewest letters to add, leave out or change to get from `a` to `b` (Levenshtein). */
export function typosBetween(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(change, row[j] + 1, next[j - 1] + 1));
    }
    row = next;
  }
  return row[b.length];
}
