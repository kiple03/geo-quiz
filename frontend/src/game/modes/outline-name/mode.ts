import { outlineMode } from '../../outline/outlineMode';
import { matchTypedCountry } from '../../typing/matchCountry';
import OutlineNamePlay from './OutlineNamePlay';

/** A country's outline is shown, the player names it (ADR 0076). */
export const outlineNameMode = outlineMode({
  id: 'outline-name',
  title: 'Name the outline',
  answerMethods: ['pick', 'type'],
  descriptions: {
    pick: 'An outline is shown. Pick its country from four.',
    type: "An outline is shown. Type the country's name.",
  },
  matchTyped: matchTypedCountry,
  Play: OutlineNamePlay,
});
