import type { GameData } from '../../data/load';
import type { Question } from '../engine/types';
import { countryNames } from './names';
import { matchName } from './typedKey';

/**
 * The country a typed country name names (ADRs 0023, 0039), by any of its names
 * ("Turkey", "UK"), or '' when it names none. For every mode whose answer is a country's
 * name: the map game, "Whose capital?" and "Name the flag".
 */
export function matchTypedCountry(text: string, _question: Question, data: GameData): string {
  return matchName(
    text,
    data.countries.map((country) => country.id),
    (id) => {
      const country = data.countriesById.get(id);
      return country ? countryNames(country) : [];
    },
  );
}
