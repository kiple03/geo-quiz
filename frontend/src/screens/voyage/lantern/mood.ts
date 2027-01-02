import type { Voyage } from '../../../data/voyage';
import glassLitUrl from './glass-lit.webp';
import glassLowUrl from './glass-low.webp';
import glassOutUrl from './glass-out.webp';
import lanternUrl from './lantern.webp';

/** Lit: today's round is finished. Low: there are days in a row to keep. */
export type LanternMood = 'lit' | 'low' | 'out' | 'smoking';

export const GLASS: Record<LanternMood, string> = {
  lit: glassLitUrl,
  low: glassLowUrl,
  out: glassOutUrl,
  smoking: glassOutUrl,
};

/** What `Lantern` shows, for `usePicturesReady`. */
export const lanternPictures = (mood: LanternMood) => [lanternUrl, GLASS[mood]];

/** It smokes until the journal has shown the storms of the days that were missed. */
export function lanternMood(
  { streak, days }: Pick<Voyage, 'streak' | 'days'>,
  finished: boolean,
): LanternMood {
  if (finished) return 'lit';
  if (streak > 0) return 'low';
  return days.some(({ storm }) => storm) ? 'smoking' : 'out';
}
