import { useId } from 'react';
import Ink from '../../ui/Ink';
import { ordinal } from '../format';
import { REGION_OPTIONS } from '../regionChoice';
import './RegionScale.css';

/**
 * The regions along a drawn scale bar, the chosen one's part filled, with the player's place on
 * each under its name: gold behind it only for 1st (ADR 0063).
 */
export default function RegionScale({
  checked,
  places,
  onChoose,
}: {
  /** An option's value; null for none. */
  checked: string | null;
  /** The player's rank by option value; none where they are on no board. */
  places: ReadonlyMap<string, number>;
  onChoose: (value: string) => void;
}) {
  const id = useId();
  return (
    <fieldset className="region-scale">
      <legend className="visually-hidden">Region</legend>
      {REGION_OPTIONS.map(({ value, label }, i) => {
        const place = places.get(value);
        const option = `${id}${value}`;
        return (
          <label key={value} className="region-scale-option">
            <input
              type="radio"
              className="visually-hidden"
              name="region"
              value={value}
              checked={checked === value}
              onChange={() => onChoose(value)}
              aria-labelledby={`${option}-name`}
              aria-describedby={place === undefined ? undefined : `${option}-place`}
            />
            <span className="region-scale-part ink-holder ink-holder--box">
              <Ink kind="box" seed={20 + i} />
            </span>
            <span id={`${option}-name`} className="region-scale-name">
              {label}
            </span>
            <span className="region-scale-place">
              {place !== undefined && (
                <span id={`${option}-place`}>
                  <span className="visually-hidden">You are</span>{' '}
                  <span className={place === 1 ? 'region-scale-first ink-holder' : undefined}>
                    {place === 1 && <Ink kind="word" seed={7} />}
                    {ordinal(place)}
                  </span>
                </span>
              )}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
