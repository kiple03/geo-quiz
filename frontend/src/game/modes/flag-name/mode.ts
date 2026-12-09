import { flagMode } from '../../choice/flagChoices';
import { matchTypedCountry } from '../../typing/matchCountry';
import FlagNamePlay from './FlagNamePlay';

/** Multiple choice (ADR 0008): a flag is shown, the player picks its country. */
export const flagNameMode = flagMode({
  id: 'flag-name',
  title: 'Name the flag',
  answerMethods: ['pick', 'type'],
  descriptions: {
    pick: 'A flag is shown. Pick its country from four.',
    type: "A flag is shown. Type the country's name.",
  },
  // Options are names: only the asked flags are preloaded.
  flagOptions: false,
  matchTyped: matchTypedCountry,
  Play: FlagNamePlay,
});
