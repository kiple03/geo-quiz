import type { VoyageDay } from '../../data/voyage';

/** Days missed in a row are one piece of paper: rough only at its two ends (Journey.css). */
export const missedEdges = (days: readonly VoyageDay[], i: number) =>
  `journey-missed${days[i - 1]?.missed ? ' journey-missed--goes-on' : ''}${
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
