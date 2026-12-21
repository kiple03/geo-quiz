import { FILL_ID, FILL_TITLE } from '../../game/fill/fillSettings';
import { gameModes } from '../../game/modes/registry';

/** The leaderboards' "Game" chips: the modes, with Fill the map second, as on the home page. */
export const GAME_OPTIONS = [
  { value: gameModes[0].id, label: gameModes[0].title },
  { value: FILL_ID, label: FILL_TITLE },
  ...gameModes.slice(1).map(({ id, title }) => ({ value: id, label: title })),
];
