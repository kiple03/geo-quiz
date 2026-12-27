import type { AreaCountry } from '../../data/areas';
import { mapClickMode } from '../modes/map-click/mode';
import type { GameMode } from '../modes/types';
import { areaOfMode, findModeId } from './areaGames';

/** "Find the country" on a country's counties or states (ADR 0069), by clicking only. */
const findMode = (country: AreaCountry): GameMode => ({
  ...mapClickMode,
  id: findModeId(country),
  title: 'Find it',
  answerMethods: ['click'],
  descriptions: {},
  matchTyped: undefined,
});

const MODES: Readonly<Record<AreaCountry, GameMode>> = { no: findMode('no'), us: findMode('us') };

/** The mode of a Find it round, by its id; undefined for any other game's. */
export function findModeFor(modeId: string | undefined): GameMode | undefined {
  const country = areaOfMode(modeId);
  return country && MODES[country];
}
