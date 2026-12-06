import { findRegionByName, REGIONS } from '../game/regions';
import type { ChipOption } from '../ui/ChipPicker';

/**
 * The region choice of the menu and the leaderboards: the whole world or one region,
 * as a `ChipPicker` value (a region's slug; empty for the world).
 */

export const WORLD = '';

export const REGION_OPTIONS: readonly ChipOption[] = [
  { value: WORLD, label: 'Whole world' },
  ...REGIONS.map(({ slug, label }) => ({ value: slug, label })),
];

/** The option for a round's regions; null for several (no option stands for them). */
export function regionChoice(regions: readonly string[]): string | null {
  if (regions.length === 0) return WORLD;
  if (regions.length > 1) return null;
  return findRegionByName(regions[0])?.slug ?? null;
}

/** The search params for a chosen option. */
export const searchForRegionChoice = (value: string): Record<string, string> =>
  value === WORLD ? {} : { region: value };
