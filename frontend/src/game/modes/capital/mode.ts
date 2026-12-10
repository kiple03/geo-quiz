import { buildChoiceQuestions, isTargetAnswer } from '../../choice/choices';
import type { GameMode } from '../types';
import CapitalPlay from './CapitalPlay';
import {
  capitalOf,
  describeCapitalQuestion,
  hasCapital,
  mainCapital,
  matchTypedCapital,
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

  // Wrong options can be any country with a capital, also outside the round's regions
  // when a region has too few; they are picked from the target's region first.
  buildQuestions: (pool, config, data, rng) =>
    buildChoiceQuestions(pool, config, rng, {
      candidates: data.countries.filter(hasCapital),
      labelOf: mainCapital,
    }),

  // By country, not by name: Kingston is the capital of Jamaica and Norfolk Island.
  isCorrect: isTargetAnswer,

  matchTyped: matchTypedCapital,

  describeQuestion: describeCapitalQuestion,

  describeAnswer: (answer, data) => capitalOf(data, answer),

  Play: CapitalPlay,
};
