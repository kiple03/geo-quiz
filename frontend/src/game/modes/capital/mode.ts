import { buildChoiceQuestions, isTargetAnswer } from '../../choice/choices';
import type { GameMode } from '../types';
import CapitalPlay from './CapitalPlay';
import {
  capitalOf,
  describeCapitalQuestion,
  hasCapital,
  mainCapital,
  matchTypedCapital,
  sharesCapital,
} from './capitals';

/** Multiple choice (ADR 0007): the game names a country, the player picks its capital. */
export const capitalMode: GameMode = {
  id: 'capital',
  title: 'Name the capital',
  answerMethods: ['pick', 'type'],
  descriptions: {
    pick: 'A country is named. Pick its capital from four.',
    type: 'A country is named. Type its capital.',
  },
  // The inset map, with the capital marked; the round loads the world map for it.
  inset: 'capital',

  questionPool: (data) => data.countries.filter(hasCapital),

  // Wrong options are drawn from the countries near the asked one (ADR 0039). Never two
  // that a city counts for: for Palestine, Jerusalem would be right too.
  buildQuestions: (pool, config, data, rng) =>
    buildChoiceQuestions(pool, config, rng, {
      candidates: data.countries.filter(hasCapital),
      labelOf: mainCapital,
      conflicts: sharesCapital,
    }),

  // By country, not by name: Kingston is the capital of Jamaica and Norfolk Island.
  isCorrect: isTargetAnswer,

  matchTyped: matchTypedCapital,

  describeQuestion: describeCapitalQuestion,

  describeAnswer: (answer, data) => capitalOf(data, answer),

  Play: CapitalPlay,
};
