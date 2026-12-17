import { countryName, type GameData } from '../../../data/load';
import type { Country } from '../../../data/types';
import { labelKey } from '../../choice/choices';
import type { Question } from '../../engine/types';
import { matchTypedCountry } from '../../typing/matchCountry';
import { typedCapitalIndex, typedOtherCity } from '../../typing/names';
import { typedKey } from '../../typing/typedKey';

/**
 * Countries that can be asked about: those with a capital. Not Antarctica, Heard Island
 * and McDonald Islands, or Macau.
 */
export const hasCapital = (country: Country) => country.capitals.length > 0;

/**
 * The capital an option shows. For South Africa that is Pretoria, the first of its three:
 * an option listing all three would stand out and give the answer away.
 */
export const mainCapital = (country: Country) => country.capitals[0] ?? '';

/**
 * Whether two countries have a capital in common (Jamaica and Norfolk Island: Kingston),
 * compared as option labels are, so "George Town" (Cayman Islands) and "Georgetown"
 * (Guyana) count too, and so do the other cities that count as a capital (Jerusalem:
 * Israel and Palestine, ADR 0039). Two such countries are never options together in the
 * capital games, so a question always has exactly one right answer among the options.
 */
export function sharesCapital(a: Country, b: Country): boolean {
  const cities = new Set(countedCities(a).map(labelKey));
  return countedCities(b).some((city) => cities.has(labelKey(city)));
}

const countedCities = (country: Country) => [...country.capitals, ...(country.otherCities ?? [])];

/**
 * How a capital question reads in the results, the same in both capital modes:
 * "South Africa: Pretoria (also Bloemfontein and Cape Town)".
 */
export function describeCapitalQuestion(question: Question, data: GameData): string {
  const country = data.countriesById.get(question.targetId);
  const name = countryName(data, question.targetId);
  return country ? `${name}: ${capitalsText(country)}` : name;
}

/** All of a country's capitals, e.g. "Pretoria (also Bloemfontein and Cape Town)". */
export function capitalsText(country: Country): string {
  const [first, ...others] = country.capitals;
  if (others.length === 0) return first ?? '';
  const rest =
    others.length === 1 ? others[0] : `${others.slice(0, -1).join(', ')} and ${others.at(-1)}`;
  return `${first} (also ${rest})`;
}

/** The capital shown for a country id, as in the options; the id itself if unknown. */
export function capitalOf(data: GameData, id: string): string {
  const country = data.countriesById.get(id);
  return country ? mainCapital(country) : id;
}

/**
 * The country a typed capital names (ADRs 0023, 0039): the asked country when it is any
 * of its capitals (Bloemfontein counts for South Africa, Kingston for Norfolk Island) or
 * another city that counts (Abidjan for Ivory Coast); else the country it is best known
 * for, or '' for none: one it is a capital of before one it only counts for, countries
 * before territories (Georgetown: Guyana, not the Cayman Islands), and a capital's own name
 * before another name (Victoria: Seychelles, not Hong Kong).
 */
export function matchTypedCapital(text: string, question: Question, data: GameData): string {
  const isCapital = (country: Country) => typedCapitalIndex(country, text) !== -1;
  const counts = (country: Country) => typedOtherCity(country, text) !== undefined;
  const target = data.countriesById.get(question.targetId);
  if (target && (isCapital(target) || counts(target))) return target.id;
  const key = typedKey(text);
  const owners = data.countries.filter(isCapital);
  const byOwnName = owners.filter((c) => c.capitals.some((capital) => typedKey(capital) === key));
  const best =
    byOwnName.find((country) => country.isCountry) ??
    owners.find((country) => country.isCountry) ??
    byOwnName[0] ??
    owners[0] ??
    data.countries.find(counts);
  return best?.id ?? '';
}

/**
 * The capital of `country` that `text` names, as the game writes it ("La Paz", or "Kyiv"
 * for "Kiev"); its main capital when it names none, e.g. an option was picked.
 */
export function typedCapital(country: Country, text: string | undefined): string {
  const index = text === undefined ? -1 : typedCapitalIndex(country, text);
  return country.capitals[index] ?? mainCapital(country);
}

/**
 * Whether `country` has the capital a "Whose capital?" question about `target` names
 * (its main capital), compared as option labels are: Norfolk Island has Jamaica's
 * Kingston, and Israel's Jerusalem counts for Palestine too (ADR 0039).
 */
export function hasAskedCapital(country: Country, target: Country): boolean {
  const asked = labelKey(mainCapital(target));
  return countedCities(country).some((city) => labelKey(city) === asked);
}

/**
 * The country a typed name names in "Whose capital?" (ADR 0023): the asked country
 * also when the text names another country with the same capital, since the question
 * can't tell them apart (Kingston: Jamaica and Norfolk Island). Otherwise as
 * `matchTypedCountry`.
 */
export function matchTypedCapitalCountry(text: string, question: Question, data: GameData): string {
  const named = matchTypedCountry(text, question, data);
  const country = data.countriesById.get(named);
  const target = data.countriesById.get(question.targetId);
  return country && target && hasAskedCapital(country, target) ? target.id : named;
}
