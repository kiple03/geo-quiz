import { countryName, type GameData } from '../../../data/load';
import type { Country } from '../../../data/types';
import { labelKey } from '../../choice/choices';
import type { Question } from '../../engine/types';
import { matchTypedCountry } from '../../typing/matchCountry';
import { matchName } from '../../typing/typedKey';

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
 * (Guyana) count too. Two such countries are never options together when a capital is
 * asked, so the asked capital always has exactly one right answer among the options.
 */
export function sharesCapital(a: Country, b: Country): boolean {
  const capitals = new Set(a.capitals.map(labelKey));
  return b.capitals.some((capital) => capitals.has(labelKey(capital)));
}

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
 * The country a typed capital names (ADR 0023): the asked country when it is any of
 * its capitals (Bloemfontein counts for South Africa, Kingston for Norfolk Island),
 * else the first country it is a capital of, else '' (no country).
 */
export function matchTypedCapital(text: string, question: Question, data: GameData): string {
  const capitalsOf = (id: string) => data.countriesById.get(id)?.capitals ?? [];
  const ids = [question.targetId, ...data.countries.map((country) => country.id)];
  return matchName(text, ids, capitalsOf);
}

/**
 * Whether `country` has the capital a "Whose capital?" question about `target` names
 * (its main capital), compared as option labels are: Norfolk Island has Jamaica's
 * Kingston.
 */
export function hasAskedCapital(country: Country, target: Country): boolean {
  const asked = labelKey(mainCapital(target));
  return country.capitals.some((capital) => labelKey(capital) === asked);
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
