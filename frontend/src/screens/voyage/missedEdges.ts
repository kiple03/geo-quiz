import type { Voyage, VoyageDay } from '../../data/voyage';

/** What the first day sets out from: in ink lines like that day, if the player missed it. */
export const beforeOf = ({ before, beforeInk }: Pick<Voyage, 'before' | 'beforeInk'>) =>
  beforeInk ? [beforeInk] : before;

/** Whether the paper of a missed day goes on to its left. `inkBefore`: also before the first day. */
const inkOnLeft = (days: readonly VoyageDay[], i: number, inkBefore: boolean) =>
  i === 0 ? inkBefore : days[i - 1].missed;

/**
 * Days missed in a row are one piece of paper: rough only at its two ends (Journey.css).
 * `inkBefore`: what the first day sets out from is part of it.
 */
export const missedEdges = (days: readonly VoyageDay[], i: number, inkBefore: boolean) =>
  `journey-missed${inkOnLeft(days, i, inkBefore) ? ' journey-missed--goes-on' : ''}${
    days[i + 1]?.missed ? ' journey-missed--continues' : ''
  }`;

/**
 * Whether a missed day's own picture is out of sight, so that it isn't loaded: the ink lines are
 * over all of it but where their paper is rough. At the right end something else is there, over
 * the picture: the next day's or today's country, and before the round the mist or a Sunday's
 * danger. At the left end the picture itself is seen, unless the day before is in ink too.
 */
export function underInk(days: readonly VoyageDay[], i: number, inkBefore: boolean): boolean {
  const { missed, ink, picture } = days[i];
  return Boolean(
    missed &&
    ink &&
    inkOnLeft(days, i, inkBefore) &&
    ink.from <= picture.from &&
    ink.from + ink.width >= picture.from + picture.width,
  );
}
