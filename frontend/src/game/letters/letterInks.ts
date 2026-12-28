import type { Letter } from '../../data/letters';

/** The colours of the letters, in turn. Not tokens: a print is the same at night. */
const INKS = ['#a4452f', '#c0932f', '#5f7a3c', '#7b5f94', '#3f7294', '#b9682a'] as const;

/** Ground and engraving of the collected letters: the same inks, faded on old paper. */
export const FADED = [
  ['#9b5b48', '#763c2c'],
  ['#ab8743', '#84652a'],
  ['#717d4c', '#535f36'],
  ['#7c6a89', '#5c4c69'],
  ['#567686', '#3d5a69'],
  ['#a86f45', '#82502f'],
] as const;

/** The colour of a letter's countries on the globe. */
export const letterInk = ({ index }: Pick<Letter, 'index'>): string => INKS[index % INKS.length];
