import type { Country } from '../../data/types';
import { findRegionByName } from '../regions';
import type { BarCount } from './RegionBars';

/** The one country the data puts in another continent's part (ADR 0006: Turkey is in Europe). */
const PART_OVERRIDES: Readonly<Record<string, string>> = { TUR: 'Southeast Europe' };

/** Names too long for the column. */
const SHORT_LABELS: Readonly<Record<string, string>> = {
  'Australia and New Zealand': 'Australia and NZ',
};

/** How many are found in each part of a region (Western Africa, the Caribbean), A to Z. */
export function subregionCounts(area: readonly Country[], found: ReadonlySet<string>): BarCount[] {
  const parts = new Map<string, BarCount>();
  for (const country of area) {
    const name = PART_OVERRIDES[country.id] ?? country.subregion;
    const part = parts.get(name) ?? {
      name,
      label: SHORT_LABELS[name] ?? name,
      tint: findRegionByName(country.region)?.tint,
      found: 0,
      total: 0,
    };
    part.total++;
    if (found.has(country.id)) part.found++;
    parts.set(name, part);
  }
  return [...parts.values()].sort((a, b) => a.label.localeCompare(b.label));
}
