import type { Letter } from '../../data/letters';

/** Ground and engraving of the collected letters, in turn. Not tokens: a print is the same at night. */
export const INKS = [
  ['#a4452f', '#7c2f1f'],
  ['#c0932f', '#93691b'],
  ['#5f7a3c', '#435a28'],
  ['#7b5f94', '#5a4371'],
  ['#3f7294', '#29536f'],
  ['#b9682a', '#8b4917'],
] as const;

/** The colour of a letter: its print, and its countries on the globe. */
export const letterInk = ({ index }: Pick<Letter, 'index'>): string => INKS[index % INKS.length][0];
