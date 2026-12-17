/**
 * The names a typed answer may use (ADR 0039). Shared with data/build.ts, which checks
 * them, so the imports need `.ts` extensions and nothing here touches the DOM.
 */
import type { Country } from '../../data/types.ts';
import { typedKey } from './typedKey.ts';

/**
 * Names that could mean more than one place, so they name none, though the data has
 * them: "Virgin Islands" is the official name of the British ones only.
 */
const AMBIGUOUS_NAMES: ReadonlySet<string> = new Set([typedKey('Virgin Islands')]);

/** Every name of a country that counts: as shown, official, and the others. */
export const countryNames = (country: Country): string[] =>
  [country.name, country.officialName, ...(country.otherNames ?? [])].filter(
    (name) => !AMBIGUOUS_NAMES.has(typedKey(name)),
  );

/**
 * Which of the country's capitals `text` names, by its name or another name of it
 * (Kiev): its place in `capitals`, or -1.
 */
export function typedCapitalIndex(country: Country, text: string): number {
  const key = typedKey(text);
  if (key === '') return -1;
  return country.capitals.findIndex((capital) =>
    [capital, ...(country.capitalNames?.[capital] ?? [])].some((name) => typedKey(name) === key),
  );
}

/**
 * The city `text` names that counts as the country's capital without being one (Abidjan
 * for Ivory Coast), as the data writes it.
 */
export function typedOtherCity(country: Country, text: string): string | undefined {
  const key = typedKey(text);
  return country.otherCities?.find((city) => typedKey(city) === key);
}

/**
 * What is wrong with the names in the data, for the build to stop on: a country name
 * that means two countries, or a hand-kept name that counts already by the spelling rule.
 * Capitals may be shared: the asked country comes first (Kingston).
 */
export function nameProblems(countries: readonly Country[]): string[] {
  const problems: string[] = [];
  const owners = new Map<string, string>();
  for (const country of countries) {
    for (const key of new Set(countryNames(country).map(typedKey))) {
      const owner = owners.get(key);
      if (owner) problems.push(`"${key}" names both ${owner} and ${country.id}.`);
      owners.set(key, country.id);
    }

    const known = new Set([country.name, country.officialName].map(typedKey));
    for (const name of country.otherNames ?? []) {
      if (known.has(typedKey(name))) problems.push(`${country.id}: "${name}" counts already.`);
      known.add(typedKey(name));
    }

    const cities = new Set(country.capitals.map(typedKey));
    for (const capital of Object.keys(country.capitalNames ?? {})) {
      if (!country.capitals.includes(capital)) {
        problems.push(`${country.id}: "${capital}" in capitalNames is not its capital.`);
      }
    }
    for (const city of [
      ...Object.values(country.capitalNames ?? {}).flat(),
      ...(country.otherCities ?? []),
    ]) {
      if (cities.has(typedKey(city))) problems.push(`${country.id}: "${city}" counts already.`);
      cities.add(typedKey(city));
    }
  }
  return problems;
}
