import { countryName } from '../../../data/load';
import { matchTypedCountry } from '../../typing/matchCountry';
import type { GameMode } from '../types';
import MapClickPlay from './MapClickPlay';

/** The core mode (ADR 0002): the game names a country, the player clicks it on the map. */
export const mapClickMode: GameMode = {
  id: 'map-click',
  title: 'Find the country',
  answerMethods: ['click', 'type'],
  descriptions: {
    click: 'A country is named. Click it on the map.',
    type: 'A country is marked on the map. Type its name.',
  },
  datasets: ['world'],

  // Every country can be asked: small ones are found by zooming in, and the tiniest
  // get a marker on the map (ADR 0004).
  questionPool: (data) => data.countries,

  isCorrect: (question, answer) => answer === question.targetId,

  // Typing (ADR 0023): the map marks the country, the player types its name.
  matchTyped: matchTypedCountry,

  describeQuestion: (question, data) => countryName(data, question.targetId),

  describeAnswer: (answer, data) => countryName(data, answer),

  Play: MapClickPlay,
};
