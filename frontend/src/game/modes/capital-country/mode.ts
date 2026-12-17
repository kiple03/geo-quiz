import { countryName } from '../../../data/load';
import { buildChoiceQuestions, isTargetAnswer } from '../../choice/choices';
import {
  describeCapitalQuestion,
  hasCapital,
  matchTypedCapitalCountry,
  sharesCapital,
} from '../capital/capitals';
import type { GameMode } from '../types';
import CapitalCountryPlay from './CapitalCountryPlay';

/**
 * Multiple choice, the reverse of "Name the capital" (ADR 0009): the game names a
 * capital, the player picks its country.
 */
export const capitalCountryMode: GameMode = {
  id: 'capital-country',
  title: 'Whose capital?',
  answerMethods: ['pick', 'type'],
  descriptions: {
    pick: 'A capital is named. Pick its country from four.',
    type: 'A capital is named. Type its country.',
  },
  // The inset map, with the capital marked; the round loads the world map for it.
  inset: 'capital',

  questionPool: (data) => data.countries.filter(hasCapital),

  // Options are country names, which are always different. Countries that share a
  // capital are never options together: "Kingston" would fit both Jamaica and Norfolk
  // Island, "Georgetown" both Guyana and the Cayman Islands (George Town).
  // Wrong options are drawn from the countries near the asked one, as in capital mode.
  buildQuestions: (pool, config, data, rng) =>
    buildChoiceQuestions(pool, config, rng, {
      candidates: data.countries.filter(hasCapital),
      labelOf: (country) => country.name,
      conflicts: sharesCapital,
    }),

  isCorrect: isTargetAnswer,

  // A country with the same capital counts too: the question can't tell them apart.
  matchTyped: matchTypedCapitalCountry,

  // As in capital mode, so the results read the same.
  describeQuestion: describeCapitalQuestion,

  describeAnswer: (answer, data) => countryName(data, answer),

  Play: CapitalCountryPlay,
};
