import { useId, type CSSProperties, type ReactNode } from 'react';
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
import type { GameMode } from './modes/types';
import { regionsLabel } from './regions';
import './RegionPicker.css';

interface Counts {
  mode?: GameMode;
  territories: boolean;
}

interface RegionPickerProps {
  legend: string;
  /** The chosen regions (names; empty for the whole world). Several check none. */
  regions: readonly string[];
  /**
   * Shows how many places a round in each region can ask: of the mode's pool (a flag game
   * leaves some out), or without a mode of all, and with or without territories (ADR 0027).
   */
  counts?: Counts;
  onChoose: (regions: string[]) => void;
  className?: string;
  /** Something of the page's own after a region's name, by its option's value. */
  badge?: (value: string) => ReactNode;
}

/**
 * The row of regions on a game's start screen and on the results (ADR 0051): the whole
 * world or one region, as radio chips with the region book's swatches.
 */
function RegionPicker({ legend, regions, counts, onChoose, className, badge }: RegionPickerProps) {
  const id = useId();
  const checked = regionChoice(regions);
  return (
    <fieldset className={className ? `chip-picker ${className}` : 'chip-picker'}>
      <legend className="chip-picker-legend">{legend}</legend>
      {/* A link with several regions: no chip stands for them. */}
      {checked === null && <p className="chip-picker-hint note">{regionsLabel(regions)}</p>}
      <div className="region-chips">
        {REGION_OPTIONS.map(({ value, label }) => {
          const extra = badge?.(value);
          return (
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
                // The name alone: the count or the badge describes it.
                aria-label={label}
                aria-describedby={counts || extra ? `${id}-${value}` : undefined}
              />
              <RegionSwatch value={value} on={checked === value} />
              {label}
              {(counts || extra) && (
                <span id={`${id}-${value}`} className="region-chip-extra">
                  {counts && (
                    <span className="region-chip-count note">
                      <Count value={value} {...counts} />
                    </span>
                  )}
                  {extra}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** "46" to see; "46 countries" or "51 with territories" to hear. */
function Count({ value, mode, territories }: Counts & { value: string }) {
  const data = useGameData();
  if (data.status !== 'ready') return '\u00a0';
  const pool = mode ? mode.questionPool(data.data) : data.data.countries;
  const n = placesIn(pool, value, territories);
  const unit = territories ? 'with territories' : n === 1 ? 'country' : 'countries';
  return (
    <>
      {n} <span className="visually-hidden">{unit}</span>
    </>
  );
}

export default RegionPicker;
