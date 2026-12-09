import type { GameData } from '../../data/load';
import type { Question } from '../engine/types';
import { matchName } from './typedKey';

/**
 * The country a typed country name names, by its name as the game shows it (ADR 0023),
 * or '' when it names none. For every mode whose answer is a country's name: the map
 * game, "Whose capital?" and "Name the flag". Other names ("UK") come later (backlog
 * item 9).
 */
export function matchTypedCountry(text: string, _question: Question, data: GameData): string {
  return matchName(
    text,
    data.countries.map((country) => country.id),
    (id) => {
      const name = data.countriesById.get(id)?.name;
      return name === undefined ? [] : [name];
    },
  );
}
