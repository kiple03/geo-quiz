import type { Voyage, VoyageDay } from '../../data/voyage';

/** What the first day sets out from: in ink lines like that day, if the player missed it. */
export const beforeOf = ({ before, beforeInk }: Pick<Voyage, 'before' | 'beforeInk'>) =>
  beforeInk ? [beforeInk] : before;

/**
 * Days missed in a row are one piece of paper: rough only at its two ends (Journey.css).
 * `inkBefore`: what the first day sets out from is part of it.
 */
export const missedEdges = (days: readonly VoyageDay[], i: number, inkBefore: boolean) =>
  `journey-missed${(i === 0 ? inkBefore : days[i - 1].missed) ? ' journey-missed--goes-on' : ''}${
    days[i + 1]?.missed ? ' journey-missed--continues' : ''
  }`;

/**
 * Whether a day's own picture is out of sight, under the ink lines of missed days on both sides:
 * then it isn't loaded.
 */
export function underInk(days: readonly VoyageDay[], i: number): boolean {
  const { missed, ink, picture } = days[i];
  return Boolean(
    missed &&
    ink &&
    days[i - 1]?.missed &&
    days[i + 1]?.missed &&
    ink.from <= picture.from &&
    ink.from + ink.width >= picture.from + picture.width,
  );
}
