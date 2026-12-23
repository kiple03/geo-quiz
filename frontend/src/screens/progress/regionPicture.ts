import type { DegreeBox } from '../../data/types';

/** A region's small map in the list: twice the size it is shown in. */
export const REGION_PICTURE = { width: 208, height: 144 } as const;

/**
 * What each shows at least, in degrees. Closer than the regions' frames: Europe ends in the
 * Urals, the Americas leave out the far north. By `Region.name`.
 */
export const REGION_BOXES: Readonly<Record<string, DegreeBox>> = {
  Africa: [-20, -36, 54, 38],
  Americas: [-168, -56, -30, 74],
  Asia: [26, -12, 148, 56],
  Europe: [-25, 34, 48, 71],
  Oceania: [110, -48, 191, 18],
};
