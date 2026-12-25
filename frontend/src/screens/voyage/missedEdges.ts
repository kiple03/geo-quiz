import type { VoyageDay } from '../../data/voyage';

/** Days missed in a row are one piece of paper: rough only at its two ends (Journey.css). */
export const missedEdges = (days: readonly VoyageDay[], i: number) =>
  `journey-missed${days[i - 1]?.missed ? ' journey-missed--goes-on' : ''}${
    days[i + 1]?.missed ? ' journey-missed--continues' : ''
  }`;
