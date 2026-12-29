import { keptSlot, type Kept } from '../keptSlot';
import { sameCitySettings, type CitySettings } from './cityGames';
import { isBegun, isOver, type CityRound } from './cityRound';

export type KeptCities = Kept<CityRound>;

/** The round of Find the city kept in the tab (ADR 0078). */
export const citySlot = keptSlot<CityRound>({
  key: 'geo-quiz.cityRound',
  version: 3,
  reads: (round) => Array.isArray(round?.answers),
  isBegun,
  isOver,
});

export const {
  keep: keepCities,
  waiting: waitingCities,
  drop: dropKeptCities,
  dropOwnedBy: dropKeptCitiesOwnedBy,
} = citySlot;

/** A finished round to save after a login, with these settings. */
export function finishedCities(settings: CitySettings, player: string): KeptCities | undefined {
  const kept = citySlot.finished(player);
  return kept && sameCitySettings(kept.round, settings) ? kept : undefined;
}
