import type { Country } from '../data/types';
import { findRegionByName, findRegionBySlug, REGIONS, WORLD_TINT } from '../game/regions';
import type { ChipOption } from '../ui/ChipPicker';

/**
 * The region choice of the menu, the start screens, the results and the leaderboards: the
 * whole world or one region, as a radio's value (a region's slug; empty for the world).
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

/** The regions a chosen option stands for: none for the world. */
export function regionsForChoice(value: string): string[] {
  const region = value === WORLD ? undefined : findRegionBySlug(value);
  return region ? [region.name] : [];
}

/** The tint an option is drawn in. */
export const regionTint = (value: string) => findRegionBySlug(value)?.tint ?? WORLD_TINT;

/** How many places an option has: its countries, and its territories if they are asked. */
export function placesIn(
  countries: readonly Country[],
  value: string,
  territories: boolean,
): number {
  const region = value === WORLD ? undefined : findRegionBySlug(value);
  return countries.filter(
    (c) => (!region || c.region === region.name) && (territories || c.isCountry),
  ).length;
}
