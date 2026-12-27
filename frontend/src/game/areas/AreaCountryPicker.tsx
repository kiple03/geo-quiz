import { useId } from 'react';
import type { AreaCountry } from '../../data/areas';
import ChipPicker from '../../ui/ChipPicker';
import { AREA_COUNTRY_OPTIONS } from './areaGames';

interface AreaCountryPickerProps {
  legend: string;
  country: AreaCountry;
  onChoose: (country: AreaCountry) => void;
  className?: string;
}

/** The country of a game on counties or states: Norway or the United States (ADR 0069). */
function AreaCountryPicker({ legend, country, onChoose, className }: AreaCountryPickerProps) {
  return (
    <ChipPicker
      legend={legend}
      name={useId()}
      options={AREA_COUNTRY_OPTIONS}
      checked={country}
      onChoose={(value) => onChoose(value as AreaCountry)}
      className={className}
    />
  );
}

export default AreaCountryPicker;
