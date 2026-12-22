import { useId, type CSSProperties } from 'react';
import { useGameData } from '../data/gameDataContext';
import RegionSwatch from '../screens/home/RegionSwatch';
import {
  placesIn,
  REGION_OPTIONS,
  regionChoice,
  regionsForChoice,
  regionTint,
} from '../screens/regionChoice';
import '../ui/ChipPicker.css';
import { regionsLabel } from './regions';
import './RegionPicker.css';

interface RegionPickerProps {
  legend: string;
  /** The chosen regions (names; empty for the whole world). Several check none. */
  regions: readonly string[];
  /** Shows how many places each region has, with or without its territories (ADR 0027). */
  counts?: 'countries' | 'territories';
  onChoose: (regions: string[]) => void;
  className?: string;
}

/**
 * The row of regions on a game's start screen and on the results (ADR 0051): the whole
 * world or one region, as radio chips with the region book's swatches.
 */
function RegionPicker({ legend, regions, counts, onChoose, className }: RegionPickerProps) {
  const id = useId();
  const checked = regionChoice(regions);
  return (
    <fieldset className={className ? `chip-picker ${className}` : 'chip-picker'}>
      <legend className="chip-picker-legend">{legend}</legend>
      {/* A link with several regions: no chip stands for them. */}
      {checked === null && <p className="chip-picker-hint note">{regionsLabel(regions)}</p>}
      <div className="region-chips">
        {REGION_OPTIONS.map(({ value, label }) => (
          <label
            key={value}
            className="region-chip"
            style={{ '--row-tint': `var(--tint-${regionTint(value)})` } as CSSProperties}
          >
            <input
              type="radio"
              name={id}
              value={value}
              checked={checked === value}
              onChange={() => onChoose(regionsForChoice(value))}
              // The name alone: the count describes it.
              aria-label={label}
              aria-describedby={counts && `${id}-${value}`}
            />
            <RegionSwatch value={value} on={checked === value} />
            {label}
            {counts && (
              <span id={`${id}-${value}`} className="region-chip-count note">
                <Count value={value} territories={counts === 'territories'} />
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** "46" to see; "46 countries" or "51 with territories" to hear. */
function Count({ value, territories }: { value: string; territories: boolean }) {
  const data = useGameData();
  if (data.status !== 'ready') return '\u00a0';
  const n = placesIn(data.data.countries, value, territories);
  const unit = territories ? 'with territories' : n === 1 ? 'country' : 'countries';
  return (
    <>
      {n} <span className="visually-hidden">{unit}</span>
    </>
  );
}

export default RegionPicker;
