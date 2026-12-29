import { useMemo } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { listSome } from '../../screens/format';
import ChipPicker from '../../ui/ChipPicker';
import { defaultRoundConfig } from '../engine/types';
import type { GameMode } from '../modes/types';
import { applyRoundFilters } from '../setup';

const COUNTRIES = 'countries';
const ALL = 'all';

interface CountriesChoiceProps {
  mode: GameMode;
  /** The round's regions; empty for the whole world. */
  regions: readonly string[];
  territories: boolean;
  /** Whether the line above the chips names the territories. */
  named: boolean;
  onChoose: (territories: boolean) => void;
}

/**
 * The start screen's "Countries" row (ADR 0027): countries only, or territories too,
 * counted from what a round of this game on these regions can ask, with the territories
 * named above the chips (unless the game leaves that line out, `games.ts`). Until the data loads, the chips have no counts. Only the
 * countries are loaded (a pool reads nothing else), so a leaderboard never fetches the map.
 */
function CountriesChoice({ mode, regions, territories, named, onChoose }: CountriesChoiceProps) {
  const data = useGameData();
  const ready = data.status === 'ready' ? data.data : null;
  const regionsKey = regions.join('\n');
  const counted = useMemo(() => {
    if (!ready) return null;
    const all = applyRoundFilters(mode.questionPool(ready), {
      ...defaultRoundConfig(mode.id, 'pick'),
      regions: regionsKey ? regionsKey.split('\n') : [],
      territories: true,
    });
    const names = all
      .filter((country) => !country.isCountry)
      .map((country) => country.name)
      .sort((a, b) => a.localeCompare(b, 'en'));
    return { countries: all.length - names.length, all: all.length, territories: names };
  }, [ready, mode, regionsKey]);

  let hint = ' ';
  if (counted) {
    hint =
      counted.territories.length === 0
        ? 'No territories here.'
        : `Territories ${territories ? 'asked too' : 'not asked'}: ${listSome(counted.territories)}.`;
  }
  const countriesLabel = counted
    ? `${counted.countries} ${counted.countries === 1 ? 'country' : 'countries'}`
    : 'Countries only';
  return (
    <ChipPicker
      legend="Countries"
      name="countries"
      options={[
        { value: COUNTRIES, label: countriesLabel },
        {
          value: ALL,
          label: counted ? `All ${counted.all}, with territories` : 'With territories',
        },
      ]}
      checked={territories ? ALL : COUNTRIES}
      onChoose={(value) => onChoose(value === ALL)}
      hint={named ? hint : undefined}
    />
  );
}

export default CountriesChoice;
