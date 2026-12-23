import type { FoundState, GlobeGame, GlobeMap } from '../../data/progress';
import type { Country } from '../../data/types';

/** The words for a player's globe (ADR 0057). */
export const STATE_WORDS: Readonly<Record<FoundState, string>> = {
  discovered: 'discovered',
  spotted: 'spotted',
  undiscovered: 'undiscovered',
};

export const STATE_TITLES: Readonly<Record<FoundState, string>> = {
  discovered: 'Discovered',
  spotted: 'Spotted',
  undiscovered: 'Undiscovered',
};

export const STATE_MEANINGS: Readonly<Record<FoundState, string>> = {
  discovered: 'right in two rounds',
  spotted: 'right once',
  undiscovered: 'not found yet',
};

export const GAME_LABELS: Readonly<Record<GlobeGame, string>> = {
  countries: 'Countries',
  capitals: 'Capitals',
  flags: 'Flags',
};

export const stateOf = (map: GlobeMap, id: string): FoundState => map.get(id) ?? 'undiscovered';

/** The countries on the globe: no territories (ADR 0027); of these regions, or of all. */
export const globeCountries = (countries: readonly Country[], regions: readonly string[] = []) =>
  countries.filter((c) => c.isCountry && (regions.length === 0 || regions.includes(c.region)));

/** How many of these countries are in each state. */
export function countStates(
  map: GlobeMap,
  countries: readonly Country[],
): Record<FoundState, number> {
  const counts = { discovered: 0, spotted: 0, undiscovered: 0 };
  for (const country of countries) counts[stateOf(map, country.id)] += 1;
  return counts;
}

/** The shades of a region's colour (progress.css). */
export const SHADES = 4;

/**
 * Each country's shade of its region's colour, so that no two neighbours have the same (as on
 * a printed atlas): the country with the fewest shades left to it chooses next. Always the same
 * for the same countries.
 */
export function shadesFor(countries: readonly Country[]): ReadonlyMap<string, number> {
  const shades = new Map<string, number>();
  const neighbours = (c: Country) => c.borders ?? [];
  const takenBy = (c: Country) => new Set(neighbours(c).flatMap((id) => shades.get(id) ?? []));
  const left = [...countries].sort(
    (a, b) => neighbours(b).length - neighbours(a).length || (a.id < b.id ? -1 : 1),
  );
  while (left.length > 0) {
    let next = 0;
    left.forEach((c, i) => {
      if (takenBy(c).size > takenBy(left[next]).size) next = i;
    });
    const [country] = left.splice(next, 1);
    const taken = takenBy(country);
    const letters = [...country.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
    const wanted = Array.from({ length: SHADES }, (_, i) => (letters + i) % SHADES);
    shades.set(country.id, wanted.find((shade) => !taken.has(shade)) ?? wanted[0]);
  }
  return shades;
}
