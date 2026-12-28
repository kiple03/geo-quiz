import { useCallback, type ComponentProps } from 'react';
import type { CityLevel } from '../../data/cities';
import { cityBestFor } from '../../data/cityResults';
import { useCityResultsApi } from '../../data/cityResultsContext';
import OwnSaveNote from '../OwnSaveNote';
import { isBetterScore, scoreOf, type CityRound } from './cityRound';
import { citySlot } from './keptCities';
import { triesAndKm } from './kmText';

interface CitySaveNoteProps extends Pick<
  ComponentProps<typeof OwnSaveNote>,
  'roundId' | 'ready' | 'onSaved' | 'saved' | 'owner'
> {
  round: CityRound;
  level: CityLevel;
}

/** Saves a round of Find the city if it is the player's best (ADR 0078), and says so. */
function CitySaveNote({ round, level, ...props }: CitySaveNoteProps) {
  const api = useCityResultsApi();
  const send = useCallback(async () => {
    const cities = round.cities.map((name, i) => ({
      name,
      guesses: round.answers[i].guesses.map(({ at }) => at),
    }));
    const bests = await api.save({ region: round.region, level, cities });
    const best = cityBestFor(bests, round.region, level);
    if (!best || !isBetterScore(best, scoreOf(round))) return undefined;
    return `Your best here is still ${best.found} of ${round.cities.length} ${triesAndKm(best)}.`;
  }, [api, round, level]);
  return <OwnSaveNote what="round" round={round} slot={citySlot} send={send} {...props} />;
}

export default CitySaveNote;
